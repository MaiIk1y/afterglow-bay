// 北部山区：别墅（平台、泳池、露台、车道）、山顶天文台、电视塔、望海台、山林和石头。
// layoutHills 只算数据（固定种子，不影响城里的随机数），最后把地形烘焙好；buildHills 建网格。
import { bakeTerrain, terrainH, naturalH, terrainSlope, terrainGeometries } from './terrain.js';
import { BOUNDS } from './const.js';
import { CITY } from './city.js';
import { mulberry32 } from './util.js';
import { GeoBuilder, BOX0, inst, CHUNKS } from './geo.js';
import { std, vcMat, pavingMat, poolMat, terrainMat, haloMat } from './materials.js';
const T = window.THREE;

const WALLS = [0xefebe3, 0xefebe3, 0xe6dfd0, 0xd9d6cf, 0xd6c6a6, 0x55575b, 0xb9b2a6];
const LEAF = [0xffffff, 0xf0f4e6, 0xe8f0dc, 0xf6f0e0];

// col(x0, z0, x1, z1, top, y0)：world.js 的碰撞盒
export function layoutHills(L, net, col) {
  const R = mulberry32(51515);
  const r = (a, b) => a + R() * (b - a);
  const pk = a => a[Math.floor(R() * a.length)];
  const H = { villas: [], pools: [], decks: [], drives: [], ramps: [], rails: [], rocks: [], benches: [], scopes: [] };
  L.hill = H;
  const hillEdges = net.edges.filter(e => e.hill);
  const N = net.hillNodes, node = k => net.nodes[N[k]];
  const plats = [], rects = [];
  const reserve = (rc, m = 0) => rects.push({ x0: rc.x0 - m, z0: rc.z0 - m, x1: rc.x1 + m, z1: rc.z1 + m });
  const overlaps = (a, m) => rects.some(b => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.z0 < b.z1 + m && a.z1 > b.z0 - m);

  // ---- 断头路的回车场 ----
  for (const k of ['OBS', 'TV', 'WV']) {
    const n = node(k), b = n.bulb;
    plats.push({ x: b.x, z: b.z, r: b.r + 2.5, y: n.y - 0.05, blend: 12 });
    reserve({ x0: b.x - b.r, z0: b.z - b.r, x1: b.x + b.r, z1: b.z + b.r }, 4);
  }

  // ---- 山顶天文台：回车场西边一块圆形广场，圆顶主楼、玻璃展厅、南边看城市的观景台 ----
  {
    const n = node('OBS'), y = n.y;
    const cx = n.bulb.x - 24, cz = n.bulb.z - 1;
    H.obs = { x: cx, z: cz, y, r: 26 };
    plats.push({ x: cx, z: cz, r: 27, y: y - 0.05, blend: 14 });
    reserve({ x0: cx - 27, z0: cz - 27, x1: cx + 27, z1: cz + 27 }, 4);
    // 圆顶（碰撞用方盒近似）
    H.obs.dome = { x: cx - 6, z: cz - 6, r: 8.5, h: 8 };
    col(cx - 6 - 8.5, cz - 6 - 8.5, cx - 6 + 8.5, cz - 6 + 8.5, y + 16, y - 1);
    // 展厅：玻璃体块（别墅的外墙材质），在圆顶东南边
    L.bld.villa.push({ x: cx + 5, z: cz + 6, w: 22, d: 10, h: 5.2, base: y + 0.1, c: 0xe9e6df, kind: 'villa', fid: 2 });
    col(cx + 5 - 11, cz + 6 - 5, cx + 5 + 11, cz + 6 + 5, y + 5.3, y - 1);
    // 南边观景台的栏杆（广场边上）和望远镜
    for (let a = 0.2; a < Math.PI - 0.2; a += 0.12) H.rails.push({ x: cx + Math.cos(a) * 25.6, z: cz + Math.sin(a) * 25.6, y, ry: Math.PI / 2 - a, len: 3.15 });
    for (const a of [0.9, 1.57, 2.25]) H.scopes.push({ x: cx + Math.cos(a) * 24, z: cz + Math.sin(a) * 24, y, ry: Math.PI / 2 - a });
    for (const a of [0.6, 2.55]) H.benches.push({ x: cx + Math.cos(a) * 21.5, z: cz + Math.sin(a) * 21.5, y, ry: -a + Math.PI / 2 });
    L.signs.push({ text: '云顶天文台', sub: 'CLOUDTOP OBSERVATORY', x: cx + 5, y: y + 4.3, z: cz + 11.06, w: 8, h: 1.4, ry: 0, bg: '#1d2a36', fg: '#f4e9d0' });
    L.places.observatory = { x: cx, z: cz, y };
    for (const a of [0.0, 1.05, 2.1, 3.14, 4.2, 5.25]) L.lamps.push({ x: cx + Math.cos(a) * 22, z: cz + Math.sin(a) * 22, y, dx: -Math.cos(a), dz: -Math.sin(a) });
  }

  // ---- 电视塔：回车场北边，塔基一圈平台和围栏 ----
  {
    const n = node('TV'), y = n.y;
    const cx = n.bulb.x, cz = n.bulb.z - 24;
    H.tv = { x: cx, z: cz, y, top: y + 112, pod: y + 76 };
    plats.push({ x: cx, z: cz, r: 15, y: y - 0.05, blend: 12 });
    reserve({ x0: cx - 16, z0: cz - 16, x1: cx + 16, z1: cz + 16 }, 4);
    col(cx - 3.4, cz - 3.4, cx + 3.4, cz + 3.4, y + 112, y - 1);
    // 塔顶天线上的航空障碍灯（details.js 按 props 里的细杆加红灯）
    L.props.push({ x: cx, y: y + 112, z: cz, w: 0.6, h: 14, d: 0.6, c: 0xd8d8d8 });
    // 塔楼顶上四角也各有一盏（短杆 + 红灯）
    for (let a = 0.4; a < 6.2; a += Math.PI / 2) L.props.push({ x: cx + Math.cos(a) * 5.4, y: y + 85.2, z: cz + Math.sin(a) * 5.4, w: 0.25, h: 0.7, d: 0.25, c: 0xd8d8d8 });
    // 塔基广场边上一圈栏杆，南边朝回车场留个口
    for (let a = 0; a < Math.PI * 2 - 0.01; a += Math.PI / 14) {
      if (Math.abs(a - Math.PI / 2) < 0.42) continue;
      H.rails.push({ x: cx + Math.cos(a) * 14.2, z: cz + Math.sin(a) * 14.2, y, ry: Math.PI / 2 - a, len: 3.25 });
    }
    L.signs.push({ text: '晚霞湾电视塔', sub: 'AFTERGLOW TV TOWER', x: cx, y: y + 3.3, z: cz + 7.46, w: 5, h: 1.0, ry: 0, bg: '#f4f1ea', fg: '#a3261c' });
    col(cx - 4, cz + 3.4, cx + 4, cz + 7.4, y + 4, y - 1);
    L.places.tvtower = { x: cx, z: cz, y };
    for (const a of [0.8, 2.35]) L.lamps.push({ x: cx + Math.cos(a) * 12, z: cz + Math.sin(a) * 12, y, dx: -Math.cos(a), dz: -Math.sin(a) });
  }

  // ---- 望海台：回车场西边一块木平台，伸向悬崖 ----
  {
    const n = node('WV'), y = n.y;
    const x1 = n.bulb.x - n.bulb.r + 1, cz = n.bulb.z;
    const dk = { x0: x1 - 16, z0: cz - 6, x1, z1: cz + 6, y: y + 0.35, wood: true };
    H.decks.push(dk);
    H.view = { x: (dk.x0 + dk.x1) / 2, z: cz, y };
    plats.push({ x0: dk.x0 - 2, z0: dk.z0 - 2, x1: dk.x1 + 2, z1: dk.z1 + 2, y: y - 0.05, blend: 10 });
    reserve(dk, 4);
    col(dk.x0, dk.z0, dk.x1, dk.z1, y + 0.4, y - 1);
    // 三面栏杆
    for (let x = dk.x0 + 1; x < dk.x1 - 0.5; x += 2) { H.rails.push({ x, z: dk.z0 + 0.1, y: dk.y, ry: 0, len: 2 }); H.rails.push({ x, z: dk.z1 - 0.1, y: dk.y, ry: 0, len: 2 }); }
    for (let z = dk.z0 + 1; z < dk.z1 - 0.5; z += 2) H.rails.push({ x: dk.x0 + 0.1, z, y: dk.y, ry: Math.PI / 2, len: 2 });
    col(dk.x0 - 0.3, dk.z0 - 0.3, dk.x0 + 0.3, dk.z1 + 0.3, dk.y + 1.1, y - 1);
    col(dk.x0, dk.z0 - 0.3, dk.x1, dk.z0 + 0.3, dk.y + 1.1, y - 1);
    col(dk.x0, dk.z1 - 0.3, dk.x1, dk.z1 + 0.3, dk.y + 1.1, y - 1);
    H.scopes.push({ x: dk.x0 + 1.2, z: cz - 2.5, y: dk.y, ry: -Math.PI / 2 }, { x: dk.x0 + 1.2, z: cz + 2.5, y: dk.y, ry: -Math.PI / 2 });
    H.benches.push({ x: dk.x0 + 6, z: cz, y: dk.y, ry: Math.PI / 2 });
    L.signs.push({ text: '望海台', sub: 'SEA VIEW POINT', x: dk.x1 - 0.5, y: dk.y + 2.2, z: dk.z0 - 0.9, w: 3.2, h: 1.1, ry: 0, bg: '#3a2a1c', fg: '#f4e9d0' });
    L.places.viewpoint = { x: H.view.x, z: cz, y };
    L.lamps.push({ x: dk.x1 + 1, z: dk.z0 - 1, y, dx: 0, dz: 1 }, { x: dk.x1 + 1, z: dk.z1 + 1, y, dx: 0, dz: -1 });
  }

  // ---- 别墅：沿盘山路每隔一段找块地，平台和路面一样高，门朝马路，背面玻璃、露台和泳池 ----
  const inPlay = rc => rc.x0 > BOUNDS.x0 + 30 && rc.x1 < BOUNDS.x1 - 25 && rc.z0 > BOUNDS.z0 + 25 && rc.z1 < CITY.northZ - 30;
  for (const e of hillEdges) {
    if (e.len < 100) continue;
    let u = e.ra + r(35, 55);
    while (u < e.len - e.rb - 35) {
      const P = net.pointAt(e, u);
      let done = false;
      for (const side of R() < 0.5 ? [1, -1] : [-1, 1]) {
        const ox = -P.tz * side, oz = P.tx * side;
        const ax = Math.abs(ox) > Math.abs(oz) ? [Math.sign(ox), 0] : [0, Math.sign(oz)];
        const Wd = r(27, 33), D = r(25, 30);
        // 平台是正南正北的长方形，路是斜的就得多让一点，不然靠路的那个角会压到路上
        const cosT = Math.abs(ox * ax[0] + oz * ax[1]), sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
        const off = D / 2 + (e.hw + 2.2 + (Wd / 2) * sinT) / cosT;
        const cx = P.x + ax[0] * off, cz = P.z + ax[1] * off;
        const hx = ax[0] ? D / 2 : Wd / 2, hz = ax[0] ? Wd / 2 : D / 2;
        const rc = { x0: cx - hx, z0: cz - hz, x1: cx + hx, z1: cz + hz };
        if (!inPlay(rc) || overlaps(rc, 9)) continue;
        let ok = true;
        for (const fx of [0, 0.25, 0.5, 0.75, 1]) for (const fz of [0, 0.25, 0.5, 0.75, 1]) {
          if (!ok) break;
          const x = rc.x0 + (rc.x1 - rc.x0) * fx, z = rc.z0 + (rc.z1 - rc.z0) * fz;
          // 自己这条路（同一段弯道附近）留出路肩；别的路、同一条路的上下层弯道离远点
          const q1 = net.nearest(x, z, 40, { ok: g => g !== e });
          if (q1 && q1.d - q1.e.hw < 12) ok = false;
          const q2 = net.nearest(x, z, 40, { ok: g => g === e });
          if (q2 && q2.d - e.hw < (Math.abs(q2.u - u) < 45 ? 1.2 : 12)) ok = false;
          if (Math.abs(naturalH(x, z) - P.y) > 8.5) ok = false;
        }
        if (!ok) continue;
        reserve(rc);
        plats.push({ x0: rc.x0, z0: rc.z0, x1: rc.x1, z1: rc.z1, y: P.y - 0.05, blend: 9 });
        const v = { rc, y: P.y, ax, Wd, D, cx, cz, e, u };
        // 房子的大小、车库在哪边先定下来：车道要从路边接到车库门口，地形烘焙要把车道压出来
        v.wa = r(15, Math.min(19, Wd - 6)); v.aoff = r(-1.5, 1.5); v.gs = R() < 0.5 ? -1 : 1;
        v.ga = v.aoff + v.gs * (v.wa / 2 + 3.1);
        v.garage = Math.abs(v.ga) + 3.1 < Wd / 2 - 0.8;
        v.da = v.garage ? v.ga : v.aoff + v.gs * (v.wa / 2 - 2.6);
        const F = frame(v);
        let b0 = -1;
        for (let b = 0; b > -30; b -= 0.5) {
          const [x, z] = F.W(v.da, b), q = net.nearest(x, z, 30, { ok: g => g === e });
          if (q && q.d < e.hw - 0.4) { b0 = b; v.ys = q.y; break; }
        }
        v.b0 = b0; if (v.ys === undefined) v.ys = P.y;
        H.villas.push(v);
        done = true;
        break;
      }
      u += done ? r(60, 85) : 10;
    }
  }

  // ---- 烘焙地形（路面、平台、别墅车道都压平） ----
  const roads = [];
  for (const e of net.edges) {
    if (!e.pts.some(p => p[2] < -5)) continue;
    if (!e.deck) { roads.push({ pts: e.pts, hw: e.hw }); continue; }
    // 快速路：只压平贴着地面的那几段；高出自然地形 1 米以上的是桥，桥下的地形不动
    let run = [];
    for (const p of e.pts) {
      if (p[1] - naturalH(p[0], p[2]) < 1.0) run.push(p);
      else { if (run.length >= 2) roads.push({ pts: run, hw: e.hw }); run = []; }
    }
    if (run.length >= 2) roads.push({ pts: run, hw: e.hw });
  }
  for (const v of H.villas) {
    const F = frame(v), [sx, sz] = F.W(v.da, v.b0), [ex, ez] = F.W(v.da, 0.6);
    roads.push({ pts: [[sx, v.ys, sz], [ex, v.y, ez]], hw: 2.9 });
  }
  bakeTerrain(roads, plats);

  // ---- 别墅的房子 ----
  // 局部坐标：a 沿马路方向，b 从路边往里（ax 方向）；fid：门朝哪面（0 = -z、1 = +x、2 = +z、3 = -x）
  for (const v of H.villas) {
    const { rc, y, ax, Wd, D, wa, aoff } = v;
    const { W, box, alongX } = frame(v);
    const fid = ax[0] > 0 ? 3 : ax[0] < 0 ? 1 : ax[1] > 0 ? 0 : 2;
    const wall = pk(WALLS), base = y + 0.1;
    const db = r(10, 12);
    const front = r(7.5, 9);
    const g = box(aoff - wa / 2, aoff + wa / 2, front, front + db);
    const add = (bx, h, b0, flags, c = wall) => {
      L.bld.villa.push({ x: (bx.x0 + bx.x1) / 2, z: (bx.z0 + bx.z1) / 2, w: bx.x1 - bx.x0, d: bx.z1 - bx.z0, h, base: b0, c, kind: 'villa', fid: flags });
      col(bx.x0, bx.z0, bx.x1, bx.z1, b0 + h, b0 > y + 1 ? b0 : y - 1);
    };
    add(g, 3.4, base, fid);
    // 二楼：窄一点，往后挑出来
    const wa2 = wa - r(2.5, 5), db2 = db - r(0, 2), sh = r(-2, 2), back = r(1.2, 2.6);
    add(box(aoff + sh - wa2 / 2, aoff + sh + wa2 / 2, front + back, front + back + db2), 3.2, base + 3.4, fid, R() < 0.3 ? pk(WALLS) : wall);
    // 车库：一侧单层
    const { ga, da } = v;
    if (v.garage) add(box(ga - 3.1, ga + 3.1, front, front + 7), 3.1, base, fid, wall);
    // 车道：平台上一段平的到车库门口，平台外面一段斜坡接到路边
    H.drives.push(Object.assign(box(da - 2.6, da + 2.6, 0, front), { y }));
    {
      const [sx, sz] = W(da, v.b0), [ex, ez] = W(da, 0);
      const len = Math.hypot(ex - sx, ez - sz);
      if (len > 0.3) H.ramps.push({ x: (sx + ex) / 2, z: (sz + ez) / 2, y: (v.ys + y) / 2, len: len + 0.4, w: 5.2, ry: Math.atan2(ax[0], ax[1]), rx: -Math.atan2(y - v.ys, len), c: 0xaaa69d });
    }
    if (R() < 0.55) {
      const [px, pz] = W(da, 3.6);
      L.parking.push({ x: px, z: pz, h: Math.atan2(-ax[0], -ax[1]) + (R() < 0.5 ? Math.PI : 0), y });
    }
    // 后院：露台和泳池
    const rear = D - (front + db);
    if (rear > 6.2) {
      H.decks.push(Object.assign(box(aoff - wa / 2, aoff + wa / 2, front + db, front + db + Math.min(3.2, rear - 0.6)), { y: y + 0.06 }));
      const pw = r(8, Math.min(12, wa - 1)), pa = aoff + r(-1, 1);
      const pb = front + db + 3.4;
      const pd = Math.min(4.2, rear - 4.0);
      if (pd > 2.4) {
        const pb0 = box(pa - pw / 2, pa + pw / 2, pb, pb + pd);
        H.pools.push(Object.assign(pb0, { y }));
        col(pb0.x0, pb0.z0, pb0.x1, pb0.z1, y + 0.85, y - 1);
      }
    }
    // 背面往下是坡，就在平台边上装玻璃栏杆
    const [bx, bz] = W(0, D + 3);
    if (naturalH(bx, bz) < y - 2.5) {
      for (let a = -Wd / 2 + 1; a < Wd / 2 - 0.5; a += 2) {
        const [x, z] = W(a, D - 0.3);
        H.rails.push({ x, z, y, ry: alongX ? 0 : Math.PI / 2, len: 2, glass: true });
      }
      const rb = box(-Wd / 2, Wd / 2, D - 0.6, D);
      col(rb.x0, rb.z0, rb.x1, rb.z1, y + 1.1, y - 1);
    }
    // 门口两盏矮灯（平台边上，车道两边）
    for (const s of [-1, 1]) { const [x, z] = W(da + s * 3.4, 0.7); H.benches.push({ x, z, y, lamp: true }); }
  }

  // ---- 山林：成片的树林和草坡；路、平台、沙滩、陡崖上不长树 ----
  const inRect = (x, z, m) => rects.some(b => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
  let nT = 0;
  for (let k = 0; k < 9000 && nT < 1500; k++) {
    const x = r(-58, 1440), z = r(-480, -24);
    const h = terrainH(x, z);
    if (!(h > 1.0)) continue;
    const sl = terrainSlope(x, z), sm = sl ? Math.hypot(sl[0], sl[1]) : 0;
    if (sm > 0.62) continue;
    const dense = fbmLike(x, z);
    if (R() > (dense > 0.56 ? 1 : dense > 0.48 ? 0.3 : 0.035)) continue;
    if (inRect(x, z, 3)) continue;
    const q = net.nearest(x, z, 24);
    if (q && q.d - q.e.hw < 3.5) continue;
    const inB = z > BOUNDS.z0 + 2 && x < BOUNDS.x1 - 2;
    if (R() < 0.25 + 0.6 * Math.min(1, Math.max(0, (h - 18) / 40))) {
      L.pines.push({ x, y: h - 0.2, z, s: r(0.9, 1.7), c: pk(LEAF) });
      if (inB) col(x - 0.35, z - 0.35, x + 0.35, z + 0.35, h + 4, h - 2);
    } else {
      L.trees.push({ x, y: h - 0.25, z, s: r(1.0, 1.7), c: pk([0xffffff, 0xeef0dc, 0xf2ead2, 0xe2ead0]) });
      if (inB) col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, h + 4, h - 2);
    }
    nT++;
  }
  // ---- 石头：陡坡和崖边 ----
  for (let k = 0; k < 4000 && H.rocks.length < 260; k++) {
    const x = r(-64, 1400), z = r(-460, -22);
    const h = terrainH(x, z);
    if (!(h > -0.5)) continue;
    const sl = terrainSlope(x, z), sm = sl ? Math.hypot(sl[0], sl[1]) : 0;
    if (sm < 0.35 && R() > 0.04) continue;
    if (inRect(x, z, 2)) continue;
    const q = net.nearest(x, z, 20);
    if (q && q.d - q.e.hw < 2.5) continue;
    const s = r(0.6, sm > 0.5 ? 3.2 : 1.6);
    H.rocks.push({ x, y: h - s * 0.3, z, s, ry: r(0, 6.28), c: pk([0xffffff, 0xe8e2d8, 0xd8d4cc]) });
    if (s > 1.4 && z > BOUNDS.z0) col(x - s * 0.6, z - s * 0.6, x + s * 0.6, z + s * 0.6, h + s * 0.7, h - 2);
  }
  return H;
}

// 别墅地块的局部坐标：a 沿马路方向，b 从平台靠马路的边往里（ax 方向）
function frame(v) {
  const { rc, ax } = v, alongX = ax[1] !== 0;
  const nearX = ax[0] > 0 ? rc.x0 : rc.x1, nearZ = ax[1] > 0 ? rc.z0 : rc.z1;
  const W = (a, b) => alongX ? [v.cx + a, nearZ + ax[1] * b] : [nearX + ax[0] * b, v.cz + a];
  const box = (a0, a1, b0, b1) => {
    const [x0, z0] = W(a0, b0), [x1, z1] = W(a1, b1);
    return { x0: Math.min(x0, x1), z0: Math.min(z0, z1), x1: Math.max(x0, x1), z1: Math.max(z0, z1) };
  };
  return { W, box, alongX };
}

// 和地形着色器里灌木斑块差不多的一个 JS 噪声（成片的树林）
function fbmLike(x, z) {
  const f = (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j;
    const hh = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
    const a = hh(i, j), b = hh(i + 1, j), c = hh(i, j + 1), d = hh(i + 1, j + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return 0.5 * f(x / 70, z / 70) + 0.3 * f(x / 31 + 7.1, z / 31 + 3.3) + 0.2 * f(x / 13 + 1.7, z / 13 + 9.9);
}

// ---------- 网格 ----------
export function buildHills(scene, L) {
  const H = L.hill;
  // 地形
  const tm = terrainMat();
  for (const g of terrainGeometries(T, 384)) {
    const m = new T.Mesh(g, tm);
    m.receiveShadow = true;
    scene.add(m);
    CHUNKS.push(m);
  }
  // 车道（水泥）、露台和观景台（木板 / 石材）、泳池
  const driveM = std(0xffffff, 0.88);
  inst(scene, BOX0, driveM, H.ramps, (o, d) => { o.rotation.order = 'YXZ'; o.rotation.set(d.rx, d.ry, 0); o.position.set(d.x, d.y - 0.08, d.z); o.scale.set(d.w, 0.1, d.len); }, false, true);
  inst(scene, BOX0, driveM, H.drives.map(d => ({ x: (d.x0 + d.x1) / 2, z: (d.z0 + d.z1) / 2, w: d.x1 - d.x0, d: d.z1 - d.z0, y: d.y, c: 0xaaa69d })), (o, d) => { o.position.set(d.x, d.y - 0.04, d.z); o.scale.set(d.w, 0.1, d.d); }, false, true);
  inst(scene, BOX0, pavingMat(), H.decks.map(d => ({ x: (d.x0 + d.x1) / 2, z: (d.z0 + d.z1) / 2, w: d.x1 - d.x0, d: d.z1 - d.z0, y: d.y, c: d.wood ? 0xa8845c : 0xcdbfa6 })), (o, d) => { o.position.set(d.x, d.y - 0.3, d.z); o.scale.set(d.w, 0.36, d.d); }, false, true);
  inst(scene, BOX0, std(0xd9d4c8, 0.7), H.pools.map(p => ({ x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, w: p.x1 - p.x0 + 0.8, d: p.z1 - p.z0 + 0.8, y: p.y })), (o, p) => { o.position.set(p.x, p.y - 0.05, p.z); o.scale.set(p.w, 0.45, p.d); }, false, true);
  inst(scene, BOX0, poolMat(), H.pools.map(p => ({ x: (p.x0 + p.x1) / 2, z: (p.z0 + p.z1) / 2, w: p.x1 - p.x0, d: p.z1 - p.z0, y: p.y })), (o, p) => { o.position.set(p.x, p.y + 0.3, p.z); o.scale.set(p.w, 0.11, p.d); }, false, false);
  // 石头
  inst(scene, new T.DodecahedronGeometry(1, 1).scale(1, 0.62, 0.85), std(0x8b8478, 0.92), H.rocks, (o, k) => { o.position.set(k.x, k.y, k.z); o.rotation.y = k.ry; o.scale.setScalar(k.s); }, true, true);

  // ---- 静态的东西合成一个网格：天文台、电视塔、栏杆、长椅、望远镜、矮灯 ----
  const S = new GeoBuilder();
  const cyl = new T.CylinderGeometry(1, 1, 1, 20), cyl8 = new T.CylinderGeometry(1, 1, 1, 8);
  const lampsG = [];
  for (const rl of H.rails) {
    const c = Math.cos(rl.ry), s = Math.sin(rl.ry);
    if (rl.glass) {
      S.box(rl.x, rl.y + 0.55, rl.z, rl.len, 1.0, 0.04, 0xa8c4cc, 0, rl.ry);
      S.box(rl.x, rl.y + 1.08, rl.z, rl.len, 0.06, 0.08, 0x7c8186, 0, rl.ry);
    } else if (rl.fence) {
      S.box(rl.x, rl.y + 1.1, rl.z, rl.len, 2.2, 0.05, 0x6f757a, 0, rl.ry);
      S.geo(cyl8, rl.x + c * rl.len / 2, rl.y + 1.15, rl.z - s * rl.len / 2, 0.06, 2.3, 0.06, 0x5d6266);
    } else {
      S.box(rl.x, rl.y + 1.02, rl.z, rl.len, 0.07, 0.09, 0x4a4f54, 0, rl.ry);
      S.box(rl.x, rl.y + 0.55, rl.z, rl.len, 0.04, 0.04, 0x4a4f54, 0, rl.ry);
      S.geo(cyl8, rl.x + c * rl.len / 2, rl.y + 0.52, rl.z - s * rl.len / 2, 0.05, 1.05, 0.05, 0x3e4247);
    }
  }
  for (const b of H.benches) {
    if (b.lamp) { S.geo(cyl8, b.x, b.y + 0.4, b.z, 0.09, 0.8, 0.09, 0x3a3d40); S.box(b.x, b.y + 0.84, b.z, 0.22, 0.1, 0.22, 0xffe2b0, 1); lampsG.push({ x: b.x, y: b.y + 0.85, z: b.z, c: 0xffd9a8, s: 1.6 }); continue; }
    S.box(b.x, b.y + 0.45, b.z, 1.8, 0.08, 0.5, 0x7a5a3c, 0, b.ry);
    S.box(b.x, b.y + 0.22, b.z, 1.6, 0.44, 0.4, 0x3e4247, 0, b.ry);
  }
  for (const sc of H.scopes) {
    S.geo(cyl8, sc.x, sc.y + 0.6, sc.z, 0.07, 1.2, 0.07, 0x5a6066);
    S.box(sc.x, sc.y + 1.25, sc.z, 0.28, 0.24, 0.5, 0x2f6f8a, 0, sc.ry, -0.15);
  }
  if (H.obs) {
    const o = H.obs, d = o.dome;
    // 圆形广场：一圈石材铺面
    S.geo(cyl, o.x, o.y - 0.1, o.z, o.r, 0.24, o.r, 0xbdb3a2);
    // 主楼：圆柱形的鼓座 + 檐口
    S.geo(cyl, d.x, o.y + 3.6, d.z, d.r - 0.4, 7.2, d.r - 0.4, 0xe9e4d8);
    S.geo(cyl, d.x, o.y + 7.35, d.z, d.r + 0.2, 0.5, d.r + 0.2, 0xd2ccbf);
    // 圆顶上一道观测缝
    S.box(d.x, o.y + 12.2, d.z + 1.5, 1.1, 0.3, d.r * 1.3, 0x1b1d20, 0, 0, -0.35);
    // 门口台阶
    S.box(d.x + 4, o.y + 0.25, d.z + 7.6, 6, 0.5, 2.4, 0xc9c2b4);
  }
  if (H.tv) {
    const t = H.tv;
    // 塔身：下粗上细的混凝土筒，分几节
    const segs = 6;
    for (let k = 0; k < segs; k++) {
      const y0 = t.y + (k * (t.pod - t.y)) / segs, y1 = t.y + ((k + 1) * (t.pod - t.y)) / segs;
      const r0 = 3.4 - (k / segs) * 1.3;
      S.geo(cyl, t.x, (y0 + y1) / 2, t.z, r0, y1 - y0, r0, k % 2 ? 0xd9d6d0 : 0xe4e1da);
    }
    // 塔楼：观景层（玻璃）夹在两圈混凝土之间
    S.geo(cyl, t.x, t.pod + 0.8, t.z, 8.5, 1.6, 8.5, 0xd6d3cc);
    S.geo(cyl, t.x, t.pod + 3.4, t.z, 8.0, 3.6, 8.0, 0x2c3a44);
    S.geo(cyl, t.x, t.pod + 6.0, t.z, 8.8, 1.6, 8.8, 0xd6d3cc);
    S.geo(cyl, t.x, t.pod + 8.0, t.z, 6.0, 2.4, 6.0, 0xcfccc5);
    // 上面一段细筒和红白相间的天线
    S.geo(cyl, t.x, (t.pod + 9.2 + t.top - 12) / 2, t.z, 1.4, t.top - 12 - t.pod - 9.2, 1.4, 0xdedbd4);
    for (let k = 0; k < 6; k++) S.geo(cyl8, t.x, t.top - 12 + k * 2 + 1, t.z, 0.55, 2, 0.55, k % 2 ? 0xc42a20 : 0xf2f0ea);
    // 塔基广场（石材铺面）和入口小楼：玻璃门、雨棚
    S.geo(cyl, t.x, t.y - 0.1, t.z, 14.6, 0.24, 14.6, 0xbdb3a2);
    S.geo(cyl, t.x, t.y + 0.2, t.z, 4.2, 0.4, 4.2, 0xa9a397);
    S.box(t.x, t.y + 2, t.z + 5.4, 8, 4, 4, 0xbfb9ad);
    S.box(t.x, t.y + 4.05, t.z + 5.4, 8.3, 0.18, 4.3, 0xd8d4cc);
    S.box(t.x, t.y + 1.25, t.z + 7.42, 2.6, 2.5, 0.06, 0x1d2730);
    S.box(t.x, t.y + 1.25, t.z + 7.45, 0.06, 2.5, 0.04, 0x8a8f94);
    S.box(t.x, t.y + 2.62, t.z + 8.05, 4.2, 0.14, 1.3, 0xd8d4cc);
    for (const s of [-1, 1]) S.box(t.x + s * 3.2, t.y + 1.25, t.z + 7.43, 1.3, 1.2, 0.05, 0x26323c);
  }
  const m = new T.Mesh(S.build(), vcMat('static'));
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  // 天文台的金属圆顶
  if (H.obs) {
    const o = H.obs, d = o.dome;
    const dome = new T.Mesh(new T.SphereGeometry(d.r, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2), std(0xc3c6c8, 0.32, 0.85));
    dome.position.set(d.x, o.y + 7.6, d.z);
    dome.castShadow = true; dome.receiveShadow = true;
    scene.add(dome);
  }
  // 电视塔观景层的灯光、矮灯的光晕（夜里）
  if (H.tv) for (let a = 0; a < Math.PI * 2 - 0.01; a += Math.PI / 6) lampsG.push({ x: H.tv.x + Math.cos(a) * 8.3, y: H.tv.pod + 3.4, z: H.tv.z + Math.sin(a) * 8.3, c: 0xffe0b8, s: 4 });
  inst(scene, new T.PlaneGeometry(1, 1), haloMat(), lampsG, (o, l) => { o.position.set(l.x, l.y, l.z); o.scale.setScalar(l.s); }, false, false);
}
