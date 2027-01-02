// 码头和船的甲板：走在上面有多高、撞不撞墙。只有数据和计算，不碰 THREE（world.js、boats.js、hud.js 都用）。
// 码头是固定的长方形（DECKS）；船会动，每条船带着自己的一组甲板（boats.js 每帧把附近的船放进 AFLOAT）。
import { CITY } from './city.js';
import { QZ, SEA_Y } from './sea.js';

const QX = CITY.seaX - 1, PI_ = Math.PI;       // QX：旧港西墙的外沿
export const FLOAT_Y = -0.6;    // 浮码头的面（比海面高 0.6 米）
// x0 z0 x1 z1；y0 y1：两头的高度（ax = 'x' 从 x0 到 x1，'z' 从 z0 到 z1）；k：timber 木栈桥、float 浮码头、gang 引桥；run：走道的方向
export const DECKS = [];
// 泊位：船的中心、朝向、种类；a 哪个码头；mine = 留给玩家买的船
export const BERTHS = [];
// 玩家的船能停的空泊位：id、哪个码头 a、能停多长的船（min ~ max 米）、at(种类) 停进来以后船的中心和朝向
export const SLIPS = [];
export const boatLen = t => LEN[t];
export const DOCK_LAMPS = [], DOCK_PILES = [], DOCK_SIGNS = [];
// 码头上的东西：k 种类（crates 鱼筐、pots 蟹笼、net 渔网、drums 油桶、buoys 浮球、coil 缆绳、bench 长椅、power 岸电桩、gate 门架、hut 售票亭）
export const DOCK_PROPS = [];
// 码头的名字和入口（地图标记、区名）
// clear：码头口的沙滩要清干净的一段；at：地图上名字写在哪边
export const HARBORS = [
  { id: 'marina', name: '金沙游艇会', x: -52, z: 200, x0: -300, z0: 128, x1: -44, z1: 272, at: 'l', px: -150, clear: [193, 212] },
  { id: 'fish', name: '旧港渔码头', x: -62, z: 908, x0: -140, z0: 850, x1: -56, z1: 978, at: 'l', px: -100 },
  { id: 'river', name: '河口码头', x: 800, z: 992, x0: 755, z0: 990, x1: 845, z1: 1125, at: 'b', pz: 1060 },
  { id: 'east', name: '东湾码头', x: 1226, z: 992, x0: 1190, z0: 990, x1: 1262, z1: 1075, at: 'b', pz: 1035 },
  { id: 'jet', name: '摩托艇码头', x: -58, z: 440, x0: -110, z0: 425, x1: -54, z1: 456, at: 'l', px: -84, clear: [434, 446] },
];
const LEN = { jetski: 3.3, dinghy: 4.5, runabout: 7, gofast: 12.6, console: 11.4, patrol: 11.4, classic: 8.8, sailer: 11.6, trawler: 14.7, cruiser: 18.2, superyacht: 50, tug: 24.4, cargo: 172, bulk: 118 };
const WID = { jetski: 1.16, dinghy: 1.95, runabout: 2.44, gofast: 2.75, console: 3.15, patrol: 3.15, classic: 2.5, sailer: 3.7, trawler: 4.9, cruiser: 4.95, superyacht: 9.6, tug: 9.2, cargo: 26, bulk: 19.5 };

{
  let s = 20261;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }, pk = a => a[Math.floor(R() * a.length)], PI = Math.PI;
  const deck = (x0, z0, x1, z1, y0, k, run, y1 = y0, ax = run) => { const d = { x0, z0, x1, z1, y0, y1, ax, k, run }; DECKS.push(d); return d; };
  const berth = (a, type, x, z, h, o) => BERTHS.push(Object.assign({ a, type, x, z, h }, o));
  // 浮码头：主走道两边伸出一根根指状的小码头，两根之间停两条船，船尾朝走道
  // dir：走道沿哪个轴；c：走道中线；u：起点；n：几格；sgn：往哪头排；types(i)：第 i 格能停什么
  const fingers = (a, dir, c, hw, u, n, sgn, flen, types, full) => {
    const G = 10.4;
    for (let i = 0; i <= n; i++) {
      const p = u + sgn * i * G;
      for (const sd of [-1, 1]) {
        const q0 = c + sd * hw, q1 = q0 + sd * flen, A = Math.min(q0, q1), B = Math.max(q0, q1);
        if (dir === 'x') deck(p - 0.5, A, p + 0.5, B, FLOAT_Y, 'float', 'z'); else deck(A, p - 0.5, B, p + 0.5, FLOAT_Y, 'float', 'x');
        DOCK_PILES.push(dir === 'x' ? [p, q1 - sd * 0.1, 0.16, 'steel'] : [q1 - sd * 0.1, p, 0.16, 'steel']);
        if ((i + (sd > 0 ? 1 : 0)) % 2 === 0) DOCK_PROPS.push(dir === 'x' ? { k: 'power', x: p, z: q0 - sd * 0.2, y: FLOAT_Y, ry: sd > 0 ? PI : 0 } : { k: 'power', x: q0 - sd * 0.2, z: p, y: FLOAT_Y, ry: sd > 0 ? -PI / 2 : PI / 2 });
        if (i === n) continue;
        for (const e of [-1, 1]) {
          if (R() > full) {
            const at = t => { const m = p + sgn * G / 2 + e * (WID[t] / 2 + 0.68), q = q0 + sd * (1.1 + LEN[t] / 2); return dir === 'x' ? { x: m, z: q, h: sd > 0 ? 0 : PI } : { x: q, z: m, h: sd > 0 ? PI / 2 : -PI / 2 }; };
            SLIPS.push({ id: `${a}${i}${sd > 0 ? 'r' : 'l'}${e > 0 ? 'b' : 'a'}`, a, min: 0, max: flen + 3.5, at }); continue;
          }
          const T = types(i), t = pk(T), L = LEN[t], m = p + sgn * G / 2 + e * (WID[t] / 2 + 0.55 + R() * 0.25), q = q0 + sd * (0.95 + L / 2 + R() * 0.3);
          if (dir === 'x') berth(a, t, m, q, sd > 0 ? 0 : PI); else berth(a, t, q, m, sd > 0 ? PI / 2 : -PI / 2);
        }
      }
    }
  };
  const lamps = (dir, c, u0, u1, y, st = 15) => { for (let u = u0, i = 0; u0 < u1 ? u <= u1 : u >= u1; u += u0 < u1 ? st : -st, i++) DOCK_LAMPS.push(dir === 'x' ? [u, c + (i % 2 ? 1 : -1) * 1.65, y] : [c + (i % 2 ? 1 : -1) * 1.65, u, y]); };

  const plank = (x0, z0, x1, z1, y0, y1, run) => deck(x0, z0, x1, z1, y0, 'plank', run, y1);
  // ---- 金沙游艇会：木栈桥 → 引桥 → 浮码头，尽头横着一道停大游艇 ----
  {
    const z = 200, y = 0.42;
    deck(-51, z - 2.6, -45, z + 2.6, y, 'timber', 'x', 0.02); deck(-84, z - 2.6, -51, z + 2.6, y, 'timber', 'x'); deck(-95, z - 1.3, -84, z + 1.3, FLOAT_Y, 'gang', 'x', y);
    deck(-214.4, z - 1.9, -95, z + 1.9, FLOAT_Y, 'float', 'x'); deck(-218.6, 134, -214.4, 266, FLOAT_Y, 'float', 'z');
    fingers('marina', 'x', z, 1.9, -103, 10, -1, 10, i => (i < 2 ? ['runabout', 'dinghy', 'jetski', 'runabout'] : i < 5 ? ['runabout', 'classic', 'console', 'gofast', 'sailer'] : ['sailer', 'sailer', 'console', 'gofast', 'sailer', 'classic']), 0.8);
    const X = t => -218.6 - 0.75 - LEN[t] / 2;
    for (const [t, q, o] of [['superyacht', 142.5], ['superyacht', 157.5], ['cruiser', 169], ['cruiser', 175.6], ['superyacht', 187], ['cruiser', 198.5], ['cruiser', 205.1], ['cruiser', 211.7], ['superyacht', 224, { mine: 1 }], ['cruiser', 236.5, { mine: 1 }], ['cruiser', 243.5, { mine: 1 }], ['superyacht', 256, { mine: 1 }]]) { berth('marina', t, X(t), q, -PI / 2, o); if (o) SLIPS.push({ id: 'marinaB' + q, a: 'marina', min: 14, max: LEN[t] + 0.5, at: k => ({ x: X(k), z: q, h: -PI / 2 }) }); }
    for (const b of BERTHS) if (b.a === 'marina' && b.x < -219) { const w = b.type === 'superyacht' ? 0.55 : 0.4, y1 = SEA_Y + (b.type === 'superyacht' ? 0.73 : 0.44) + 0.03; plank(-219.75, b.z - w, -218.5, b.z + w, y1, FLOAT_Y + 0.02, 'x'); }
    for (let x = -83.2; x <= -51; x += 6.44) for (const e of [-2.42, 2.42]) if (!(e > 0 && x > -64.5)) DOCK_PILES.push([x, z + e, 0.13, 'wood', 1.36]);
    // 售票亭：木栈桥边上搭出来的一块平台
    deck(-64, z + 2.6, -52, z + 9.6, y, 'timber', 'x'); DOCK_PROPS.push({ k: 'hut', x: -58.4, z: z + 7, y, ry: 0, box: [-61.2, z + 5.2, -55.6, z + 8.8, 3.3] });
    for (const [x, q] of [[-63.8, 2.8], [-63.8, 9.4], [-52.2, 9.4]]) DOCK_PILES.push([x, z + q, 0.13, 'wood', 1.36]);
    DOCK_PROPS.push({ k: 'gate', x: -47.2, z, y: 0.12, ry: PI / 2, w: 5.9 }); DOCK_SIGNS.push({ text: '金沙游艇会', sub: 'JINSHA YACHT CLUB', x: -47.05, y: 3.42, z, w: 4.6, h: 0.86, ry: PI / 2, bg: '#14233d', fg: '#f4e9d0' });
    for (const x of [-66.5, -74, -81]) DOCK_PROPS.push({ k: 'bench', x, z: z + (x === -74 ? 1.95 : -1.95), y, ry: x === -74 ? PI : 0 });
    for (let q = 138; q <= 262; q += 12.4) DOCK_PILES.push([-214.2, q, 0.2, 'steel']);
    lamps('x', z, -54, -82, y, 14); lamps('x', z, -98, -212, FLOAT_Y); lamps('z', -216.5, 140, 262, FLOAT_Y);
  }
  // ---- 渔人码头：旧港西墙外三道木栈桥，渔船靠在两边 ----
  for (const [i, z] of [872, 906, 940].entries()) {
    const y = -0.3, kinds = ['crates', 'pots', 'net', 'drums', 'buoys', 'coil', 'crates', 'net', 'pots'];
    deck(-71.5, z - 2, QX + 0.4, z + 2, y, 'timber', 'x', 0); deck(-124, z - 2, -71.5, z + 2, y, 'timber', 'x');
    for (let x = -123; x < -70; x += 6.6) for (const e of [-1.75, 1.75]) DOCK_PILES.push([x, z + e, 0.21, 'wood']);
    lamps('x', z, -76, -122, y, 15);
    // 栈桥上靠边堆的东西，中间留出走路的地方
    for (let k = 0, x = -72.5 - i * 1.3; x > -121; x -= 3.4 + R() * 2.4, k++) { const e = (k + i) % 2 ? 1 : -1; if (DOCK_LAMPS.some(l => Math.abs(l[0] - x) < 1 && Math.abs(l[1] - z - e * 1.5) < 0.6)) continue; DOCK_PROPS.push({ k: kinds[(k * 2 + i * 4 + (R() < 0.3 ? 1 : 0)) % 9], x, z: z + e * 1.38, y, ry: (R() - 0.5) * 0.5 + (e > 0 ? PI : 0) }); }
    DOCK_SIGNS.push({ text: `${i + 1} 号渔码头`, sub: 'OLD HARBOUR · PIER ' + (i + 1), x: -64.4, y: 2.15, z: z - 3.4, w: 2.3, h: 0.62, ry: PI / 2, bg: '#1f5a5a', fg: '#f4f1ea' }); DOCK_PROPS.push({ k: 'post', x: -64.5, z: z - 3.4, y: 0, ry: PI / 2, w: 2.3, h: 1.84 });
    for (let k = 0; k < 3; k++) for (const sd of [-1, 1]) {
      if (R() > 0.72) { SLIPS.push({ id: `fish${i}${k}${sd > 0 ? 'r' : 'l'}`, a: 'fish', min: 4, max: 15, at: t => ({ x: -81.5 - k * 16.6, z: z + sd * (2.5 + WID[t] / 2), h: PI / 2 }) }); continue; }
      const t = R() < 0.82 ? 'trawler' : pk(['sailer', 'dinghy', 'console']), x = -81.5 - k * 16.6 + (R() - 0.5) * 0.8;
      berth('fish', t, x, z + sd * (2 + 0.5 + WID[t] / 2), R() < 0.5 ? PI / 2 : -PI / 2);
    }
  }
  // ---- 货运码头：岸吊下面的大船，两条拖轮 ----
  berth('port', 'cargo', 240, QZ + 1.7 + 13, PI / 2); berth('port', 'bulk', 968, QZ + 1.7 + 9.75, -PI / 2); berth('port', 'tug', 412, QZ + 1.3 + 4.6, PI / 2); berth('port', 'tug', 1090, QZ + 1.3 + 4.6, -PI / 2);
  // ---- 河口码头 ----
  {
    const x = 800;
    deck(x - 1.3, QZ - 0.6, x + 1.3, 1008, 0, 'gang', 'z', FLOAT_Y); deck(x - 1.9, 1008, x + 1.9, 1104, FLOAT_Y, 'float', 'z'); deck(x - 22, 1104, x + 22, 1108, FLOAT_Y, 'float', 'x');
    fingers('river', 'z', x, 1.9, 1016, 8, 1, 10, i => (i < 3 ? ['runabout', 'console', 'classic', 'dinghy'] : ['sailer', 'sailer', 'console', 'gofast', 'runabout', 'sailer']), 0.66);
    for (const [t, q, o] of [['cruiser', 784], ['cruiser', 791], ['cruiser', 809, { mine: 1 }], ['cruiser', 816]]) { berth('river', t, q, 1108 + 0.75 + LEN[t] / 2, 0, o); if (o) SLIPS.push({ id: 'riverB' + q, a: 'river', min: 14, max: LEN[t] + 0.5, at: k => ({ x: q, z: 1108.75 + LEN[k] / 2, h: 0 }) }); plank(q - 0.4, 1107.9, q + 0.4, 1109.15, FLOAT_Y + 0.02, SEA_Y + 0.47, 'z'); }
    DOCK_SIGNS.push({ text: '河口码头', sub: 'RIVER MOUTH MARINA', x: x - 3.9, y: 2.25, z: QZ - 3.6, w: 2.9, h: 0.78, ry: PI, bg: '#14233d', fg: '#f4e9d0' }); DOCK_PROPS.push({ k: 'post', x: x - 3.9, z: QZ - 3.5, y: 0, ry: PI, w: 2.9, h: 1.86 });
    lamps('z', x, 1012, 1102, FLOAT_Y); for (let q = 1010; q < 1104; q += 13) DOCK_PILES.push([x - 1.8, q, 0.18, 'steel']);
    for (const e of [-21, -7, 7, 21]) DOCK_PILES.push([x + e, 1104.2, 0.2, 'steel']);
  }
  // ---- 东湾码头 ----
  {
    const x = 1226;
    deck(x - 1.3, QZ - 0.6, x + 1.3, 1007, 0, 'gang', 'z', FLOAT_Y); deck(x - 1.9, 1007, x + 1.9, 1060, FLOAT_Y, 'float', 'z');
    fingers('east', 'z', x, 1.9, 1013, 4, 1, 8, () => ['runabout', 'jetski', 'dinghy', 'runabout', 'console', 'jetski'], 0.75);
    DOCK_SIGNS.push({ text: '东湾码头', sub: 'EAST BAY JETTY', x: x - 3.9, y: 2.25, z: QZ - 3.6, w: 2.9, h: 0.78, ry: PI, bg: '#14233d', fg: '#f4e9d0' }); DOCK_PROPS.push({ k: 'post', x: x - 3.9, z: QZ - 3.5, y: 0, ry: PI, w: 2.9, h: 1.86 });
    lamps('z', x, 1011, 1058, FLOAT_Y); for (let q = 1009; q < 1060; q += 12) DOCK_PILES.push([x - 1.8, q, 0.18, 'steel']);
  }
  // ---- 水上摩托：沙滩边一道小浮码头 ----
  {
    const z = 440;
    DOCK_SIGNS.push({ text: '摩托艇码头', sub: 'JET SKI DOCK', x: -54.9, y: 1.62, z: z - 2.9, w: 2.4, h: 0.68, ry: PI / 2, bg: '#e0641c', fg: '#ffffff' }); DOCK_PROPS.push({ k: 'post', x: -55, z: z - 2.9, y: -0.75, ry: PI / 2, w: 2.4, h: 2.03 });
    deck(-102, z - 1.6, -56.5, z + 1.6, FLOAT_Y, 'float', 'x');
    for (let i = 0; i < 7; i++) for (const sd of [-1, 1]) if (R() < 0.8) berth('jet', 'jetski', -80 - i * 3.1, z + sd * (1.6 + 0.5 + 1.65), sd > 0 ? PI : 0); else SLIPS.push({ id: `jet${i}${sd > 0 ? 'r' : 'l'}`, a: 'jet', min: 0, max: 3.6, at: () => ({ x: -80 - i * 3.1, z: z + sd * 3.75, h: sd > 0 ? PI : 0 }) });
    for (let x = -100; x < -70; x += 9) DOCK_PILES.push([x, z - 1.5, 0.16, 'steel']);
    lamps('x', z, -62, -100, FLOAT_Y, 18);
  }
  // ---- 沙滩外面抛锚的帆船 ----
  for (const [x, z, h] of [[-300, 392, 0.7], [-338, 446, 0.9], [-286, 660, 0.6], [-352, 716, 0.8], [-318, 60, 0.5]]) berth('sea', 'sailer', x, z, h, { anchor: 1 });
}

// 摆在沙滩拖架上的两辆水上摩托（赛会营地）
export const SHOWBOATS = [{ type: 'jetski', x: -52.6, z: 449.6, h: 1.25, paint: 1 }, { type: 'jetski', x: -53.2, z: 452.9, h: 1.5, paint: 2 }, { type: 'dinghy', x: -52.4, z: 218.6, h: -1.25, paint: [0xe8452a, 0xf4f2ea], up: 0.02 }];
// ---------- 海上跳台 ----------
// 漂在水上的斜台：水上摩托、快艇从低的一头冲上去能飞起来。(x, z) 是台子中心，h 是上坡的方向；L 长 W 宽 H 台口比水面高多少
export const KICK = { L: 11, W: 7.4, H: 2.15, y: SEA_Y - 0.16 };
export const KICKS = [{ x: -157, z: 424, h: 0 }, { x: -168, z: 730, h: -0.075 }, { x: -297, z: 588, h: 2.93 }, { x: -404, z: 560, h: PI_ }];
export const kickRise = k => KICK.H * (0.3 * k + 0.7 * k * k);
// (x, z) 落在哪座跳台上：{ r, u 沿坡 −L/2…L/2, v 横向 }，m 往外放宽多少
const kq = { r: null, u: 0, v: 0 };
export function kickAt(x, z, m = 0) {
  if (x > -140 || x < -420) return null;
  for (const r of KICKS) {
    const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > 230) continue;
    const s = Math.sin(r.h), c = Math.cos(r.h), u = dx * s + dz * c, v = dx * c - dz * s;
    if (Math.abs(v) < KICK.W / 2 + m && Math.abs(u) < KICK.L / 2 + m) { kq.r = r; kq.u = u; kq.v = v; return kq; }
  }
  return null;
}
export function kickY(x, z) { const q = kickAt(x, z); return q ? KICK.y + kickRise(q.u / KICK.L + 0.5) : -99; }

// 上面这些长方形按 16 米一格存好，查得快
const CELL = 16, grid = new Map();
for (const d of DECKS) for (let i = Math.floor(d.x0 / CELL); i <= Math.floor(d.x1 / CELL); i++) for (let j = Math.floor(d.z0 / CELL); j <= Math.floor(d.z1 / CELL); j++) { const k = i * 4096 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(d); }
const topOf = (d, x, z) => (d.y0 === d.y1 ? d.y0 : d.ax === 'x' ? d.y0 + ((d.y1 - d.y0) * (x - d.x0)) / (d.x1 - d.x0) : d.y0 + ((d.y1 - d.y0) * (z - d.z0)) / (d.z1 - d.z0));
// 码头面的高度；不在码头上（或者码头比 y 高太多，人在底下）返回 -99
export function dockFloor(x, z, y) {
  if (x > -44 && z < 994) return -99;
  const L = grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL));
  let best = -99;
  if (L) for (const d of L) if (x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1) { const h = topOf(d, x, z); if (h > best && h < y + 1.2) best = h; }
  const k = kickY(x, z); if (k > best && k < y + 1.2) best = k;
  return best;
}
// 船、游泳的人撞上的码头：一块块盒子（world.js 建图的时候交给 col）
export function dockBoxes(col) {
  for (const d of DECKS) {
    const top = Math.max(d.y0, d.y1);
    if (d.k === 'gang') {
      // 引桥是斜的：切成几段，每段的底跟着抬高；两边的栏杆
      for (let k = 0; k < 4; k++) {
        const f0 = k / 4, f1 = (k + 1) / 4, lx = d.x1 - d.x0, lz = d.z1 - d.z0, hx = d.ax === 'x';
        const x0 = hx ? d.x0 + lx * f0 : d.x0, x1 = hx ? d.x0 + lx * f1 : d.x1, z0 = hx ? d.z0 : d.z0 + lz * f0, z1 = hx ? d.z1 : d.z0 + lz * f1, a = topOf(d, x0, z0), b = topOf(d, x1, z1);
        col(x0, z0, x1, z1, Math.min(a, b), Math.min(a, b) - 0.35);
        const h = Math.max(a, b) + 1.0, y0 = Math.min(a, b) - 0.1;
        if (hx) { col(x0, z0 - 0.08, x1, z0, h, y0); col(x0, z1, x1, z1 + 0.08, h, y0); } else { col(x0 - 0.08, z0, x0, z1, h, y0); col(x1, z0, x1 + 0.08, z1, h, y0); }
      }
    } else if (d.k === 'plank') continue;
    else if (d.k === 'timber') { if (d.y0 === d.y1) col(d.x0, d.z0, d.x1, d.z1, top, top - 0.4); } else col(d.x0, d.z0, d.x1, d.z1, top, -2);
  }
  for (const [x, z, r, k, h] of DOCK_PILES) col(x - r, z - r, x + r, z + r, h ?? (k === 'wood' ? 0.35 : 1.6), -9);
  const SZ = { crates: [0.42, 0.95], pots: [0.42, 1.0], drums: [0.5, 0.9], bench: [0, 0.5], power: [0.12, 1.05] };
  for (const o of DOCK_PROPS) {
    if (o.box) col(o.box[0], o.box[1], o.box[2], o.box[3], o.y + o.box[4], o.y - 0.1);
    else if (o.k === 'gate' || o.k === 'post') { const c = Math.abs(Math.cos(o.ry)) > 0.5; for (const e of [-1, 1]) { const q = e * (o.w / 2 - (o.k === 'post' ? 0.15 : 0)), x = o.x + (c ? q : 0), z = o.z + (c ? 0 : q); col(x - 0.1, z - 0.1, x + 0.1, z + 0.1, o.y + (o.k === 'gate' ? 3.9 : 2.4), o.y - 1); } }
    else if (o.k === 'bench') { const c = Math.abs(Math.cos(o.ry)) > 0.5; col(o.x - (c ? 0.8 : 0.25), o.z - (c ? 0.25 : 0.8), o.x + (c ? 0.8 : 0.25), o.z + (c ? 0.25 : 0.8), o.y + 0.46, o.y); }
    else if (SZ[o.k]) col(o.x - SZ[o.k][0], o.z - SZ[o.k][0], o.x + SZ[o.k][0], o.z + SZ[o.k][0], o.y + SZ[o.k][1], o.y);
  }
  // 木栈桥两边的绳子栏杆（跳得过去）
  for (const r of ROPES_) col(r[0], r[1], r[2], r[3], 1.22, 0.3);
}
// 绳子栏杆：相邻两根柱子之间；[x0, z0, x1, z1]
const ROPES_ = [];
export const RAIL = (() => {
  const P = DOCK_PILES.filter(p => p[4]), L = [];
  for (const a of P) for (const b of P) { const dx = b[0] - a[0], dz = b[1] - a[1]; if (Math.abs(dz) < 0.05 && dx > 0.5 && dx < 7 && !P.some(c => Math.abs(c[1] - a[1]) < 0.05 && c[0] > a[0] + 0.1 && c[0] < b[0] - 0.1)) { L.push([a[0], a[1], b[0], b[1]]); ROPES_.push([a[0], a[1] - 0.04, b[0], a[1] + 0.04]); } else if (Math.abs(dx) < 0.05 && dz > 0.5 && dz < 7.2 && Math.abs(a[0] + 63.8) < 0.05) { L.push([a[0], a[1], b[0], b[1]]); ROPES_.push([a[0] - 0.04, a[1], a[0] + 0.04, b[1]]); } }
  return L;
})();

// ---------- 船的甲板 ----------
// 每条船：x y z h pitch roll，t.pads（平的甲板）、t.stairs（楼梯）、t.holes（楼梯口）、t.solid（挡人的东西）、t.b（每隔 1/16 船长的半宽）
export const AFLOAT = [];
const L_ = { x: 0, z: 0 };
export const toBoat = (b, x, z, o = L_) => { const s = Math.sin(b.h), c = Math.cos(b.h), dx = x - b.x, dz = z - b.z; o.x = dx * c - dz * s; o.z = dx * s + dz * c; return o; };
export const fromBoat = (b, x, z, o = { x: 0, z: 0 }) => { const s = Math.sin(b.h), c = Math.cos(b.h); o.x = b.x + x * c + z * s; o.z = b.z - x * s + z * c; return o; };
const inR = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
// 船壳在 lz 处的半宽
export function halfWidth(t, lz) {
  const f = (lz / t.L + 0.5) * 16;
  if (f < 0 || f > 16) return 0;
  const i = Math.min(15, Math.floor(f));
  return t.b[i] + (t.b[i + 1] - t.b[i]) * (f - i);
}
// 站在哪条船的甲板上：返回高度（没有就 -99），BF.b 是那条船
export const BF = { b: null };
export function boatFloor(x, z, y, reach = 0.75) {
  let best = -99; BF.b = null;
  for (const b of AFLOAT) {
    const t = b.t;
    if (!t.pads || Math.abs(x - b.x) > t.len || Math.abs(z - b.z) > t.len) continue;
    const q = toBoat(b, x, z);
    if (Math.abs(q.z) > t.len / 2 + 0.3 || Math.abs(q.x) > t.wid / 2) continue;
    const tilt = b.y - q.z * Math.sin(b.pitch) + q.x * Math.sin(b.roll);
    if (t.stairs) for (const r of t.stairs) if (inR(r, q.x, q.z)) { const f = Math.min(1, Math.max(0, (q.z - r[2]) / (r[3] - r[2]))), h = tilt + r[4] + (r[5] - r[4]) * f; if (h > best && h <= y + reach + 0.2) { best = h; BF.b = b; } }
    for (const r of t.pads) {
      const h = tilt + r[4];
      if (h <= best || h > y + reach || !inR(r, q.x, q.z)) continue;
      if (t.holes && t.holes.some(o => Math.abs(o[4] - r[4]) < 0.1 && inR(o, q.x, q.z))) continue;
      best = h; BF.b = b;
    }
    // 舱顶、操控台顶上也能站；没有甲板的地方踩着舷边
    if (t.solid) for (const r of t.solid) { const h = tilt + r[5]; if (h > best && h <= y + 0.15 && inR(r, q.x, q.z)) { best = h; BF.b = b; } }
    if (BF.b !== b && Math.abs(q.x) < halfWidth(t, q.z)) { const h = tilt + sheer(t, q.z); if (h > best && h <= y + reach) { best = h; BF.b = b; } }
  }
  return best;
}
// 舷边在 lz 处的高度
export function sheer(t, lz) { const f = Math.max(0, Math.min(15.999, (lz / t.L + 0.5) * 16)), i = Math.floor(f); return t.sh[i] + (t.sh[i + 1] - t.sh[i]) * (f - i); }
// 脚下（lx, lz）有没有一块甲板、并且人在它上面：在船里面
function aboard(t, lx, lz, ly) {
  if (t.pads) for (const r of t.pads) if (r[4] <= ly + 0.5 && inR(r, lx, lz)) return true;
  if (t.stairs) for (const r of t.stairs) if (inR(r, lx, lz) && r[4] <= ly + 0.5) return true;
  return ly > sheer(t, lz) - 0.5;
}
// 人（圆）和船：在水里撞船壳；在甲板上撞舱室、家具。直接改 p；返回撞到没有
export function boatCircle(p, r, y, height = 1.6) {
  let hit = false;
  for (const b of AFLOAT) {
    const t = b.t;
    if (Math.abs(p.x - b.x) > t.len || Math.abs(p.z - b.z) > t.len) continue;
    const q = toBoat(b, p.x, p.z);
    if (Math.abs(q.z) > t.len / 2 + r) continue;
    let lx = q.x, lz = q.z, moved = false;
    const ly = y - b.y;
    // 比舷边低、又不在自己的甲板上：在船外面，撞船壳（尾巴、船头、两边哪边近往哪边推）
    const hw = halfWidth(t, lz), hl = t.L / 2, cz = Math.max(-hl, Math.min(hl, lz));
    if (t.b && Math.abs(lz) < hl + r && !(Math.abs(lx) < hw && aboard(t, lx, cz, ly)) && ly < sheer(t, cz) - 0.8) {
      const w = halfWidth(t, cz);
      if (Math.abs(lx) < w + r && lz > -hl - r) {
        const side = w + r - Math.abs(lx), back = lz + hl + r;
        if (back < side) lz = -hl - r; else lx = (lx < 0 ? -1 : 1) * (w + r);
        moved = true;
      }
    } else if (t.solid && Math.abs(lz) < t.len / 2 + r) {
      for (const s of t.solid) {
        if (ly > s[5] - 0.05 || ly + height < s[4]) continue;
        const qx = Math.max(s[0], Math.min(s[1], lx)), qz = Math.max(s[2], Math.min(s[3], lz)), dx = lx - qx, dz = lz - qz, dd = dx * dx + dz * dz;
        if (dd >= r * r) continue;
        if (dd > 1e-8) { const d = Math.sqrt(dd); lx = qx + (dx / d) * r; lz = qz + (dz / d) * r; }
        else { const a = lx - s[0], c = s[1] - lx, e = lz - s[2], f = s[3] - lz, m = Math.min(a, c, e, f); if (m === a) lx = s[0] - r; else if (m === c) lx = s[1] + r; else if (m === e) lz = s[2] - r; else lz = s[3] + r; }
        moved = true;
      }
    }
    if (moved) { fromBoat(b, lx, lz, p); hit = true; }
  }
  return hit;
}
// 镜头射线碰到船（舱室、头顶的甲板、船壳）：返回能走多远
export function boatRay(x, y, z, dx, dy, dz, lim, own) {
  let best = lim;
  for (const b of AFLOAT) {
    if (b === own) continue;
    const t = b.t, R = t.len / 2 + 3, rx = b.x - x, rz = b.z - z, al = rx * dx + rz * dz;
    if (!t.b || al < -R || al - R > best) continue;
    const s = Math.sin(b.h), c = Math.cos(b.h), q = toBoat(b, x, z), ox = q.x, oz = q.z, oy = y - b.y, ux = dx * c - dz * s, uz = dx * s + dz * c;
    const slab = (x0, x1, z0, z1, y0, y1) => {
      let t0 = 0, t1 = best;
      for (const [o, d, a, e] of [[ox, ux, x0, x1], [oz, uz, z0, z1], [oy, dy, y0, y1]]) { if (Math.abs(d) < 1e-6) { if (o < a || o > e) return; continue; } const p = (a - o) / d, k = (e - o) / d; t0 = Math.max(t0, Math.min(p, k)); t1 = Math.min(t1, Math.max(p, k)); }
      if (t1 > t0 && t0 > 0) best = t0;
    };
    if (t.solid) for (const r of t.solid) slab(r[0], r[1], r[2], r[3], r[4], r[5]);
    if (t.pads) for (const r of t.pads) slab(r[0], r[1], r[2], r[3], r[4] - 0.14, r[4]);
    if (Math.abs(oz) < t.L / 2 && Math.abs(ox) < halfWidth(t, oz)) continue;
    for (let k = 0.4; k < best; k += 0.4) { const lz = oz + uz * k; if (Math.abs(lz) < t.L / 2 && oy + dy * k < sheer(t, lz) && Math.abs(ox + ux * k) < halfWidth(t, lz)) { best = Math.max(0.3, k - 0.4); break; } }
  }
  return best;
}
export { LEN as BOAT_LEN, WID as BOAT_WID, SEA_Y as DOCK_SEA };
