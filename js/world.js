// 城市生成：街区、建筑、道路、海滩、码头、地标，以及碰撞与地面高度查询
import { N, P, RH, SIZE, LANE, PARK_LAT, PIER, PLAT, WHEEL, BOUNDS, RAMPS } from './const.js';
import { mulberry32, clamp } from './util.js';
import { GeoBuilder, UNIT_BOX, flatten } from './geo.js';
import { U, buildingMat, groundMat, slabMat, grassMat, pavingMat, vcMat, glowMat, waterMat, beamMat } from './materials.js';
const T = window.THREE;

const PAL = {
  glass: [0x6f8fb4, 0x5f9fa6, 0x8fa6bf, 0x9b8a78, 0x7e93a8, 0xb9c3cc, 0x5a7896, 0xa7b7a8],
  warm: [0xe9c9a0, 0xd9844f, 0xf1e1c4, 0xeea488, 0xf4bd8d, 0xcf8d86, 0xe6dfd3, 0xc9a27c, 0xb9664a, 0xe8b860],
  pastel: [0xf3b6b0, 0xa8dcc8, 0xf6dc8c, 0xf4f1ea, 0x9fcbe6, 0xf2c39b],
  house: [0xf4efe6, 0xf0dcb4, 0xbfd8e6, 0xf2e2a0, 0xe9b9a0, 0xd8e2c8, 0xf6d0c4],
  roof: [0xb4563c, 0x8b4a3a, 0x5b5f66, 0x9a6a48, 0x3f6f7a, 0xc0703e],
  ware: [0x6f8fa8, 0xb5543c, 0x8a9a7a, 0xc9b48a, 0x9aa0a6],
  cont: [0xb5432f, 0x2f6fa8, 0x3f8f5a, 0xe0b030, 0xe8e4dc, 0x707a84, 0x2a9a9a, 0xd96a2a],
  leaf: [0x4f8a3c, 0x5f9a45, 0x3f7a3a, 0x6aa04a, 0x7aa64c, 0x4a8050],
  umb: [0xff6a4d, 0xf4f1ea, 0x1aa6b7, 0xffcf4a, 0xf08ab0],
};

const SPECIAL = {
  '4,7': 'park', '8,3': 'park', '2,10': 'park', '10,6': 'park', '6,9': 'park',
  '6,6': 'plaza', '3,4': 'police', '9,8': 'hospital', '1,2': 'garage',
};
export function blockKind(bi, bj) {
  const s = SPECIAL[bi + ',' + bj];
  if (s) return s;
  if (bi <= 1 && bj <= 4) return 'port';
  if (bi === 0) return 'beach';
  if (Math.hypot(bi - 6.5, bj - 6.0) < 2.4) return 'downtown';
  if (bi >= 10 || bj >= 10 || (bi >= 8 && bj <= 1)) return 'res';
  return 'mid';
}
const DNAME = {
  port: '旧港码头', beach: '金沙海滩', downtown: '天际中心', mid: '老城街区', res: '棕榈住宅区',
  park: '绿荫公园', plaza: '晚霞广场', police: '老城街区', hospital: '天际中心', garage: '旧港码头',
};
export function districtAt(x, z) {
  if (x < PIER.x1 && z > PLAT.z0 - 4 && z < PLAT.z1 + 4 && x < -60) return '晚霞栈桥';
  if (x < -8) return z < 300 ? '旧港码头' : '金沙海滩';
  if (x > SIZE + 8 || z < -8 || z > SIZE + 8) return '东郊荒野';
  const bi = clamp(Math.floor(x / P), 0, N - 1), bj = clamp(Math.floor(z / P), 0, N - 1);
  return DNAME[blockKind(bi, bj)];
}

// ---------- 布局（纯数据，固定种子） ----------
export function layout() {
  const R = mulberry32(20261216);
  const r = (a, b) => a + R() * (b - a);
  const pk = a => a[Math.floor(R() * a.length)];
  const L = {
    blocks: [], bld: { tower: [], normal: [], house: [], rib: [] }, roofs: [], props: [],
    trees: [], palms: [], pines: [], lamps: [], umbrellas: [], slabs: [], grass: [], paving: [],
    ponds: [], boxes: [], parking: [], signs: [], hills: [], places: { givers: [] },
  };
  const col = (x0, z0, x1, z1, h, y0 = 0) => L.boxes.push({ x0, z0, x1, z1, h, y0 });
  const B = (kind, x, z, w, d, h, c, base = 0.15, solid = true) => {
    L.bld[kind].push({ x, z, w, d, h, base, c });
    if (solid) col(x - w / 2, z - d / 2, x + w / 2, z + d / 2, base + h);
  };
  const tree = (x, z, s = 1, solid = true) => {
    L.trees.push({ x, z, s, c: pk(PAL.leaf) });
    if (solid) col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 4);
  };
  const palm = (x, z, s = 1) => {
    L.palms.push({ x, z, s, lean: r(0.02, 0.22), a: r(0, 6.28), h: r(6, 8.5) * s });
    col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, 6);
  };
  const pine = (x, z, s = 1) => L.pines.push({ x, z, s, c: pk([0x2f5f3a, 0x3a6a40, 0x2a5236, 0x456f3f]) });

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

  let tallest = null;
  for (let bi = 0; bi < N; bi++) for (let bj = 0; bj < N; bj++) {
    const kind = blockKind(bi, bj);
    const bx0 = bi * P + RH, bz0 = bj * P + RH, bx1 = bx0 + P - 2 * RH, bz1 = bz0 + P - 2 * RH;
    const x0 = bx0 + 4, z0 = bz0 + 4, x1 = bx1 - 4, z1 = bz1 - 4;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const blk = { bi, bj, kind, x0, z0, x1, z1, cx, cz, bx0, bz0, bx1, bz1 };
    L.blocks.push(blk);
    L.slabs.push({ x: (bx0 + bx1) / 2, z: (bz0 + bz1) / 2, w: bx1 - bx0, d: bz1 - bz0 });
    const streetTrees = () => {
      for (const s of [-15, 15]) {
        tree(cx + s, bz0 + 1.0, 0.72); tree(cx + s, bz1 - 1.0, 0.72);
        tree(bx0 + 1.0, cz + s, 0.72); tree(bx1 - 1.0, cz + s, 0.72);
      }
    };
    if (kind === 'downtown') {
      const t = R();
      if (t < 0.3) {
        const H = r(80, 150);
        const res = tower(cx, cz, 40 - r(4, 8), 40 - r(4, 8), H, pk(PAL.glass));
        if (!tallest || H > tallest.H) tallest = { x: cx, z: cz, H, top: res.top, w: res.tw, d: res.td };
      } else if (t < 0.65) {
        const ax = R() < 0.5;
        for (let k = 0; k < 2; k++) {
          const w = ax ? 17 : 40 - r(2, 6), d = ax ? 40 - r(2, 6) : 17;
          tower(ax ? x0 + 10 + k * 20 : cx, ax ? cz : z0 + 10 + k * 20, w - r(0, 2), d, r(35, 110), pk(PAL.glass));
        }
      } else {
        for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++)
          tower(x0 + 10 + a * 20, z0 + 10 + b * 20, r(13, 17), r(13, 17), r(26, 85), pk(R() < 0.6 ? PAL.glass : PAL.warm));
      }
      streetTrees();
    } else if (kind === 'mid' || kind === 'beach') {
      const t = R();
      let parts;
      if (kind === 'beach') parts = [[0, 0, 40, 20], [0, 20, 40, 40]];
      else if (t < 0.3) parts = [[0, 0, 40, 40]];
      else if (t < 0.65) parts = R() < 0.5 ? [[0, 0, 20, 40], [20, 0, 40, 40]] : [[0, 0, 40, 20], [0, 20, 40, 40]];
      else parts = [[0, 0, 20, 20], [20, 0, 40, 20], [0, 20, 20, 40], [20, 20, 40, 40]];
      for (const [a0, b0, a1, b1] of parts) {
        const m = r(1, 2.6);
        const w = a1 - a0 - 2 * m, d = b1 - b0 - 2 * m;
        const h = kind === 'beach' ? r(14, 30) : r(10, 32) * (parts.length === 1 ? 1.25 : 1);
        const x = x0 + (a0 + a1) / 2, z = z0 + (b0 + b1) / 2;
        B('normal', x, z, w, d, h, pk(kind === 'beach' ? PAL.pastel : PAL.warm));
        if (R() < 0.45) L.props.push({ x: x + r(-w / 4, w / 4), y: 0.15 + h, z: z + r(-d / 4, d / 4), w: r(2, 4), h: r(1.2, 2.4), d: r(2, 4), c: 0x9a9286 });
      }
      if (kind === 'mid') streetTrees();
    } else if (kind === 'res') {
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const hx = x0 + 10 + a * 20 + r(-1.5, 1.5), hz = z0 + 10 + b * 20 + r(-1.5, 1.5);
        const w = r(9, 12.5), d = r(8, 11), h = R() < 0.4 ? r(6, 7) : r(3.6, 4.4);
        B('house', hx, hz, w, d, h, pk(PAL.house));
        const rot = R() < 0.5 ? 0 : Math.PI / 2;
        L.roofs.push({ x: hx, z: hz, w: (rot ? d : w) + 0.8, d: (rot ? w : d) + 0.8, h: r(1.8, 2.8), base: 0.15 + h, c: pk(PAL.roof), rot });
        for (let k = 0; k < 3; k++) {
          const tx = x0 + a * 20 + r(1.5, 18.5), tz = z0 + b * 20 + r(1.5, 18.5);
          if (Math.abs(tx - hx) > w / 2 + 1.6 || Math.abs(tz - hz) > d / 2 + 1.6) tree(tx, tz, r(0.8, 1.15));
        }
      }
    } else if (kind === 'port') {
      B('rib', cx, z0 + 9.5, 38, 17, r(9, 12.5), pk(PAL.ware));
      for (let row = 0; row < 3; row++) for (let c = 0; c < 3; c++) {
        const n = 1 + Math.floor(R() * 3);
        const x = x0 + 1.4 + c * 13 + 6.1, z = z0 + 23 + row * 5.5;
        for (let k = 0; k < n; k++) L.bld.rib.push({ x, z, w: 12.2, d: 2.45, h: 2.6, base: 0.15 + k * 2.6, c: pk(PAL.cont) });
        col(x - 6.1, z - 1.25, x + 6.1, z + 1.25, 0.15 + n * 2.6);
      }
    } else if (kind === 'park') {
      L.grass.push({ x: cx, z: cz, w: 40, d: 40 });
      const pond = R() < 0.6 ? { x: cx + r(-5, 5), z: cz + r(-5, 5), r: r(5, 8) } : null;
      if (pond) L.ponds.push(pond);
      for (let k = 0; k < 18; k++) {
        const tx = r(x0 + 2, x1 - 2), tz = r(z0 + 2, z1 - 2);
        if (pond && Math.hypot(tx - pond.x, tz - pond.z) < pond.r + 2.5) continue;
        tree(tx, tz, r(0.9, 1.5));
      }
    } else if (kind === 'plaza') {
      L.paving.push({ x: cx, z: cz, w: 40, d: 40 });
      L.places.fountain = { x: cx, z: cz };
      col(cx - 7, cz - 7, cx + 7, cz + 7, 1.1);
      for (const [ax, az] of [[-15, -15], [15, -15], [-15, 15], [15, 15], [0, -16], [0, 16], [-16, 0], [16, 0]]) tree(cx + ax, cz + az, 1.0);
    } else if (kind === 'police') {
      B('normal', cx, z0 + 10, 34, 16, 11, 0xdfe6ee);
      L.signs.push({ text: '警察局', sub: 'POLICE', x: cx, y: 8.3, z: z0 + 2 - 0.06, w: 13, h: 3.4, ry: Math.PI, bg: '#1d4f91', fg: '#ffffff' });
      L.places.police = { x: cx, z: bz0 + 2, h: Math.PI };
      L.parking.push({ x: cx - 6, z: z0 + 28, h: 0, police: true }, { x: cx + 6, z: z0 + 28, h: 0, police: true });
      streetTrees();
    } else if (kind === 'hospital') {
      B('normal', cx, z0 + 13, 32, 24, 19, 0xf2f2ee);
      L.signs.push({ text: '+ 晚霞医院', sub: 'HOSPITAL', x: cx, y: 15.5, z: z0 + 1 - 0.06, w: 16, h: 3.6, ry: Math.PI, bg: '#ffffff', fg: '#d8312a' });
      L.places.hospital = { x: cx, z: bz0 + 2, h: Math.PI, roof: 0.15 + 19 };
      streetTrees();
    } else if (kind === 'garage') {
      B('rib', x0 + 11, cz, 20, 30, 7.5, 0xc94f3c);
      L.signs.push({ text: '快喷车行', sub: '喷漆换色 · 甩掉通缉 $300', x: x0 + 21 + 0.06, y: 6, z: cz, w: 14, h: 3.6, ry: Math.PI / 2, bg: '#ffcf4a', fg: '#10202b' });
      L.places.garage = { x: x1 - 9, z: cz, r: 6.5 };
    }
    // 路灯：每边中点
    for (const [x, z, dx, dz] of [[cx, bz0 + 0.7, 0, -1], [cx, bz1 - 0.7, 0, 1], [bx0 + 0.7, cz, -1, 0], [bx1 - 0.7, cz, 1, 0]]) {
      L.lamps.push({ x, z, dx, dz });
      col(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 7);
    }
  }
  L.tallest = tallest;
  if (tallest) {
    for (const s of [-1, 1]) L.signs.push({ text: '晚霞湾', sub: 'AFTERGLOW BAY', x: tallest.x, y: tallest.top + 4.2, z: tallest.z + s * 0.12, w: Math.min(tallest.w * 0.9, 22), h: 7, ry: s < 0 ? Math.PI : 0, bg: '#ff6a4d', fg: '#fff6ea', neon: true });
  }

  // 外围人行道
  L.slabs.push({ x: -10, z: SIZE / 2, w: 4, d: SIZE + 24 }, { x: SIZE + 10, z: SIZE / 2, w: 4, d: SIZE + 24 });
  L.slabs.push({ x: SIZE / 2, z: -10, w: SIZE + 16, d: 4 }, { x: SIZE / 2, z: SIZE + 10, w: SIZE + 16, d: 4 });

  // 路边停车位
  for (let i = 0; i <= N; i++) for (let j = 0; j < N; j++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    if (R() > 0.075) continue;
    const a = j * P + 20 + k * 12 + r(-1, 1);
    // 竖向道路（沿 z）：x = i*P
    if (R() < 0.5) L.parking.push({ x: i * P + s * PARK_LAT, z: a, h: s > 0 ? Math.PI : 0 });
    else L.parking.push({ x: a, z: i * P + s * PARK_LAT, h: s > 0 ? Math.PI / 2 : -Math.PI / 2 });
  }

  // ---- 西海岸：码头（南） + 沙滩（北） ----
  for (let z = -40; z < 292; z += 14) {
    if (R() < 0.18) continue;
    for (const xr of [-53, -50, -47, -25, -22, -19, -16]) {
      if (R() < 0.25) continue;
      const n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) L.bld.rib.push({ x: xr, z: z + 6.1, w: 2.45, d: 12.2, h: 2.6, base: k * 2.6, c: pk(PAL.cont) });
      col(xr - 1.25, z, xr + 1.25, z + 12.2, n * 2.6);
    }
  }
  L.cranes = [60, 150, 240];
  for (const zc of L.cranes) for (const lx of [-66, -57]) for (const lz of [-6, 6]) col(lx - 0.7, zc + lz - 0.7, lx + 0.7, zc + lz + 0.7, 24);
  const clearBeach = (x, z) => !(z > 528 && z < 576) && !(x > -42 && x < -22 && z > 318 && z < 446) && !(z > 770);
  for (let z = 312; z < 800; z += 17) if (clearBeach(-15, z)) palm(-15, z, r(0.9, 1.1));
  for (let k = 0; k < 40; k++) {
    const x = r(-62, -22), z = r(310, 790);
    if (!clearBeach(x, z)) continue;
    if (R() < 0.4) palm(x, z, r(0.8, 1.1));
    else { L.umbrellas.push({ x, z, c: pk(PAL.umb) }); col(x - 0.2, z - 0.2, x + 0.2, z + 0.2, 2.2); }
  }
  L.guards = [[-50, 470], [-50, 690]];
  for (const [x, z] of L.guards) col(x - 1.6, z - 1.6, x + 1.6, z + 1.6, 4.5);
  L.lighthouse = { x: -54, z: 796 };
  col(-58, 792, -50, 800, 30);
  for (let k = 0; k < 9; k++) pine(-40 + r(-14, 14), 786 + r(-8, 18), r(0.7, 1.1));

  // 栈桥栏杆、平台栏杆
  col(PIER.x0, PIER.z0 - 0.4, PIER.rampX, PIER.z0, PIER.h + 1.2);
  col(PIER.x0, PIER.z1, PIER.rampX, PIER.z1 + 0.4, PIER.h + 1.2);
  col(PLAT.x0 - 0.4, PLAT.z0, PLAT.x0, PLAT.z1, PIER.h + 1.2);
  col(PLAT.x0, PLAT.z0 - 0.4, PLAT.x1, PLAT.z0, PIER.h + 1.2);
  col(PLAT.x0, PLAT.z1, PLAT.x1, PLAT.z1 + 0.4, PIER.h + 1.2);
  col(PLAT.x1, PLAT.z0, PLAT.x1 + 0.4, PIER.z0, PIER.h + 1.2);
  col(PLAT.x1, PIER.z1, PLAT.x1 + 0.4, PLAT.z1, PIER.h + 1.2);
  col(WHEEL.x - 3, WHEEL.z - 10, WHEEL.x + 3, WHEEL.z + 10, 40);

  // 地图边界（隐形墙）
  const BIG = 60;
  col(BOUNDS.x0 - BIG, BOUNDS.z0 - BIG, BOUNDS.x0, PIER.z0, 200);
  col(BOUNDS.x0 - BIG, PIER.z1, BOUNDS.x0, BOUNDS.z1 + BIG, 200);
  col(BOUNDS.x1, BOUNDS.z0 - BIG, BOUNDS.x1 + BIG, BOUNDS.z1 + BIG, 200);
  col(BOUNDS.x0 - BIG, BOUNDS.z0 - BIG, BOUNDS.x1 + BIG, BOUNDS.z0, 200);
  col(BOUNDS.x0 - BIG, BOUNDS.z1, BOUNDS.x1 + BIG, BOUNDS.z1 + BIG, 200);

  // 郊外树林与远山
  const rampClear = (x, z) => !RAMPS.some(rp => Math.abs(x - rp.x) < 14 && z > rp.z - 8 && z < rp.z + 110);
  for (let k = 0; k < 230; k++) {
    const side = Math.floor(R() * 3);
    let x, z;
    if (side === 0) { x = r(SIZE + 16, 900); z = r(-120, 900); }
    else if (side === 1) { x = r(-20, 900); z = r(SIZE + 16, 900); }
    else { x = r(-20, 900); z = r(-130, -16); }
    if (!rampClear(x, z)) continue;
    const inside = x < BOUNDS.x1 - 1 && z > BOUNDS.z0 + 1 && z < BOUNDS.z1 - 1;
    if (inside && R() < 0.6) continue;
    if (R() < 0.6) { pine(x, z, r(0.8, 1.5)); if (inside) col(x - 0.35, z - 0.35, x + 0.35, z + 0.35, 4); }
    else tree(x, z, r(1, 1.6), inside);
  }
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 1.25 - Math.PI * 0.62;
    const rad = r(620, 760);
    L.hills.push({ x: SIZE / 2 + Math.cos(a) * rad + 120, z: SIZE / 2 + Math.sin(a) * rad, s: r(90, 170), h: r(30, 75), c: pk([0x4b6b45, 0x5a7650, 0x6b7a55, 0x56684c]) });
  }

  // 任务联系人
  const blkAt = (bi, bj) => L.blocks.find(b => b.bi === bi && b.bj === bj);
  const b55 = blkAt(5, 5), b77 = blkAt(7, 7), b94 = blkAt(9, 4), b23 = blkAt(2, 3), b62 = blkAt(6, 2), b37 = blkAt(3, 7);
  L.places.start = { x: b55.cx - 4, z: b55.bz1 - 2, h: -Math.PI / 2 };
  L.parking.push({ x: b55.cx - 12, z: (5 + 1) * P - PARK_LAT, h: -Math.PI / 2, start: true });
  L.places.givers.push(
    { id: 'courier', name: '阿强快递', x: b55.bx0 + 4, z: b55.bz1 - 2, h: Math.PI / 2, color: 0xffcf4a },
    { id: 'ride', name: '晚霞约车', x: b77.bx0 + 2, z: b77.cz + 7, h: -Math.PI / 2, color: 0x1aa6b7 },
    { id: 'race', name: '飙车党 · 小雷', x: b94.bx1 - 2, z: b94.cz - 6, h: Math.PI / 2, color: 0xff6a4d },
    { id: 'heist', name: '车贩子 · 老K', x: b23.bx0 + 2, z: b23.cz + 4, h: -Math.PI / 2, color: 0xb97cff },
    { id: 'takedown', name: '保险调查员 · 阿梅', x: b62.bx1 - 2, z: b62.cz + 5, h: Math.PI / 2, color: 0xff5fa2 },
    { id: 'food', name: '夜宵档 · 胖姐', x: b37.bx0 + 2, z: b37.cz - 4, h: -Math.PI / 2, color: 0x7bd84f },
  );

  // 以下都在随机数用完之后才加，不会改变城市其余部分的布局
  // 车库：快喷车行隔壁，卷帘门朝东开向马路
  const b12 = blkAt(1, 2);
  const gx = b12.x1 - 8, gz = b12.z0 + 7;
  B('rib', gx, gz, 16, 12, 6, 0x6f7f8c);
  L.signs.push({ text: '车库', sub: '存车 · 3 个车位', x: b12.x1 + 0.06, y: 5.1, z: gz, w: 6.4, h: 1.6, ry: Math.PI / 2, bg: '#10202b', fg: '#ffcf4a' });
  L.places.lockup = { x: b12.bx1 + 0.5, z: gz, r: 5.5, door: { x: b12.x1, z: gz }, spawn: { x: b12.bx1 + 1.5, z: gz, h: 0 } };
  // 车库门口不停别的车
  L.parking = L.parking.filter(sp => !(Math.abs(sp.x - (b12.bx1 + 1.5)) < 6 && Math.abs(sp.z - gz) < 9));
  // 海伯：快喷车行老板，站在车行门口的人行道上
  L.places.haibo = { x: b12.bx1 - 2, z: b12.cz + 10, h: Math.PI / 2 };
  // 晚霞日报社的报亭（主线第五章的目的地）
  const b76 = blkAt(7, 6);
  L.places.paper = { x: b76.bx0 - 1.5, z: b76.cz, kiosk: { x: b76.bx0 + 3.35, z: b76.cz } };
  col(b76.bx0 + 2.7, b76.cz - 1.4, b76.bx0 + 4, b76.cz + 1.4, 2.6);
  L.signs.push({ text: '晚霞日报', sub: 'AFTERGLOW DAILY', x: b76.bx0 + 2.64, y: 3.3, z: b76.cz, w: 3.4, h: 1.2, ry: -Math.PI / 2, bg: '#f4f1ea', fg: '#1d3f7a' });
  return L;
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
}
const grid = new Grid(32);
const tmpList = [];
const HIT = { nx: 0, nz: 0, pen: 0 };

// 圆形与建筑 AABB 的碰撞，直接修改 p.x/p.z；返回最大穿透的法线
export function collideCircle(p, r, y = 0) {
  const list = grid.query(p.x - r, p.z - r, p.x + r, p.z + r, tmpList);
  let best = 0;
  for (let i = 0; i < list.length; i++) {
    const b = list[i];
    if (y > b.h - 0.05 || y + 1.6 < b.y0) continue;
    const qx = clamp(p.x, b.x0, b.x1), qz = clamp(p.z, b.z0, b.z1);
    const dx = p.x - qx, dz = p.z - qz;
    const dd = dx * dx + dz * dz;
    if (dd >= r * r) continue;
    let nx, nz, pen;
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
  for (const b of a) if (b.h > minH && x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && b.x1 - b.x0 > 1.2) return true;
  return false;
}
// 视线检测（警察能否看到玩家）
export function losBlocked(x1, z1, x2, z2) {
  const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz);
  const n = Math.ceil(L / 3);
  for (let i = 1; i < n; i++) if (pointBlocked(x1 + (dx * i) / n, z1 + (dz * i) / n)) return true;
  return false;
}
// 相机射线：返回最近命中距离
export function rayHit(ox, oy, oz, dx, dy, dz, maxT) {
  const ex = ox + dx * maxT, ez = oz + dz * maxT;
  const list = grid.query(Math.min(ox, ex), Math.min(oz, ez), Math.max(ox, ex), Math.max(oz, ez), tmpList);
  let best = maxT;
  for (const b of list) {
    if ((b.x1 - b.x0 < 1.2 && b.z1 - b.z0 < 1.2) || b.h >= 199) continue;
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
// 地面高度：栈桥、跳台；行人还会站上人行道
export function groundAt(x, z, ped) {
  if (x < PIER.x1 && x > PLAT.x0) {
    if (z > PIER.z0 && z < PIER.z1 && x > PIER.x0) return x > PIER.rampX ? (PIER.h * (PIER.x1 - x)) / (PIER.x1 - PIER.rampX) : PIER.h;
    if (x <= PIER.x0 + 0.01 && z > PLAT.z0 && z < PLAT.z1) return PIER.h;
  }
  const rh = rampHeight(x, z);
  if (rh > 0) return rh;
  if (ped) {
    if (z > -12 && z < SIZE + 12 && ((x > -12 && x < -8) || (x > SIZE + 8 && x < SIZE + 12))) return 0.15;
    if (x > -12 && x < SIZE + 12 && ((z > -12 && z < -8) || (z > SIZE + 8 && z < SIZE + 12))) return 0.15;
    if (x > 8 && x < SIZE - 8 && z > 8 && z < SIZE - 8) {
      const lx = x - Math.floor(x / P) * P, lz = z - Math.floor(z / P) * P;
      if (lx > RH && lx < P - RH && lz > RH && lz < P - RH) return 0.15;
    }
  }
  return 0;
}
export function onRoad(x, z) {
  if (x < -RH || z < -RH || x > SIZE + RH || z > SIZE + RH) return false;
  const lx = x - Math.round(x / P) * P, lz = z - Math.round(z / P) * P;
  return Math.abs(lx) < RH || Math.abs(lz) < RH;
}

// ---------- 网格构建 ----------
const BOX0 = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
function inst(scene, geo, mat, list, fn, cast = true, recv = true) {
  if (!list.length) return null;
  const m = new T.InstancedMesh(geo, mat, list.length);
  const o = new T.Object3D(), c = new T.Color();
  list.forEach((it, i) => {
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.quaternion.identity();
    fn(o, it);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (it.c != null) { c.setHex(it.c); m.setColorAt(i, c); }
  });
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.frustumCulled = false;
  m.castShadow = cast;
  m.receiveShadow = recv;
  scene.add(m);
  return m;
}

function signTexture(s) {
  const cv = document.createElement('canvas');
  const k = 96;
  cv.width = Math.round(s.w * k / 3); cv.height = Math.round(s.h * k / 3);
  const draw = () => {
    const g = cv.getContext('2d');
    g.fillStyle = s.bg; g.fillRect(0, 0, cv.width, cv.height);
    g.fillStyle = s.fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const H = cv.height;
    g.font = `900 ${Math.round(H * 0.5)}px "ZCOOL QingKe HuangYou","Noto Sans SC",sans-serif`;
    g.fillText(s.text, cv.width / 2, H * 0.42, cv.width * 0.92);
    g.font = `700 ${Math.round(H * 0.17)}px "Noto Sans SC",sans-serif`;
    g.fillText(s.sub, cv.width / 2, H * 0.82, cv.width * 0.92);
    if (s.neon) { g.strokeStyle = s.fg; g.lineWidth = H * 0.04; g.strokeRect(H * 0.05, H * 0.05, cv.width - H * 0.1, H - H * 0.1); }
  };
  draw();
  const tex = new T.CanvasTexture(cv);
  tex.anisotropy = 4;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { draw(); tex.needsUpdate = true; }).catch(() => {});
  return tex;
}

export function buildWorld(scene, quality) {
  const L = layout();
  for (const b of L.boxes) grid.add(b);
  const W = { L, places: L.places, blocks: L.blocks, signMats: [], parking: L.parking, anim: [] };
  const hi = quality === 'high';

  // 地面与海
  const gw = 1700, gd = 2300;
  const ground = new T.Mesh(new T.PlaneGeometry(gw, gd), groundMat());
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(-74 + gw / 2, 0, SIZE / 2);
  ground.receiveShadow = true;
  scene.add(ground);
  const wm = waterMat();
  const water = new T.Mesh(new T.PlaneGeometry(4200, 4200), wm);
  water.rotation.x = -Math.PI / 2;
  water.position.set(-66 - 2100, 0.03, SIZE / 2);
  scene.add(water);
  W.water = wm;

  // 人行道、草地、广场
  inst(scene, BOX0, slabMat(), L.slabs.map(s => Object.assign({ c: 0xaea89e }, s)), (o, s) => { o.position.set(s.x, 0, s.z); o.scale.set(s.w, 0.15, s.d); }, false, true);
  inst(scene, BOX0, grassMat(), L.grass.map(s => Object.assign({ c: 0x6a9a4a }, s)), (o, s) => { o.position.set(s.x, 0, s.z); o.scale.set(s.w, 0.19, s.d); }, false, true);
  inst(scene, BOX0, pavingMat(), L.paving.map(s => Object.assign({ c: 0xcdb894 }, s)), (o, s) => { o.position.set(s.x, 0, s.z); o.scale.set(s.w, 0.19, s.d); }, false, true);

  // 建筑
  for (const kind of ['tower', 'normal', 'house', 'rib']) {
    inst(scene, BOX0, buildingMat(kind), L.bld[kind], (o, b) => { o.position.set(b.x, b.base, b.z); o.scale.set(b.w, b.h, b.d); }, true, true);
  }
  const roofGeo = new GeoBuilder().prism([[-0.5, 0], [0.5, 0], [0, 1]], -0.5, 0.5, 0xffffff).build();
  inst(scene, roofGeo, new T.MeshLambertMaterial(), L.roofs, (o, b) => { o.position.set(b.x, b.base, b.z); o.rotation.y = b.rot; o.scale.set(b.rot ? b.d : b.w, b.h, b.rot ? b.w : b.d); });
  inst(scene, BOX0, new T.MeshLambertMaterial(), L.props, (o, b) => { o.position.set(b.x, b.y, b.z); o.scale.set(b.w, b.h, b.d); });

  // 树
  const trunkGeo = new T.CylinderGeometry(0.16, 0.24, 1, 6).translate(0, 0.5, 0);
  const canopyGeo = flatten(new T.IcosahedronGeometry(1, 1));
  const trunkMat = new T.MeshLambertMaterial({ color: 0x7a5a3e });
  const leafMat = new T.MeshLambertMaterial();
  inst(scene, trunkGeo, trunkMat, L.trees, (o, t) => { o.position.set(t.x, 0.1, t.z); o.scale.set(t.s, 2.4 * t.s, t.s); }, hi, false);
  inst(scene, canopyGeo, leafMat, L.trees, (o, t) => { o.position.set(t.x, 0.1 + 3.3 * t.s, t.z); o.scale.set(1.9 * t.s, 1.6 * t.s, 1.9 * t.s); o.rotation.y = t.x * 1.7; }, true, false);
  const coneGeo = flatten(new T.ConeGeometry(1, 1, 7).translate(0, 0.5, 0));
  inst(scene, trunkGeo, trunkMat, L.pines, (o, t) => { o.position.set(t.x, 0, t.z); o.scale.set(t.s * 1.2, 1.4 * t.s, t.s * 1.2); }, false, false);
  inst(scene, coneGeo, leafMat, L.pines, (o, t) => { o.position.set(t.x, 1.1 * t.s, t.z); o.scale.set(2.3 * t.s, 6 * t.s, 2.3 * t.s); }, hi, false);
  // 棕榈树
  const palmTrunk = new T.CylinderGeometry(0.13, 0.22, 1, 6).translate(0, 0.5, 0);
  const lb = new GeoBuilder();
  for (let k = 0; k < 7; k++) lb.geo(UNIT_BOX, Math.sin((k / 7) * 6.283) * 1.5, -0.35, Math.cos((k / 7) * 6.283) * 1.5, 0.55, 0.06, 3.2, 0xffffff, 0, (k / 7) * 6.283, 0.42, 0);
  const leafGeo = lb.build();
  const q = new T.Quaternion(), ax = new T.Vector3();
  inst(scene, palmTrunk, new T.MeshLambertMaterial({ color: 0x9a7a52 }), L.palms, (o, t) => {
    ax.set(Math.cos(t.a), 0, -Math.sin(t.a)); q.setFromAxisAngle(ax, t.lean);
    o.position.set(t.x, 0, t.z); o.quaternion.copy(q); o.scale.set(t.s, t.h, t.s);
  }, true, false);
  inst(scene, leafGeo, new T.MeshLambertMaterial(), L.palms.map(t => Object.assign({ c: 0x4f9a3f }, t)), (o, t) => {
    const sl = Math.sin(t.lean) * t.h, cl = Math.cos(t.lean) * t.h;
    o.position.set(t.x + Math.sin(t.a) * sl, cl, t.z + Math.cos(t.a) * sl);
    o.rotation.y = t.a * 3.1; o.scale.setScalar(t.s);
  }, true, false);

  // 路灯 + 夜间光池
  const poleGeo = new T.CylinderGeometry(0.08, 0.12, 6.6, 6).translate(0, 3.3, 0);
  inst(scene, poleGeo, new T.MeshLambertMaterial({ color: 0x3b4048 }), L.lamps, (o, l) => { o.position.set(l.x, 0.15, l.z); }, hi, false);
  inst(scene, BOX0, new T.MeshLambertMaterial({ color: 0x3b4048 }), L.lamps, (o, l) => {
    o.position.set(l.x + l.dx * 0.8, 6.5, l.z + l.dz * 0.8); o.scale.set(Math.abs(l.dx) * 1.7 + 0.1, 0.1, Math.abs(l.dz) * 1.7 + 0.1);
  }, false, false);
  W.lampHeadMat = new T.MeshBasicMaterial({ color: 0x8a8a80 });
  inst(scene, BOX0, W.lampHeadMat, L.lamps, (o, l) => { o.position.set(l.x + l.dx * 1.6, 6.36, l.z + l.dz * 1.6); o.scale.set(0.55, 0.16, 0.55); }, false, false);
  const plane = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const pools = L.lamps.map(l => ({ x: l.x + l.dx * 2.6, z: l.z + l.dz * 2.6, c: 0x8a6a3c }));
  inst(scene, plane, glowMat(U.uPool), pools, (o, l) => { o.position.set(l.x, 0.18, l.z); o.scale.set(15, 1, 15); }, false, false);

  // 遮阳伞
  inst(scene, new T.CylinderGeometry(0.05, 0.05, 2.4, 5).translate(0, 1.2, 0), new T.MeshLambertMaterial({ color: 0xeeeeee }), L.umbrellas.map(u => ({ x: u.x, z: u.z })), (o, u) => o.position.set(u.x, 0, u.z), false, false);
  inst(scene, flatten(new T.ConeGeometry(1.7, 0.6, 8)), new T.MeshLambertMaterial(), L.umbrellas, (o, u) => o.position.set(u.x, 2.35, u.z), true, false);
  // 池塘
  for (const p of L.ponds) {
    const m = new T.Mesh(new T.CircleGeometry(p.r, 28).rotateX(-Math.PI / 2), new T.MeshLambertMaterial({ color: 0x3f8f9c }));
    m.position.set(p.x, 0.2, p.z);
    scene.add(m);
  }
  // 远山
  inst(scene, flatten(new T.IcosahedronGeometry(1, 1)), new T.MeshLambertMaterial(), L.hills, (o, h) => { o.position.set(h.x, -h.h * 0.15, h.z); o.scale.set(h.s, h.h, h.s * 0.8); }, false, false);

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
  for (let x = PIER.x0; x < PIER.rampX; x += 8) for (const z of [PIER.z0 + 1, PIER.z1 - 1]) S.geo(cyl8, x, -1, z, 0.35, 4.4, 0.35, 0x5c4634);
  for (let x = PLAT.x0 + 3; x < PLAT.x1; x += 10) for (let z = PLAT.z0 + 3; z < PLAT.z1; z += 12) S.geo(cyl8, x, -1, z, 0.4, 4.4, 0.4, 0x5c4634);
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
  // 灯塔
  const lh = L.lighthouse;
  S.geo(cyl, lh.x, 1, lh.z, 5, 2, 5, 0x8a8a84);
  for (let k = 0; k < 6; k++) S.geo(new T.CylinderGeometry(2.6 - k * 0.22, 2.8 - k * 0.22, 4, 16), lh.x, 2 + 4 * k + 2, lh.z, 1, 1, 1, k % 2 ? 0xd8432f : 0xf4f1ea);
  S.geo(cyl, lh.x, 26.6, lh.z, 1.6, 2.4, 1.6, 0xfff0b0, 1.4);
  S.geo(new T.ConeGeometry(2.1, 2, 16), lh.x, 28.8, lh.z, 1, 1, 1, 0xd8432f);
  S.geo(cyl, lh.x, 26.0, lh.z, 2.3, 0.3, 2.3, 0x2b2f36);
  // 港口吊机
  for (const zc of L.cranes) {
    for (const lx of [-66, -57]) for (const lz of [-6, 6]) S.box(lx, 12, zc + lz, 1.2, 24, 1.2, 0xe2552d);
    for (const lz of [-6, 6]) S.box(-62, 24.5, zc + lz, 70, 1.6, 1.4, 0xe2552d);
    S.box(-61.5, 24.5, zc, 1.4, 1.6, 13, 0xe2552d);
    S.box(-61.5, 5, zc, 10, 1, 1, 0xe2552d);
    S.box(-52, 26.5, zc, 4, 3, 4, 0xf1ebe0);
    S.box(-85, 22.6, zc, 3, 2.2, 3, 0x30353d);
    S.box(-40, 27, zc, 1, 4, 13, 0xe2552d);
  }
  // 救生员塔
  for (const [x, z] of L.guards) {
    for (const a of [-1, 1]) for (const b of [-1, 1]) S.box(x + a * 1.3, 1.5, z + b * 1.3, 0.2, 3, 0.2, 0xf1ebe0);
    S.box(x, 3.3, z, 3.2, 0.25, 3.2, 0xf1ebe0);
    S.box(x, 4.3, z, 2.6, 1.8, 2.6, 0xff6a4d);
    S.box(x, 5.3, z, 3.4, 0.2, 3.4, 0xf4f1ea);
  }
  // 跳台
  for (const rp of RAMPS) {
    const pb = new GeoBuilder();
    pb.prism([[0, 0], [rp.len, 0], [rp.len, rp.h]], -rp.wid / 2, rp.wid / 2, 0xf2b632, 0, 0x3a3f46);
    const g = pb.build();
    g.rotateY(Math.atan2(rp.dx, rp.dz));
    g.translate(rp.x, 0, rp.z);
    S.add(g, new T.Matrix4(), 0xffffff);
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
  if (L.tallest) {
    const t = L.tallest;
    for (const sx of [-1, 1]) S.box(t.x + sx * Math.min(t.w * 0.35, 8), t.top + 0.6, t.z, 0.5, 1.2, 0.5, 0x2b2f36);
    S.box(t.x, t.top + 0.4, t.z, Math.min(t.w * 0.9, 22), 0.4, 0.6, 0x2b2f36);
  }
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
  const cabs = new T.InstancedMesh(BOX0, new T.MeshLambertMaterial(), 12);
  const cabC = new T.Color();
  for (let k = 0; k < 12; k++) cabs.setColorAt(k, cabC.setHex([0xff6a4d, 0xffcf4a, 0x1aa6b7, 0xf4f1ea][k % 4]));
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
    const mat = new T.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.2 });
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
// 人行道中线上的一点（离路缘 2 米），供行人和任务使用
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
export function blockAt(blocks, x, z) {
  const bi = Math.floor(x / P), bj = Math.floor(z / P);
  if (bi < 0 || bj < 0 || bi >= N || bj >= N) return null;
  return blocks[bi * N + bj];
}
// 任务地址：离给定点一定距离的人行道边（车可以停在旁边）
export function randomAddress(blocks, x, z, minD, maxD, avoid) {
  for (let tries = 0; tries < 200; tries++) {
    const b = blocks[Math.floor(Math.random() * blocks.length)];
    const side = Math.floor(Math.random() * 4);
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
  const b = blocks[0];
  return Object.assign(sidewalkPoint(b, 0, 0.5), { road: { x: b.cx, z: b.bz0 - 4 }, district: districtAt(b.cx, b.bz0) });
}
export { LANE };
