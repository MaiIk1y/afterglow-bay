// 建筑细节，全部跟着建筑数据确定性地生成（同一座城每次都一样）：
// 公寓楼的阳台（混凝土栏板或玻璃栏板）、窗下的空调外机、落水管；
// 平屋顶的女儿墙、楼梯间、空调机组、水箱、太阳能热水器、卫星天线；高楼顶上的机房、桅杆和航空障碍灯；
// 独栋住宅的坡屋顶（瓦面、山墙、檐板、烟囱、太阳能板）、门廊、门前小路和草坪。
// 阳台的位置要和墙面着色器里画的阳台门对齐：两边用同一套窗格算法和同一组标志位（见 materials.js 的 normal）。
import { mulberry32 } from './util.js';
import { GeoBuilder, UNIT_BOX, BOX0, inst } from './geo.js';
import { U, detailMat, parapetMat, louverMat, roofTileMat, vcMat, pavingMat, grassMat, haloMat, std, lin } from './materials.js';
const T = window.THREE;

const fr = x => x - Math.floor(x);
export const seedOf = (x, z) => fr(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453);
// 面号：0 朝 −z，1 朝 +x，2 朝 +z，3 朝 −x；沿墙坐标 a 和着色器里的 along 一致
const FACE_RY = [Math.PI, Math.PI / 2, 0, -Math.PI / 2];
function facePt(b, fid, a, o) {
  const hw = b.w / 2, hd = b.d / 2;
  switch (fid) {
    case 0: return [b.x - hw + a, b.z - hd - o];
    case 1: return [b.x + hw + o, b.z - hd + a];
    case 2: return [b.x + hw - a, b.z + hd + o];
    default: return [b.x - hw - o, b.z + hd - a];
  }
}
// 贴着墙面的长方体（与坐标轴对齐）：沿墙 a0..a1，离墙 o0..o1，高 y0..y1
function faceBox(b, fid, a0, a1, o0, o1, y0, y1, c) {
  const [xa, za] = facePt(b, fid, a0, o0), [xb, zb] = facePt(b, fid, a1, o1);
  return { x: (xa + xb) / 2, z: (za + zb) / 2, w: Math.abs(xb - xa), d: Math.abs(zb - za), y: y0, h: y1 - y0, c };
}
const faceW = (b, fid) => (fid & 1 ? b.d : b.w);

// 普通楼的窗格（和 normal 着色器同一套算法）
function grid(b, seed) {
  const s1 = fr(seed * 7.31), s2 = fr(seed * 3.17), s4 = fr(seed * 23.3);
  const shops = b.base <= 0.5 && s4 >= 0.25;
  return { shops, gf: shops ? 4.3 : 0.9, fh: 3.0 + 0.45 * s2, bayT: 2.9 + 0.9 * s1, mg: 0.7, top: b.base + b.h };
}
function bays(g, fw) {
  const nb = Math.max(1, Math.floor((fw - 2 * g.mg) / g.bayT));
  return { nb, bay: (fw - 2 * g.mg) / nb };
}
function floors(g) {
  const out = [];
  for (let j = 0; g.gf + (j + 0.86) * g.fh <= g.top - 1.4; j++) out.push(j);
  return out;
}
// 屋顶上找空地：随机试几次，和已经放了东西的地方不重叠
function placer(b, inset, R, occ) {
  return (w, d) => {
    const fw = b.w - 2 * inset - w, fd = b.d - 2 * inset - d;
    if (fw < 0 || fd < 0) return null;
    for (let k = 0; k < 14; k++) {
      const x = b.x + (R() - 0.5) * fw, z = b.z + (R() - 0.5) * fd;
      const r = [x - w / 2 - 0.4, z - d / 2 - 0.4, x + w / 2 + 0.4, z + d / 2 + 0.4];
      if (occ.some(o => r[0] < o[2] && r[2] > o[0] && r[1] < o[3] && r[3] > o[1])) continue;
      occ.push(r);
      return [x, z];
    }
    return null;
  };
}
// 屋顶一圈女儿墙
function ring(list, b, y, h, t, c) {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
  list.push(
    { x: b.x, z: z0 + t / 2, w: b.w, d: t, y, h, c }, { x: b.x, z: z1 - t / 2, w: b.w, d: t, y, h, c },
    { x: x0 + t / 2, z: b.z, w: t, d: b.d - 2 * t, y, h, c }, { x: x1 - t / 2, z: b.z, w: t, d: b.d - 2 * t, y, h, c });
}
const shade = (hex, k) => {
  const c = new T.Color(hex);
  c.r = Math.min(1, c.r * k); c.g = Math.min(1, c.g * k); c.b = Math.min(1, c.b * k);
  return c.getHex();
};

// ---------- 固定形状的小部件（顶点色，实例化） ----------
const DISC = new T.CircleGeometry(1, 12);
const PLANE = new T.PlaneGeometry(1, 1);
const TUBE5 = new T.CylinderGeometry(1, 1, 1, 5, 1, true);
const DISC_UP = new T.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
const CYL6 = new T.CylinderGeometry(1, 1, 1, 6);
const CYL10 = new T.CylinderGeometry(1, 1, 1, 10);
const CYL16 = new T.CylinderGeometry(1, 1, 1, 16);
const HOOP = new T.CylinderGeometry(1, 1, 1, 16, 1, true);
const CONE16 = new T.ConeGeometry(1, 1, 16);
const DISH = new T.ConeGeometry(1, 1, 14);
// 窗式空调外机：背面贴墙（z = 0），往 +z 伸出来；底下两根角钢支架
function acGeo() {
  const g = new GeoBuilder();
  g.box(0, 0.29, 0.18, 0.82, 0.58, 0.28, 0xd9d9d4);
  g.geo(DISC, -0.13, 0.29, 0.3215, 0.2, 0.2, 1, 0x2b2d30);
  for (let k = 0; k < 3; k++) g.geo(PLANE, 0.25, 0.17 + k * 0.12, 0.3215, 0.2, 0.02, 1, 0x8a8a86);
  for (const sx of [-0.3, 0.3]) g.box(sx, -0.02, 0.17, 0.035, 0.035, 0.34, 0x4a4c50);
  return g.build();
}
// 屋顶空调机组：底座、箱体、侧面百叶、顶上两个风扇
function hvacGeo() {
  const g = new GeoBuilder();
  g.box(0, 0.06, 0, 2.3, 0.12, 1.4, 0x55585c);
  g.box(0, 0.67, 0, 2.2, 1.1, 1.3, 0xc4c6c4);
  for (const sz of [-1, 1]) g.box(0.3, 0.62, sz * 0.652, 1.3, 0.8, 0.01, 0x8d908f);
  for (const fx of [-0.55, 0.55]) {
    g.geo(DISC_UP, fx, 1.222, 0, 0.42, 1, 0.42, 0x2a2c2e);
    g.box(fx, 1.23, 0, 0.84, 0.012, 0.03, 0x6a6c6e);
    g.box(fx, 1.23, 0, 0.03, 0.012, 0.84, 0x6a6c6e);
  }
  g.box(-1.0, 0.45, 0.7, 0.08, 0.08, 0.16, 0x7a7a76);
  return g.build();
}
// 水箱：四条腿的钢架上一个圆桶（木头或钢的，颜色由实例给），锥形盖子，几道箍
function tankGeo() {
  const g = new GeoBuilder();
  for (const [lx, lz] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) g.box(lx, 0.8, lz, 0.14, 1.6, 0.14, 0x4a4844);
  g.box(0, 1.62, 0, 2.3, 0.08, 2.3, 0x4a4844);
  g.geo(CYL16, 0, 2.76, 0, 1.15, 2.2, 1.15, 0xffffff);
  g.geo(CONE16, 0, 4.11, 0, 1.25, 0.5, 1.25, 0xb8b8b8);
  for (const hy of [0.45, 1.1, 1.75]) g.geo(HOOP, 0, 1.66 + hy, 0, 1.17, 0.05, 1.17, 0x3a3a3a);
  return g.build();
}
// 楼梯间：方盒子（墙色由实例给），门开在 +z 面
function bulkGeo() {
  const g = new GeoBuilder();
  g.box(0, 1.35, 0, 3.0, 2.7, 2.6, 0xf2f0ea);
  g.box(0, 2.76, 0, 3.2, 0.12, 2.8, 0xb8b6b0);
  g.box(0.5, 1.05, 1.31, 0.95, 2.1, 0.04, 0x4c4640);
  g.box(0.5, 2.15, 1.32, 1.1, 0.08, 0.05, 0x9a988f);
  g.box(-0.9, 2.95, -0.6, 0.22, 0.3, 0.22, 0x6a6a66);
  return g.build();
}
// 太阳能热水器：一排斜放的真空管（下端在前 +z，上端在后），顶上横着一个水箱，铝架子
function solarGeo() {
  const g = new GeoBuilder();
  const al = 0.7, len = 1.55, n = 10;
  const cy = 0.15 + (len * Math.sin(al)) / 2, cz = 0.7 - (len * Math.cos(al)) / 2;
  // 管子底下的反光板，和管子平行
  g.box(0, cy - 0.06 * Math.cos(al), cz - 0.06 * Math.sin(al), 1.9, 0.02, len, 0xb9bcbf, 0, 0, al);
  for (let k = 0; k < n; k++) {
    const x = -0.85 + (k * 1.7) / (n - 1);
    g.geo(TUBE5, x, cy, cz, 0.05, len, 0.05, 0x1d2226, 0, 0, al - Math.PI / 2);
  }
  const ty = 0.15 + len * Math.sin(al) + 0.12, tz = 0.7 - len * Math.cos(al) - 0.08;
  g.geo(CYL10, 0, ty, tz, 0.24, 1.95, 0.24, 0xd8dadb, 0, 0, 0, Math.PI / 2);
  g.box(0, 0.12, 0.7, 1.95, 0.05, 0.05, 0x9a9c9e);
  for (const sx of [-0.95, 0.95]) {
    g.box(sx, ty / 2, tz, 0.05, ty, 0.05, 0x9a9c9e);
    g.box(sx, cy, cz, 0.05, 0.05, len + 0.1, 0x9a9c9e, 0, 0, al);
  }
  return g.build();
}
// 卫星天线：配重底座、立杆、碟面（朝前上方）和馈源支架
function dishGeo() {
  const g = new GeoBuilder();
  g.box(0, 0.05, 0, 0.5, 0.1, 0.5, 0x5a5a58);
  g.box(0, 0.45, 0, 0.06, 0.8, 0.06, 0x8a8a8a);
  const tilt = 0.5;
  g.geo(DISH, 0, 0.9, 0.05, 0.5, 0.14, 0.5, 0xe4e4e2, 0, 0, -(Math.PI / 2 + tilt));
  g.box(0, 0.98, 0.3, 0.03, 0.03, 0.5, 0x777777, 0, 0, -tilt);
  return g.build();
}

export function buildDetails(scene, L, hi) {
  const K = {
    wall: [], para: [], metal: [], glass: [], pent: [], mast: [], red: [], path: [], lawn: [],
    ac: [], hvac: [], tank: [], bulk: [], solar: [], dish: [],
  };
  const seeds = { tower: [], normal: [], house: [], rib: [], villa: [] };
  for (const b of L.bld.rib) seeds.rib.push(seedOf(b.x, b.z), 0);
  // 山上的别墅：标志位是门朝哪面；平顶一圈矮矮的压顶
  for (const b of L.bld.villa) {
    seeds.villa.push(seedOf(b.x, b.z), b.fid || 0);
    ring(K.para, b, b.base + b.h, 0.3, 0.22, 0xe6e2da);
  }
  // 屋顶上已有的东西（布局里随机放的机房、桅杆）先占位
  const occOf = new Map();
  const roofs = L.bld.tower.concat(L.bld.normal);
  for (const p of L.props) {
    const b = roofs.find(r => Math.abs(r.base + r.h - p.y) < 0.01 && Math.abs(p.x - r.x) < r.w / 2 && Math.abs(p.z - r.z) < r.d / 2);
    if (b) {
      if (!occOf.has(b)) occOf.set(b, []);
      occOf.get(b).push([p.x - p.w / 2 - 0.3, p.z - p.d / 2 - 0.3, p.x + p.w / 2 + 0.3, p.z + p.d / 2 + 0.3]);
    }
    if (p.w < 0.7) {
      K.mast.push({ x: p.x, z: p.z, y: p.y, h: p.h });
      K.red.push({ x: p.x, y: p.y + p.h + 0.2, z: p.z });
    } else K.pent.push(p);
  }
  const occ = b => { if (!occOf.has(b)) occOf.set(b, []); return occOf.get(b); };
  if (L.tallest) {
    const t = L.tallest, b = L.bld.tower.find(r => r.x === t.x && r.z === t.z && Math.abs(r.base + r.h - t.top) < 0.01);
    if (b) occ(b).push([t.x - 12, t.z - 1.6, t.x + 12, t.z + 1.6]);
  }

  // ---- 高楼：每一层退台都有一圈金属压顶的女儿墙；最顶上放空调机组，高的楼四角有航空障碍灯 ----
  const towerTop = new Map();
  for (const b of L.bld.tower) {
    const k = b.x + ',' + b.z;
    towerTop.set(k, Math.max(towerTop.get(k) || 0, b.base + b.h));
  }
  for (const b of L.bld.tower) {
    const seed = seedOf(b.x, b.z);
    seeds.tower.push(seed, 0);
    const top = b.base + b.h, R = mulberry32(Math.floor(seed * 4294967296) ^ Math.round(top * 100));
    ring(K.para, b, top, 1.15, 0.3, 0x8d9296);
    if (Math.abs(top - towerTop.get(b.x + ',' + b.z)) > 0.01) continue;
    const place = placer(b, 1.4, R, occ(b));
    const n = 2 + Math.floor(R() * 4);
    for (let k = 0; k < n; k++) {
      const s = 1.15 + R() * 0.45, p = place(2.5 * s, 2.5 * s);
      if (p) K.hvac.push({ x: p[0], z: p[1], y: top, ry: Math.floor(R() * 4) * Math.PI / 2, s });
    }
    if (top > 60) for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.red.push({ x: b.x + sx * (b.w / 2 - 0.4), y: top + 1.35, z: b.z + sz * (b.d / 2 - 0.4) });
  }

  // ---- 普通楼：阳台、空调外机、落水管、屋顶 ----
  for (const b of L.bld.normal) {
    const seed = seedOf(b.x, b.z);
    const R = mulberry32(Math.floor(seed * 4294967296));
    const civic = b.kind === 'police' || b.kind === 'hospital';
    const g = grid(b, seed);
    let flags = 0;
    if (!civic && R() < (b.kind === 'beach' ? 0.85 : 0.5)) {
      const f1 = b.kind === 'beach' ? 3 : Math.floor(R() * 4);
      flags |= 1 << f1;
      if (R() < 0.55) flags |= 1 << ((f1 + 2) % 4);
      if (R() < 0.5) flags |= 16;
      if (R() < 0.3) flags |= 32;
      const glass = b.kind === 'beach' || R() < 0.35;
      for (let fid = 0; fid < 4; fid++) {
        if (!(flags & (1 << fid))) continue;
        const fw = faceW(b, fid), { nb, bay } = bays(g, fw);
        for (const j of floors(g)) {
          if (j < (g.shops ? 0 : 1)) continue;
          const y = g.gf + j * g.fh;
          if (flags & 32) balcony(K, b, fid, g.mg + 0.1, fw - g.mg - 0.1, y, glass);
          else for (let i = 0; i < nb; i++) {
            if ((i + (flags & 16 ? 1 : 0)) % 2 === 0) balcony(K, b, fid, g.mg + i * bay + bay * 0.07, g.mg + (i + 1) * bay - bay * 0.07, y, glass);
          }
        }
      }
    }
    seeds.normal.push(seed, flags);
    if (civic) {
      if (b.kind === 'police') ring(K.para, b, g.top, 1.0, 0.25, b.c);
      continue;
    }
    // 空调外机：挂在没有阳台的窗户下面
    if (R() < 0.75) {
      const pAC = 0.15 + R() * 0.25;
      const faces = [Math.floor(R() * 4)];
      if (R() < 0.5) faces.push((faces[0] + 1 + Math.floor(R() * 3)) % 4);
      for (const fid of faces) {
        const { nb, bay } = bays(g, faceW(b, fid));
        for (const j of floors(g)) for (let i = 0; i < nb; i++) {
          const isBal = (flags & (1 << fid)) && j >= (g.shops ? 0 : 1) && ((flags & 32) || (i + (flags & 16 ? 1 : 0)) % 2 === 0);
          if (isBal || R() > pAC) continue;
          const a = g.mg + (i + 0.5) * bay + (R() < 0.5 ? 0 : (R() < 0.5 ? -1 : 1) * bay * 0.2);
          const [x, z] = facePt(b, fid, a, 0);
          K.ac.push({ x, y: g.gf + (j + 0.195) * g.fh - 0.7, z, ry: FACE_RY[fid], s: 0.95 + R() * 0.15 });
        }
      }
    }
    // 落水管：沿墙角从屋顶通到地面
    for (let k = 0; k < 2; k++) {
      if (R() > 0.7) continue;
      const sx = R() < 0.5 ? -1 : 1, sz = R() < 0.5 ? -1 : 1;
      K.metal.push({ x: b.x + sx * (b.w / 2 + 0.07), z: b.z + sz * (b.d / 2 - 0.35), w: 0.11, d: 0.11, y: 0, h: g.top + 0.25, c: 0x6a6e72 });
    }
    // 屋顶：女儿墙、楼梯间、空调机组、水箱、太阳能热水器、卫星天线、电视天线
    const top = g.top;
    ring(K.para, b, top, 0.9 + R() * 0.25, 0.25, b.c);
    const place = placer(b, 0.9, R, occ(b));
    if (R() < 0.7) {
      const p = place(3.3, 3.3);
      if (p) K.bulk.push({ x: p[0], z: p[1], y: top, ry: Math.floor(R() * 4) * Math.PI / 2, s: 0.95 + R() * 0.12, c: b.c });
    }
    const nh = Math.floor(R() * 3) + (b.w * b.d > 500 ? 1 : 0);
    for (let k = 0; k < nh; k++) {
      const s = 0.85 + R() * 0.35, p = place(2.4 * s, 2.4 * s);
      if (p) K.hvac.push({ x: p[0], z: p[1], y: top, ry: Math.floor(R() * 4) * Math.PI / 2, s });
    }
    if (R() < 0.3 && b.h > 14) {
      const p = place(3.0, 3.0);
      if (p) K.tank.push({ x: p[0], z: p[1], y: top, ry: R() * 6.28, s: 0.9 + R() * 0.2, c: R() < 0.55 ? 0x7a5a42 : 0x9da2a6 });
    }
    if (R() < 0.35) {
      const ry = Math.floor(R() * 4) * Math.PI / 2, n = 2 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) {
        const p = place(2.2, 2.2);
        if (p) K.solar.push({ x: p[0], z: p[1], y: top, ry, s: 1 });
      }
    }
    if (R() < 0.5) {
      const n = 1 + Math.floor(R() * 3);
      for (let k = 0; k < n; k++) {
        const p = place(0.9, 0.9);
        if (p) K.dish.push({ x: p[0], z: p[1], y: top, ry: R() * 6.28, s: 0.8 + R() * 0.5 });
      }
    }
    if (R() < 0.25) {
      const p = place(0.6, 0.6);
      if (p) K.mast.push({ x: p[0], z: p[1], y: top, h: 2.5 + R() * 3, thin: true });
    }
  }

  // ---- 独栋住宅：门朝马路，门廊、小路、坡屋顶、烟囱 ----
  const roofB = new GeoBuilder(), trimB = new GeoBuilder();
  const lawnSeen = new Set();
  for (let i = 0; i < L.bld.house.length; i++) {
    const b = L.bld.house[i], rf = L.roofs[i];
    const seed = seedOf(b.x, b.z);
    const R = mulberry32(Math.floor(seed * 4294967296));
    const { x0, x1, z0, z1, key } = b.lot;
    if (!lawnSeen.has(key)) {
      lawnSeen.add(key);
      K.lawn.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, c: 0x6c8c46 });
    }
    // 门朝离得最近的那条马路；街角的房子（两边差不多近）随机挑一边
    const gap = [(b.z - b.d / 2) - z0, x1 - (b.x + b.w / 2), z1 - (b.z + b.d / 2), (b.x - b.w / 2) - x0];
    const ord = [0, 1, 2, 3].sort((a, c) => gap[a] - gap[c]);
    const fid = gap[ord[1]] - gap[ord[0]] < 3 && R() < 0.5 ? ord[1] : ord[0];
    seeds.house.push(seed, fid);
    const fw = faceW(b, fid), mid = fw / 2;
    // 门前小路：从台阶通到人行道
    const dist = gap[fid];
    if (dist > 1.4) K.path.push(faceBox(b, fid, mid - 0.65, mid + 0.65, 1.15, dist + 0.05, 0, 0.2, 0xb8b0a4));
    // 门廊：一级台阶、两根柱子、一块小雨棚、门边一盏壁灯
    const add = (bx, col, emit = 0) => trimB.box(bx.x, bx.y + bx.h / 2, bx.z, bx.w, bx.h, bx.d, col, emit);
    add(faceBox(b, fid, mid - 1.0, mid + 1.0, 0, 1.2, 0.12, 0.33), 0xa8a49c);
    add(faceBox(b, fid, mid - 1.3, mid + 1.3, 0, 1.45, 2.45, 2.6), 0xe9e5dc);
    for (const s of [-1, 1]) add(faceBox(b, fid, mid + s * 1.12 - 0.06, mid + s * 1.12 + 0.06, 1.2, 1.32, 0.33, 2.45), 0xe9e5dc);
    add(faceBox(b, fid, mid + 0.7, mid + 0.86, 0, 0.1, 1.85, 2.05), 0xffd9a0, 0.6);
    // 空调室外机：放在侧面墙根
    if (R() < 0.6) {
      const sf = (fid + (R() < 0.5 ? 1 : 3)) % 4, sw = faceW(b, sf);
      const [x, z] = facePt(b, sf, sw * (0.2 + R() * 0.6), 0.45);
      K.hvac.push({ x, z, y: 0.15, ry: FACE_RY[sf], s: 0.4 });
    }
    houseRoof(roofB, trimB, b, rf, R);
  }

  // ---- 网格 ----
  const box = (o, b) => { o.position.set(b.x, b.y, b.z); o.scale.set(b.w, b.h, b.d); };
  const kit = (o, it) => { o.position.set(it.x, it.y, it.z); o.rotation.y = it.ry || 0; o.scale.setScalar(it.s || 1); };
  const dm = detailMat();
  // 方块（BOX0）没有顶点色，用不读顶点色的那一版
  inst(scene, BOX0, detailMat({ vertexColors: false }), K.wall, box, true, true);
  inst(scene, BOX0, parapetMat(), K.para, box, true, true);
  inst(scene, BOX0, std(0xffffff, 0.45, 0.6), K.metal, box, hi, true);
  inst(scene, BOX0, new T.MeshStandardMaterial({ color: lin(0x9fbcc4), transparent: true, opacity: 0.3, roughness: 0.06, metalness: 0.2, depthWrite: false }), K.glass, box, false, false);
  inst(scene, BOX0, louverMat(), K.pent, box, true, true);
  inst(scene, BOX0, grassMat(), K.lawn, (o, s) => { o.position.set(s.x, 0, s.z); o.scale.set(s.w, 0.19, s.d); }, false, true);
  inst(scene, BOX0, pavingMat(), K.path, box, false, true);
  inst(scene, acGeo(), dm, K.ac, kit, hi, true);
  inst(scene, hvacGeo(), dm, K.hvac, kit, true, true);
  inst(scene, tankGeo(), dm, K.tank, kit, true, true);
  inst(scene, bulkGeo(), dm, K.bulk, kit, true, true);
  inst(scene, solarGeo(), dm, K.solar, kit, hi, true);
  inst(scene, dishGeo(), dm, K.dish, kit, hi, true);
  const mastGeo = new T.CylinderGeometry(0.06, 0.16, 1, 6).translate(0, 0.5, 0);
  inst(scene, mastGeo, std(0xc8ccd0, 0.5, 0.6), K.mast, (o, m) => { o.position.set(m.x, m.y, m.z); o.scale.set(m.thin ? 0.45 : 1, m.h, m.thin ? 0.45 : 1); }, hi, false);
  if (!roofB.empty) {
    const m = new T.Mesh(roofB.build(), roofTileMat());
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  }
  if (!trimB.empty) {
    const m = new T.Mesh(trimB.build(), vcMat('static'));
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  }
  // 航空障碍灯：夜里一闪一闪的红灯（白天只是个暗红的小灯罩）
  const anim = [];
  if (K.red.length) {
    const redMat = new T.MeshBasicMaterial({ color: lin(0x3a0a08) });
    inst(scene, BOX0, redMat, K.red, (o, r) => { o.position.set(r.x, r.y - 0.18, r.z); o.scale.setScalar(0.36); }, false, false);
    const blink = { value: 0 };
    inst(scene, new T.PlaneGeometry(1, 1), haloMat(blink), K.red.map(r => ({ x: r.x, y: r.y, z: r.z, c: 0xff2a1a })), (o, r) => { o.position.set(r.x, r.y, r.z); o.scale.setScalar(3.2); }, false, false);
    const off = lin(0x3a0a08), on = lin(0xff2a1a).multiplyScalar(2.5);
    anim.push((dt, t) => {
      const lit = Math.sin(t * 2.6) > 0.15 ? 1 : 0;
      const k = U.uNight.value * lit;
      blink.value = k * 1.4;
      redMat.color.copy(off).lerp(on, k);
    });
  }
  return { seeds, anim };
}

// 阳台：楼板 + 栏板（混凝土，墙色）或 玻璃栏板 + 金属扶手
function balcony(K, b, fid, a0, a1, y, glass) {
  const D = 1.15;
  K.wall.push(faceBox(b, fid, a0, a1, 0, D, y - 0.16, y, shade(b.c, 0.92)));
  if (!glass) {
    K.wall.push(faceBox(b, fid, a0, a1, D - 0.1, D, y, y + 1.0, b.c));
    K.wall.push(faceBox(b, fid, a0, a0 + 0.1, 0, D - 0.1, y, y + 1.0, b.c));
    K.wall.push(faceBox(b, fid, a1 - 0.1, a1, 0, D - 0.1, y, y + 1.0, b.c));
  } else {
    K.glass.push(faceBox(b, fid, a0 + 0.03, a1 - 0.03, D - 0.06, D - 0.04, y + 0.05, y + 0.98));
    K.glass.push(faceBox(b, fid, a0 + 0.03, a0 + 0.05, 0.02, D - 0.06, y + 0.05, y + 0.98));
    K.glass.push(faceBox(b, fid, a1 - 0.05, a1 - 0.03, 0.02, D - 0.06, y + 0.05, y + 0.98));
    K.metal.push(faceBox(b, fid, a0, a1, D - 0.08, D - 0.01, y + 0.98, y + 1.04, 0x9a9ea2));
    K.metal.push(faceBox(b, fid, a0, a0 + 0.06, 0, D - 0.08, y + 0.98, y + 1.04, 0x9a9ea2));
    K.metal.push(faceBox(b, fid, a1 - 0.06, a1, 0, D - 0.08, y + 0.98, y + 1.04, 0x9a9ea2));
  }
}

// 独栋住宅的坡屋顶：两块有厚度的斜屋面（铺瓦）、屋脊、两头的山墙（墙色）、檐口封板、烟囱、太阳能板。
// 先在屋顶自己的坐标系里拼（屋脊沿 x，两坡朝 ±z），再转到世界坐标
function houseRoof(roofB, trimB, b, rf, R) {
  const rb = new GeoBuilder(), tb = new GeoBuilder();
  const W = rf.w, Dp = rf.d, H = rf.h, hs = Dp / 2, Ls = Math.hypot(hs, H), al = Math.atan2(H, hs), t = 0.16;
  const Lw = W - 0.8, Sh = Dp - 0.8;
  const trim = 0xe9e5dc;
  for (const sg of [-1, 1]) {
    const ny = hs / Ls, nz = (sg * H) / Ls;
    rb.box(0, H / 2 - (ny * t) / 2, (sg * hs) / 2 - (nz * t) / 2, W, t, Ls + 0.02, rf.c, 0, 0, sg * al);
    tb.box(0, -0.05, sg * (hs - 0.03), W, 0.2, 0.06, trim);
  }
  rb.box(0, H + 0.02, 0, W, 0.14, 0.3, shade(rf.c, 0.8));
  const hc = H - t / Math.cos(al) - 0.03;
  for (const sx of [-1, 1]) {
    const xa = (sx * Lw) / 2;
    tb.prism([[-Sh / 2, 0], [Sh / 2, 0], [0, hc]], Math.min(xa, xa - sx * 0.12), Math.max(xa, xa - sx * 0.12), b.c);
    tb.box(xa + sx * 0.01, hc * 0.42, 0, 0.04, 0.45, 0.6, 0x3a3836);
    for (const sg of [-1, 1]) tb.box(sx * (W / 2 - 0.03), H / 2 - 0.06, (sg * hs) / 2, 0.06, 0.22, Ls, trim, 0, 0, sg * al);
  }
  // 烟囱：靠近一头山墙，从屋里穿出屋面，高出屋脊
  if (R() < 0.45) {
    const cx = (R() < 0.5 ? -1 : 1) * (Lw / 2 - 0.9 - R() * 1.2), cz = (R() < 0.5 ? -1 : 1) * (0.3 + R() * 1.0);
    const ch = H + 0.55 + R() * 0.4;
    const brick = [0x8c4f3e, 0x7a6a5e, 0x9a5a48][Math.floor(R() * 3)];
    tb.box(cx, (ch - 0.5) / 2, cz, 0.75, ch + 0.5, 0.6, brick);
    tb.box(cx, ch, cz, 0.9, 0.08, 0.75, 0x55524e);
    tb.box(cx + 0.15, ch + 0.16, cz, 0.22, 0.25, 0.22, 0x4a4744);
  }
  // 太阳能板：贴在一面坡上
  if (R() < 0.22) {
    const sg = R() < 0.5 ? -1 : 1, len = Math.min(6, Lw - 1.6), ws = Ls * 0.55;
    const ny = hs / Ls, nz = (sg * H) / Ls, sa = Ls * 0.55;
    const pz = (sg * hs) * (sa / Ls), py = H * (1 - sa / Ls);
    tb.box(0, py + ny * 0.09, pz + nz * 0.09, len, 0.05, ws, 0x1b2330, 0, 0, sg * al);
  }
  const m = new T.Matrix4().makeRotationY(rf.rot).setPosition(rf.x, rf.base, rf.z);
  roofB.merge(rb, m);
  trimB.merge(tb, m);
}
