// 八处房子和几门小生意的数据，存档检查；建城市时给高楼加门头、给每处公寓留车位（world.js 调用）。用法见 homes.js
import { clamp } from './util.js';
import { BT } from './boats.js';

export const DAY = 585;      // 游戏里一整天是多少秒

// at：[楼中心 x, z, 窗户朝哪面（0 −z、1 +x、2 +z、3 −x）, 楼层地面高, 沿墙挪多少]；door：[大门在哪面, 大约位置 x, z]
export const HOMES = [
  { id: 'studio', n: '红砖公寓 5 楼', area: '老城街区', p: 12000, kind: 'h_studio', cars: 1, m2: 45, at: [625.5, 805.5, 3, 13.9, 0], door: [3, 608.3, 805.5], d: '一间房、一张床、一个小厨房。楼道灯偶尔会闪，但这是你自己的地方。', see: '老城的街口' },
  { id: 'beach', n: '海滨公寓 7 楼', area: '金沙海滩', p: 46000, kind: 'h_beach', cars: 1, m2: 78, at: [36.5, 540, 3, 21.6, 0], door: [3, 16.2, 533.6], d: '整面落地窗对着海，出门过条马路就是沙滩。上一位房客把冲浪板留下了。', see: '沙滩和落日码头' },
  { id: 'loft', n: '旧港 Loft 顶楼', area: '旧港码头', p: 78000, kind: 'h_loft', cars: 2, m2: 130, at: [427.5, 679.5, 2, 31.9, 0], door: [2, 412.1, 696.1], d: '老仓库改的顶层，红砖墙、大钢窗、台球桌、枪柜。夜里看得见港口的吊车灯。', see: '港口和吊车' },
  { id: 'house', n: '棕榈街小楼', area: '棕榈住宅区', p: 95000, kind: 'h_house', cars: 2, m2: 150, house: [788.3, 751.2], cut: 3.4, d: '两层小楼带车道，有壁炉。邻居会跟你打招呼，草坪得自己剪。', see: '安静的街道' },
  { id: 'sky', n: '天际中心 19 楼', area: '天际中心', p: 185000, kind: 'h_sky', cars: 3, m2: 160, at: [427.5, 226.5, 0, 62.2, 0], door: [2, 427.5, 242.7], gate: '天际中心', d: '胡桃木和深灰色，一整面玻璃朝北。从这个高度看，堵车是一幅画。', see: '北边的山和半座城' },
  { id: 'cliff', n: '望海路海景别墅', area: '云顶山', p: 640000, kind: 'h_villa', cars: 4, m2: 310, villa: [-19.9, -125.7], cut: 0.7, d: '清水混凝土、暖木、壁炉，推开门就是泳池，泳池外面就是海。', see: '泳池和大海' },
  { id: 'ridge', n: '山脊路 9 号', area: '云顶山', p: 1250000, kind: 'h_villa', cars: 4, m2: 330, villa: [353.3, -309.4], cut: 0.7, d: '海拔最高的几户之一。晚上从泳池边往下看，整座城都在发光。', see: '整座城市' },
  { id: 'pent', n: '云端公馆 顶层', area: '天际中心', p: 2200000, kind: 'h_pent', cars: 6, m2: 420, at: [373.5, 290, 3, 105, 0], door: [1, 382.3, 290], gate: '云端公馆', d: '全城最高的一层：大理石地、吧台、三角钢琴、壁炉。电梯只为你一个人上来。', see: '整个海湾的日落' },
];
// 小生意：每过一整天（大约 10 分钟）到一次账
export const BIZ = [
  { id: 'wash', n: '泡泡洗衣房', p: 8000, day: 260, d: '投币的，机器自己转，钱自己进来。' },
  { id: 'mart', n: '街角便利店', p: 18000, day: 620, d: '24 小时开门，半夜的客人最舍得花钱。' },
  { id: 'cafe', n: '海风咖啡', p: 32000, day: 1150, d: '天一热，冰的卖到断货。' },
  { id: 'diner', n: '红灯笼餐厅', p: 68000, day: 2500, d: '周末要排队，后厨从早忙到晚。' },
  { id: 'bar', n: '夜莺酒馆', p: 140000, day: 5400, d: '老板想退休去钓鱼，生意一直不错。' },
  { id: 'wheel', n: '落日码头摩天轮', p: 420000, day: 17000, d: '全城最好认的招牌，情侣排队也要坐。' },
  { id: 'port', n: '大力拖船公司', p: 980000, day: 42000, d: '港口每一条大船进出都得找他们。' },
];
export const newProp = () => ({ homes: [], biz: [], boats: [], last: '', acc: 0 });
export const okProp = o => {
  const n = newProp();
  if (!o || typeof o !== 'object') return n;
  if (Array.isArray(o.homes)) n.homes = HOMES.map(h => h.id).filter(i => o.homes.includes(i));
  if (Array.isArray(o.biz)) n.biz = BIZ.map(h => h.id).filter(i => o.biz.includes(i));
  if (Array.isArray(o.boats)) n.boats = o.boats.filter(b => b && BT[b.type] && BT[b.type].price).slice(0, 12).map(b => ({ type: b.type, paint: Number.isInteger(b.paint) && BT[b.type].p[b.paint] ? b.paint : 0, at: typeof b.at === 'string' ? b.at : '', hp: Number.isFinite(b.hp) ? clamp(b.hp, 0, 1) : 1 }));
  if (n.homes.includes(o.last)) n.last = o.last;
  if (Number.isFinite(o.acc)) n.acc = clamp(o.acc, 0, DAY);
  return n;
};

const NRM4 = [[0, -1], [1, 0], [0, 1], [-1, 0]], RY4 = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];

// ---------- 建城市的时候：高楼的门头、路边的车位牌（world.js 调用） ----------
// 马路边上离 (x,z) 最近的停车位：停在靠近门的那一侧
export function curbSpot(net, x, z, max = 60) {
  const q = net.nearest(x, z, max, { ok: e => !e.deck && e.kind !== 'freeway' && e.kind !== 'ramp' && e.kind !== 'channel' }); if (!q) return null;
  const e = q.e, p = net.pointAt(e, clamp(q.u, Math.min(14, e.len / 2), Math.max(e.len - 14, e.len / 2))), l = Math.hypot(p.tx, p.tz) || 1, tx = p.tx / l, tz = p.tz / l, hd = Math.atan2(tx, tz), side = (x - p.x) * tz - (z - p.z) * tx > 0 ? 1 : -1, off = e.park || e.edge * 0.62;
  return { x: p.x + tz * off * side, z: p.z - tx * off * side, y: p.y || 0, h: side > 0 ? hd + Math.PI : hd, cx: p.x + tz * (e.hw + 0.8) * side, cz: p.z - tx * (e.hw + 0.8) * side };
}
export function siteHomes(L, col) {
  L.porch = [];
  for (const o of HOMES) {
    if (!o.at) continue;
    const [fid, dx, dz] = o.door, [nx, nz] = NRM4[fid], tx = -nz, tz = nx, s = curbSpot(L.net, dx + nx * 4, dz + nz * 4);
    o.park = s;
    if (s) {
      L.parking = L.parking.filter(k => Math.hypot(k.x - s.x, k.z - s.z) > 7);
      // 车位牌：细杆加蓝牌子
      L.porch.push({ x: s.cx, y: 0.15, z: s.cz, w: 0.07, h: 2.55, d: 0.07, c: 0x7c848a }); L.porch.push({ x: s.cx, y: 2.03, z: s.cz, w: 0.66 * Math.abs(Math.cos(s.h)) + 0.07, h: 0.66, d: 0.66 * Math.abs(Math.sin(s.h)) + 0.07, c: 0xe8ebee });
      for (const k of [0, 1]) L.signs.push({ text: 'P', sub: '住户车位', x: s.cx + Math.sin(s.h + k * Math.PI) * 0.045, y: 2.36, z: s.cz + Math.cos(s.h + k * Math.PI) * 0.045, w: 0.62, h: 0.62, ry: s.h + k * Math.PI, bg: '#1d4f91', fg: '#ffffff' });
    }
    if (!o.gate) continue;
    // 高楼的门头：石头门框、雨篷、两根柱子、名牌
    const P = (a, n, y, w, d, h, c) => L.porch.push({ x: dx + tx * a + nx * n, y, z: dz + tz * a + nz * n, w: tx ? w : d, d: tx ? d : w, h, c });
    P(0, 0.12, 0.15, 3.6, 0.24, 3.3, 0x2a2521); P(0, 0.27, 0.15, 2.5, 0.08, 2.75, 0x14171a); P(-0.62, 0.33, 0.2, 1.1, 0.05, 2.55, 0x3a5058); P(0.62, 0.33, 0.2, 1.1, 0.05, 2.55, 0x3a5058);
    for (const a of [-0.09, 0.09]) P(a, 0.4, 0.95, 0.04, 0.05, 0.75, 0xc9a45c);
    P(0, 1.4, 3.35, 4.6, 2.8, 0.22, 0x1c1a18); P(0, 1.4, 3.3, 4.7, 2.9, 0.06, 0xc9a45c);
    for (const a of [-2.05, 2.05]) { P(a, 2.55, 0.15, 0.2, 0.2, 3.2, 0xc9a45c); P(a, 0.9, 0.15, 0.62, 0.62, 0.62, 0x2a2521); P(a, 0.9, 0.77, 0.46, 0.46, 0.7, 0x2f5a2e); col(dx + tx * a + nx * 2.55 - 0.12, dz + tz * a + nz * 2.55 - 0.12, dx + tx * a + nx * 2.55 + 0.12, dz + tz * a + nz * 2.55 + 0.12, 3.4); }
    P(0, 1.6, 0.152, 2.2, 3.0, 0.012, 0x7a1f24);
    L.signs.push({ text: o.gate, sub: o.id === 'pent' ? 'CLOUDTOP RESIDENCE' : 'SKYLINE CENTRAL', x: dx + nx * 2.86, y: 3.72, z: dz + nz * 2.86, w: 3.4, h: 0.62, ry: RY4[fid], bg: '#1c1a18', fg: '#f0d9a0' });
  }
}
