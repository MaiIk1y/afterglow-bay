// 霞光名车馆：海滨大道上、游艇会正对面的玻璃大展厅。这里只有数据和建城市时的那一步（world.js 调用），
// 不能引用会引用 world.js 的模块。屋里的模型和光是 tools/blender/rooms/dealer.py 烘好的，js/dealer.js 来画。
import { curbSpot } from './homesite.js';
import { toWorld } from './indoor.js';

// 局部坐标和别的房间一样：X 沿正面玻璃（往南，0 在北头）、Y 往屋里（往东）、Z 离地高。正面朝西，黄昏的太阳正好照进来
export const HALL = {
  hall: true, key: 'dealer', i: 999, name: '霞光名车馆', s: { n: '霞光名车馆  AFTERGLOW MOTORS', panel: 0x17181b, text: 0xe9d3a2 },
  ox: 27, oz: 211.5, ax: 0, az: 1, nx: 1, nz: 0, sw: 30, D: 20, H: 6, base: 0.13,      // base 加上 indoor.js 的 FLOOR 正好是人行道的高度
  GY: 12.6, d0: 13.5, d1: 16.5, w0: 0, w1: 30, hr: 0, open: 1, sol: [], hub: [15, 8.6], rad: 2.95, x: 27, z: 226.5,
};
// 摆在地上的六台：车型、中心、朝左还是朝右斜 25 度、颜色。位置要和 dealer.py 里的 CARS 一致（车底下的影子是烘好的）
export const FLOORCARS = [['yunhe', 4.0, 4.3, 1, 0x101113], ['hupo', 9.0, 4.2, 1, 0x9b1c22], ['jiying', 21.0, 4.2, -1, 0xf2c014], ['yanyang', 26.0, 4.3, -1, 0x4a5340], ['liuxing', 4.0, 10.7, 1, 0xa4a9ae], ['haiyan', 26.0, 10.7, -1, 0x1d5fd0]];
export const YAW = 25 * Math.PI / 180;

export function siteDealer(L, col, palm) {
  const o = HALL, bk = L.blocks.find(b => b.bx0 < o.x && b.bx1 > o.x && b.bz0 < o.z && b.bz1 > o.z);
  // 原来这块地上的两栋楼拆掉
  const gone = new Set(), inLot = b => b.x > bk.bx0 && b.x < bk.bx1 && b.z > bk.bz0 && b.z < bk.bz1;
  for (const k in L.bld) L.bld[k] = L.bld[k].filter(b => { if (!inLot(b)) return true; if (b.box) gone.add(b.box); return false; });
  L.props = L.props.filter(b => !inLot(b));
  L.boxes = L.boxes.filter(b => !gone.has(b));
  // 大厅底下不要人行道的砖（会和地板叠在一起闪）：把那块板切成四条
  const x0 = o.ox, x1 = o.ox + o.D, z0 = o.oz, z1 = o.oz + o.sw;
  L.slabs = L.slabs.flatMap(s => {
    const a = s.x - s.w / 2, b = s.x + s.w / 2, c = s.z - s.d / 2, d = s.z + s.d / 2;
    if (!(a < x0 && b > x1 && c < z0 && d > z1)) return [s];
    return [[a, c, b, z0], [a, z1, b, d], [a, z0, x0, z1], [x1, z0, b, z1]].map(([p, q, r, t]) => Object.assign({}, s, { x: (p + r) / 2, z: (q + t) / 2, w: r - p, d: t - q }));
  });
  const P = (a, b, y0, y1, c0, c1, c, e) => L.porch.push({ x: (a + b) / 2, y: y0, z: (c0 + c1) / 2, w: b - a, h: y1 - y0, d: c1 - c0, c, e });
  const T0 = 6.17, WHITE = 0xe9e7e1, DARK = 0x2b2c2f, BRASS = 0xb99a63;
  // 屋顶：白色的大平板，四周挑出去；下沿一圈灯
  P(24.4, 47.4, T0, T0 + 0.86, 209.5, 243.5, WHITE); P(24.9, 46.9, T0 + 0.86, T0 + 1.02, 210, 243, 0x8d8c88);
  P(24.32, 24.4, T0 + 0.02, T0 + 0.07, 209.6, 243.4, 0xffe6bd, 1); P(24.4, 40, T0 + 0.02, T0 + 0.07, 209.42, 209.5, 0xffe6bd, 1); P(24.4, 40, T0 + 0.02, T0 + 0.07, 243.5, 243.58, 0xffe6bd, 1);
  for (const z of [210.1, 242.9]) { P(24.75, 24.93, 0.15, T0, z - 0.09, z + 0.09, DARK); col(24.7, z - 0.14, 24.98, z + 0.14, T0); }
  // 两边后半截的实墙、后面的整备车间（卷帘门朝东）
  for (const z of [211.24, 241.52]) P(39.62, 47, 0.15, T0, z, z + 0.24, WHITE);
  P(47.02, 57.2, 0.15, 8.6, 211.3, 241.7, 0x3a3b3f); P(46.98, 57.3, 8.6, 8.85, 211.2, 241.8, 0x55565a); col(47.02, 211.3, 57.2, 241.7, 8.85);
  for (let i = 0; i < 19; i++) P(47.3 + i * 0.53, 47.38 + i * 0.53, 0.3, 8.5, 211.2, 211.3, 0x4a4b50), P(47.3 + i * 0.53, 47.38 + i * 0.53, 0.3, 8.5, 241.7, 241.8, 0x4a4b50);
  for (const z of [218.5, 226.5, 234.5]) { P(57.2, 57.28, 0.15, 4.3, z - 2.4, z + 2.4, 0x9a9da0); for (let k = 0; k < 13; k++) P(57.28, 57.31, 0.3 + k * 0.31, 0.32 + k * 0.31, z - 2.35, z + 2.35, 0x6f7276); P(57.2, 57.4, 4.3, 4.45, z - 2.5, z + 2.5, DARK); }
  L.signs.push({ text: '霞光名车馆', sub: '整备车间 · 非请勿入', x: 57.22, y: 6.4, z: 226.5, w: 7, h: 1.4, ry: Math.PI / 2, bg: '#26272a', fg: '#e9d3a2' });
  // 门前的广场：深色石头走道、两条水平的花池、棕榈、路口的立牌
  P(15.2, 26.9, 0.15, 0.166, 223.9, 229.1, 0x77746e); for (let k = 0; k < 7; k++) P(15.4 + k * 1.66, 16.9 + k * 1.66, 0.166, 0.172, 224.1, 228.9, k & 1 ? 0x928e87 : 0x9b978f);
  for (const [a, b] of [[209.2, 221.6], [231.4, 238.4]]) { P(18.6, 20, 0.15, 0.62, a, b, 0xd9d5cb); P(18.72, 19.88, 0.62, 0.66, a + 0.12, b - 0.12, 0x3b2f24); P(18.8, 19.8, 0.62, 0.98, a + 0.2, b - 0.2, 0x3c6032); col(18.6, a, 20, b, 0.66); for (let z = a + 2; z < b - 1; z += 4.1) palm(19.3, z, 0.95); }
  P(16.1, 16.6, 0.15, 7.2, 240.6, 243, INK_); P(16.02, 16.68, 0.15, 0.5, 240.4, 243.2, 0x8d8c88); P(16.08, 16.62, 7.2, 7.26, 240.58, 243.02, BRASS); col(16.02, 240.4, 16.68, 243.2, 7.2);
  for (const s of [-1, 1]) { L.signs.push({ text: '霞光', sub: 'AFTERGLOW MOTORS', x: 16.35 + s * 0.27, y: 5.7, z: 241.8, w: 2.1, h: 1.7, ry: s * Math.PI / 2, bg: '#17181b', fg: '#e9d3a2' }); L.signs.push({ text: '新车 · 名车', sub: '看车  试色  当场提车', x: 16.35 + s * 0.27, y: 2.7, z: 241.8, w: 2.1, h: 1.0, ry: s * Math.PI / 2, bg: '#17181b', fg: '#ffffff' }); }
  // 碰撞：整个大厅一个盒子，人能从大门走进去（indoor.js 里按房间算），车开不进去
  col(x0, z0, x1, z1, T0 + 0.9); o.b = L.boxes[L.boxes.length - 1];
  // 提车的地方：门口路边
  const s = curbSpot(L.net, 13, 233.5);
  L.parking = L.parking.filter(k => Math.hypot(k.x - s.x, k.z - s.z) > 11);
  L.places.dealer = { x: 23.5, z: o.z, h: Math.PI / 2, spawn: s, door: toWorld(o, 15, -2) };
  // 夜里大厅的光照到门前的地上
  L.glows = [{ x: 22, z: o.z, rx: 13, rz: 23, c: '255,236,208', k: 0.62 }, { x: 34, z: 207.4, rx: 11, rz: 6.5, c: '255,236,208', k: 0.42 }, { x: 34, z: 245.6, rx: 11, rz: 6.5, c: '255,236,208', k: 0.42 }];
}
const INK_ = 0x17181b;
