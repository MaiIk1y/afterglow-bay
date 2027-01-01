// 北部山区：别墅（平台、泳池、露台、车道）、山顶天文台、电视塔、望海台、山林和石头。
// layoutHills 只算数据（固定种子，不影响城里的随机数），最后把地形烘焙好；buildHills 建网格。
import { bakeTerrain, terrainH, naturalH, terrainSlope, terrainGeometries, TCELL } from './terrain.js';
import { settleRoads, banks } from './hillroad.js';
import { layoutGuard, buildGuard } from './guard.js';
import { BOUNDS } from './const.js';
import { CITY } from './city.js';
import { mulberry32 } from './util.js';
import { GeoBuilder, BOX0, inst, CHUNKS } from './geo.js';
import { std, vcMat, pavingMat, terrainMat, haloMat, grassMat, padMat } from './materials.js';
import { planVilla, villaFrame, villaWater, villaPoolKit } from './houses.js';
const T = window.THREE;

const LEAF = [0xffffff, 0xf0f4e6, 0xe8f0dc, 0xf6f0e0];

// col(x0, z0, x1, z1, top, y0)：world.js 的碰撞盒
export function layoutHills(L, net, col) {
  const R = mulberry32(51515);
  const r = (a, b) => a + R() * (b - a);
  const pk = a => a[Math.floor(R() * a.length)];
  const H = { villas: [], pools: [], decks: [], drives: [], ramps: [], rails: [], rocks: [], benches: [], scopes: [], lawns: [], slabs: [], pads: [] };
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
    // 云顶车会的阿弯：站在天文台门口的回车场边上（漂移赛在 drift.js）
    L.places.givers.push({ id: 'drift', name: '云顶车会 · 阿弯', who: '阿弯', x: 264.8, z: -292.2, y: y, h: Math.PI / 2 + 0.5, color: 0xff8a3c });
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
    const dk = { x0: x1 - 16, z0: cz - 6, x1, z1: cz + 6, y: y + 0.10, wood: true };
    H.decks.push(dk); H.pads.push({ x0: dk.x0, z0: dk.z0, x1: dk.x1, z1: dk.z1, y: dk.y + 0.06 });
    H.view = { x: (dk.x0 + dk.x1) / 2, z: cz, y };
    plats.push({ x0: dk.x0 - 2, z0: dk.z0 - 2, x1: dk.x1 + 2, z1: dk.z1 + 2, y: y - 0.05, blend: 10 });
    reserve(dk, 4);
    // 口上一排木桩：人走得过去，车开不上来
    for (let q = -4.8; q < 5; q += 2.4) { L.props.push({ x: dk.x1 - 0.2, y, z: cz + q, w: 0.24, h: 0.85, d: 0.24, c: 0x6a5138 }); col(dk.x1 - 0.32, cz + q - 0.12, dk.x1 - 0.08, cz + q + 0.12, y + 0.85, y - 1); }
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
    L.places.lookout = { x: dk.x0 + 9, z: cz + 2, y: dk.y + 0.07, h: -Math.PI / 2 };      // 专车下客：站在平台上，面朝大海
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
        const v = { rc, y: P.y, ax, Wd, D, cx, cz, e, u };
        // 以前在这里定房子大小，留着这几次随机数，地块的位置才不会变
        const wa = r(15, Math.min(19, Wd - 6)); r(-1.5, 1.5); if (wa) R();
        H.villas.push(v);
        done = true;
        break;
      }
      u += done ? r(60, 85) : 10;
    }
  }

  // ---- 每块地挑一栋别墅（houses.js），车库门、步道、露台、泳池的位置先定下来，地形按这个压平 ----
  H.villas.forEach((v, i) => {
    planVilla(v, i ? H.villas[i - 1].k : -1);
    const F = villaFrame(v), f = v.full;
    plats.push({ x0: f.x0, z0: f.z0, x1: f.x1, z1: f.z1, y: v.y - 0.05, blend: 9 });
    reserve(f);
    // 从 a 处往马路那边找路边：[b, 路面高]
    v.edge = a => {
      for (let b = 0; b > -30; b -= 0.25) { const [x, z] = F.W(a, b), q = net.nearest(x, z, 30, { ok: g => g === v.e }); if (q && q.d < v.e.hw - 0.15) return [b, q.y]; }
      return [-1, v.y];
    };
    [v.b0, v.ys] = v.edge(v.da);
  });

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
    const F = villaFrame(v), at = (a, b, y) => { const [x, z] = F.W(a, b); return [x, y, z]; };
    roads.push({ pts: [at(v.da, v.b0, v.ys), at(v.da, 1.5, v.y)], hw: 2.9 });
    // 平台要真的平：一条条平行于马路的带子，从门前一直压到泳池外边
    for (let b = 7; ; b += 5) {
      const e = Math.min(b, v.end + 1.3);
      roads.push({ pts: [at(-v.Wd / 2 - 1, e, v.y), at(v.Wd / 2 + 1, e, v.y)], hw: 2.5 });
      if (e < b) break;
    }
  }
  bakeTerrain(roads, plats); settleRoads(net);

  // ---- 别墅：碰撞盒、能走上去的地面、地图上的轮廓、车道、步道、草坪、玻璃栏板 ----
  for (const v of H.villas) {
    const { W, box, alongX } = villaFrame(v), { M, P, pool: Q, seed } = v, y = v.y - 0.05, hw = v.Wd / 2;
    v.hard = []; v.keep = [];
    for (const [K, src] of [[P, M], [Q, villaPoolKit]]) {
      for (const q of src.solid) {
        const b = K.rect(q[0], q[1], q[2], q[3]), up = q[5] || 0;
        col(b.x0, b.z0, b.x1, b.z1, y + q[4], up ? y + up : v.y - 1);
        if (up < 1.5) v.hard.push(b);
        if (b.x1 - b.x0 > 2 && b.z1 - b.z0 > 2 && q[4] - up > 2) L.bld.villa.push({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, d: b.z1 - b.z0, h: q[4] - up, base: y + up, kind: 'villa', fid: v.fid, kit: true });
      }
      for (const q of src.pad) { const b = K.rect(q[0], q[1], q[2], q[3]); H.pads.push({ ...b, y: y + q[4] }); if (q[4] < 1) v.hard.push(b); }
    }
    // 泳池：水面以下当作慢慢变深的池底，人能走进去
    const w = villaWater(v);
    H.pads.push({ ...w, y, pool: 1 });
    H.pools.push(w);
    H.decks.push({ ...P.rect(M.rear[0], M.rear[1], -M.rear[2], -4.6), y, kit: true });
    // 车道：两块一排的水泥板，从路边铺到车库门口；步道：一块块石板
    const c = [0x969189, 0x84817b, 0x9f9787][Math.floor(seed * 3)], slab = (a0, a1, b0, b1, off) => H.slabs.push({ ...box(a0, a1, b0, b1), off, c, seed: Math.abs(Math.sin(a0 * 7.1 + b0 * 13.7 + seed * 99)), skirt: 0.14 });
    const b0 = v.b0 + 0.05, n = Math.round((v.gb - b0) / 1.9), dl = (v.gb - b0) / n;
    for (let i = 0; i < n; i++) for (const g of [-1, 1]) slab(v.da + (g < 0 ? -2.7 : 0.05), v.da + (g < 0 ? -0.05 : 2.7), b0 + dl * i, b0 + dl * (i + 1) - 0.08, 0.055);
    H.drives.push(Object.assign(box(v.da - 2.7, v.da + 2.7, 0, v.gb), { y: v.y }));
    v.keep.push(box(v.da - 3, v.da + 3, -3, v.gb));
    const [ea, eb] = v.ea, [e0] = v.edge(ea);
    if (Math.abs(ea - v.da) > 3.8) {
      const k = Math.round((eb - e0) / 0.98), kl = (eb - e0) / k;
      for (let i = 0; i < k; i++) slab(ea - 0.75, ea + 0.75, e0 + kl * i + 0.1, e0 + kl * (i + 1), 0.05);
      v.keep.push(box(ea - 0.9, ea + 0.9, -3, eb));
    }
    // 院子的地面：草坪，或者碎石；房子、露台、泳池底下挖空，靠马路那边顺着路边铺到头
    const ck = Math.floor(fr1(seed * 5.3) * 3), turf = fr1(seed * 31.7) < 0.68, list = turf ? H.lawns : H.slabs;
    const g = { off: 0.022, seed: fr1(seed * 17.3), c: turf ? [0x6a7543, 0x62713f, 0x727b47][ck] : [0x988a70, 0x8b8273, 0xa39478][ck], gravel: !turf };
    const holes = v.hard.filter(q => q.x1 - q.x0 > 1.2 && q.z1 - q.z0 > 1.2).map(q => ({ x0: q.x0 + 0.12, x1: q.x1 - 0.12, z0: q.z0 + 0.12, z1: q.z1 - 0.12 }));
    for (const q of cutOut(box(-hw + 0.25, hw - 0.25, 1.6, v.end - 0.15), holes)) list.push({ ...q, ...g });
    for (let i = 0, n = Math.ceil(v.Wd / 2.2), w = (v.Wd - 0.5) / n; i < n; i++) {
      const a0 = -hw + 0.25 + w * i, a1 = a0 + w, e0 = Math.max(-4, v.edge(a0)[0] + 0.45), e1 = Math.max(-4, v.edge(a1)[0] + 0.45);
      if (Math.min(e0, e1) > 1.5) continue;
      const [px, pz] = W(a0, e0), [qx, qz] = W(a1, e1), [ix, iz] = W(a0, e0 + 1), s = Math.sign((qx - px) * (iz - pz) - (qz - pz) * (ix - px)), nx = -(qz - pz) * s, nz = (qx - px) * s;
      list.push({ ...box(a0, a1, Math.min(e0, e1), 1.6), ...g, clip: [nx, nz, nx * px + nz * pz] });
    }
    if (fr1(seed * 7.9) < 0.55) {
      const [px, pz] = W(v.da, v.gb - 3.3);
      L.parking.push({ x: px, z: pz, h: Math.atan2(-v.ax[0], -v.ax[1]) + (fr1(seed * 3.3) < 0.5 ? Math.PI : 0), y: v.y, rich: 1 });
    }
    // 背面、侧面往下是坡，就在平台边上装玻璃栏板
    const low = (a, b) => { const [x, z] = W(a, b); return naturalH(x, z) < v.y - 2; };
    const rail = (a0, a1, r0, r1) => {
      const len = Math.hypot(a1 - a0, r1 - r0), k = Math.max(1, Math.round(len / 1.9)), side = a0 === a1;
      for (let i = 0; i < k; i++) { const [x, z] = W(a0 + (a1 - a0) * (i + 0.5) / k, r0 + (r1 - r0) * (i + 0.5) / k); H.rails.push({ x, z, y, ry: alongX !== side ? 0 : Math.PI / 2, len: len / k, glass: true }); }
      const b = side ? box(a0 - 0.12, a0 + 0.12, r0, r1) : box(a0, a1, r0 - 0.12, r0 + 0.12);
      col(b.x0, b.z0, b.x1, b.z1, y + 1.0, y - 1);
    };
    v.drop = low(0, v.end + 5) || low(-hw * 0.6, v.end + 5) || low(hw * 0.6, v.end + 5);
    if (v.drop) {
      rail(-hw + 0.45, hw - 0.45, v.end - 0.3, v.end - 0.3);
      for (const g of [-1, 1]) rail(g * (hw - 0.45), g * (hw - 0.45), v.te + 1.2, v.end - 0.3);
    }
    // 车道两边、步道口的矮灯
    for (const [a, b] of [[v.da - 3.25, 2.9], [v.da + 3.25, 2.9], [ea - 1.1, eb - 1.6]]) { const [x, z] = W(a, b), h = terrainH(x, z); H.benches.push({ x, z, y: h === h ? h : v.y, lamp: true }); }
  }

  // ---- 山林：成片的树林和草坡；路、平台、沙滩、陡崖上不长树 ----
  const inRect = (x, z, m) => rects.some(b => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
  // 每次试种用自己的随机数：以后改某一栋别墅，不会让整座山的树都挪位置
  const plant = (seed, tries, max, x0, x1, z0, z1) => {
    let nT = 0;
    for (let k = 0; k < tries && nT < max; k++) {
      const R = mulberry32(seed + k * 7919), r = (a, b) => a + R() * (b - a), pk = a => a[Math.floor(R() * a.length)];
      const x = r(x0, x1), z = r(z0, z1);
      const h = terrainH(x, z);
      if (!(h > 1.0)) continue;
      const sl = terrainSlope(x, z), sm = sl ? Math.hypot(sl[0], sl[1]) : 0;
      if (sm > 0.62) continue;
      const dense = fbmLike(x, z);
      if (R() > (dense > 0.56 ? 1 : dense > 0.48 ? 0.3 : 0.035)) continue;
      if (inRect(x, z, 3)) continue;
      const q = net.nearest(x, z, 24);
      if (q && q.d - q.e.hw < 3.5) continue;
      if (R() < 0.25 + 0.6 * Math.min(1, Math.max(0, (h - 18) / 40))) {
        L.pines.push({ x, y: h - 0.2, z, s: r(0.9, 1.7), c: pk(LEAF) });
        col(x - 0.35, z - 0.35, x + 0.35, z + 0.35, h + 4, h - 2);
      } else {
        L.trees.push({ x, y: h - 0.25, z, s: r(1.0, 1.7), c: pk([0xffffff, 0xeef0dc, 0xf2ead2, 0xe2ead0]) });
        col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, h + 4, h - 2);
      }
      nT++;
    }
  };
  // ---- 石头：陡坡、崖边、海边 ----
  const rocks = (seed, tries, max, x0, x1, z0, z1, coast = false) => {
    for (let k = 0, n = 0; k < tries && n < max; k++) {
      const R = mulberry32(seed + k * 7919), r = (a, b) => a + R() * (b - a), pk = a => a[Math.floor(R() * a.length)];
      const x = r(x0, x1), z = r(z0, z1);
      const h = terrainH(x, z);
      if (coast ? !(h > -2.4 && h < 1.6) : !(h > -0.5)) continue;
      const sl = terrainSlope(x, z), sm = sl ? Math.hypot(sl[0], sl[1]) : 0;
      if (!coast && sm < 0.35 && R() > 0.04) continue;
      if (inRect(x, z, 2)) continue;
      const q = net.nearest(x, z, 20);
      if (q && q.d - q.e.hw < 2.5) continue;
      const s = r(0.6, coast ? 2.8 : sm > 0.5 ? 3.2 : 1.6);
      H.rocks.push({ x, y: h - s * 0.3, z, s, ry: r(0, 6.28), c: pk([0xffffff, 0xe8e2d8, 0xd8d4cc]) });
      if (s > 1.4) col(x - s * 0.6, z - s * 0.6, x + s * 0.6, z + s * 0.6, h + s * 0.7, h - 2);
      n++;
    }
  };
  plant(51515, 9000, 1500, -58, 1440, -480, -24);
  rocks(90001, 4000, 260, -64, 1400, -460, -22);
  // 北岸、东岸（以前隐形墙外面的那一大片）
  plant(7151, 5200, 620, -50, 1860, -880, -480);
  plant(8263, 3600, 420, 1440, 1850, -480, 985);
  rocks(6007, 2600, 110, -50, 1860, -880, -460);
  rocks(6011, 9000, 120, -60, 1880, -965, -840, true);
  rocks(6013, 9000, 90, 1690, 1880, -840, 1000, true);
  layoutGuard(L, H.drives);
  return H;
}

const fr1 = x => x - Math.floor(x);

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
// 矩形里挖掉一些矩形，剩下的拆成小矩形
function cutOut(r, holes) {
  let out = [r];
  for (const h of holes) {
    const next = [];
    for (const q of out) {
      const x0 = Math.max(q.x0, h.x0), x1 = Math.min(q.x1, h.x1), z0 = Math.max(q.z0, h.z0), z1 = Math.min(q.z1, h.z1);
      if (x0 >= x1 || z0 >= z1) { next.push(q); continue; }
      for (const p of [{ ...q, z1: z0 }, { ...q, z0: z1 }, { x0: q.x0, x1: x0, z0, z1 }, { x0: x1, x1: q.x1, z0, z1 }]) if (p.x1 - p.x0 > 0.02 && p.z1 - p.z0 > 0.02) next.push(p);
    }
    out = next;
  }
  return out;
}
// 贴着地形铺的东西（草坪、碎石、车道和步道的水泥板）：顺着地形网格的三角形裁开，和地面处处一样高，再抬起 off 米；skirt 是四边的厚度，clip 是再沿一条斜线裁一刀
function drape(list) {
  const P = [], N = [], C = [], S = [], c = new T.Color(), H = (i, j) => terrainH(i * TCELL, j * TCELL);
  // 沿一条线裁多边形：k 是 0 / 2（x、z 轴）或 -1（斜线 v = [nx, nz, c]）
  const cut = (pl, k, v, sg) => {
    const out = [], f = k < 0 ? p => p[0] * v[0] + p[2] * v[1] - v[2] : p => (p[k] - v) * sg;
    pl.forEach((p, i) => {
      const q = pl[(i + 1) % pl.length], a = f(p), b = f(q);
      if (a >= 0) out.push(p);
      if (a * b < 0) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }
    });
    return out;
  };
  for (const d of list) {
    c.set(d.c).convertSRGBToLinear();
    const put = (p, n, dy) => { P.push(p[0], p[1] + dy, p[2]); N.push(n[0], n[1], n[2]); C.push(c.r, c.g, c.b); S.push(d.seed, d.gravel ? 1 : 0); };
    for (let i = Math.floor(d.x0 / TCELL); i * TCELL < d.x1; i++) for (let j = Math.floor(d.z0 / TCELL); j * TCELL < d.z1; j++) {
      const x0 = i * TCELL, z0 = j * TCELL, x1 = x0 + TCELL, z1 = z0 + TCELL, a = H(i, j), b = H(i + 1, j), e = H(i + 1, j + 1), f = H(i, j + 1);
      if (!(a + b + e + f === a + b + e + f)) continue;
      for (const t of [[[x0, a, z0], [x1, e, z1], [x1, b, z0]], [[x0, a, z0], [x0, f, z1], [x1, e, z1]]]) {
        let pl = cut(cut(cut(cut(t, 0, d.x0, 1), 0, d.x1, -1), 2, d.z0, 1), 2, d.z1, -1);
        if (d.clip && pl.length > 2) pl = cut(pl, -1, d.clip, 1);
        if (pl.length < 3) continue;
        const [p, q, r] = t, u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
        n.forEach((v, k) => { n[k] = v / l; });
        for (let k = 1; k < pl.length - 1; k++) for (const v of [pl[0], pl[k], pl[k + 1]]) put(v, n, d.off);
        if (d.skirt) pl.forEach((v, k) => {
          const o = pl[(k + 1) % pl.length];
          for (const [ax, at, m] of [[0, d.x0, [-1, 0, 0]], [0, d.x1, [1, 0, 0]], [2, d.z0, [0, 0, -1]], [2, d.z1, [0, 0, 1]]]) {
            if (Math.abs(v[ax] - at) > 1e-6 || Math.abs(o[ax] - at) > 1e-6) continue;
            const y0 = d.off - d.skirt;
            put(v, m, d.off); put(v, m, y0); put(o, m, y0); put(v, m, d.off); put(o, m, y0); put(o, m, d.off);
          }
        });
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setAttribute('iSeed', new T.Float32BufferAttribute(S, 2));
  return g;
}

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
  // 路边接回地形的草坡
  {
    const P = [], I = []; banks(L.net, (x, y, z) => P.push(x, y, z) / 3 - 1, (a, b, c) => { const n = (P[b * 3 + 2] - P[a * 3 + 2]) * (P[c * 3] - P[a * 3]) - (P[b * 3] - P[a * 3]) * (P[c * 3 + 2] - P[a * 3 + 2]); if (n >= 0) I.push(a, b, c); else I.push(a, c, b); });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new T.Mesh(g, tm); m.receiveShadow = true; m.name = 'road-banks'; scene.add(m);
  }
  // 别墅院子的草坪、碎石地、车道和步道；望海台的木平台
  for (const [list, mat] of [[H.lawns, grassMat(true)], [H.slabs, padMat()]]) {
    if (!list.length) continue;
    // 只高出地面几厘米，远处深度精度不够，往前偏一点点
    Object.assign(mat, { polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: list === H.lawns ? -3 : -6 });
    const m = new T.Mesh(drape(list), mat);
    m.receiveShadow = true; m.name = 'villa-ground';
    scene.add(m);
  }
  inst(scene, BOX0, pavingMat(), H.decks.filter(d => !d.kit).map(d => ({ x: (d.x0 + d.x1) / 2, z: (d.z0 + d.z1) / 2, w: d.x1 - d.x0, d: d.z1 - d.z0, y: d.y, c: d.wood ? 0xa8845c : 0xcdbfa6 })), (o, d) => { o.position.set(d.x, d.y - 0.3, d.z); o.scale.set(d.w, 0.36, d.d); }, false, true);
  // 石头
  inst(scene, new T.DodecahedronGeometry(1, 1).scale(1, 0.62, 0.85), std(0x8b8478, 0.92), H.rocks, (o, k) => { o.position.set(k.x, k.y, k.z); o.rotation.y = k.ry; o.scale.setScalar(k.s); }, true, true);

  // ---- 静态的东西合成一个网格：天文台、电视塔、栏杆、长椅、望远镜、矮灯 ----
  const S = new GeoBuilder();
  const cyl = new T.CylinderGeometry(1, 1, 1, 20), cyl8 = new T.CylinderGeometry(1, 1, 1, 8);
  const lampsG = [];
  for (const rl of H.rails) {
    const c = Math.cos(rl.ry), s = Math.sin(rl.ry);
    if (rl.glass) {
      // 玻璃在 houses.js 里画，这里是底槽和扶手
      S.box(rl.x, rl.y + 0.05, rl.z, rl.len, 0.14, 0.07, 0x6e7276, 0, rl.ry);
      S.box(rl.x, rl.y + 1.045, rl.z, rl.len, 0.035, 0.05, 0x7c8186, 0, rl.ry);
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
  buildGuard(scene);
}
