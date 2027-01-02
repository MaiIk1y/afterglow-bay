// 晚霞押运的院子：东港工业区红色厂房门前的空地，围上铁丝网，岗亭、升降杆、装卸台、金库门和两辆停着的运钞车。
// 这里只有摆放和模型（world.js 建城市时调用，不能引用会引用 world.js 的模块），押运的规则在 escort.js。
import { GeoBuilder } from './geo.js';
import { vcMat } from './materials.js';
const T = window.THREE, { PI, sin, cos, atan2, acos, hypot } = Math;

// 院子的范围；大门 GX；运钞车出发的位置；人站的位置；南边围栏 ZF
export const YARD = { x0: 849, x1: 901.2, z0: 96.5, z1: 113.2, gx: [861.2, 870.8], van: { x: 866, z: 104.4, h: 0 }, me: { x: 861.9, z: 103.4, h: -PI * 0.75 }, in: { x: 866, z: 104, r: 5 }, slots: [[885, 100.9, 0], [893, 100.9, 0]] };
const Y = YARD, DECK = { x0: 855.3, x1: 861.7, z1: 99.3, y: 1.05 };
const BLUE = '#14304a', GOLD = '#f2b84a', CREAM = '#f4e9cf';
const RUNS = () => [[[Y.x0, 113.2], [Y.gx[0], 113.2]], [[Y.gx[1] + 0.1, 113.2], [Y.x1, 113.2]], [[Y.x0, 97.0], [Y.x0, 113.2]], [[Y.x1, 97.0], [Y.x1, 113.2]], [[Y.x0, 97.0], [850.5, 97.0]], [[899.5, 97.0], [Y.x1, 97.0]], [[872.6, 96.9], [877.4, 96.9]]];

export function siteEscort(L, col, blk) {
  const inY = (x, z) => x > 846 && x < 904 && z > 96 && z < 114.5;
  for (const k of ['trees', 'palms']) if (L[k]) L[k] = L[k].filter(t => !inY(t.x, t.z));
  const S = (text, sub, x, y, z, w, h, ry, bg, fg) => L.signs.push({ text, sub, x, y, z, w, h, ry, bg, fg });
  S('晚霞押运', 'AFTERGLOW SECURE TRANSIT', 861.5, 7.36, 96.53, 13.4, 2.35, 0, BLUE, GOLD);
  S('1 号库', '', 865.66, 5.62, 96.60, 2.4, 0.56, 0, GOLD, BLUE);
  S('晚霞押运', '访客请在岗亭登记', 857.4, 1.62, 113.33, 2.9, 1.25, 0, BLUE, CREAM); S('晚霞押运', '访客请在岗亭登记', 857.4, 1.62, 113.07, 2.9, 1.25, PI, BLUE, CREAM);
  S('院内有金', '更有保安', 884.5, 1.62, 113.33, 2.5, 1.15, 0, GOLD, BLUE);
  S('运钞车专用', '', 889, 3.3, 96.53, 4.6, 0.72, 0, BLUE, CREAM);
  // 碰撞：围栏、岗亭、升降杆座、装卸台和台阶、金库门、灯杆、杂物
  for (const [[ax, az], [bx, bz]] of RUNS()) col(Math.min(ax, bx) - 0.07, Math.min(az, bz) - 0.07, Math.max(ax, bx) + 0.07, Math.max(az, bz) + 0.07, 2.75);
  col(871.7, 109.9, 874.1, 112.5, 2.75); col(870.9, 110.5, 871.35, 110.95, 1.1);
  // 平台和三级台阶：一级一级能走上去（up 是多高以内算迈得上去），从侧面、从地上就被挡住
  const pads = [{ x0: DECK.x0, z0: Y.z0 - 0.2, x1: DECK.x1, z1: DECK.z1, y: DECK.y }]; for (let i = 0; i < 3; i++) pads.push({ x0: DECK.x0 - 0.34 * (3 - i), z0: 97.0, x1: DECK.x0 - 0.34 * (2 - i), z1: 98.5, y: DECK.y * (i + 1) / 4 });
  for (const q of pads) { col(q.x0, q.z0, q.x1, q.z1, q.y); L.boxes[L.boxes.length - 1].up = 0.55; } if (blk) (blk.pads = blk.pads || []).push(...pads);
  for (const [x, z] of [[855.5, 99.1], [861.5, 99.1]]) col(x - 0.07, z - 0.07, x + 0.07, z + 0.07, 4.1);
  col(856.5, 97.4, 857.5, 98.1, 2.1, 1.0); col(858.1, 97.3, 859.1, 98.0, 2.1, 1.0);
  for (const [x, z] of [[850.1, 112.2], [900.1, 112.2]]) col(x - 0.16, z - 0.16, x + 0.16, z + 0.16, 7.4);
  for (const x of [860.7, 871.3]) for (const z of [114.5, 115.6]) col(x - 0.1, z - 0.1, x + 0.1, z + 0.1, 1.05);
  col(849.5, 103.2, 850.9, 106.6, 1.35); col(877.8, 110.3, 880.6, 112.3, 1.0); col(897.9, 110.6, 899.3, 112.2, 1.2);
  // 晚上：院子里两根灯杆、装卸台的棚灯、岗亭
  L.glows.push(...[[862, 104, 16, 10, 0.62], [889, 104, 15, 10, 0.5], [858.5, 99, 7, 5, 0.5], [872.9, 111.6, 5, 5, 0.5]].map(([x, z, rx, rz, k]) => ({ x, z, rx, rz, k, c: '255,232,196' })));
  // 门口的马路边不停车，免得堵着大门
  L.parking = L.parking.filter(p => !(p.x > 856 && p.x < 876 && p.z > 112 && p.z < 140));
  L.places.escort = { x: 866, z: 104 };
  L.places.givers.push({ id: 'escort', name: '晚霞押运 · 四姐', who: '四姐', x: 860.3, z: 101.9, h: 0.35, color: 0xf2b84a });
}

// ---------- 钱袋、金条箱（院子里摆着，押运的时候掉在路上） ----------
let sackG = null, caseG = null, sackB = null, caseB = null;
export const sackGeo = () => sackG || (sackG = sack().build()), caseGeo = () => caseG || (caseG = chest().build());
function sack() {
  if (sackB) return sackB; const g = new GeoBuilder(), prof = [[0.001, 0], [0.19, 0.005], [0.245, 0.05], [0.268, 0.16], [0.252, 0.29], [0.19, 0.39], [0.105, 0.445], [0.078, 0.475], [0.10, 0.52], [0.148, 0.565], [0.12, 0.575], [0.001, 0.54]].map(p => new T.Vector2(p[0], p[1])), lathe = new T.LatheGeometry(prof, 18), P = lathe.attributes.position;
  // 布面鼓鼓囊囊的
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = atan2(z, x), k = 1 + 0.045 * sin(a * 3 + y * 9) + 0.03 * sin(a * 7 - y * 21) * (y < 0.42 ? 1 : 1.8); P.setXYZ(i, x * k, y + 0.008 * sin(a * 5), z * k); } lathe.computeVertexNormals();
  g.geo(lathe, 0, 0, 0, 1, 1, 0.84, 0xd6c49a); g.geo(new T.TorusGeometry(0.083, 0.016, 7, 16), 0, 0.474, 0, 1, 1, 1, 0x1f3f5c, 0, 0, PI / 2); g.box(0.04, 0.43, 0.085, 0.02, 0.1, 0.012, 0x1f3f5c, 0, 0, 0.5, 0.3);
  // 正反面印着落日徽标
  for (const e of [0, PI]) { const q = (x, y, w, h, r = 0) => g.box(sin(e) * 0.222 + cos(e) * x, y, cos(e) * 0.222 - sin(e) * x, w, h, 0.012, 0x1f3f5c, 0, e, -0.02, r); q(0, 0.165, 0.2, 0.016); q(0, 0.135, 0.14, 0.014); for (let i = 0; i < 6; i++) { const a = (i + 0.5) * PI / 6; q(cos(a) * 0.05, 0.18 + sin(a) * 0.05, 0.05, 0.03, a); } for (let i = 0; i < 5; i++) { const a = (i + 0.5) * PI / 5; q(cos(a) * 0.115, 0.18 + sin(a) * 0.1, 0.035, 0.012, a); } }
  return (sackB = g);
}
function chest() {
  if (caseB) return caseB; const g = new GeoBuilder(), c = 0x4d5b52, e = 0xd9a441;
  g.box(0, 0.16, 0, 0.56, 0.28, 0.34, c); g.box(0, 0.315, 0, 0.57, 0.05, 0.35, 0x3d4942); g.box(0, 0.012, 0, 0.5, 0.024, 0.28, 0x20262a);
  for (const a of [-1, 1]) { for (const b of [-1, 1]) for (const y of [0.05, 0.30]) g.box(a * 0.262, y, b * 0.152, 0.06, 0.07, 0.06, e); g.box(a * 0.295, 0.2, 0, 0.02, 0.03, 0.15, 0x20262a); g.box(a * 0.15, 0.25, 0.178, 0.05, 0.09, 0.018, e); }
  g.box(0, 0.19, 0.172, 0.16, 0.1, 0.006, e); g.box(0, 0.19, 0.176, 0.12, 0.066, 0.004, 0x6b4f16);
  return (caseB = g);
}

// ---------- 铁丝网 ----------
let meshM = null;
export function linkMat() {
  if (meshM) return meshM; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.lineWidth = 5; g.lineCap = 'round';
  for (const [o, s] of [[2, '#5d666b'], [0, '#b9c1c5']]) { g.strokeStyle = s; for (let i = -1; i < 3; i++) for (const d of [1, -1]) { g.beginPath(); g.moveTo(i * 64 + o, (d > 0 ? 0 : 128) + o); g.lineTo(i * 64 + 128 + o, (d > 0 ? 128 : 0) + o); g.stroke(); } }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.encoding = T.sRGBEncoding; return (meshM = new T.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.03, side: T.DoubleSide, depthWrite: false, roughness: 0.55, metalness: 0.35 }));
}

export function buildEscort(scene) {
  const g = new GeoBuilder(), cyl = new T.CylinderGeometry(1, 1, 1, 10), cyl2 = new T.CylinderGeometry(1, 1, 1, 30), B = (...a) => g.box(...a), W = (x0, x1, y0, y1, z0, z1, c, e) => g.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, e);
  const tube = (x0, y0, z0, x1, y1, z1, r, c, e) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = hypot(dx, dy, dz); g.geo(cyl, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, r, l, r, c, e || 0, atan2(dx, dz), acos(Math.max(-1, Math.min(1, dy / l)))); };
  const GALV = 0x9aa3a8, IRON = 0x2b3036, AMB = 0xf2b52c, INK = 0x17191c, CONC = 0xa9a59c, NAVY = 0x21384d;
  const stripe = (x0, x1, y0, y1, z, n, side = 0) => { for (let i = 0; i < n; i++) { const w = x1 - x0 > y1 - y0; if (w) W(x0 + (x1 - x0) * i / n, x0 + (x1 - x0) * (i + 1) / n, y0, y1, z - 0.02, z + 0.02, i % 2 ? INK : AMB); else W(x0, x1, y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n, z - 0.02, z + 0.02, i % 2 ? INK : AMB); } };
  // ---- 围栏：立柱、上下横管、往外斜的带刺铁丝 ----
  const P = [], N = [], UV = [], I = [], H = 2.25;
  for (const [[ax, az], [bx, bz]] of RUNS()) {
    const dx = bx - ax, dz = bz - az, l = hypot(dx, dz), ux = dx / l, uz = dz / l, n = Math.max(1, Math.round(l / 3)), mx = (ax + bx) / 2, mz = (az + bz) / 2;
    // 往院子外面的方向
    let ox = -uz, oz = ux; if (ox * (mx - 875) + oz * (mz - 104) < 0) { ox = -ox; oz = -oz; }
    for (let i = 0; i <= n; i++) { const x = ax + dx * i / n, z = az + dz * i / n; tube(x, 0, z, x, H + 0.12, z, 0.035, GALV); tube(x, H + 0.1, z, x + ox * 0.3, H + 0.46, z + oz * 0.3, 0.018, GALV); B(x, 0.06, z, 0.26, 0.12, 0.26, CONC); }
    tube(ax, H + 0.03, az, bx, H + 0.03, bz, 0.024, GALV); tube(ax, 0.16, az, bx, 0.16, bz, 0.018, GALV); tube(ax, 1.15, az, bx, 1.15, bz, 0.014, GALV);
    for (let k = 1; k <= 3; k++) { const o = k * 0.1, y = H + 0.1 + k * 0.12; tube(ax + ox * o, y, az + oz * o, bx + ox * o, y, bz + oz * o, 0.006, 0x6c757a); for (let q = 0.2; q < l; q += 0.42) { const x = ax + ux * q + ox * o, z = az + uz * q + oz * o; B(x, y, z, 0.012, 0.07, 0.012, 0x6c757a, 0, q, 0.8); B(x, y, z, 0.07, 0.012, 0.012, 0x6c757a, 0, q + 0.6, 0, 0.5); } }
    const k = P.length / 3; P.push(ax, 0.14, az, bx, 0.14, bz, bx, H, bz, ax, H, az); for (let i = 0; i < 4; i++) N.push(ox, 0, oz); UV.push(0, 0, l / 0.2, 0, l / 0.2, H / 0.2, 0, H / 0.2); I.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(P, 3)); fg.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); fg.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); fg.setIndex(I); const fence = new T.Mesh(fg, linkMat()); fence.renderOrder = 3; fence.receiveShadow = true; scene.add(fence);
  // ---- 大门：推开的铁栅门（靠在西边围栏里侧）、地上的轨道、减速带、护柱 ----
  { const x0 = 851.6, x1 = 861.0, z = 112.85; W(x0, x1, 0.12, 0.24, z - 0.05, z + 0.05, NAVY); W(x0, x1, 2.0, 2.12, z - 0.05, z + 0.05, NAVY); for (const x of [x0 + 0.05, (x0 + x1) / 2, x1 - 0.05]) W(x - 0.05, x + 0.05, 0.12, 2.12, z - 0.05, z + 0.05, NAVY); for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.19) tube(x, 0.2, z, x, 2.32, z, 0.013, NAVY); for (let i = 0; i < 4; i++) g.geo(cyl, x0 + 0.8 + i * 2.6, 0.07, z, 0.07, 0.06, 0.07, IRON, 0, 0, PI / 2); W(x0, Y.gx[1], 0, 0.016, z - 0.05, z + 0.05, 0x5a6167); }
  for (let i = 0; i < 12; i++) W(Y.gx[0] + 0.4 + i * 0.73, Y.gx[0] + 0.4 + (i + 1) * 0.73, 0, 0.045, 111.55, 111.95, i % 2 ? INK : AMB);
  for (const x of [860.7, 871.3]) for (const z of [114.5, 115.6]) { g.geo(cyl, x, 0.65, z, 0.1, 1.0, 0.1, AMB); for (const y of [0.45, 0.8]) g.geo(cyl, x, y, z, 0.103, 0.14, 0.103, INK); g.geo(cyl, x, 1.16, z, 0.07, 0.04, 0.07, AMB); }
  // 升降杆：抬起来的
  W(870.93, 871.32, 0, 1.05, 110.54, 110.92, AMB); W(870.9, 871.35, 1.05, 1.12, 110.5, 110.96, IRON); g.geo(cyl, 871.1, 0.93, 111.0, 0.1, 0.12, 0.1, IRON, 0, 0, PI / 2);
  for (let i = 0; i < 9; i++) { const a = 1.36, s0 = 0.1 + i * 0.58, s1 = s0 + 0.58, X = s => 871.1 - cos(a) * s, YY = s => 0.93 + sin(a) * s; tube(X(s0), YY(s0), 111.06, X(s1), YY(s1), 111.06, 0.05, i % 2 ? 0xd33a22 : 0xf3efe4); } g.geo(cyl, 871.1, 1.2, 110.73, 0.07, 0.12, 0.07, 0xff5a2a, 1.4);
  // ---- 岗亭 ----
  { const x0 = 871.75, x1 = 874.05, z0 = 109.95, z1 = 112.45, xm = (x0 + x1) / 2, zm = (z0 + z1) / 2; W(x0 - 0.1, x1 + 0.1, 0, 0.14, z0 - 0.1, z1 + 0.1, CONC); W(x0, x1, 0.14, 1.06, z0, z1, NAVY); W(x0 - 0.02, x1 + 0.02, 1.02, 1.1, z0 - 0.02, z1 + 0.02, 0xe7ddc4);
    W(x0 + 0.06, x1 - 0.06, 1.1, 2.3, z0 + 0.06, z1 - 0.06, 0x22323a, 0.22); for (const x of [x0 + 0.05, x1 - 0.05, xm]) for (const z of [z0 + 0.05, z1 - 0.05]) W(x - 0.05, x + 0.05, 1.1, 2.32, z - 0.05, z + 0.05, 0xe7ddc4); for (const x of [x0 + 0.05, x1 - 0.05]) W(x - 0.05, x + 0.05, 1.1, 2.32, zm - 0.05, zm + 0.05, 0xe7ddc4);
    W(x0 - 0.28, x1 + 0.28, 2.32, 2.5, z0 - 0.28, z1 + 0.28, NAVY); W(x0 - 0.2, x1 + 0.2, 2.5, 2.56, z0 - 0.2, z1 + 0.2, 0x303a42); W(x0 - 0.3, x1 + 0.3, 2.38, 2.44, z0 - 0.3, z1 + 0.3, 0xf2b84a); W(x0 - 0.012, x0 + 0.02, 0.2, 2.2, zm + 0.1, zm + 0.98, 0x2f4a61); W(x0 - 0.016, x0 + 0.02, 1.25, 2.05, zm + 0.22, zm + 0.86, 0x22323a, 0.22); B(x0 - 0.03, 1.05, zm + 0.2, 0.04, 0.03, 0.14, 0xb9c0c4);
    W(xm - 0.42, xm + 0.42, 2.56, 2.86, zm - 0.3, zm + 0.3, 0xd9dedf); W(x0 - 0.36, x0 - 0.02, 1.0, 1.05, zm - 0.9, zm - 0.1, 0xb9c0c4); W(x0 - 0.2, x0, 2.24, 2.31, zm - 0.5, zm + 0.5, 0xfff0cc, 1.4); }
  // ---- 装卸台：水泥台子、黄边、橡胶缓冲、台阶、栏杆、雨棚 ----
  const D = DECK; W(D.x0, D.x1, 0, D.y, 96.3, D.z1, CONC); W(D.x0, D.x1, D.y - 0.12, D.y + 0.006, D.z1 - 0.14, D.z1 + 0.012, AMB); for (const x of [856.2, 857.9, 859.2, 860.8]) W(x - 0.16, x + 0.16, 0.42, 0.9, D.z1, D.z1 + 0.11, INK);
  for (let i = 0; i < 3; i++) W(D.x0 - 0.34 * (3 - i), D.x0 - 0.34 * (2 - i), 0, D.y * (i + 1) / 4, 97.0, 98.5, CONC);
  for (const [x0, z0, x1, z1] of [[D.x0 + 0.06, 98.6, D.x0 + 0.06, D.z1 - 0.1], [D.x1 - 0.06, 96.7, D.x1 - 0.06, D.z1 - 0.1]]) { for (const y of [0.5, 1.0]) tube(x0, D.y + y, z0, x1, D.y + y, z1, 0.022, AMB); for (const z of [z0, z1]) tube(x0, D.y, z, x0, D.y + 1.02, z, 0.022, AMB); }
  W(855.1, 861.9, 4.06, 4.2, 96.4, 99.9, NAVY); W(855.0, 862.0, 4.02, 4.28, 99.84, 99.94, 0xf2b84a); for (const x of [855.5, 861.5]) { tube(x, 0, 99.1, x, 4.08, 99.1, 0.06, IRON); tube(x, 3.5, 99.1, x, 4.06, 98.2, 0.03, IRON); } for (const x of [857, 860]) W(x - 0.5, x + 0.5, 3.98, 4.06, 97.9, 98.1, 0xfff0cc, 1.6);
  // 防盗门：门框、两扇钢门、密码盘、门上的小窗和灯、摄像头
  W(859.55, 861.35, D.y, D.y + 2.5, 96.46, 96.56, IRON); for (const x of [859.66, 860.48]) { W(x, x + 0.76, D.y + 0.04, D.y + 2.38, 96.5, 96.6, 0x5d6b74); W(x + 0.2, x + 0.56, D.y + 1.5, D.y + 1.95, 96.58, 96.615, 0x1c262c, 0.3); for (const y of [0.45, 1.2]) W(x + 0.06, x + 0.7, D.y + y, D.y + y + 0.05, 96.59, 96.625, 0x78868f); } for (const x of [860.36, 860.54]) tube(x, D.y + 0.95, 96.66, x, D.y + 1.3, 96.66, 0.016, 0xb9c0c4);
  W(861.42, 861.56, D.y + 1.15, D.y + 1.45, 96.5, 96.58, INK); W(861.445, 861.535, D.y + 1.3, D.y + 1.42, 96.57, 96.59, 0x7dffb0, 0.9); W(860.1, 860.8, D.y + 2.62, D.y + 2.74, 96.5, 96.72, 0xfff0cc, 1.4);
  const cam = (x, y, z, ry) => { B(x, y + 0.05, z, 0.05, 0.1, 0.24, IRON); B(x + sin(ry) * 0.16, y, z + cos(ry) * 0.16 + 0.1, 0.11, 0.1, 0.3, 0xe6e9ea, 0, ry, 0.25); B(x + sin(ry) * 0.31, y - 0.035, z + cos(ry) * 0.31 + 0.1, 0.08, 0.07, 0.02, INK, 0, ry, 0.25); }; cam(855.6, 4.7, 96.6, 0.5); cam(869.2, 5.4, 96.6, -0.4); cam(888, 4.6, 96.6, 0.3);
  // 两辆笼车，里面码着钱袋；台子上还摞着几箱
  const bag = sack(), box = chest(), put = (q, x, y, z, ry, s = 1) => g.merge(q, new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(s, s, s)));
  for (const [x, z, n] of [[857.0, 97.75, 4], [858.6, 97.65, 3]]) { W(x - 0.46, x + 0.46, D.y + 0.16, D.y + 0.2, z - 0.32, z + 0.32, 0x2f4a61); for (const a of [-0.4, 0.4]) for (const b of [-0.27, 0.27]) g.geo(cyl, x + a, D.y + 0.08, z + b, 0.075, 0.05, 0.075, INK, 0, 0, 0, PI / 2); for (const a of [-0.45, 0.45]) { for (const b of [-0.31, 0.31]) tube(x + a, D.y + 0.2, z + b, x + a, D.y + 1.15, z + b, 0.014, GALV); for (const y of [0.5, 0.82, 1.15]) tube(x + a, D.y + y, z - 0.31, x + a, D.y + y, z + 0.31, 0.01, GALV); } for (const y of [0.5, 0.82, 1.15]) tube(x - 0.45, D.y + y, z - 0.31, x + 0.45, D.y + y, z - 0.31, 0.01, GALV);
    for (let i = 0; i < n; i++) put(bag, x - 0.21 + (i % 2) * 0.43, D.y + 0.2 + (i > 1 ? 0.4 : 0), z + 0.02, i * 1.9 + x, 0.84); }
  put(box, 856.0, D.y, 96.95, 0.06); put(box, 856.02, D.y + 0.34, 96.96, -0.05); put(box, 861.05, D.y, 98.3, 1.5);
  // ---- 1 号库的卷帘门框、金库门（老银行拆下来的，立在墙边当招牌） ----
  for (const x of [862.55, 868.45]) stripe(x - 0.0, x + 0.32, 0, 5.12, 96.56, 12); stripe(862.55, 868.77, 5.0, 5.3, 96.58, 14); for (const x of [862.1, 869.2]) { g.geo(cyl, x, 0.5, 97.3, 0.13, 1.0, 0.13, AMB); g.geo(cyl, x, 0.55, 97.3, 0.133, 0.2, 0.133, INK); }
  { const x = 870.85, y = 1.72, z = 96.78; W(x - 1.42, x + 1.42, 0, 3.3, 96.46, 96.74, 0x8d9297); W(x - 1.5, x + 1.5, 0, 0.16, 96.4, 97.15, CONC); g.geo(cyl2, x, y, z, 1.28, 0.16, 1.28, 0x5f686e, 0, 0, PI / 2); g.geo(cyl2, x, y, z + 0.1, 1.12, 0.14, 1.12, 0xb7bdc0, 0, 0, PI / 2); g.geo(cyl2, x, y, z + 0.18, 0.72, 0.1, 0.72, 0x8b9499, 0, 0, PI / 2);
    for (let i = 0; i < 16; i++) { const a = i * PI / 8; g.geo(cyl, x + cos(a) * 1.2, y + sin(a) * 1.2, z + 0.1, 0.045, 0.12, 0.045, 0xd2d6d8, 0, 0, PI / 2); } for (let i = 0; i < 8; i++) { const a = i * PI / 4 + 0.2; tube(x + cos(a) * 0.5, y + sin(a) * 0.5, z + 0.24, x + cos(a) * 1.02, y + sin(a) * 1.02, z + 0.2, 0.04, 0xd2d6d8); }
    g.geo(new T.TorusGeometry(0.34, 0.032, 8, 26), x, y, z + 0.42, 1, 1, 1, 0xd9a441); g.geo(cyl, x, y, z + 0.32, 0.09, 0.26, 0.09, 0xd9a441, 0, 0, PI / 2); for (let i = 0; i < 5; i++) { const a = i * PI * 2 / 5; tube(x, y, z + 0.42, x + cos(a) * 0.46, y + sin(a) * 0.46, z + 0.42, 0.02, 0xd9a441); g.geo(new T.SphereGeometry(0.04, 8, 6), x + cos(a) * 0.46, y + sin(a) * 0.46, z + 0.42, 1, 1, 1, 0xd9a441); } for (const q of [-0.6, 0.6]) { W(x - 1.5, x - 1.2, y + q - 0.16, y + q + 0.16, z - 0.1, z + 0.18, 0x5f686e); tube(x - 1.42, y + q - 0.2, z + 0.06, x - 1.42, y + q + 0.2, z + 0.06, 0.07, 0xb7bdc0); } }
  // ---- 车位线、车挡、地上的字线 ----
  for (let i = 0; i < 6; i++) W(879 + i * 4 - 0.06, 879 + i * 4 + 0.06, 0, 0.012, 97.6, 104.0, 0xe9e5d6); for (let i = 0; i < 5; i++) { W(880.0 + i * 4, 882.0 + i * 4, 0, 0.13, 97.7, 97.95, CONC); for (const k of [0.25, 1.35]) W(880.0 + i * 4 + k, 880.4 + i * 4 + k, 0.02, 0.135, 97.69, 97.96, AMB); }
  for (const x of [863.1, 868.9]) W(x - 0.06, x + 0.06, 0, 0.012, 97.4, 111.2, 0xe9e5d6);
  // ---- 灯杆 ----
  for (const [x, z, e] of [[850.1, 112.2, 1], [900.1, 112.2, -1]]) { B(x, 0.12, z, 0.5, 0.24, 0.5, CONC); tube(x, 0.2, z, x, 7.3, z, 0.085, IRON); tube(x, 7.15, z, x + e * 1.3, 7.3, z - 1.0, 0.04, IRON); for (const k of [0.45, 1.25]) { B(x + e * k, 7.3, z - k * 0.77, 0.5, 0.14, 0.34, IRON, 0, -e * 0.9, 0.5 * e, 0); B(x + e * k + e * 0.04, 7.22, z - k * 0.77 - 0.03, 0.42, 0.04, 0.26, 0xfff0cc, 1.7, -e * 0.9, 0.5 * e, 0); } cam(x, 5.2, z - 0.1, e * 0.8 + PI); }
  // ---- 杂物：托盘和塑料箱、旧轮胎、油桶、发电机 ----
  for (const [x, z, n] of [[850.2, 104.0, 3], [850.2, 105.8, 2]]) { for (let i = 0; i < 2; i++) { for (let k = 0; k < 6; k++) W(x - 0.55, x + 0.55, 0.11 + i * 0.14, 0.135 + i * 0.14, z - 0.6 + k * 0.21, z - 0.48 + k * 0.21, 0xa98a5c); for (const q of [-0.45, 0, 0.45]) W(x + q - 0.05, x + q + 0.05, i * 0.14, 0.11 + i * 0.14, z - 0.6, z + 0.6, 0x8a6c42); } for (let i = 0; i < n; i++) { W(x - 0.5, x + 0.5, 0.29 + i * 0.34, 0.6 + i * 0.34, z - 0.56, z + 0.56, i % 2 ? 0x2c6f8f : 0x21587a); W(x - 0.52, x + 0.52, 0.57 + i * 0.34, 0.61 + i * 0.34, z - 0.58, z + 0.58, 0x18405a); } }
  const tyre = new T.TorusGeometry(0.245, 0.105, 7, 16).rotateX(PI / 2); for (const [x, z, n] of [[878.3, 111.2, 4], [879.2, 111.6, 3], [880.0, 110.9, 2]]) for (let i = 0; i < n; i++) g.geo(tyre, x + (i % 2) * 0.03, 0.11 + i * 0.2, z, 1, 1, 1, 0x1d1e20);
  for (const [x, z, c] of [[898.3, 111.0, 0x2c6f8f], [898.95, 111.1, 0xc4622a], [898.6, 111.75, 0x2c6f8f]]) { g.geo(cyl2, x, 0.44, z, 0.29, 0.86, 0.29, c); for (const y of [0.02, 0.3, 0.58, 0.87]) g.geo(cyl2, x, y, z, 0.3, 0.03, 0.3, y > 0.8 || y < 0.1 ? 0x9aa3a8 : c); }
  const m = new T.Mesh(g.build(), vcMat('static')); m.castShadow = m.receiveShadow = true; scene.add(m);
}
