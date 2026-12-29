// 街边的店：34 种店面设计（店名都是编的）、招牌贴图、近处的立体店面（门框、橱窗、招牌板、遮阳篷、公寓大门）。
// 远处的店面由墙面着色器画出来（js/facade.js 的 normal），近处再摆上立体的件：两边用同一张表、同一个整数哈希、同一套尺寸，走近时不会变样。
import { U, shopMat, signMat, awningMat, lin } from './materials.js';
import { BOX0 } from './geo.js';
const T = window.THREE;

// 内景编号（和 tools/blender/rooms 的顺序一致）
const I = { store: 0, boutique: 1, cafe: 2, noodle: 3, books: 4, salon: 5, laundry: 6, pharmacy: 7, gadgets: 8, bakery: 9, florist: 10, agency: 11, gunshop: 26, bar: 27 };
// 招牌：0 木板漆字（上面三盏小射灯），1 灯箱，2 立体发光字，3 霓虹；遮阳篷：0 没有，1 单色，2 条纹；门：0 靠左，1 居中，2 靠右
// 框：0 铝本色，1 深色金属，2 木头（用店面颜色）；r 是橱窗下面矮墙的高度
const S = (n, k, face, panel, text, sign, awn, a1, a2, door, frame, r, font = 0) => ({ n, k: I[k], face, panel, text, sign, awn, a1, a2, door, frame, r, font });
export const SHOPS = [
  S('海风咖啡  COFFEE', 'cafe', 0x24402f, 0x1f382a, 0xf0e6cc, 0, 2, 0x24503a, 0xe8e0cc, 1, 2, 0.6, 1),
  S('街角便利店  24H', 'store', 0x9aa0a4, 0xf0f2ee, 0x1f7a3a, 1, 0, 0, 0, 2, 0, 0.15),
  S('老码头面馆', 'noodle', 0x3a2418, 0x2c1a10, 0xe0b050, 0, 1, 0x6e1f1c, 0, 0, 2, 0.5, 2),
  S('旧灯塔书店  BOOKS', 'books', 0x1f2f4a, 0x1a2942, 0xece2c8, 0, 0, 0, 0, 1, 2, 0.6, 1),
  S('日落服饰', 'boutique', 0x18181a, 0x141416, 0xf6f4ee, 2, 0, 0, 0, 1, 1, 0),
  S('泡泡洗衣房  LAUNDRY', 'laundry', 0xa8b0b4, 0xe6f2f8, 0x1f5f9a, 1, 0, 0, 0, 2, 0, 0.3),
  S('向阳药房', 'pharmacy', 0xc8cccc, 0xf2f6f2, 0x1f8a52, 1, 0, 0, 0, 1, 0, 0.15),
  S('电波电器', 'gadgets', 0x2a2d32, 0x1c1f24, 0x7ad8f0, 2, 0, 0, 0, 0, 1, 0.15),
  S('麦浪面包房  BAKERY', 'bakery', 0x2f6a6a, 0x2a6060, 0xf4ead2, 0, 2, 0x8a5a34, 0xf0e4cc, 2, 2, 0.55, 1),
  S('四季鲜花  FLOWERS', 'florist', 0x7a8f76, 0x6d8469, 0xf8f6ee, 0, 1, 0x3f6a48, 0, 1, 2, 0.3, 3),
  S('街口理发店  BARBER', 'salon', 0x6a1f22, 0x5c1a1e, 0xf2e6cc, 0, 0, 0, 0, 0, 2, 0.5, 1),
  S('湾景房产', 'agency', 0xb0b4b6, 0xf0f2f4, 0x1f4f8a, 1, 0, 0, 0, 2, 0, 0.3),
  S('远行旅行社  TRAVEL', 'agency', 0xb8b4ac, 0xd8702a, 0xfaf6ee, 2, 1, 0x2f5f8a, 0, 1, 0, 0.3),
  S('红灯笼餐厅', 'noodle', 0x7a1f1a, 0x8a221c, 0xf0c860, 2, 0, 0, 0, 1, 2, 0.5, 2),
  S('潮汐海鲜  SEAFOOD', 'noodle', 0x1f3a56, 0x1a324c, 0xf4f2ea, 0, 2, 0x23456a, 0xf0eee6, 0, 2, 0.5, 1),
  S('南岸男装', 'boutique', 0x3a332c, 0x2e2822, 0xe8dfcf, 2, 0, 0, 0, 2, 1, 0),
  S('第三街杂货  MARKET', 'store', 0x2f5a34, 0x2a5030, 0xf2d870, 0, 2, 0x2f6a3a, 0xf0eee4, 2, 2, 0.5),
  S('慢半拍咖啡  CAFE', 'cafe', 0x1a1a1c, 0x151517, 0xffb060, 3, 1, 0x1e1e20, 0, 0, 1, 0.3, 3),
  S('浪花书屋', 'books', 0x5a3a24, 0x4e3220, 0xf0e4c8, 0, 1, 0x5c2028, 0, 2, 2, 0.6, 2),
  S('阿海水果  FRUIT', 'store', 0xa8aca8, 0xe8c23a, 0x23512c, 0, 2, 0xb8322a, 0xf4f0e6, 1, 0, 0.3),
  S('闪点手机维修', 'gadgets', 0xb4b8bc, 0xf4f4f4, 0xc42a2a, 1, 0, 0, 0, 1, 0, 0.15),
  S('自助洗衣  24H', 'laundry', 0x9aa4aa, 0x23689a, 0xf6f8fa, 2, 0, 0, 0, 0, 0, 0.3),
  S('清晨面包', 'bakery', 0x222224, 0xe8e2d4, 0x3a2416, 0, 1, 0xb07a24, 0, 1, 1, 0.4, 3),
  S('小满花店', 'florist', 0x20201f, 0x26402e, 0xf0e8d2, 0, 0, 0, 0, 2, 1, 0.3, 2),
  S('美甲沙龙  NAILS', 'salon', 0xe6e0da, 0xe0b8b4, 0x5a2a34, 2, 1, 0xb87a7c, 0, 1, 0, 0.3, 3),
  S('老街鞋铺  SHOES', 'boutique', 0x6a4a30, 0xb89468, 0x2e1c10, 0, 0, 0, 0, 0, 2, 0.55, 1),
  S('老唱片  RECORDS', 'books', 0x161618, 0x121214, 0xff5a9a, 3, 0, 0, 0, 2, 1, 0.5),
  S('五金行  HARDWARE', 'store', 0xa0a4a6, 0xa8261f, 0xf8f4ec, 2, 0, 0, 0, 0, 0, 0.4),
  S('湾畔餐馆  DINER', 'cafe', 0xb8bcc0, 0xf2f0ea, 0xb8261f, 1, 2, 0xb02a26, 0xf4f2ea, 1, 0, 0.5, 1),
  S('眼镜店  OPTICAL', 'pharmacy', 0x34383e, 0x22335a, 0xf4f6f8, 2, 0, 0, 0, 1, 1, 0.3),
  S('宠物乐园  PETS', 'store', 0xb0aca4, 0xe89a2f, 0x3a2412, 0, 0, 0, 0, 2, 0, 0.3, 3),
  S('夜莺酒馆  BAR', 'bar', 0x2a1f2a, 0x1a141c, 0x7affc8, 3, 0, 0, 0, 0, 2, 0.6, 3),
  // 枪店：不进 32 选 1 的轮换，由 shopAt 从自助洗衣店里挑几家换成它
  S('铁锚枪械  GUNS', 'gunshop', 0x2b2e2a, 0x1d201b, 0xf0c050, 2, 0, 0, 0, 1, 1, 0.5),
  S('老猎手户外  HUNTING', 'gunshop', 0x4a3420, 0x2e3d28, 0xf0e2bc, 0, 1, 0x33422c, 0, 0, 2, 0.55, 2),
];

// 灯光偏暖的店（按内景编号）
export const WARM_SHOP = [0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 0]; WARM_SHOP[I.gunshop] = WARM_SHOP[I.bar] = 1;
export const ROOM_KEY = {}; for (const k in I) ROOM_KEY[I[k]] = k;      // 内景编号 → 名字（js/models/rooms/名字.bin）

// 整数哈希：GLSL 里有一模一样的一份（facade.js 的 uh）
export function uh(a, b) {
  let h = (Math.imul(a, 0x9E3779B1) + Math.imul(b, 0x85EBCA77)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2C1B3C6D) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297A2D39) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
}
// 同一面墙上的店从哈希算出的起点开始、每次隔奇数个往后挑：一排店不会重样
export function shopAt(seed, fid, sid) {
  const h = uh(Math.round(seed * 65536), fid), d = (h + sid * (((h >>> 8) & 15) * 2 + 1)) & 31;
  return d === 21 && ((h >>> 20) & 7) < 3 ? 32 + ((h >>> 23) & 1) : d;
}
// 屋里左右翻不翻：靠边的门总在内景图的左边，居中的门随机（facade.js 里同样算一遍）
export function shopFlip(seed, fid, sid, d) { const o = SHOPS[d].door; return o === 2 || (o === 1 && ((uh(Math.round(seed * 65536), fid) >>> (sid + 12)) & 1) === 1); }
// 店面的尺寸（米，从人行道量起）：柱子宽、玻璃顶、招牌板、门宽；着色器里也是这几个数
export const DIM = { pil: 0.22, top: 3.0, s0: 3.08, s1: 3.78, door: 1.0, bar: 2.2 };
export const doorAt = (s, sw) => s.door === 0 ? DIM.pil + 0.05 : s.door === 1 ? sw / 2 - 0.5 : sw - DIM.pil - 1.05;

// ---------- 着色器读的店面表：每家一列，每行一种颜色 + 一个数 ----------
export function shopTable() {
  const n = SHOPS.length, D = new Uint8Array(n * 5 * 4);
  const put = (i, row, hex, a) => { const o = (row * n + i) * 4; D[o] = hex >> 16 & 255; D[o + 1] = hex >> 8 & 255; D[o + 2] = hex & 255; D[o + 3] = a; };
  SHOPS.forEach((s, i) => { put(i, 0, s.face, s.k); put(i, 1, s.panel, s.sign * 16 + s.frame); put(i, 2, s.text, s.awn * 16 + s.door); put(i, 3, s.a1, Math.round(s.r * 200)); put(i, 4, s.a2, 0); });
  const t = new T.DataTexture(D, n, 5, T.RGBAFormat);
  t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true;
  return t;
}
// ---------- 招牌的字：一张单色图，每家一行（1024×96，字居中） ----------
export const SIGN = { w: 1024, h: 96 };
export function signTexture() {
  const n = SHOPS.length, c = document.createElement('canvas');
  c.width = SIGN.w; c.height = SIGN.h * n;
  const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const F = ['"PingFang SC","Hiragino Sans GB","Noto Sans CJK SC","WenQuanYi Zen Hei",sans-serif', '"Songti SC","STSong","Noto Serif CJK SC",serif', '"Kaiti SC","STKaiti","Noto Serif CJK SC",serif', '"Yuanti SC","PingFang SC","Noto Sans CJK SC",sans-serif'];
  SHOPS.forEach((s, i) => {
    const [cn, en] = s.n.split('  ');
    const y = (i + 0.53) * SIGN.h;
    const set = (px, w = 700) => { x.font = `${w} ${px}px ${F[s.font]}`; };
    set(74); const a = x.measureText(cn).width * 1.08; let b = 0;
    if (en) { set(44, 600); b = x.measureText(en).width + 34; }
    let l = SIGN.w / 2 - (a + b) / 2;
    x.textAlign = 'left'; set(74);
    for (const ch of cn) { x.fillText(ch, l, y); l += x.measureText(ch).width * 1.08; }
    if (en) { set(44, 600); x.fillText(en, l + 26, y + 6); }
  });
  const src = x.getImageData(0, 0, c.width, c.height).data, D = new Uint8Array(c.width * c.height);
  for (let i = 0; i < D.length; i++) D[i] = src[i * 4];
  const t = new T.DataTexture(D, c.width, c.height, T.RedFormat);
  t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.anisotropy = 8; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// ---------- 内景图集（Blender 渲的，见 tools/blender/rooms） ----------
const grey = () => { const t = new T.DataTexture(new Uint8Array([90, 84, 76, 255]), 1, 1, T.RGBAFormat); t.needsUpdate = true; return t; };
const rooms = new Promise(res => {
  const t = new T.Texture(), im = new Image();
  t.flipY = false; t.premultiplyAlpha = true; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = 4;
  im.onload = () => { t.image = im; t.needsUpdate = true; res(t); };
  im.onerror = () => { console.warn('内景图集没载入'); res(grey()); };
  im.src = new URL('./models/rooms.webp', import.meta.url).href;
});
U.uRooms.value = await rooms;

// ---------- 近处的立体店面 ----------
// 沿墙坐标 a、离墙 o、离人行道高 v → 世界里和坐标轴平行的方块
const RY = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];
export function frontPt(b, fid, a, o) {
  const hw = b.w / 2, hd = b.d / 2;
  return fid === 0 ? [b.x - hw + a, b.z - hd - o] : fid === 1 ? [b.x + hw + o, b.z - hd + a] : fid === 2 ? [b.x + hw - a, b.z + hd + o] : [b.x - hw - o, b.z + hd - a];
}
class Kit {
  constructor() { this.m = []; this.c = []; this.s = []; }
  box(f, a0, a1, o0, o1, v0, v1, c, rough = 0.7, metal = 0) {
    if (a1 - a0 < 0.005 || v1 - v0 < 0.005) return;
    const [xa, za] = frontPt(f.b, f.fid, f.a0 + a0, o0), [xb, zb] = frontPt(f.b, f.fid, f.a0 + a1, o1);
    this.m.push(Math.abs(xb - xa), 0, 0, 0, 0, v1 - v0, 0, 0, 0, 0, Math.abs(zb - za), 0, (xa + xb) / 2, f.b.base + v0, (za + zb) / 2, 1);
    this.c.push(c.r, c.g, c.b); this.s.push(rough, metal);
  }
}
const C = hex => lin(hex), mul = (c, k) => new T.Color(c.r * k, c.g * k, c.b * k);
const ALU = C(0xacaeb0), BLK = C(0x2c2b29), STEEL = C(0xb8bcc0), DARK = C(0x35363a), LAMP = C(0x1b1c1e);
// 店门框的颜色、粗糙度、金属度
export const frameOf = s => [s.frame === 0 ? ALU : s.frame === 1 ? BLK : mul(C(s.face), 0.95), s.frame < 2 ? 0.42 : 0.55, s.frame < 2 ? 0.65 : 0];
// 门扇：下冒头、两根边梃、把手（沿墙 a0 a1、离墙 o0 o1、高 v0 v1、颜色、粗糙度、金属度）。走近的店由 rooms.js 接手，让它转起来
export function leafParts(s, sw) {
  const [fr, fq, fm] = frameOf(s), d0 = doorAt(s, sw), d1 = d0 + DIM.door;
  return [[d0 + 0.035, d1 - 0.035, 0, 0.045, 0.02, 0.24, fr, fq, fm], [d0 + 0.035, d0 + 0.11, 0, 0.045, 0.24, 2.17, fr, fq, fm], [d1 - 0.11, d1 - 0.035, 0, 0.045, 0.24, 2.17, fr, fq, fm], [d1 - 0.17, d1 - 0.14, 0.05, 0.09, 0.85, 1.35, STEEL, 0.3, 0.9]];
}
// open：门扇由 rooms.js 画的那些店面；dirty：下一帧重新挑一遍
export const KIT = { open: new Set(), dirty: false };
function shopParts(K, f, s, sw) {
  const face = C(s.face), [fr, fq, fm] = frameOf(s), B = (...q) => K.box(f, ...q);
  const ua = DIM.pil, ub = sw - DIM.pil, d0 = doorAt(s, sw), d1 = d0 + DIM.door, hr = s.r;
  // 两边的柱子：柱脚、柱身、柱头
  for (const [x0, x1] of [[0, ua - 0.02], [ub + 0.02, sw]]) { B(x0, x1, 0, 0.14, 0, 3.04, face, 0.6); B(x0, x1 + (x0 ? 0 : 0.02), 0, 0.17, 0, 0.24, mul(face, 0.8), 0.6); B(x0 - (x0 ? 0.02 : 0), x1 + (x0 ? 0 : 0.02), 0, 0.18, 2.9, 3.04, face, 0.6); }
  // 橱窗下面的矮墙和窗台、竖框、横框
  const spans = [[ua, d0], [d1, ub]];
  for (const [p, q] of spans) {
    const L = q - p;
    if (L < 0.4) continue;
    if (hr > 0) {
      B(p, q, 0, 0.05, 0, hr, s.frame === 2 ? face : mul(face, 0.45), 0.6); B(p, q, 0, 0.1, hr - 0.02, hr + 0.04, fr, fq, fm);
      if (s.frame === 2) { const n = Math.max(1, Math.round(L / 0.9)); for (let i = 0; i < n; i++) B(p + L * i / n + 0.09, p + L * (i + 1) / n - 0.09, 0.05, 0.065, 0.12, hr - 0.1, mul(face, 1.15), 0.55); }
    }
    const n = Math.max(1, Math.floor(L / 1.7 + 0.5));
    for (let i = 1; i < n; i++) B(p + L * i / n - 0.025, p + L * i / n + 0.025, 0, 0.06, hr, 3.0, fr, fq, fm);
    if (s.frame === 2) B(p, q, 0, 0.05, 2.175, 2.225, fr, fq, fm);
  }
  for (const x of [ua, ub]) B(x - 0.03, x + 0.03, 0, 0.07, hr, 3.0, fr, fq, fm);
  for (const x of [d0, d1]) B(x - 0.035, x + 0.035, 0, 0.09, 0, 3.0, fr, fq, fm);
  B(ua, ub, 0, 0.08, 2.95, 3.06, fr, fq, fm);
  // 门上的横档、门槛
  B(d0, d1, 0, 0.07, 2.17, 2.23, fr, fq, fm); B(d0, d1, 0, 0.3, 0, 0.025, DARK, 0.8);
  // 招牌上面的檐口；木招牌上三盏鹅颈射灯
  B(0, sw, 0, 0.2, 3.78, 3.85, face, 0.6); B(-0.01, sw + 0.01, 0, 0.27, 3.85, 3.92, mul(face, 1.1), 0.6);
  if (s.sign === 0) for (let i = 0; i < 3; i++) { const x = sw * (i + 0.5) / 3; B(x - 0.012, x + 0.012, 0, 0.4, 4.06, 4.085, LAMP, 0.5, 0.5); B(x - 0.03, x + 0.03, 0.34, 0.4, 3.98, 4.07, LAMP, 0.5, 0.5); B(x - 0.09, x + 0.09, 0.28, 0.46, 3.92, 3.99, LAMP, 0.5, 0.5); }
  for (const q of leafParts(s, sw)) B(...q);      // 门扇放在最后，开着的时候少抄这几块
}
// 公寓大门：石头门套、门楣上的小雨棚、台阶、对讲机、门边的壁灯；k：1 店面旁边（高的），0 普通住宅楼（矮一点）
function doorParts(K, f, st, k) {
  const c = C(0).setRGB(st[0], st[1], st[2]), W = k ? 0.92 : 0.85, w = k ? 0.63 : 0.59, H = k ? 2.62 : 2.47, T1 = k ? 2.95 : 2.75, B = (...q) => K.box(f, ...q);
  for (const g of [-1, 1]) { const p = g < 0 ? -W : w, q = g < 0 ? -w : W; B(p, q, 0, 0.12, 0, H, c, 0.85); B(p - 0.02, q + 0.02, 0, 0.15, 0, 0.3, mul(c, 0.9), 0.85); B(g * 1.12 - 0.05, g * 1.12 + 0.05, 0, 0.12, 1.95, 2.25, LAMP, 0.5, 0.4); }
  B(-W, W, 0, 0.14, H, T1, c, 0.85); B(-W - 0.12, W + 0.12, 0, 0.4, T1, T1 + 0.1, mul(c, 1.05), 0.85); B(-W, W, 0, 0.45, 0, 0.12, mul(c, 0.8), 0.9);
  B(0.36, 0.39, 0, 0.06, 1.0, 1.25, STEEL, 0.3, 0.9);
}

// 遮阳篷的一段斜面（长 1、出挑 1、落差 1）加下沿 0.18 米的垂边和两头的三角
function awningGeo() {
  const g = new T.BufferGeometry(), h = 0.54, v = -0.16, P = [], I = [], N = [];
  const quad = (a, b, c, d) => { const o = P.length / 3; P.push(...a, ...b, ...c, ...d); const u = new T.Vector3(...b).sub(new T.Vector3(...a)), w = new T.Vector3(...d).sub(new T.Vector3(...a)), n = u.cross(w).normalize(); for (let i = 0; i < 4; i++) N.push(n.x, n.y, n.z); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  quad([-0.5, 0, 1], [0.5, 0, 1], [0.5, h, 0], [-0.5, h, 0]);
  quad([-0.5, v, 1], [0.5, v, 1], [0.5, 0, 1], [-0.5, 0, 1]);
  quad([0.5, v, 1], [0.5, v, 0], [0.5, h, 0], [0.5, 0, 1]); quad([-0.5, v, 0], [-0.5, v, 1], [-0.5, 0, 1], [-0.5, h, 0]);
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I);
  return g;
}

// fronts：每家店 {b 楼, fid 朝哪面, a0 从墙角量起, sw 店宽, d 第几种店面}；doors：每个公寓大门 {b, fid, a0 门中线, st 石头颜色, k}
export function buildShops(scene, fronts, doors, hi) {
  U.uShop.value = shopTable(); U.uSign.value = signTexture();
  const items = [];
  const add = (f, K, sign, awn) => {
    const [x, z] = frontPt(f.b, f.fid, f.a0 + (f.sw || 0) / 2, 0);
    items.push({ f, x, z, n: K.s.length / 2, m: new Float32Array(K.m), c: new Float32Array(K.c), s: new Float32Array(K.s), sign, awn });
  };
  const o = new T.Object3D();
  for (const f of fronts) {
    const K = new Kit(), s = SHOPS[f.d];
    shopParts(K, f, s, f.sw);
    const S = new Kit(); S.box(f, 0.06, f.sw - 0.06, 0, s.sign === 1 ? 0.2 : 0.12, DIM.s0, DIM.s1, C(0xffffff), f.d, f.fid);
    let A = null;
    if (s.awn) { const [x, z] = frontPt(f.b, f.fid, f.a0 + f.sw / 2, 0.02); o.position.set(x, f.b.base + 2.52, z); o.rotation.y = RY[f.fid]; o.scale.set(f.sw - 0.2, 1, 1.05); o.updateMatrix(); A = { m: o.matrix.elements.slice(), d: f.d }; }
    add(f, K, { m: S.m, d: f.d, fid: f.fid }, A);
  }
  for (const f of doors) { const K = new Kit(); doorParts(K, f, f.st, f.k); add(f, K, null, null); }
  const mk = (geo, mat, cap, cast) => {
    const g = geo.clone(), sa = new T.InstancedBufferAttribute(new Float32Array(cap * 2), 2);
    g.setAttribute('iSeed', sa);
    const m = new T.InstancedMesh(g, mat, cap);
    m.count = 0; m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; m.matrixAutoUpdate = false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage); sa.setUsage(T.DynamicDrawUsage);
    scene.add(m);
    return { m, sa, cap };
  };
  const P = mk(BOX0, shopMat(), 4600, hi), S = mk(BOX0, signMat(), 260, false), A = mk(awningGeo(), awningMat(), 200, hi);
  P.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(P.cap * 3), 3).setUsage(T.DynamicDrawUsage);
  let lx = 1e9, lz = 1e9, lq = -1;
  const flush = (k, n) => { k.m.count = n; k.m.visible = n > 0; k.m.instanceMatrix.needsUpdate = true; k.sa.needsUpdate = true; if (k.m.instanceColor) k.m.instanceColor.needsUpdate = true; };
  // 相机走出 2.5 米才重新挑一次：半径以内的店面整块抄进实例数组
  const pick = cam => {
    const c = cam.position, R = U.uQ.value > 0.5 ? 78 : 46;
    if (lq === R && !KIT.dirty && Math.hypot(c.x - lx, c.z - lz) < 2.5) return;
    KIT.dirty = false; lx = c.x; lz = c.z; lq = R; U.uKit.value = R - 6;
    let n = 0, ns = 0, na = 0;
    for (const e of items) {
      const dx = e.x - c.x, dz = e.z - c.z;
      if (dx * dx + dz * dz > R * R || c.y > 90) continue;
      if (n + e.n > P.cap) break;
      P.m.instanceMatrix.array.set(e.m, n * 16); P.m.instanceColor.array.set(e.c, n * 3); P.sa.array.set(e.s, n * 2); n += KIT.open.has(e.f) ? e.n - 4 : e.n;
      if (e.sign && ns < S.cap) { S.m.instanceMatrix.array.set(e.sign.m, ns * 16); S.sa.array[ns * 2] = e.sign.d; S.sa.array[ns * 2 + 1] = e.sign.fid; ns++; }
      if (e.awn && na < A.cap) { A.m.instanceMatrix.array.set(e.awn.m, na * 16); A.sa.array[na * 2] = e.awn.d; na++; }
    }
    flush(P, n); flush(S, ns); flush(A, na);
  };
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, camera, t) { prev.call(this, r, s, camera, t); if (camera.isPerspectiveCamera) pick(camera); };
}
