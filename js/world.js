// 城市生成：街区、建筑、海滩、港口、地标，以及碰撞与地面高度查询。道路网在 network.js 里搭，路面在 roadmesh.js 里画。
import { AFLOAT, DOCK_LAMPS, DOCK_SIGNS, HARBORS, boatFloor, dockBoxes, dockFloor } from './deck.js';
import { buildHarbor } from './harbor.js';
import { PIER, PLAT, WHEEL, BOUNDS, RAMPS } from './const.js';
import { XL, ZL, NX, NZ, CITY, RIVER_I, PORT_J, CORE, DNAME, CHANNEL, hasV, hasH, cellKind, colAt, rowAt } from './city.js';
import { buildNet } from './network.js';
import { mulberry32, clamp } from './util.js';
import { GeoBuilder, BOX0, inst } from './geo.js';
import { U, buildingMat, slabMat, grassMat, pavingMat, yardMat, vcMat, haloMat, beamMat, std, lin } from './materials.js';
import { buildDetails } from './details.js';
import { buildShops, frontPt, SHOPS, WARM_SHOP } from './shops.js';
import { buildStreet } from './street.js';
import { planHouses, buildHouses, buildVillas } from './houses.js';
import { buildFlora } from './flora.js';
import { buildRoadMeshes } from './roadmesh.js';
import { terrainH, onTerrain } from './terrain.js';
import { hillH } from './hillroad.js';
import { QUAY_D, QZ, QX, BEACH, beachH, seaY, overSea, waterAt } from './sea.js';
import { buildSea } from './coast.js';
import { layoutHills, buildHills } from './hills.js';
import { layoutFreeway, buildFreeway, deckAt, deckRay } from './freeway.js';
import { ROOMS, HOME, NRM, inHome, roomCircle, roomRay, roomSight, roomFloor } from './indoor.js';
import { siteDealer } from './dealersite.js';
import { siteRange, buildRange } from './rangesite.js';
import { siteEscort, buildEscort } from './escortsite.js';
import { siteBounty, buildBounty } from './bountysite.js';
import { siteBeach, buildBeach, postFloor } from './beachsite.js';
import { siteHomes } from './homesite.js';
import { layoutChannel, buildChannel, channelGround, chanH, BRIDGES, ACCESS, MOUTH } from './channel.js';
const T = window.THREE;

const PAL = {
  glass: [0x6f8fb4, 0x5f9fa6, 0x8fa6bf, 0x9b8a78, 0x7e93a8, 0xb9c3cc, 0x5a7896, 0xa7b7a8],
  // 街区楼的墙：米色、砖红、灰白、赭石……（真实城市里的颜色都不太饱和）
  warm: [0xe1cdb0, 0xc58e6a, 0xe8dcc8, 0xd6a68e, 0xdcb48e, 0xb98a80, 0xd8d2c6, 0xb89a7a, 0xa4644c, 0xd4b47a],
  pastel: [0xeec3b8, 0xb9d8cc, 0xefdca6, 0xf2efe8, 0xb8d0e0, 0xeccaa8],
  house: [0xece6da, 0xd9ccb4, 0xb9c4c9, 0xd6c9a0, 0xc9a58a, 0xb7bfa8, 0xe3d3c2],
  ware: [0x6f8fa8, 0xb5543c, 0x8a9a7a, 0xc9b48a, 0x9aa0a6],
  cont: [0xb5432f, 0x2f6fa8, 0x3f8f5a, 0xe0b030, 0xe8e4dc, 0x707a84, 0x2a9a9a, 0xd96a2a],
  // 树叶本身的颜色在贴图里，这里只是每棵树的一点色调差别（偏黄、偏蓝绿……）
  leaf: [0xffffff, 0xf2f6e4, 0xfaf0d6, 0xe6efe0, 0xfff2de, 0xeef6ea],
  umb: [0xff6a4d, 0xf4f1ea, 0x1aa6b7, 0xffcf4a, 0xf08ab0],
};

// 街区在地图上的范围：两边有路就到路边，路没修（并进了大街区）就到路的中线
function cellRect(i, j) {
  const xa = XL[i].x, xb = XL[i + 1].x, za = ZL[j].z, zb = ZL[j + 1].z;
  return {
    bx0: hasV(i, j) ? xa + XL[i].p.hw : xa, bx1: hasV(i + 1, j) ? xb - XL[i + 1].p.hw : xb,
    bz0: hasH(i, j) ? za + ZL[j].p.hw : za, bz1: hasH(i, j + 1) ? zb - ZL[j + 1].p.hw : zb,
  };
}
const BIG_PARK = { i0: 1, j0: 8, i1: 2, j1: 9 };
export function districtAt(x, z) {
  if (x < PIER.x1 && x > PLAT.x0 - 4 && z > PLAT.z0 - 4 && z < PLAT.z1 + 4 && x < -60) return '晚霞栈桥';
  if (x < -44 || z > 990) for (const h of HARBORS) if (x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) return h.name;
  if (x < CITY.seaX - 14 || z > CITY.quayZ + 14 || z < -935 || x > 1880) return '晚霞湾海域';
  if (z < -700) return '北岸';
  if (x > 1640) return '东岸';
  if (z > CITY.portZ - 2) return x > CITY.eastX ? '东郊荒野' : '旧港码头';
  if (x < CITY.beachX + 2) return z < CITY.northZ ? '云顶山' : '金沙海滩';
  if (z < CITY.northZ) return '云顶山';
  if (x > CITY.eastX) return '东郊荒野';
  const i = clamp(colAt(x), 0, NX - 1), j = clamp(rowAt(z), 0, NZ - 1);
  if (i >= BIG_PARK.i0 && i <= BIG_PARK.i1 && j >= BIG_PARK.j0 && j <= BIG_PARK.j1) return '海风公园';
  return DNAME[cellKind(i, j)];
}

// ---------- 布局（纯数据，固定种子） ----------
export function layout() {
  const R = mulberry32(20261216);
  const r = (a, b) => a + R() * (b - a);
  const pk = a => a[Math.floor(R() * a.length)];
  const net = buildNet();
  const L = {
    blocks: [], cellBlk: [], bld: { tower: [], normal: [], house: [], rib: [], villa: [] }, props: [],
    trees: [], palms: [], pines: [], lamps: [], masts: [], umbrellas: [], slabs: [], grass: [], paving: [], yards: [],
    ponds: [], boxes: [], parking: [], signs: [], kerbs: [], places: { givers: [] }, outer: [], net,
  };
  let curK = 'mid';
  const col = (x0, z0, x1, z1, h, y0 = 0) => L.boxes.push({ x0, z0, x1, z1, h, y0 });
  const B = (kind, x, z, w, d, h, c, base = 0.15, solid = true, extra) => {
    const b = { x, z, w, d, h, base, c, kind: curK };
    if (extra) Object.assign(b, extra);
    L.bld[kind].push(b);
    if (solid) { col(x - w / 2, z - d / 2, x + w / 2, z + d / 2, base + h); b.box = L.boxes[L.boxes.length - 1]; }
    return b;
  };
  const tree = (x, z, s = 1, solid = true) => {
    L.trees.push({ x, z, s, c: pk(PAL.leaf) });
    if (solid) col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 4);
  };
  const palm = (x, z, s = 1) => {
    L.palms.push({ x, z, s, y: beachH(x), lean: r(0.02, 0.22), a: r(0, 6.28), h: r(6, 8.5) * s });
    col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 6);
  };
  const pine = (x, z, s = 1) => L.pines.push({ x, z, s, c: pk([0xffffff, 0xeef4f0, 0xf4f6e6, 0xe4ece8]) });
  const slab = (blk, x0, z0, x1, z1) => {
    if (x1 - x0 < 0.5 || z1 - z0 < 0.5) return;
    L.slabs.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 });
    if (blk) blk.slabs.push({ x0, z0, x1, z1 });
    else L.outer.push({ x0, z0, x1, z1 });
  };
  const box = (x0, z0, x1, z1) => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 });

  function tower(x, z, w, d, H, c) {
    const split = H > 45 && R() < 0.7;
    const h1 = split ? H * r(0.42, 0.62) : H;
    B('tower', x, z, w, d, h1, c);
    let top = 0.15 + h1, tw = w, td = d;
    if (split) {
      const i1 = r(2, 3.5);
      tw = w - 2 * i1; td = d - 2 * i1;
      const two = R() < 0.5 || tw < 12 || td < 12;
      const h2 = two ? H - h1 : (H - h1) * 0.62;
      B('tower', x, z, tw, td, h2, c, top, false);
      top += h2;
      if (!two) {
        tw -= 5; td -= 5;
        B('tower', x, z, tw, td, H - h1 - h2, c, top, false);
        top = 0.15 + H;
      }
    }
    if (R() < 0.8) L.props.push({ x: x + r(-tw / 5, tw / 5), y: top, z: z + r(-td / 5, td / 5), w: r(2.5, 5), h: r(1.5, 3), d: r(2.5, 5), c: 0x8c9196 });
    if (H > 85 && R() < 0.65) L.props.push({ x, y: top, z, w: 0.6, h: r(10, 22), d: 0.6, c: 0xd8d8d8 });
    return { top, tw, td };
  }
  // 一排集装箱（沿 x 摆，每个 12.2 × 2.45 米）
  const containers = (x, z, n, base = 0.02) => {
    for (let k = 0; k < n; k++) L.bld.rib.push({ x: x + 6.1, z, w: 12.2, d: 2.45, h: 2.6, base: base + k * 2.6, c: pk(PAL.cont), kind: curK });
    col(x, z - 1.25, x + 12.2, z + 1.25, base + n * 2.6);
  };

  // ---- 街区分组：路没修的两边连成一块 ----
  const par = new Map();
  const key = (i, j) => i * 100 + j;
  const find = k => { while (par.get(k) !== k) { par.set(k, par.get(par.get(k))); k = par.get(k); } return k; };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) par.set(key(i, j), key(i, j));
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    if (i + 1 < NX && !hasV(i + 1, j)) par.set(find(key(i, j)), find(key(i + 1, j)));
    if (j + 1 < NZ && !hasH(i, j + 1)) par.set(find(key(i, j)), find(key(i, j + 1)));
  }
  const groups = new Map();
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const g = find(key(i, j));
    if (!groups.has(g)) groups.set(g, { i0: i, j0: j, i1: i, j1: j });
    const o = groups.get(g);
    o.i0 = Math.min(o.i0, i); o.j0 = Math.min(o.j0, j); o.i1 = Math.max(o.i1, i); o.j1 = Math.max(o.j1, j);
  }
  for (let i = 0; i < NX; i++) L.cellBlk.push(new Array(NZ).fill(null));
  const order = [...groups.values()].sort((a, b) => a.i0 - b.i0 || a.j0 - b.j0);
  for (const g of order) {
    const a = cellRect(g.i0, g.j0), c = cellRect(g.i1, g.j1);
    const kind = cellKind(g.i0, g.j0);
    const blk = {
      bi: g.i0, bj: g.j0, i0: g.i0, j0: g.j0, i1: g.i1, j1: g.j1, kind,
      bx0: a.bx0, bz0: a.bz0, bx1: c.bx1, bz1: c.bz1, slabs: [],
    };
    blk.x0 = blk.bx0 + 4; blk.z0 = blk.bz0 + 4; blk.x1 = blk.bx1 - 4; blk.z1 = blk.bz1 - 4;
    blk.cx = (blk.x0 + blk.x1) / 2; blk.cz = (blk.z0 + blk.z1) / 2;
    // 四边是不是临街（取那条边中间那个格子）
    const im = (g.i0 + g.i1) >> 1, jm = (g.j0 + g.j1) >> 1;
    blk.road = [hasH(im, g.j0), hasV(g.i1 + 1, jm), hasH(im, g.j1 + 1), hasV(g.i0, jm)];
    L.blocks.push(blk);
    for (let i = g.i0; i <= g.i1; i++) for (let j = g.j0; j <= g.j1; j++) L.cellBlk[i][j] = blk;
  }
  const blkAt = (i, j) => L.cellBlk[i][j];

  // ---- 每个街区按用途盖楼 ----
  let tallest = null;
  const ringSlab = (b, gapN, gapS) => {
    // 一圈 4 米宽的人行道，中间是水泥院子；gapN/gapS：北边、南边开的车道口（x 坐标）
    const strip = (x0, x1, z0, z1, gap) => {
      if (gap === null || gap === undefined) return slab(b, x0, z0, x1, z1);
      slab(b, x0, z0, gap - 6, z1); slab(b, gap + 6, z0, x1, z1);
    };
    strip(b.bx0, b.bx1, b.bz0, b.bz0 + 4, gapN);
    strip(b.bx0, b.bx1, b.bz1 - 4, b.bz1, gapS);
    slab(b, b.bx0, b.bz0 + 4, b.bx0 + 4, b.bz1 - 4);
    slab(b, b.bx1 - 4, b.bz0 + 4, b.bx1, b.bz1 - 4);
    L.yards.push(box(b.x0, b.z0, b.x1, b.z1));
  };
  const DOCK = { x: 300, z: 894 };
  // 快速路、匝道贴着地面的那几段（离地 0.6 米以内）：河边绿化带的人行道和草地给它们让开
  const lowDecks = [];
  for (const e of net.edges) {
    if (!e.deck) continue;
    let q = null;
    const m = e.hw + 0.8;
    for (const p of e.pts) {
      if (p[1] < 0.6) {
        if (!q) q = { x0: p[0] - m, x1: p[0] + m, z0: p[2] - m, z1: p[2] + m };
        else { q.x0 = Math.min(q.x0, p[0] - m); q.x1 = Math.max(q.x1, p[0] + m); q.z0 = Math.min(q.z0, p[2] - m); q.z1 = Math.max(q.z1, p[2] + m); }
      } else if (q) { lowDecks.push(q); q = null; }
    }
    if (q) lowDecks.push(q);
  }
  // 矩形挖掉 lowDecks 以后剩下的几块
  const cutLow = (x0, z0, x1, z1) => {
    let rs = [{ x0, z0, x1, z1 }];
    for (const h of lowDecks) {
      const out = [];
      for (const r of rs) {
        if (h.x1 <= r.x0 || h.x0 >= r.x1 || h.z1 <= r.z0 || h.z0 >= r.z1) { out.push(r); continue; }
        if (h.z0 > r.z0) out.push({ x0: r.x0, z0: r.z0, x1: r.x1, z1: h.z0 });
        if (h.z1 < r.z1) out.push({ x0: r.x0, z0: h.z1, x1: r.x1, z1: r.z1 });
        const za = Math.max(r.z0, h.z0), zb = Math.min(r.z1, h.z1);
        if (h.x0 > r.x0) out.push({ x0: r.x0, z0: za, x1: h.x0, z1: zb });
        if (h.x1 < r.x1) out.push({ x0: h.x1, z0: za, x1: r.x1, z1: zb });
      }
      rs = out;
    }
    return rs;
  };
  // 清水河：河道两边坡顶外面的绿化带、桥上的人行道（维修坡道口那一块断开）、河道两头挡墙外面的平地
  const CX0 = CHANNEL.x0, CX1 = CHANNEL.x1;
  const riverSlabs = b => {
    const rs = [[b.bx0, b.bz0, CX0, b.bz1], [CX1, b.bz0, b.bx1, b.bz1]];
    const walk = (z0, z1, g, mouthSide) => {
      const m = ACCESS.some(a => a.b === g && a.s === mouthSide);
      if (m) rs.push([CX0, z0, MOUTH.x0, z1], [MOUTH.x1, z0, CX1, z1]);
      else rs.push([CX0, z0, CX1, z1]);
    };
    const gN = BRIDGES.find(g => Math.abs(g.z + g.hw - b.bz0) < 0.5), gS = BRIDGES.find(g => Math.abs(g.z - g.hw - b.bz1) < 0.5);
    if (b.bz0 < CHANNEL.z0) rs.push([CX0, b.bz0, CX1, CHANNEL.z0]);
    else if (gN) walk(b.bz0, b.bz0 + 4, gN, 1);
    if (b.bz1 > CHANNEL.z1) rs.push([CX0, CHANNEL.z1, CX1, b.bz1]);
    else if (gS) walk(b.bz1 - 4, b.bz1, gS, -1);
    for (const [x0, z0, x1, z1] of rs) for (const q of cutLow(x0, z0, x1, z1)) slab(b, q.x0, q.z0, q.x1, q.z1);
  };
  // 离高架桥面、匝道很近（桥面下、桥边）
  const nearDeck = (x, z, m) => { const q = net.nearest(x, z, 20, { ok: e => e.deck }); return !!q && q.d < q.e.hw + m; };
  for (const b of L.blocks) {
    const kind = b.kind;
    curK = kind;
    const W = b.x1 - b.x0, D = b.z1 - b.z0, cx = b.cx, cz = b.cz;
    if (kind === 'port' || kind === 'ind') ringSlab(b, kind === 'port' ? cx : null, kind === 'port' ? cx : (R() < 0.5 ? cx : null));
    else if (kind === 'river') riverSlabs(b);
    else slab(b, b.bx0, b.bz0, b.bx1, b.bz1);

    if (kind === 'downtown') {
      const dc = Math.hypot(cx - CORE.x, cz - CORE.z);
      const c = 1 - clamp(dc / 380, 0, 1);
      const Hb = 40 + 110 * Math.pow(c, 1.5);
      const t = R();
      if (t < 0.32) {
        const H = clamp(Hb * r(0.72, 1.05), 30, 160);
        const res = tower(cx, cz, W - r(4, 8), D - r(4, 8), H, pk(PAL.glass));
        if (!tallest || H > tallest.H) tallest = { x: cx, z: cz, H, top: res.top, w: res.tw, d: res.td };
      } else if (t < 0.66) {
        const ax = W >= D;
        for (let k = 0; k < 2; k++) {
          const w = ax ? W / 2 - r(2.5, 3.5) : W - r(2, 6), d = ax ? D - r(2, 6) : D / 2 - r(2.5, 3.5);
          const x = ax ? b.x0 + (W * (k + 0.5)) / 2 : cx, z = ax ? cz : b.z0 + (D * (k + 0.5)) / 2;
          tower(x, z, w, d, clamp(Hb * r(0.35, 0.85), 24, 130), pk(PAL.glass));
        }
      } else {
        for (let a = 0; a < 2; a++) for (let q = 0; q < 2; q++)
          tower(b.x0 + (W * (a + 0.5)) / 2, b.z0 + (D * (q + 0.5)) / 2, W / 2 - r(3, 7), D / 2 - r(3, 7), clamp(Hb * r(0.2, 0.62), 18, 95), pk(R() < 0.6 ? PAL.glass : PAL.warm));
      }
    } else if (kind === 'mid' || kind === 'beach') {
      const t = R(), lx = W >= D, Lg = Math.max(W, D);
      let parts;
      if (kind === 'beach') parts = [[0, 0, 1, 0.5], [0, 0.5, 1, 1]];
      else if (t < 0.28) parts = [[0, 0, 1, 1]];
      else if (t < 0.6) parts = lx ? [[0, 0, 0.5, 1], [0.5, 0, 1, 1]] : [[0, 0, 1, 0.5], [0, 0.5, 1, 1]];
      else if (t < 0.82 || Lg < 50) parts = [[0, 0, 0.5, 0.5], [0.5, 0, 1, 0.5], [0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1]];
      else parts = lx ? [[0, 0, 1 / 3, 1], [1 / 3, 0, 2 / 3, 1], [2 / 3, 0, 1, 1]] : [[0, 0, 1, 1 / 3], [0, 1 / 3, 1, 2 / 3], [0, 2 / 3, 1, 1]];
      for (const [u0, v0, u1, v1] of parts) {
        const m = r(1, 2.6);
        const w = (u1 - u0) * W - 2 * m, d = (v1 - v0) * D - 2 * m;
        const h = kind === 'beach' ? r(14, 30) : r(10, 32) * (parts.length === 1 ? 1.25 : 1);
        const x = b.x0 + ((u0 + u1) / 2) * W, z = b.z0 + ((v0 + v1) / 2) * D;
        B('normal', x, z, w, d, h, pk(kind === 'beach' ? PAL.pastel : PAL.warm));
        if (R() < 0.45) L.props.push({ x: x + r(-w / 4, w / 4), y: 0.15 + h, z: z + r(-d / 4, d / 4), w: r(2, 4), h: r(1.2, 2.4), d: r(2, 4), c: 0x9a9286 });
      }
    } else if (kind === 'res') {
      const na = W >= 50 ? 3 : 2, nb = D >= 50 ? 3 : 2, sw = W / na, sd = D / nb;
      const lot = { x0: b.x0, z0: b.z0, x1: b.x1, z1: b.z1, key: b.bi + ',' + b.bj };
      for (let a = 0; a < na; a++) for (let q = 0; q < nb; q++) {
        if (a > 0 && a < na - 1 && q > 0 && q < nb - 1) continue;
        const hx = b.x0 + (a + 0.5) * sw + r(-1.5, 1.5), hz = b.z0 + (q + 0.5) * sd + r(-1.5, 1.5);
        const w = Math.min(sw - 7, r(9, 12.5)), d = Math.min(sd - 7, r(8, 11)), h = R() < 0.4 ? r(6, 7) : r(3.6, 4.4);
        B('house', hx, hz, w, d, h, pk(PAL.house), 0.15, true, { lot });
        R(); R(); R();        // 屋顶以前用掉的三个随机数：留着，后面的树和街区才不会变样
        for (let k = 0; k < 3; k++) {
          const tx = b.x0 + a * sw + r(1.5, sw - 1.5), tz = b.z0 + q * sd + r(1.5, sd - 1.5);
          if (Math.abs(tx - hx) > w / 2 + 1.6 || Math.abs(tz - hz) > d / 2 + 1.6) tree(tx, tz, r(0.8, 1.15));
        }
      }
    } else if (kind === 'ind') {
      // 工业区：一两座大厂房，院子里堆着集装箱
      const north = R() < 0.5, dd = D * r(0.45, 0.58);
      const sz = north ? b.z0 + dd / 2 + 2 : b.z1 - dd / 2 - 2;
      if (W > 48 && R() < 0.5) {
        for (const s of [-1, 1]) B('rib', cx + s * W / 4, sz, W / 2 - 5, dd, r(8, 12.5), pk(PAL.ware), 0.02);
      } else B('rib', cx, sz, W - r(6, 12), dd, r(8.5, 13), pk(PAL.ware), 0.02);
      const oz0 = north ? b.z0 + dd + 8 : b.z0 + 4, oz1 = north ? b.z1 - 4 : b.z1 - dd - 8;
      for (let z = oz0; z + 2.5 < oz1; z += 2.6 * (R() < 0.3 ? 3 : 1)) {
        if (R() < 0.45) continue;
        const x = b.x0 + 4 + R() * Math.max(0, W - 22);
        containers(x, z + 1.25, 1 + Math.floor(R() * 2));
      }
    } else if (kind === 'port') {
      // 港口堆场：北边一排仓库，南边一片片集装箱，中间留出走卡车的路
      const hasDock = DOCK.x > b.x0 && DOCK.x < b.x1;
      const inDock = (x0, z0, x1, z1) => hasDock && x1 > DOCK.x - 26 && x0 < DOCK.x + 26 && z1 > DOCK.z - 40 && z0 < DOCK.z + 16;
      if (hasDock) {
        const wb = B('rib', DOCK.x, b.z0 + 13, 44, 22, 11.5, 0x5f6f7c, 0.02);
        L.places.dockShed = wb;
        L.signs.push({ text: '七号仓', sub: 'WAREHOUSE 7', x: DOCK.x, y: 8.6, z: b.z0 + 24 + 0.06, w: 9, h: 2.6, ry: 0, bg: '#f4f1ea', fg: '#1d2a36' });
      }
      let x = b.x0 + 4;
      while (x < b.x1 - 24) {
        const w = r(28, 44);
        if (x + w > b.x1 - 4) break;
        if (!inDock(x, b.z0, x + w, b.z0 + 26) && (x > cx + 8 || x + w < cx - 8)) B('rib', x + w / 2, b.z0 + 13, w, 22, r(9, 12.5), pk(PAL.ware), 0.02);
        x += w + r(12, 18);
      }
      for (let z = b.z0 + 36; z < b.z1 - 12; z += 15) {
        for (let x2 = b.x0 + 8; x2 < b.x1 - 20; x2 += 15.5) {
          if (Math.abs(x2 + 6 - cx) < 12) continue;          // 中间那条路（对着车道口）
          if (R() < 0.2 || inDock(x2, z - 2, x2 + 12.2, z + 10)) continue;
          for (let row = 0; row < 4; row++) containers(x2, z + row * 2.5, 1 + Math.floor(R() * 3));
        }
      }
      // 高杆灯：立在集装箱之间的过道口，夜里照着堆场；七号仓的灯挂在墙上，照着门前的院子
      for (let z = b.z0 + 33.6, q = 0; z < b.z1 - 6; z += 30, q++) for (let x2 = b.x0 + 6.4 + (q % 2) * 15.5; x2 < b.x1 - 4; x2 += 46.5) if (!hasDock || Math.abs(x2 - DOCK.x) > 27 || z > DOCK.z + 18) { L.masts.push({ x: x2, z, h: 13 }); col(x2 - 0.16, z - 0.16, x2 + 0.16, z + 0.16, 13); }
      if (hasDock) for (const e of [-14, 14]) L.masts.push({ x: DOCK.x + e, z: b.z0 + 24.1, h: 9.4, wall: 1 });
    } else if (kind === 'park') {
      const big = b.i1 > b.i0 || b.j1 > b.j0;
      L.grass.push(box(b.x0, b.z0, b.x1, b.z1));
      const pond = big ? { x: cx + r(-12, 12), z: cz + r(-8, 8), r: r(12, 16) } : R() < 0.6 ? { x: cx + r(-5, 5), z: cz + r(-5, 5), r: r(5, 8) } : null;
      if (pond) L.ponds.push(pond);
      if (big) {
        // 大公园里两条十字小路
        L.paving.push(box(b.x0, cz - 1.6, b.x1, cz + 1.6), box(cx - 1.6, b.z0, cx + 1.6, b.z1));
      }
      const n = Math.round((W * D) / 90);
      for (let k = 0; k < n; k++) {
        const tx = r(b.x0 + 2, b.x1 - 2), tz = r(b.z0 + 2, b.z1 - 2);
        if (pond && Math.hypot(tx - pond.x, tz - pond.z) < pond.r + 2.5) continue;
        if (big && (Math.abs(tx - cx) < 3.5 || Math.abs(tz - cz) < 3.5)) continue;
        tree(tx, tz, r(0.9, 1.5));
      }
    } else if (kind === 'river') {
      // 河道两边的绿化带：草地、一排树，靠栏杆一条 3.5 米宽的水泥步道；南头挡墙外面那块平地也种上草和树
      const grass = (x0, z0, x1, z1) => { for (const q of cutLow(x0, z0, x1, z1)) L.grass.push(box(q.x0, q.z0, q.x1, q.z1)); };
      grass(b.x0, b.z0, CX0 - 3.5, b.z1);
      grass(CX1 + 3.5, b.z0, b.x1, b.z1);
      if (b.z1 > CHANNEL.z1 + 3.5) grass(CX0 - 3.5, CHANNEL.z1 + 3.5, CX1 + 3.5, b.z1);
      for (let z = b.z0 + 6; z < b.z1 - 4; z += 13) for (const x of [b.x0 + 3, b.x1 - 3]) {
        const tx = x + r(-0.6, 0.6), tz = z + r(-2, 2), ts = r(0.85, 1.25);
        if (!nearDeck(tx, tz, 2.5)) tree(tx, tz, ts);
      }
      if (b.z1 > CHANNEL.z1 + 10) for (let z = CHANNEL.z1 + 9; z < b.z1 - 4; z += 8) for (const x of [CX0 + 3, CX1 - 3]) {
        const tx = x + r(-0.8, 0.8), tz = z + r(-1.5, 1.5), ts = r(0.85, 1.2);
        if (!nearDeck(tx, tz, 3)) tree(tx, tz, ts);
      }
    } else if (kind === 'plaza') {
      L.paving.push(box(b.x0, b.z0, b.x1, b.z1));
      L.places.fountain = { x: cx, z: cz };
      col(cx - 7, cz - 7, cx + 7, cz + 7, 1.1);
      for (const [ax, az] of [[-15, -15], [15, -15], [-15, 15], [15, 15], [0, -16], [0, 16], [-16, 0], [16, 0]]) tree(cx + ax, cz + az * Math.min(1, D / 40), 1.0);
    } else if (kind === 'police') {
      B('normal', cx, b.z0 + 10, Math.min(34, W - 4), 16, 11, 0xdfe6ee);
      L.signs.push({ text: '警察局', sub: 'POLICE', x: cx, y: 13.9, z: b.z0 + 2.5, w: 11, h: 2.9, ry: Math.PI, bg: '#1d4f91', fg: '#ffffff', roof: 11.15 },
        { text: '警察局', sub: 'POLICE', x: cx, y: 4.72, z: b.z0 + 2 - 0.09, w: 3.6, h: 0.94, ry: Math.PI, bg: '#1d4f91', fg: '#ffffff' });
      L.places.police = { x: cx, z: b.bz0 + 2, h: Math.PI };
      L.parking.push({ x: cx - 6, z: b.z0 + 28, h: 0, police: true }, { x: cx + 6, z: b.z0 + 28, h: 0, police: true });
    } else if (kind === 'hospital') {
      B('normal', cx, b.z0 + 13, Math.min(32, W - 4), 24, 19, 0xf2f2ee);
      L.signs.push({ text: '+ 晚霞医院', sub: 'HOSPITAL', x: cx, y: 22.1, z: b.z0 + 1.5, w: 15, h: 3.4, ry: Math.PI, bg: '#ffffff', fg: '#d8312a', roof: 19.15 },
        { text: '+ 急诊', sub: 'EMERGENCY', x: cx, y: 4.72, z: b.z0 + 1 - 0.09, w: 3.6, h: 0.94, ry: Math.PI, bg: '#ffffff', fg: '#d8312a' });
      L.places.hospital = { x: cx, z: b.bz0 + 2, h: Math.PI, roof: 0.15 + 19 };
    } else if (kind === 'garage') {
      B('rib', b.x0 + 11, cz, 20, 30, 7.5, 0xc94f3c);
      L.signs.push({ text: '快喷车行', sub: '喷漆换色 · 甩掉通缉 $300', x: b.x0 + 21 + 0.06, y: 6, z: cz, w: 14, h: 3.6, ry: Math.PI / 2, bg: '#ffcf4a', fg: '#10202b' });
      L.places.garage = { x: b.x1 - 9, z: cz, r: 6.5 };
    }
  }
  L.tallest = tallest;
  if (tallest) {
    for (const s of [-1, 1]) L.signs.push({ text: '晚霞湾', sub: 'AFTERGLOW BAY', x: tallest.x, y: tallest.top + 4.2, z: tallest.z + s * 0.12, w: Math.min(tallest.w * 0.9, 22), h: 7, ry: s < 0 ? Math.PI : 0, bg: '#ff6a4d', fg: '#fff6ea', neon: true });
  }

  // ---- 路灯、行道树：每个格子临街的边上，大约每 34 米一盏灯 ----
  const TREES = new Set(['downtown', 'mid', 'police', 'hospital', 'beach']);
  // 高架桥面和匝道下面、匝道口上不立路灯（灯杆 7 米，会顶穿桥面或挡在匝道上）
  const underDeck = (x, z) => { const q = net.nearest(x, z, 16, { ok: e => e.deck }); return q && q.d < q.e.hw + 1.6; };
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const c = cellRect(i, j), kind = cellKind(i, j);
    const sides = [
      [hasH(i, j), c.bx0, c.bz0 + 0.7, c.bx1, c.bz0 + 0.7, 0, -1],
      [hasV(i + 1, j), c.bx1 - 0.7, c.bz0, c.bx1 - 0.7, c.bz1, 1, 0],
      [hasH(i, j + 1), c.bx0, c.bz1 - 0.7, c.bx1, c.bz1 - 0.7, 0, 1],
      [hasV(i, j), c.bx0 + 0.7, c.bz0, c.bx0 + 0.7, c.bz1, -1, 0],
    ];
    for (const [ok, x0, z0, x1, z1, dx, dz] of sides) {
      if (!ok) continue;
      const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 34));
      L.kerbs.push({ x0, z0, x1, z1, dx, dz, kind, len });
      const at = [];
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f;
        if (underDeck(x, z)) continue;
        L.lamps.push({ x, z, dx, dz });
        col(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 7);
        at.push(f * len);
      }
      if (!TREES.has(kind)) continue;
      for (let s = 8; s < len - 7; s += 15) {
        if (at.some(a => Math.abs(a - s) < 4)) continue;
        const f = s / len;
        tree(x0 + (x1 - x0) * f - dx * 0.3, z0 + (z1 - z0) * f - dz * 0.3, 0.72);
      }
    }
  }

  // ---- 河边步道的路灯：灯臂伸到栏杆外面，夜里照着坡顶 ----
  for (const b of L.blocks) {
    if (b.kind !== 'river') continue;
    for (let z = b.z0 + 12; z < Math.min(b.z1, CHANNEL.z1) - 6; z += 34) for (const [x, dx] of [[CX0 - 1.4, 1], [CX1 + 1.4, -1]]) {
      if (underDeck(x, z) || nearDeck(x, z, 2.5)) continue;
      L.lamps.push({ x, z, dx, dz: 0 });
      col(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 7);
    }
  }

  // ---- 外围人行道（海边、山脚、东边、码头路南边） ----
  const xw = CITY.beachX, xe = CITY.eastX, zn = CITY.northZ;
  const zq0 = ZL[NZ].z + ZL[NZ].p.hw, zq1 = zq0 + 4;
  slab(null, xw, zn, xw + 4, zq1);
  // 山脚路北边的人行道：盘山路穿过的地方断开
  {
    const gaps = [];
    for (const e of net.edges) {
      // 盘山路，还有快速路西头接山脚路的那一段
      const fw = e.deck && net.nodes[e.a].tee && net.nodes[e.a].z === 0;
      if (!fw && (!e.hill || net.nodes[e.a].gj !== 0)) continue;
      const p = e.pts.find(q => q[2] < zn + 2) || e.pts[1];
      const m = e.hw + (fw ? 2 : 1);
      gaps.push([p[0] - m, p[0] + m]);
    }
    gaps.sort((a, b) => a[0] - b[0]);
    let x = xw + 4;
    for (const [g0, g1] of gaps) { if (g0 > x) slab(null, x, zn, g0, zn + 4); x = Math.max(x, g1); }
    slab(null, x, zn, xe - 4, zn + 4);
  }
  const zHwy = ZL.find(l => l.name === '晚霞大道').z;
  slab(null, xe - 4, zn, xe, zHwy - 7);
  slab(null, xe - 4, zHwy + 7, xe, zq1);
  slab(null, xw + 4, zq0, xe - 4, zq1);

  // ---- 路边停车位：街道和大道两边，每 12 米一个车位，大约 7% 停着车 ----
  for (const e of net.edges) {
    if (!e.park || e.bridge) continue;
    const u0 = e.ra + 14, u1 = e.len - e.rb - 14;
    for (let u = u0; u < u1; u += 12) for (const dir of [1, -1]) {
      if (R() > 0.075) continue;
      const p = net.lanePt(e, dir, dir > 0 ? u : e.len - u, e.park);
      L.parking.push({ x: p.x, z: p.z, h: p.h });
    }
  }

  // ---- 西海岸：沙滩、棕榈、遮阳伞（救生塔在 beachsite.js） ----
  const zb0 = zn + 12, zb1 = CITY.portZ - 6;
  const clearBeach = (x, z) => !(z > 528 && z < 576) && !RAMPS.some(rp => rp.x < 0 && Math.abs(x - rp.x) < 12 && z > rp.z - 10 && z < rp.z + 115) && z > zb0 && z < zb1;
  for (let z = zb0 + 4; z < zb1; z += 17) if (clearBeach(xw - 6, z)) palm(xw - 6, z, r(0.9, 1.1));
  for (let k = 0; k < 70; k++) {
    const x = r(-62, xw - 8), z = r(zb0, zb1);
    if (!clearBeach(x, z)) continue;
    if (R() < 0.4) palm(x, z, r(0.8, 1.1));
    else { L.umbrellas.push({ x, z, y: beachH(x), c: pk(PAL.umb) }); col(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 2.2, -1.5); }
  }
  // 灯塔：港口西头的防波堤尽头
  L.lighthouse = { x: -50, z: CITY.quayZ - 12 };
  col(L.lighthouse.x - 5, L.lighthouse.z - 5, L.lighthouse.x + 5, L.lighthouse.z + 5, 30);
  col(L.lighthouse.x - 7.5, L.lighthouse.z - 6.5, L.lighthouse.x + 7.5, L.lighthouse.z + 6.5, 1.4);

  // ---- 码头：岸边一排岸吊（吊臂伸向海面） ----
  L.cranes = [150, 330, 560, 880, 1050];
  L.craneZ = CITY.quayZ - 13.5;
  for (const xc of L.cranes) for (const lz of [-4.5, 4.5]) for (const lx of [-6, 6]) col(xc + lx - 0.7, L.craneZ + lz - 0.7, xc + lx + 0.7, L.craneZ + lz + 0.7, 24);
  // 码头边上的系缆桩
  L.bollards = [];
  for (let x = 20; x < CITY.eastX - 20; x += 18) L.bollards.push({ x, z: CITY.quayZ - 1.2 });

  // 栈桥栏杆、平台栏杆（只在桥面以上：从桥底下游过去不会被挡住）；桥桩
  const PY = PIER.h - 0.3;
  col(PIER.x0, PIER.z0 - 0.4, PIER.rampX, PIER.z0, PIER.h + 1.2, PY);
  col(PIER.x0, PIER.z1, PIER.rampX, PIER.z1 + 0.4, PIER.h + 1.2, PY);
  col(PLAT.x0 - 0.4, PLAT.z0, PLAT.x0, PLAT.z1, PIER.h + 1.2, PY);
  col(PLAT.x0, PLAT.z0 - 0.4, PLAT.x1, PLAT.z0, PIER.h + 1.2, PY);
  col(PLAT.x0, PLAT.z1, PLAT.x1, PLAT.z1 + 0.4, PIER.h + 1.2, PY);
  col(PLAT.x1, PLAT.z0, PLAT.x1 + 0.4, PIER.z0, PIER.h + 1.2, PY);
  col(PLAT.x1, PIER.z1, PLAT.x1 + 0.4, PLAT.z1, PIER.h + 1.2, PY);
  col(WHEEL.x - 3, WHEEL.z - 10, WHEEL.x + 3, WHEEL.z + 10, 40, PY);
  L.piles = [];
  for (let x = PIER.x0; x < PIER.rampX; x += 8) for (const z of [PIER.z0 + 1, PIER.z1 - 1]) L.piles.push([x, z, 0.35]);
  for (let x = PLAT.x0 + 3; x < PLAT.x1; x += 10) for (let z = PLAT.z0 + 3; z < PLAT.z1; z += 12) L.piles.push([x, z, 0.4]);
  for (const [x, z, q] of L.piles) col(x - q, z - q, x + q, z + q, PIER.h - 0.1, -9);
  // 游艇码头、渔船码头……（deck.js 里的数据）：码头口的沙滩先清出来，不留棕榈和遮阳伞
  {
    const way = (x, z) => HARBORS.some(h => h.clear && x < -40 && z > h.clear[0] && z < h.clear[1]);
    L.palms = L.palms.filter(o => !way(o.x, o.z)); L.umbrellas = L.umbrellas.filter(o => !way(o.x, o.z));
    L.boxes = L.boxes.filter(o => !(o.x1 - o.x0 < 1 && way((o.x0 + o.x1) / 2, (o.z0 + o.z1) / 2)));
    dockBoxes((x0, z0, x1, z1, h, y0 = 0) => L.boxes.push({ x0, z0, x1, z1, h, y0 }));
    for (const s of DOCK_SIGNS) L.signs.push(s);
  }

  // ---- 东郊的树林（北边的山另外按地形种） ----
  const rampClear = (x, z) => !RAMPS.some(rp => Math.abs(x - rp.x) < 14 && z > rp.z - 8 && z < rp.z + 110);
  const hwyClear = (x, z) => !(x > xe && Math.abs(z - zHwy) < 16);
  for (let k = 0; k < 174; k++) {
    const x = r(xe + 6, BOUNDS.x1 - 4), z = r(zn + 8, CITY.quayZ - 6);
    if (!rampClear(x, z) || !hwyClear(x, z)) continue;
    if (R() < 0.6) { pine(x, z, r(0.8, 1.5)); col(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 4); }
    else tree(x, z, r(1, 1.6));
  }

  // ---- 地点：起点、任务联系人 ----
  const b47 = blkAt(4, 7), b66 = blkAt(6, 6), b123 = blkAt(12, 3), b312 = blkAt(3, 12), b72 = blkAt(7, 2), b310 = blkAt(3, 10);
  L.places.start = { x: b47.cx - 4, z: b47.bz1 - 2, h: -Math.PI / 2 };
  const sc = { x: b47.cx - 12, z: ZL[8].z - ZL[8].p.park, h: -Math.PI / 2, start: true };
  L.parking = L.parking.filter(sp => Math.hypot(sp.x - sc.x, sp.z - sc.z) > 8);
  L.parking.push(sc);
  L.places.givers.push(
    { id: 'courier', name: '阿强快递', x: b47.bx0 + 4, z: b47.bz1 - 2, h: Math.PI / 2, color: 0xffcf4a },
    { id: 'ride', name: '晚霞约车', x: b66.bx0 + 2, z: b66.cz + 7, h: -Math.PI / 2, color: 0x1aa6b7 },
    { id: 'race', name: '飙车党 · 小雷', x: b123.bx1 - 2, z: b123.cz - 6, h: Math.PI / 2, color: 0xff6a4d },
    { id: 'heist', name: '车贩子 · 老K', x: b312.bx0 + 2, z: b312.cz + 4, h: -Math.PI / 2, color: 0xb97cff },
    { id: 'takedown', name: '保险调查员 · 阿梅', x: b72.bx1 - 2, z: b72.cz + 5, h: Math.PI / 2, color: 0xff5fa2 },
    { id: 'food', name: '夜宵档 · 胖姐', x: b310.bx0 + 2, z: b310.cz - 4, h: -Math.PI / 2, color: 0x7bd84f },
  );
  // 主线：旧港码头的七号仓（交车点）、五金铺
  L.places.dock = { x: DOCK.x, z: DOCK.z, district: '旧港码头 7 号仓', label: '交车点' };
  // 东郊公路尽头：回车场外面一排路障，挂着"道路封闭"的牌子
  {
    const bb = net.nodes[net.exit].bulb, bx = bb.x + bb.r + 1.2;
    L.exitBar = { x: bx, z: bb.z, half: bb.r };
    col(bx - 0.3, bb.z - bb.r, bx + 0.3, bb.z + bb.r, 1.1);
    L.signs.push({ text: '道路封闭', sub: 'ROAD CLOSED', x: bx + 0.35, y: 1.75, z: bb.z, w: 4, h: 1.2, ry: -Math.PI / 2, bg: '#f4f1ea', fg: '#c8321f' });
  }
  L.places.hardware = sidewalkPoint(blkAt(8, 12), 3, 0.36);
  // 旅行社专车的下客点：市中心最高那几栋楼脚下、东边的住宅区
  L.places.downtown = sidewalkPoint(blkAt(5, 4), 2, 0.5); L.places.suburb = sidewalkPoint(blkAt(12, 9), 0, 0.5);

  // 以下都在随机数用完之后才加，不会改变城市其余部分的布局
  // 车库：快喷车行隔壁，卷帘门朝东开向马路
  curK = 'garage';
  const bg = blkAt(1, 12);
  const gx = bg.x1 - 8, gz = bg.z0 + 7;
  B('rib', gx, gz, 16, 12, 6, 0x6f7f8c);
  L.signs.push({ text: '车库', sub: '存车 · 3 个车位', x: bg.x1 + 0.06, y: 5.1, z: gz, w: 6.4, h: 1.6, ry: Math.PI / 2, bg: '#10202b', fg: '#ffcf4a' });
  siteHomes(L, col);
  siteDealer(L, col, palm);
  siteRange(L, col); siteBeach(L, col); siteEscort(L, col, blkAt(colAt(858), rowAt(98))); siteBounty(L, col);
  L.places.lockup = { x: bg.bx1 + 0.5, z: gz, r: 5.5, door: { x: bg.x1, z: gz }, spawn: { x: bg.bx1 + 1.5, z: gz, h: 0 } };
  // 车库门口、车行门口不停别的车
  L.parking = L.parking.filter(sp => !(Math.abs(sp.x - (bg.bx1 + 1.5)) < 6 && Math.abs(sp.z - gz) < 9));
  // 海伯：快喷车行老板，站在车行门口的人行道上
  L.places.haibo = { x: bg.bx1 - 2, z: bg.cz + 10, h: Math.PI / 2 };
  // 晚霞日报社的报亭（主线第五章的目的地）
  const bp = blkAt(6, 9);
  const kz = bp.cz + 9;
  L.places.paper = { x: bp.bx0 - 1.5, z: kz, kiosk: { x: bp.bx0 + 3.35, z: kz } };
  col(bp.bx0 + 2.7, kz - 1.4, bp.bx0 + 4, kz + 1.4, 2.6);
  L.signs.push({ text: '晚霞日报', sub: 'AFTERGLOW DAILY', x: bp.bx0 + 2.64, y: 3.3, z: kz, w: 3.4, h: 1.2, ry: -Math.PI / 2, bg: '#f4f1ea', fg: '#1d3f7a' });
  // 北部山区：别墅、天文台、电视塔、望海台、山林；最后烘焙地形
  layoutHills(L, net, col);
  // 高架快速路：防撞墙、桥墩、路灯（地形烘焙完了才知道桥下的地面有多高）
  L.fwy = layoutFreeway(L, net, col, bareGround);
  // 清水河：栏杆、桥、挡墙、维修坡道的碰撞和牌子
  L.chan = layoutChannel(L, net, col);
  return L;
}
// 不算桥面、人行道的地面高度：山区按地形，河道里按河道（不管河上的桥），其余是 0
function bareGround(x, z) {
  if (onTerrain(x, z)) { const h = terrainH(x, z); if (h === h) return h > 0 ? h : 0; }
  const c = chanH(x, z);
  if (c === c) return c;
  return 0;
}

// ---------- 碰撞网格 ----------
class Grid {
  constructor(cell) { this.c = cell; this.m = new Map(); this.q = 0; }
  key(cx, cz) { return (cx + 2048) * 8192 + (cz + 2048); }
  add(b) {
    const c = this.c;
    b._q = 0;
    for (let cx = Math.floor(b.x0 / c); cx <= Math.floor(b.x1 / c); cx++)
      for (let cz = Math.floor(b.z0 / c); cz <= Math.floor(b.z1 / c); cz++) {
        const k = this.key(cx, cz);
        let a = this.m.get(k);
        if (!a) this.m.set(k, (a = []));
        a.push(b);
      }
  }
  query(x0, z0, x1, z1, out) {
    out.length = 0;
    const q = ++this.q, c = this.c;
    for (let cx = Math.floor(x0 / c); cx <= Math.floor(x1 / c); cx++)
      for (let cz = Math.floor(z0 / c); cz <= Math.floor(z1 / c); cz++) {
        const a = this.m.get(this.key(cx, cz));
        if (a) for (const b of a) if (b._q !== q) { b._q = q; out.push(b); }
      }
    return out;
  }
  cell(x, z) { return this.m.get(this.key(Math.floor(x / this.c), Math.floor(z / this.c))); }
  remove(b) { for (let cx = Math.floor(b.x0 / this.c); cx <= Math.floor(b.x1 / this.c); cx++) for (let cz = Math.floor(b.z0 / this.c); cz <= Math.floor(b.z1 / this.c); cz++) { const a = this.m.get(this.key(cx, cz)), i = a ? a.indexOf(b) : -1; if (i >= 0) a.splice(i, 1); } }
}
const grid = new Grid(32), hillPads = new Grid(8);
const tmpList = [];
// 任务里临时摆的东西（货堆）：加进碰撞、用完拿掉；打手找掩体时看看附近有什么
export const addBox = b => { grid.add(b); return b; };
export const removeBox = b => grid.remove(b);
export const boxesNear = (x, z, R) => grid.query(x - R, z - R, x + R, z + R, []);
const HIT = { nx: 0, nz: 0, pen: 0 };

// 圆形与建筑 AABB 的碰撞，直接修改 p.x/p.z；返回最大穿透的法线
export function collideCircle(p, r, y = 0, ht = 1.6) {
  if (HOME.o && inHome(p.x, p.z, y, 0.5)) {
    const q = roomCircle(HOME, p, r, y);
    if (q >= 0) { if (q > 0) { HIT.nx = NRM.nx; HIT.nz = NRM.nz; HIT.pen = q; return HIT; } return null; }
  }
  const list = grid.query(p.x - r, p.z - r, p.x + r, p.z + r, tmpList);
  let best = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (y > b.h - (b.up || 0.05) || y + ht < b.y0 || (b.soft && (b.off || r > 0.6))) continue;      // soft：街道家具，只挡人；车撞上由 street.js 撞飞
    // 楼里有开着门的店：在店里、门口按房间的墙和家具算
    if (b.rooms && r < 0.6) {
      const q = roomCircle(b, p, r, y);
      if (q >= 0) { if (q > best) { best = q; HIT.nx = NRM.nx; HIT.nz = NRM.nz; HIT.pen = q; } continue; }
    }
    let nx, nz, pen;
    if (b.seg) {
      // 墙段（防撞墙、隔离墩）：线段加厚度
      const sx = b.bx - b.ax, sz = b.bz - b.az, L2 = sx * sx + sz * sz || 1;
      let t = ((p.x - b.ax) * sx + (p.z - b.az) * sz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = p.x - b.ax - sx * t, dz = p.z - b.az - sz * t, d = Math.hypot(dx, dz), R = r + b.r;
      if (d >= R) continue;
      if (d > 1e-6) { nx = dx / d; nz = dz / d; } else { const l = Math.sqrt(L2); nx = -sz / l; nz = sx / l; }
      pen = R - d;
      p.x += nx * pen; p.z += nz * pen;
      if (pen > best) { best = pen; HIT.nx = nx; HIT.nz = nz; HIT.pen = pen; }
      continue;
    }
    const qx = clamp(p.x, b.x0, b.x1), qz = clamp(p.z, b.z0, b.z1);
    const dx = p.x - qx, dz = p.z - qz;
    const dd = dx * dx + dz * dz;
    if (dd >= r * r) continue;
    if (dd > 1e-8) {
      const d = Math.sqrt(dd);
      nx = dx / d; nz = dz / d; pen = r - d;
    } else {
      const l = p.x - b.x0, rr = b.x1 - p.x, t = p.z - b.z0, bo = b.z1 - p.z;
      const m = Math.min(l, rr, t, bo);
      if (m === l) { nx = -1; nz = 0; pen = l + r; }
      else if (m === rr) { nx = 1; nz = 0; pen = rr + r; }
      else if (m === t) { nx = 0; nz = -1; pen = t + r; }
      else { nx = 0; nz = 1; pen = bo + r; }
    }
    p.x += nx * pen; p.z += nz * pen;
    if (pen > best) { best = pen; HIT.nx = nx; HIT.nz = nz; HIT.pen = pen; }
  }
  return best > 0 ? HIT : null;
}

export function pointBlocked(x, z, minH = 3) {
  const a = grid.cell(x, z);
  if (!a) return false;
  // 高度按盒子自己的底算（山上的东西底不在 0 米）
  for (const b of a) if (!b.seg && b.h - (b.y0 > 0 ? b.y0 : 0) > minH && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.x1 - b.x0 > 1.2) return true;
  return false;
}
// 视线检测（警察能否看到玩家）
export function losBlocked(x1, z1, x2, z2) {
  const rs = roomSight(x1, z1, x2, z2);
  if (rs === false) return true;
  if (rs === true) return false;
  if (rs) [x1, z1, x2, z2] = rs;
  const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
  const n = Math.ceil(L / 3);
  for (let i = 1; i < n; i++) if (pointBlocked(x1 + (dx * i) / n, z1 + (dz * i) / n)) return true;
  // 山里：两头人眼高度的连线被山包挡住也算看不见（城里是平地，两头都在城里就不用查）
  if (onTerrain(x1, z1) || onTerrain(x2, z2)) {
    const y1 = groundAt(x1, z1, true) + 1.6, y2 = groundAt(x2, z2, true) + 1.6;
    for (let i = 1; i < n; i++) {
      const f = i / n, x = x1 + dx * f, z = z1 + dz * f;
      if (onTerrain(x, z) && terrainH(x, z) > y1 + (y2 - y1) * f) return true;
    }
  }
  return false;
}
// 两点连线穿不穿过 y 高度上的防撞墙（高架护栏、中央隔离墙）：穿过的话开车直冲是过不去的
const side = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
export function wallBetween(x1, z1, x2, z2, y) {
  const list = grid.query(Math.min(x1, x2), Math.min(z1, z2), Math.max(x1, x2), Math.max(z1, z2), tmpList);
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (!b.seg || y > b.h - 0.05 || y + 1.6 < b.y0) continue;
    if (side(b.ax, b.az, b.bx, b.bz, x1, z1) * side(b.ax, b.az, b.bx, b.bz, x2, z2) < 0 &&
        side(x1, z1, x2, z2, b.ax, b.az) * side(x1, z1, x2, z2, b.bx, b.bz) < 0) return true;
  }
  return false;
}
// 相机射线：返回最近命中距离
export function rayHit(ox, oy, oz, dx, dy, dz, maxT) {
  if (HOME.o && inHome(ox, oz, oy)) { const q = roomRay(HOME, ox, oy, oz, dx, dy, dz, maxT, true, null); if (q >= 0) return q; }
  const ex = ox + dx * maxT, ez = oz + dz * maxT;
  const list = grid.query(Math.min(ox, ex), Math.min(oz, ez), Math.max(ox, ex), Math.max(oz, ez), tmpList);
  // 高架桥的桥面板（相机在桥下时不要穿到桥面上去）
  let best = deckRay(ox, oy, oz, dx, dy, dz, maxT);
  for (const b of list) {
    if (b.seg || b.soft || (b.x1 - b.x0 < 1.2 && b.z1 - b.z0 < 1.2)) continue;
    if (b.rooms) { const q = roomRay(b, ox, oy, oz, dx, dy, dz, best, true, null); if (q >= 0) { best = q; continue; } }
    let t0 = 0, t1 = best;
    const sl = (o, d, lo, hi) => {
      if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
      let a = (lo - o) / d, c = (hi - o) / d;
      if (a > c) { const t = a; a = c; c = t; }
      if (a > t0) t0 = a;
      if (c < t1) t1 = c;
      return t0 <= t1;
    };
    if (sl(ox, dx, b.x0, b.x1) && sl(oz, dz, b.z0, b.z1) && sl(oy, dy, b.y0, b.h) && t0 < best) best = t0;
  }
  return best;
}

// 子弹、火箭弹的射线：建筑、墙段、街道家具、地面和桥面、水面。沿着射线一段一段查，碰到就停。
// 结果写进 out：t 距离、nx ny nz 法线、kind（'box' 'thin' 'soft' 'ground' 'water' ''）、box
const near_ = [], RR = { nx: 0, ny: 0, nz: 0, glass: -1 };
export function rayWorld(ox, oy, oz, dx, dy, dz, maxT, out) {
  let best = maxT;
  out.kind = ''; out.box = null; out.pane = -1; out.nx = -dx; out.ny = -dy; out.nz = -dz;
  if (HOME.o && inHome(ox, oz, oy)) {
    RR.glass = -1; const q = roomRay(HOME, ox, oy, oz, dx, dy, dz, maxT, false, RR);
    if (RR.glass >= 0) out.pane = RR.glass;
    RR.glass = -1;
    if (q >= 0 && q < maxT) { out.kind = 'box'; out.box = HOME; out.nx = RR.nx; out.ny = RR.ny; out.nz = RR.nz; return q; }
  }
  const seen = new Set(), SEG = 30;
  for (let s0 = 0; s0 < best; s0 += SEG) {
    const s1 = Math.min(best, s0 + SEG), xa = ox + dx * s0, za = oz + dz * s0, xb = ox + dx * s1, zb = oz + dz * s1;
    const list = grid.query(Math.min(xa, xb), Math.min(za, zb), Math.max(xa, xb), Math.max(za, zb), near_);
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if ((b.soft && b.off) || seen.has(b)) continue;
      seen.add(b);
      if (b.rooms) {
        const q = roomRay(b, ox, oy, oz, dx, dy, dz, best, false, RR);
        if (q >= 0) { if (q < best) { best = q; out.kind = 'box'; out.box = b; out.nx = RR.nx; out.ny = RR.ny; out.nz = RR.nz; } if (RR.glass >= 0 && RR.glass <= best) out.pane = RR.glass; RR.glass = -1; continue; }
      }
      let t0 = 0, t1 = best, ax = -1, sg = 0;
      const sl = (o, d, lo, hi, k) => {
        if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
        let a = (lo - o) / d, c = (hi - o) / d, g = -1;
        if (a > c) { const q = a; a = c; c = q; g = 1; }
        if (a > t0) { t0 = a; ax = k; sg = g; }
        if (c < t1) t1 = c;
        return t0 <= t1;
      };
      if (!sl(oy, dy, b.y0, b.h, 1)) continue;
      if (b.seg) {
        const L = Math.hypot(b.bx - b.ax, b.bz - b.az) || 1, ux = (b.bx - b.ax) / L, uz = (b.bz - b.az) / L, qx = ox - b.ax, qz = oz - b.az;
        if (!sl(qx * ux + qz * uz, dx * ux + dz * uz, -b.r, L + b.r, 0) || !sl(-qx * uz + qz * ux, -dx * uz + dz * ux, -b.r, b.r, 2) || ax < 0 || t0 >= best) continue;
        best = t0; out.kind = 'thin'; out.box = b;
        out.nx = ax === 0 ? sg * ux : ax === 2 ? -sg * uz : 0; out.ny = ax === 1 ? sg : 0; out.nz = ax === 0 ? sg * uz : ax === 2 ? sg * ux : 0;
      } else {
        // 起点就在盒子里（站在店里、门廊下）：不算打中
        if (!sl(ox, dx, b.x0, b.x1, 0) || !sl(oz, dz, b.z0, b.z1, 2) || ax < 0 || t0 >= best) continue;
        best = t0; out.kind = b.soft ? 'soft' : b.x1 - b.x0 < 1.2 && b.z1 - b.z0 < 1.2 ? 'thin' : 'box'; out.box = b;
        out.nx = ax === 0 ? sg : 0; out.ny = ax === 1 ? sg : 0; out.nz = ax === 2 ? sg : 0;
      }
    }
  }
  // 地面、桥面、水面：离地越高步子越大
  let t = 0.02, st = 0;
  for (;;) {
    const last = t >= best; if (last) { st = Math.max(0, st - (t - best)); t = best; }     // 最后一步正好停在终点，短射线也不会漏掉地面
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t, g = groundAt(x, z, false, y), w = waterAt(x, z), top = w > g ? w : g, h = y - top;
    if (h <= 0) {
      let a = t - st, b = t;
      for (let k = 0; k < 9; k++) { const m = (a + b) / 2, X = ox + dx * m, Y = oy + dy * m, Z = oz + dz * m; if (Y - Math.max(groundAt(X, Z, false, Y), waterAt(X, Z)) <= 0) b = m; else a = m; }
      if (st > 0) {
        best = a; out.box = null; out.kind = w > g + 0.05 ? 'water' : 'ground';
        const X = ox + dx * a, Y = oy + dy * a, Z = oz + dz * a, e = 0.25;
        if (out.kind === 'water') { out.nx = out.nz = 0; out.ny = 1; }
        else if (dy > 0.05 && groundAt(X, Z, false, Y - 0.6) < Y - 1) { out.nx = out.nz = 0; out.ny = -1; }     // 从桥底下往上打，打在桥板底面
        else { const nx = groundAt(X - e, Z, false, Y + 0.5) - groundAt(X + e, Z, false, Y + 0.5), nz = groundAt(X, Z - e, false, Y + 0.5) - groundAt(X, Z + e, false, Y + 0.5), l = Math.hypot(nx, 2 * e, nz); out.nx = nx / l; out.ny = 2 * e / l; out.nz = nz / l; }
      }
      break;
    }
    if (last || (dy > 0 && y > 170)) break;
    st = Math.min(9, Math.max(0.22, h * 0.62));
    t += st;
  }
  out.t = best;
  return best;
}

export function rampHeight(x, z) {
  for (let i = 0; i < RAMPS.length; i++) {
    const rp = RAMPS[i];
    const ox = x - rp.x, oz = z - rp.z;
    const a = ox * rp.dx + oz * rp.dz;
    if (a < 0 || a > rp.len) continue;
    const b = -ox * rp.dz + oz * rp.dx;
    if (Math.abs(b) > rp.wid / 2) continue;
    return (rp.h * a) / rp.len;
  }
  return 0;
}
// 地面高度：栈桥、跳台、山区地形、人行道（路缘石 15 厘米，车开上去也会颠一下）、高架桥面。
// y 是查询者现在的高度：桥面只算不高于 y + 1.2 米的（在桥上就站在桥上，在桥下就是桥下的地面）
let CB = null, OUTER = [];
export function groundAt(x, z, ped, y = 0) {
  if (ped && ROOMS.length) { const f = roomFloor(x, z, y); if (f) return f; }
  let g = baseAt(x, z, ped, y); const d = deckAt(x, z, y);
  if (d > g) g = d;
  // 码头；人还可以站在船上
  if (x < -44 || z > 990) {
    let k = dockFloor(x, z, y); if (k > g) g = k; k = postFloor(x, z, y); if (k > g) g = k;
    if (ped && AFLOAT.length) { const b = boatFloor(x, z, y); if (b > g) g = b; }
  }
  return g;
}
function baseAt(x, z, ped, y) {
  // 栈桥：站在桥面上算桥面；在桥底下（海里）算海底。靠岸那一头桥面离沙子太近，钻不进去
  if (x < PIER.x1 && x > PLAT.x0 && (x > -62 || y > PIER.h - 1)) {
    if (z > PIER.z0 && z < PIER.z1 && x > PIER.x0) return x > PIER.rampX ? (PIER.h * (PIER.x1 - x)) / (PIER.x1 - PIER.rampX) : PIER.h;
    if (x <= PIER.x0 + 0.01 && z > PLAT.z0 && z < PLAT.z1) return PIER.h;
  }
  const rh = rampHeight(x, z);
  if (rh > 0) return rh;
  if (onTerrain(x, z)) {
    let h = hillH(x, z);
    // 别墅的台阶、露台、室外楼梯；泳池里慢慢变深（只给走路的人算）
    const a = ped && hillPads.cell(x, z);
    if (a) for (const s of a) {
      if (x <= s.x0 || x >= s.x1 || z <= s.z0 || z >= s.z1) continue;
      if (s.pool) { if (y < s.y + 0.6) return s.y - Math.min(1.05, 0.85 * Math.min(x - s.x0, s.x1 - x, z - s.z0, s.z1 - z)); } else if (s.y > h && s.y < y + 0.6) h = s.y;
    }
    return h;
  }
  // 山路下到城里的最后十几米：路面还没落到平地
  if (z < 0) { const h = hillH(x, z); if (h > 0) return h; }
  // 沙滩往海里慢慢变深；码头岸壁外面一下子就是深水
  if (x < BEACH.x1) { if (z < BEACH.z1 - 1) return beachH(x); if (x < QX) return QUAY_D; }
  if (z > QZ) return QUAY_D;
  // 清水河：桥面以下（y 在桥面板底以下）、不在桥上的地方是河道的岸坡、渠底、维修坡道
  if (x > CHANNEL.x0 && x < CHANNEL.x1 && z > CHANNEL.z0 && z < CHANNEL.z1) {
    const h = channelGround(x, z, y);
    if (h === h) return h;
  }
  if (CB) {
    const i = colAt(x), j = rowAt(z);
    if (i >= 0 && i < NX && j >= 0 && j < NZ) {
      const b = CB[i][j];
      // 房子的台阶、门廊地面：只给走路的人算，够得着（不高过一步）才算
      if (ped && b && b.pads) {
        let h = 0;
        for (const s of b.pads) if (s.y > h && s.y < y + 0.6 && x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) h = s.y;
        if (h) return h;
      }
      if (b) for (const s of b.slabs) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) return 0.15;
    } else for (const s of OUTER) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1) return 0.15;
  }
  return 0;
}
// 这个点在不在路面上
let NETR = null;
export function onRoad(x, z) {
  if (!NETR) return false;
  const q = NETR.nearest(x, z, 12);
  return !!q && Math.abs(q.lat) < q.e.hw;
}

// ---------- 网格构建 ----------
function signTexture(s) {
  const cv = document.createElement('canvas');
  const k = Math.max(32, Math.min(170, 120 / s.h));      // 每米多少像素：小牌子画细一些，走近了字也清楚
  cv.width = Math.round(s.w * k); cv.height = Math.round(s.h * k);
  const draw = () => {
    const g = cv.getContext('2d');
    g.fillStyle = s.bg; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = s.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const H = cv.height;
    g.font = `900 ${Math.round(H * (s.sub ? 0.5 : 0.66))}px "ZCOOL QingKe HuangYou","Noto Sans SC",sans-serif`;
    g.fillText(s.text, cv.width / 2, H * (s.sub ? 0.42 : 0.53), cv.width * 0.92);
    g.font = `700 ${Math.round(H * 0.17)}px "Noto Sans SC",sans-serif`;
    g.fillText(s.sub, cv.width / 2, H * 0.82, cv.width * 0.92);
    if (s.neon) { g.strokeStyle = s.fg; g.lineWidth = H * 0.04; g.strokeRect(H * 0.05, H * 0.05, cv.width - H * 0.1, H - H * 0.1); }
  };
  draw();
  const tex = new T.CanvasTexture(cv);
  tex.anisotropy = 4;
  tex.encoding = T.sRGBEncoding;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { draw(); tex.needsUpdate = true; }).catch(() => {});
  return tex;
}

// 路灯光照图：每盏灯按真实的照度衰减（离灯脚越远越暗，大约是 h / (h² + r²)^1.5），
// 沿道路方向拉长一些（路灯的配光把光往路上打）。图里的数值是线性光强。
function lampLightMap(lamps, fronts, glows) {
  const x0 = -236, z0 = BOUNDS.z0 - 20, w = BOUNDS.x1 + 20 - x0, d = 1140 - z0, R = 2048;
  const cv = document.createElement('canvas');
  cv.width = cv.height = R;
  const g = cv.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, R, R);
  g.globalCompositeOperation = 'lighter';
  const h = 6.3, rad = 26, sx = R / w, sz = R / d;
  // 预先算好一个径向渐变的色标
  const stops = [];
  for (let k = 0; k <= 12; k++) {
    const r = (k / 12) * rad;
    const e = (h * h * h) / Math.pow(h * h + r * r, 1.5);
    stops.push([k / 12, e * (1 - k / 12)]);
  }
  for (const l of lamps) {
    const cx = (l.x + l.dx * 2.2 - x0) * sx, cz = (l.z + l.dz * 2.2 - z0) * sz;
    g.setTransform(1, 0, 0, 1, cx, cz);
    // 沿道路（垂直于灯臂方向）拉长 1.5 倍
    if (l.dx !== 0) g.scale(sx / sz, 1.5); else g.scale(1.5 * sx / sz, 1);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rad * sz);
    for (const [t, e] of stops) gr.addColorStop(t, `rgba(255,205,140,${e.toFixed(3)})`);
    g.fillStyle = gr;
    g.beginPath();
    g.arc(0, 0, rad * sz, 0, Math.PI * 2);
    g.fill();
  }
  // 码头上的矮灯柱
  for (const [lx, lz] of DOCK_LAMPS) {
    g.setTransform(1, 0, 0, 1, (lx - x0) * sx, (lz - z0) * sz); g.scale(11 * sx, 11 * sz);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [t, e] of [[0, 0.95], [0.1, 0.72], [0.28, 0.4], [0.6, 0.12], [1, 0]]) gr.addColorStop(t, `rgba(255,214,150,${e})`);
    g.fillStyle = gr; g.fillRect(-1, -1, 2, 2);
  }
  for (const o of glows) {
    g.setTransform(1, 0, 0, 1, (o.x - x0) * sx, (o.z - z0) * sz); g.scale(o.rx * sx, o.rz * sz);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [t, e] of [[0, 1], [0.35, 0.86], [0.7, 0.36], [1, 0]]) gr.addColorStop(t, `rgba(${o.c},${(e * o.k).toFixed(3)})`);
    g.fillStyle = gr; g.fillRect(-1, -1, 2, 2);
  }
  // 店里的灯光透过橱窗洒在门前的人行道上：咖啡馆、面馆、书店……偏暖，便利店、药房……偏冷
  for (const f of fronts) {
    const [x, z] = frontPt(f.b, f.fid, f.a0 + f.sw / 2, 1.3), al = f.fid & 1;
    g.setTransform(1, 0, 0, 1, (x - x0) * sx, (z - z0) * sz);
    g.scale((al ? 3.4 : f.sw * 0.66) * sx, (al ? f.sw * 0.66 : 3.4) * sz);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1), c = WARM_SHOP[SHOPS[f.d].k] ? '255,196,130' : '226,238,255';
    for (const [t, e] of [[0, 0.36], [0.35, 0.29], [0.7, 0.1], [1, 0]]) gr.addColorStop(t, `rgba(${c},${e})`);
    g.fillStyle = gr;
    g.fillRect(-1, -1, 2, 2);
  }
  const tex = new T.CanvasTexture(cv);
  tex.flipY = false;
  tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
  U.uLampMap.value = tex;
  U.uLampBox.value.set(x0, z0, w, d);
}

export function buildWorld(scene, quality) {
  const L = layout();
  planHouses(L);          // 给每块宅地挑好房子，碰撞盒换成跟房子一样的
  for (const b of L.boxes) grid.add(b);
  for (const s of L.hill.pads) hillPads.add(s);
  CB = L.cellBlk; OUTER = L.outer; NETR = L.net;
  if (L.places.fountain) U.uPlaza.value.set(L.places.fountain.x, L.places.fountain.z);
  const W = { L, places: L.places, blocks: L.blocks, cellBlk: L.cellBlk, net: L.net, signMats: [], parking: L.parking, anim: [] };
  W.blockAt = (x, z) => blockAt(L.blocks, x, z);
  const hi = quality === 'high';

  // 地面、沙滩、码头岸壁和海；北边、东边的山是地形网格（hills.js）
  buildSea(scene, L, W, groundAt);
  buildHarbor(scene, W);
  buildRange(scene); buildBeach(scene); buildEscort(scene); buildBounty(scene);

  // 道路：路面条带、路口铺面
  buildRoadMeshes(scene, L.net);

  // 人行道、草地、广场、水泥院子
  inst(scene, BOX0, slabMat(), L.slabs.map(s => Object.assign({ c: 0x938d84 }, s)), (o, s) => { o.position.set(s.x, 0, s.z); o.scale.set(s.w, 0.15, s.d); }, false, true);
  inst(scene, BOX0, grassMat(), L.grass.map(s => Object.assign({ c: 0x62743f }, s)), (o, s) => { o.position.set(s.x, 0, s.z); o.scale.set(s.w, 0.19, s.d); }, false, true);
  inst(scene, BOX0, pavingMat(), L.paving.map(s => Object.assign({ c: 0xcdb894 }, s)), (o, s) => { o.position.set(s.x, 0, s.z); o.scale.set(s.w, 0.2, s.d); }, false, true);
  inst(scene, BOX0, yardMat(), L.yards.map(s => Object.assign({ c: 0x8c8880 }, s)), (o, s) => { o.position.set(s.x, 0, s.z); o.scale.set(s.w, 0.02, s.d); }, false, true);

  // 建筑：每栋楼带上种子和标志位（阳台朝向、门朝向），细节部件（阳台、空调外机、屋顶设备……）按同一套规则摆
  const det = buildDetails(scene, L, hi);
  W.anim.push(...det.anim);
  for (const kind of ['tower', 'normal', 'rib', 'villa']) {
    const list = L.bld[kind].filter(b => !b.kit);       // 山上的别墅另有模型，只剩天文台的展厅
    const g = BOX0.clone();
    g.setAttribute('iSeed', new T.InstancedBufferAttribute(new Float32Array(det.seeds[kind]), 2));
    inst(scene, g, buildingMat(kind), list, (o, b) => { o.position.set(b.x, b.base, b.z); o.scale.set(b.w, b.h, b.d); }, true, true);
  }
  // 近处的立体店面、公寓大门
  L.doors = det.doors;
  buildShops(scene, det.fronts, det.doors, hi);
  // 街道家具：垃圾桶、消防栓、长椅、计时器、信箱、报箱、候车亭
  W.street = buildStreet(scene, L, hi, b => grid.add(b));
  // 独栋住宅：Blender 脚本生成的模型
  buildHouses(scene, L, hi);
  buildVillas(scene, L, hi);

  // 树：插片式树冠（阔叶树、松树、棕榈）
  buildFlora(scene, L, hi);

  // 路灯 + 夜间光池
  const poleGeo = new T.CylinderGeometry(0.08, 0.12, 6.6, 6).translate(0, 3.3, 0);
  inst(scene, poleGeo, std(0x3b4048, 0.5, 0.6), L.lamps, (o, l) => { o.position.set(l.x, (l.y || 0) + 0.15, l.z); }, hi, false);
  inst(scene, BOX0, std(0x3b4048, 0.5, 0.6), L.lamps, (o, l) => {
    o.position.set(l.x + l.dx * 0.8, (l.y || 0) + 6.5, l.z + l.dz * 0.8); o.scale.set(Math.abs(l.dx) * 1.7 + 0.1, 0.1, Math.abs(l.dz) * 1.7 + 0.1);
  }, false, false);
  W.lampHeadMat = new T.MeshBasicMaterial({ color: lin(0x8a8a80) });
  inst(scene, BOX0, W.lampHeadMat, L.lamps, (o, l) => { o.position.set(l.x + l.dx * 1.6, (l.y || 0) + 6.36, l.z + l.dz * 1.6); o.scale.set(0.55, 0.16, 0.55); }, false, false);
  // 灯头的光晕（夜里才看得见，正对镜头）
  inst(scene, new T.PlaneGeometry(1, 1), haloMat(), L.lamps.map(l => ({ x: l.x + l.dx * 1.6, y: l.y || 0, z: l.z + l.dz * 1.6, c: 0xffd9a8 })), (o, l) => { o.position.set(l.x, l.y + 6.2, l.z); o.scale.set(4.2, 4.2, 4.2); }, false, false);
  // 路灯照到地面、墙脚的光：画在一张俯视图上，地面和墙的着色器去查
  lampLightMap(L.lamps, det.fronts, L.glows.concat(L.masts.map(l => (l.wall ? { x: l.x, z: l.z + 12, rx: 21, rz: 19, c: '255,232,200', k: 0.4 } : { x: l.x, z: l.z, rx: 27, rz: 27, c: '255,222,176', k: 0.38 }))));
  // 堆场的高杆灯：杆子、顶上一圈投光灯；墙上的只有一盏大灯
  const mg = new GeoBuilder(), wg = new GeoBuilder(), c8 = new T.CylinderGeometry(1, 1, 1, 8), STL = 0x8d959b;
  mg.geo(c8, 0, 0.25, 0, 0.34, 0.5, 0.34, 0x9a9a94); mg.geo(c8, 0, 4.4, 0, 0.13, 8.8, 0.13, STL); mg.geo(c8, 0, 10.8, 0, 0.09, 4.4, 0.09, STL); mg.geo(c8, 0, 12.7, 0, 0.55, 0.06, 0.55, 0x59626a);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, sa = Math.sin(a), ca = Math.cos(a), x = sa * 0.62, z = ca * 0.62; mg.box(x, 12.86, z, 0.52, 0.34, 0.2, 0x3a4048, 0, a, 0.7); mg.box(x + sa * 0.09, 12.79, z + ca * 0.09, 0.44, 0.26, 0.06, 0xfff0d0, 2.2, a, 0.7); }
  wg.box(0, 0, 0.16, 0.12, 0.12, 0.34, STL); wg.box(0, -0.02, 0.42, 0.9, 0.42, 0.22, 0x3a4048, 0, 0, 0.75); wg.box(0, -0.1, 0.5, 0.78, 0.33, 0.06, 0xfff0d0, 2.2, 0, 0.75);
  inst(scene, mg.build(), vcMat('static'), L.masts.filter(l => !l.wall), (o, l) => o.position.set(l.x, 0, l.z), hi, true);
  inst(scene, wg.build(), vcMat('static'), L.masts.filter(l => l.wall), (o, l) => o.position.set(l.x, l.h, l.z), false, true);
  inst(scene, new T.PlaneGeometry(1, 1), haloMat(), L.masts.map(l => ({ x: l.x, y: l.wall ? l.h - 0.1 : 12.8, z: l.z + (l.wall ? 0.7 : 0), c: 0xffe6c0 })), (o, l) => { o.position.set(l.x, l.y, l.z); o.scale.set(6.5, 6.5, 6.5); }, false, false);

  // 遮阳伞
  inst(scene, new T.CylinderGeometry(0.05, 0.05, 2.4, 5).translate(0, 1.2, 0), std(0xeeeeee, 0.6), L.umbrellas.map(u => ({ x: u.x, y: u.y, z: u.z })), (o, u) => o.position.set(u.x, u.y, u.z), false, false);
  inst(scene, new T.ConeGeometry(1.7, 0.6, 16), std(0xffffff, 0.85), L.umbrellas, (o, u) => o.position.set(u.x, u.y + 2.35, u.z), true, false);
  // 池塘
  for (const p of L.ponds) {
    const m = new T.Mesh(new T.CircleGeometry(p.r, 28).rotateX(-Math.PI / 2), std(0x1f4a52, 0.05, 0.2));
    m.position.set(p.x, 0.2, p.z);
    scene.add(m);
  }
  // 山区：地形、别墅的院子和泳池、天文台、电视塔、望海台、石头
  buildHills(scene, L);
  // 高架快速路：桥面板、防撞墙、桥墩、路灯、门架
  buildFreeway(scene, L.fwy, W);
  // 清水河：岸坡、渠底、桥、挡墙、栏杆、维修坡道、渠底的水
  buildChannel(scene, L.chan, W);

  // ---- 静态地标（合并为一个网格） ----
  const S = new GeoBuilder();
  const cyl = new T.CylinderGeometry(1, 1, 1, 16);
  const cyl8 = new T.CylinderGeometry(1, 1, 1, 8);
  // 栈桥
  S.box((PIER.x0 + PIER.rampX) / 2, PIER.h - 0.15, (PIER.z0 + PIER.z1) / 2, PIER.rampX - PIER.x0, 0.3, PIER.z1 - PIER.z0, 0x9a7656);
  {
    const pr = new GeoBuilder().prism([[0, 0], [PIER.x1 - PIER.rampX, 0], [PIER.x1 - PIER.rampX, PIER.h]], -(PIER.z1 - PIER.z0) / 2, (PIER.z1 - PIER.z0) / 2, 0x9a7656).build();
    pr.rotateY(-Math.PI / 2);
    pr.translate(PIER.x1, 0, (PIER.z0 + PIER.z1) / 2);
    S.add(pr, new T.Matrix4(), 0x9a7656);
  }
  S.box((PLAT.x0 + PLAT.x1) / 2, PIER.h - 0.15, (PLAT.z0 + PLAT.z1) / 2, PLAT.x1 - PLAT.x0, 0.3, PLAT.z1 - PLAT.z0, 0x8f6c4e);
  for (const [x, z, q] of L.piles) { S.geo(cyl8, x, -2.9, z, q, 8.0, q, 0x5c4634); S.geo(cyl8, x, -1.35, z, q + 0.03, 1.3, q + 0.03, 0x3a3a2c); }
  const rail = (x0, z0, x1, z1) => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
    S.box(cx, PIER.h + 1.0, cz, 0.12, 0.12, len, 0xf1ebe0, 0, ry);
    for (let t = 0; t <= len; t += 3) S.box(x0 + ((x1 - x0) * t) / len, PIER.h + 0.5, z0 + ((z1 - z0) * t) / len, 0.12, 1.0, 0.12, 0xf1ebe0);
  };
  rail(PIER.x0, PIER.z0 - 0.2, PIER.rampX, PIER.z0 - 0.2);
  rail(PIER.x0, PIER.z1 + 0.2, PIER.rampX, PIER.z1 + 0.2);
  rail(PLAT.x0 - 0.2, PLAT.z0, PLAT.x0 - 0.2, PLAT.z1);
  rail(PLAT.x0, PLAT.z0 - 0.2, PLAT.x1, PLAT.z0 - 0.2);
  rail(PLAT.x0, PLAT.z1 + 0.2, PLAT.x1, PLAT.z1 + 0.2);
  rail(PLAT.x1 + 0.2, PLAT.z0, PLAT.x1 + 0.2, PIER.z0);
  rail(PLAT.x1 + 0.2, PIER.z1, PLAT.x1 + 0.2, PLAT.z1);
  // 摩天轮支架
  for (const sx of [-2.2, 2.2]) for (const sz of [-1, 1]) {
    const bx = WHEEL.x + sx, bz = WHEEL.z + sz * 9;
    const dz = WHEEL.z - bz, dy = WHEEL.y - PIER.h;
    S.box(bx, PIER.h + dy / 2, (bz + WHEEL.z) / 2, 0.7, Math.hypot(dz, dy), 0.7, 0xf1ebe0, 0, 0, Math.atan2(dz, dy), 0);
  }
  S.box(WHEEL.x, PIER.h + 0.6, WHEEL.z, 6, 1.2, 20, 0x6b5a4a);
  // 灯塔（防波堤尽头，脚下一圈乱石）
  const lh = L.lighthouse;
  S.geo(cyl, lh.x, 1, lh.z, 5, 2, 5, 0x8a8a84);
  for (let k = 0; k < 6; k++) S.geo(new T.CylinderGeometry(2.6 - k * 0.22, 2.8 - k * 0.22, 4, 16), lh.x, 2 + 4 * k + 2, lh.z, 1, 1, 1, k % 2 ? 0xd8432f : 0xf4f1ea);
  S.geo(cyl, lh.x, 26.6, lh.z, 1.6, 2.4, 1.6, 0xfff0b0, 1.4);
  S.geo(new T.ConeGeometry(2.1, 2, 16), lh.x, 28.8, lh.z, 1, 1, 1, 0xd8432f);
  S.geo(cyl, lh.x, 26.0, lh.z, 2.3, 0.3, 2.3, 0x2b2f36);
  {
    const RR = mulberry32(77);
    for (let k = 0; k < 26; k++) {
      const a = RR() * Math.PI * 2, d = 5.2 + RR() * 2.2, s = 0.8 + RR() * 1.0;
      S.box(lh.x + Math.cos(a) * d, s * 0.3, lh.z + Math.sin(a) * d * 0.8, s * 1.6, s * 0.9, s * 1.3, 0x6e6a64, 0, a);
    }
  }
  // 港口岸吊：两排腿立在码头上，吊臂伸到海面上方
  const CZ = L.craneZ;
  for (const xc of L.cranes) {
    for (const lz of [-4.5, 4.5]) for (const lx of [-6, 6]) S.box(xc + lx, 12, CZ + lz, 1.2, 24, 1.2, 0xe2552d);
    for (const lx of [-6, 6]) S.box(xc + lx, 24.5, CZ + 0.5, 1.4, 1.6, 70, 0xe2552d);
    S.box(xc, 24.5, CZ, 13, 1.6, 1.4, 0xe2552d);
    S.box(xc, 5, CZ, 1, 1, 10, 0xe2552d);
    S.box(xc, 26.5, CZ - 10, 4, 3, 4, 0xf1ebe0);
    S.box(xc, 22.6, CZ + 23, 3, 2.2, 3, 0x30353d);
    S.box(xc, 27, CZ - 22, 13, 4, 1, 0xe2552d);
    // 轨道
    for (const lz of [-4.5, 4.5]) S.box(xc, 0.03, CZ + lz, 30, 0.06, 0.25, 0x5a5f63);
  }
  // 码头岸边：系缆桩（岸壁在 coast.js）
  for (const bl of L.bollards) S.geo(cyl8, bl.x, 0.35, bl.z, 0.28, 0.7, 0.28, 0x2b2f36);
  // 跳台
  for (const rp of RAMPS) {
    const pb = new GeoBuilder();
    pb.prism([[0, 0], [rp.len, 0], [rp.len, rp.h]], -rp.wid / 2, rp.wid / 2, 0xf2b632, 0, 0x3a3f46);
    const g = pb.build();
    g.rotateY(Math.atan2(rp.dx, rp.dz));
    g.translate(rp.x, 0, rp.z);
    S.add(g, new T.Matrix4(), 0xffffff);
  }
  // 东郊公路尽头：道路封闭的路障
  if (L.exitBar) {
    const eb = L.exitBar, n = Math.floor(eb.half / 2.2);
    for (let k = -n; k <= n; k++) {
      S.box(eb.x, 0.55, eb.z + k * 2.2, 0.25, 0.9, 1.9, k % 2 ? 0xf4f1ea : 0xd8432f);
      S.box(eb.x, 0.2, eb.z + k * 2.2, 0.6, 0.4, 0.3, 0x2b2f36);
    }
    for (const s of [-1.6, 1.6]) S.box(eb.x + 0.45, 1.2, eb.z + s, 0.1, 2.4, 0.1, 0x8a8f94);
  }
  // 喷泉
  if (L.places.fountain) {
    const f = L.places.fountain;
    S.geo(cyl, f.x, 0.55, f.z, 7, 0.8, 7, 0xe8dcc4);
    S.geo(cyl, f.x, 0.92, f.z, 6.4, 0.1, 6.4, 0x3f9fae, 0.2);
    S.geo(cyl, f.x, 2.0, f.z, 0.7, 3, 0.7, 0xe8dcc4);
    S.geo(cyl, f.x, 3.4, f.z, 2.4, 0.35, 2.4, 0xe8dcc4);
  }
  // 车行卷帘门、警局台阶、医院停机坪
  if (L.places.garage) {
    const gz = L.places.garage;
    S.box(gz.x - 9.88, 3.0, gz.z, 0.2, 5.4, 9, 0x2b2f36);
    S.box(gz.x, 0.17, gz.z, 12, 0.04, 12, 0xffcf4a, 0.3);
    S.box(gz.x, 0.19, gz.z, 10, 0.04, 10, 0x30353d);
  }
  // 车库卷帘门、门口的停车框
  if (L.places.lockup) {
    const lk = L.places.lockup, dx = lk.door.x, dz = lk.door.z;
    S.box(dx + 0.06, 2.2, dz, 0.14, 4.1, 8, 0x4a525a);
    for (let k = 0; k < 9; k++) S.box(dx + 0.14, 0.5 + k * 0.45, dz, 0.04, 0.05, 7.9, 0x2e343a);
    for (const s of [-1, 1]) S.box(dx + 0.12, 2.2, dz + s * 4.1, 0.2, 4.3, 0.3, 0xffcf4a);
    S.box(dx + 2.0, 0.165, dz, 3.7, 0.03, 9, 0xffcf4a, 0.25);
    S.box(dx + 2.0, 0.175, dz, 3.2, 0.03, 8.4, 0x30353d);
  }
  // 七号仓的大门
  if (L.places.dockShed) {
    const d = L.places.dockShed;
    S.box(d.x, 3.2, d.z + d.d / 2 + 0.06, 9, 6, 0.14, 0x3a4048);
    for (let k = 0; k < 12; k++) S.box(d.x, 0.5 + k * 0.48, d.z + d.d / 2 + 0.14, 8.9, 0.05, 0.04, 0x2a3036);
  }
  // 报亭
  if (L.places.paper) {
    const k = L.places.paper.kiosk;
    S.box(k.x, 1.25, k.z, 1.3, 2.5, 2.8, 0x1d3f7a);
    S.box(k.x, 2.55, k.z, 1.7, 0.12, 3.2, 0xf4f1ea);
    S.box(k.x - 0.66, 1.1, k.z, 0.04, 0.8, 2.2, 0xf4f1ea, 0.15);
  }
  if (L.places.hospital) {
    const hp = L.places.hospital;
    S.geo(cyl, hp.x, hp.roof + 0.05, hp.z + 11, 6, 0.1, 6, 0x3a4048);
    S.box(hp.x - 1.6, hp.roof + 0.12, hp.z + 11, 0.7, 0.05, 5, 0xf4f1ea);
    S.box(hp.x + 1.6, hp.roof + 0.12, hp.z + 11, 0.7, 0.05, 5, 0xf4f1ea);
    S.box(hp.x, hp.roof + 0.12, hp.z + 11, 2.6, 0.05, 0.7, 0xf4f1ea);
  }
  // 警局、医院楼顶立着的招牌：背板、立柱、后面的斜撑（招牌面朝 −z）
  for (const s of L.signs) if (s.roof) {
    const z = s.z + 0.12, dy = s.y - s.roof;
    S.box(s.x, s.y, z, s.w + 0.24, s.h + 0.24, 0.16, 0x2b2f36);
    for (let i = 0; i < 4; i++) {
      const x = s.x + (i / 3 - 0.5) * (s.w - 1.2);
      S.box(x, s.roof + (dy + s.h / 2) / 2, z + 0.15, 0.14, dy + s.h / 2, 0.14, 0x3a3f46);
      S.box(x, s.roof + dy / 2, z + 0.95, 0.1, Math.hypot(dy, 1.5), 0.1, 0x3a3f46, 0, 0, Math.atan2(-1.5, dy));
    }
  }
  if (L.tallest) {
    const t = L.tallest;
    for (const sx of [-1, 1]) S.box(t.x + sx * Math.min(t.w * 0.35, 8), t.top + 0.6, t.z, 0.5, 1.2, 0.5, 0x2b2f36);
    S.box(t.x, t.top + 0.4, t.z, Math.min(t.w * 0.9, 22), 0.4, 0.6, 0x2b2f36);
  }
  // 住宅楼的门头、车位牌
  for (const p of L.porch) S.box(p.x, p.y + p.h / 2, p.z, p.w, p.h, p.d, p.c, p.e || 0);
  const statics = new T.Mesh(S.build(), vcMat('static'));
  statics.castShadow = true; statics.receiveShadow = true;
  scene.add(statics);

  // 摩天轮（转动部分）
  const WB = new GeoBuilder();
  const torus = new T.TorusGeometry(WHEEL.r, 0.32, 5, 56).rotateY(Math.PI / 2);
  for (const sx of [-1.6, 1.6]) {
    WB.geo(torus, sx, 0, 0, 1, 1, 1, 0xf4f1ea);
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      WB.box(sx, (Math.sin(a) * WHEEL.r) / 2, (Math.cos(a) * WHEEL.r) / 2, 0.16, WHEEL.r, 0.16, 0xf4f1ea, 0, 0, -a + Math.PI / 2, 0);
    }
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      WB.box(sx * 1.08, Math.sin(a) * WHEEL.r, Math.cos(a) * WHEEL.r, 0.25, 0.25, 0.25, k % 2 ? 0xff6a4d : 0x7ee0e8, 1.6);
    }
  }
  WB.geo(cyl, 0, 0, 0, 1.2, 4.4, 1.2, 0x9aa0a6, 0, 0, 0, Math.PI / 2);
  const wheel = new T.Mesh(WB.build(), vcMat('static'));
  wheel.position.set(WHEEL.x, WHEEL.y, WHEEL.z);
  wheel.castShadow = hi;
  scene.add(wheel);
  const cabs = new T.InstancedMesh(BOX0, std(0xffffff, 0.5, 0.2), 12);
  const cabC = new T.Color();
  for (let k = 0; k < 12; k++) cabs.setColorAt(k, cabC.setHex([0xff6a4d, 0xffcf4a, 0x1aa6b7, 0xf4f1ea][k % 4]).convertSRGBToLinear());
  cabs.frustumCulled = false;
  cabs.castShadow = hi;
  scene.add(cabs);
  const cabObj = new T.Object3D();
  W.anim.push((dt, t) => {
    const a = t * 0.06;
    wheel.rotation.x = a;
    for (let k = 0; k < 12; k++) {
      const b = (k / 12) * Math.PI * 2 - a;
      cabObj.position.set(WHEEL.x, WHEEL.y + Math.sin(b) * WHEEL.r - 2.3, WHEEL.z + Math.cos(b) * WHEEL.r);
      cabObj.scale.set(2.2, 2.0, 2.0);
      cabObj.updateMatrix();
      cabs.setMatrixAt(k, cabObj.matrix);
    }
    cabs.instanceMatrix.needsUpdate = true;
  });
  // 灯塔光束
  const bm = beamMat(0xfff1c0);
  const beamGeo = new T.CylinderGeometry(7, 0.4, 120, 12, 1, true).translate(0, 60, 0).rotateZ(-Math.PI / 2);
  const beam = new T.Mesh(beamGeo, bm);
  beam.position.set(lh.x, 26.6, lh.z);
  scene.add(beam);
  W.anim.push((dt, t) => {
    beam.rotation.y = t * 0.9;
    bm.uniforms.uA.value = U.uNight.value * 0.35;
    beam.visible = U.uNight.value > 0.05;
  });

  // 招牌
  for (const s of L.signs) {
    const tex = signTexture(s);
    const mat = new T.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2, roughness: 0.5 });
    W.signMats.push({ mat, neon: !!s.neon });
    const m = new T.Mesh(new T.PlaneGeometry(s.w, s.h), mat);
    m.position.set(s.x, s.y, s.z);
    m.rotation.y = s.ry;
    scene.add(m);
  }

  W.animate = (dt, t) => { for (const f of W.anim) f(dt, t); };
  return W;
}

// ---------- 随机地点 ----------
// 人行道中线上的一点（离路缘 2 米），供行人和任务使用；side：0 北、1 东、2 南、3 西
export function sidewalkPoint(blk, side, f) {
  const o = 2;
  const x0 = blk.bx0 + o, x1 = blk.bx1 - o, z0 = blk.bz0 + o, z1 = blk.bz1 - o;
  switch (side) {
    case 0: return { x: x0 + (x1 - x0) * f, z: z0, h: Math.PI / 2 };
    case 1: return { x: x1, z: z0 + (z1 - z0) * f, h: 0 };
    case 2: return { x: x1 - (x1 - x0) * f, z: z1, h: -Math.PI / 2 };
    default: return { x: x0, z: z1 - (z1 - z0) * f, h: Math.PI };
  }
}
// 第 i 列、第 j 行那个格子所在的街区（几个格子并成一块的，返回同一个）；出了城返回 null
export function cellBlock(i, j) {
  if (!CB || i < 0 || j < 0 || i >= NX || j >= NZ) return null;
  return CB[i][j];
}
// 某点所在的街区（在路上的话是西北边那个格子所在的街区；城外返回 null）
export function blockAt(blocks, x, z) {
  if (!CB) return null;
  const i = colAt(x), j = rowAt(z);
  if (i < 0 || j < 0 || i >= NX || j >= NZ) return null;
  return CB[i][j];
}
// 任务地址：离给定点一定距离的人行道边（车可以停在旁边）
const ADDR_OK = new Set(['downtown', 'mid', 'beach', 'res', 'ind', 'plaza', 'park', 'police', 'hospital', 'garage', 'port']);
export function randomAddress(blocks, x, z, minD, maxD, avoid) {
  for (let tries = 0; tries < 300; tries++) {
    const b = blocks[Math.floor(Math.random() * blocks.length)];
    if (!ADDR_OK.has(b.kind)) continue;
    const side = Math.floor(Math.random() * 4);
    if (!b.road[side]) continue;
    const p = sidewalkPoint(b, side, 0.3 + Math.random() * 0.4);
    // 往路缘方向挪 0.8 米，便于停车
    const out = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
    p.x += out[0] * 0.8; p.z += out[1] * 0.8;
    const dd = Math.abs(p.x - x) + Math.abs(p.z - z);
    if (dd < minD || dd > maxD) continue;
    if (avoid && Math.abs(p.x - avoid.x) + Math.abs(p.z - avoid.z) < minD * 0.5) continue;
    p.road = { x: p.x + out[0] * 5.5, z: p.z + out[1] * 5.5 };
    p.district = districtAt(p.x, p.z);
    return p;
  }
  const b = blocks.find(o => o.kind === 'mid') || blocks[0];
  return Object.assign(sidewalkPoint(b, 0, 0.5), { road: { x: b.cx, z: b.bz0 - 4 }, district: districtAt(b.cx, b.bz0) });
}
