// 清水河：城市中间那条混凝土排洪渠。两岸是 36° 的混凝土斜坡，渠底 25 米宽、比地面低 5.5 米，
// 平时只有渠底正中间一道浅浅的水流；北头、南头各一道挡墙，墙上开着涵洞。五座桥横跨河道，桥下两道桥墩墙。
// 北城大道桥和 z = 710 那座桥各有一条维修坡道顺着西岸下到渠底，渠底一条维修通道把两条坡道连起来
// （追车的时候可以开下去，警察也会追下来）。
// 这里：回答「这一点的河道地面有多高」，在路网里加维修通道，排栏杆、桥、挡墙的位置和碰撞，最后建网格。
import { ZL, NZ, RIVER_I, PROFILE, CHANNEL as CH, isBridge } from './city.js';
import { GeoBuilder, CHUNKS } from './geo.js';
import { channelMat, std, lin } from './materials.js';
import { climb } from './freeway.js';

const K = -CH.y / (CH.t0 - CH.x0);      // 岸坡坡度（每米降多少）
const DIP = { hw: 3, d: 0.12 };         // 渠底正中间的低水槽：半宽、最深处
export const WATER_Y = CH.y - 0.03;      // 低水槽里的水面
const ss01 = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

// ---------- 桥 ----------
// 桥面板 x 从 x0 到 x1；z 方向是路面、两边 4 米人行道，再加 0.3 米栏杆（h 是半宽）
export const BRIDGES = [];
for (let j = 1; j < NZ; j++) if (isBridge(RIVER_I, j)) BRIDGES.push({ j, z: ZL[j].z, hw: ZL[j].p.hw, h: ZL[j].p.hw + 4.3 });
export function onBridge(x, z) {
  if (x < CH.x0 || x > CH.x1) return null;
  for (const b of BRIDGES) if (Math.abs(z - b.z) <= b.h) return b;
  return null;
}
const PIERS = [CH.cx - 4, CH.cx + 4];   // 桥下两道桥墩墙（低水槽从中间过）

// ---------- 维修坡道 ----------
// 从桥边（人行道外沿）开始贴着西岸往下 RL 米到渠底，路面中线从 RX0 横移 RDX 米；s：往下走的方向（+1 往南）
const RL = 60, RHW = 3, RX0 = CH.x0 + 4.25, RDX = 6.25, RLT = 12;
const BN = BRIDGES.find(b => b.j === 3), BS = BRIDGES.find(b => b.j === 11);
export const ACCESS = [
  { b: BN, s: 1, z0: BN.z + BN.h },
  { b: BS, s: -1, z0: BS.z - BS.h },
];
const FLOOR_X = RX0 + RDX;              // 渠底维修通道的中线
export const MOUTH = { x0: RX0 - RHW, x1: RX0 + RHW };   // 坡道口在桥上占的那一段（人行道在这里断开）
// 坡道往下走 d 米处：中线、两边、路面高度
function ramp(d) {
  const c = RX0 + RDX * ss01(d / RL);
  return { c, xw: c - RHW, xe: c + RHW, y: -climb(d, RL, -CH.y, RLT) };
}
function shelfAt(z) {
  for (const A of ACCESS) {
    const d = (z - A.z0) * A.s;
    if (d >= 0 && d <= RL) return ramp(d);
  }
  return null;
}
// 岸坡和渠底（不算坡道）
function bankY(x) {
  if (x < CH.t0) return -(x - CH.x0) * K;
  if (x > CH.t1) return -(CH.x1 - x) * K;
  const a = Math.abs(x - CH.cx);
  return a < DIP.hw ? CH.y - DIP.d * (1 - a / DIP.hw) : CH.y;
}

// ---------- 地面查询 ----------
export function inChannel(x, z) { return x > CH.x0 && x < CH.x1 && z > CH.z0 && z < CH.z1; }
// 河道里的地面（不管桥）：坡道那一段，坡道和西边坡顶之间填成一道斜面，坡道东边是挡土墙（墙外是原来的岸坡、渠底）
export function chanH(x, z) {
  if (!inChannel(x, z)) return NaN;
  const s = shelfAt(z);
  if (s && x <= s.xe) return x >= s.xw ? s.y : (s.y * (x - CH.x0)) / (s.xw - CH.x0);
  return bankY(x);
}
// 地面查询用：y 是查询者的高度，在桥面板底（-1 米）以上、又在桥上的，算桥面（返回 NaN 交给普通地面）
export function channelGround(x, z, y) {
  if (!inChannel(x, z)) return NaN;
  if (y > -1 && onBridge(x, z)) return NaN;
  return chanH(x, z);
}
// 河道里地面的坡度 [dh/dx, dh/dz]（车在岸坡、坡道上）；不在河道里、在桥上、悬在半空的返回 null
export function chanSlope(x, z, y) {
  if (!inChannel(x, z) || (y > -1 && onBridge(x, z))) return null;
  const h = chanH(x, z);
  if (y - h > 0.5) return null;
  // 旁边取的点用车真正踩的地面（桥上就是桥面 0 米）；高度突变的（坡道边的挡土墙、桥边）不算，改用单边差分
  const e = 0.35;
  const at = (px, pz) => {
    const v = channelGround(px, pz, y);
    const g = v === v ? v : onBridge(px, pz) ? 0 : h;
    return Math.abs(g - h) > 0.6 ? NaN : g;
  };
  const d = (a, b) => (a === a && b === b ? (a - b) / (2 * e) : a === a ? (a - h) / e : b === b ? (h - b) / e : 0);
  return [d(at(x + e, z), at(x - e, z)), d(at(x, z + e), at(x, z - e))];
}

// ---------- 路网：维修通道 ----------
// network.js 在这两座桥的路上切出丁字路口（drive：路面不断开，只给拐进拐出的车留转弯的地方）
export const CHAN_SPLITS = { [RIVER_I + ',' + BN.j]: [RX0], [RIVER_I + ',' + BS.j]: [RX0] };
export function addChannel(net, tee) {
  const C1 = tee(RX0, BN.z), C2 = tee(RX0, BS.z);
  const A = ACCESS[0], B = ACCESS[1], n = 15;
  const pts = [[RX0, 0, BN.z], [RX0, 0, BN.z + BN.hw], [RX0, 0, A.z0]];
  for (let k = 1; k <= n; k++) { const d = (RL * k) / n, r = ramp(d); pts.push([r.c, r.y, A.z0 + A.s * d]); }
  const zA = A.z0 + RL, zB = B.z0 - RL;
  for (let z = zA + 30; z < zB - 15; z += 30) pts.push([FLOOR_X, CH.y, z]);
  for (let k = n; k >= 1; k--) { const d = (RL * k) / n, r = ramp(d); pts.push([r.c, r.y, B.z0 + B.s * d]); }
  pts.push([RX0, 0, B.z0], [RX0, 0, BS.z - BS.hw], [RX0, 0, BS.z]);
  net.edge(C1, C2, PROFILE.channel, { name: '清水河 维修通道', pts });
}

// ---------- 布局：栏杆、桥、挡墙、碰撞（纯数据） ----------
export function layoutChannel(L, net, col) {
  const C = { rails: [], parapets: [], ar: [], heads: [], spans: [] };
  const wall = (ax, az, bx, bz, r, y0, h) => L.boxes.push({
    seg: true, ax, az, bx, bz, r, y0, h, x0: Math.min(ax, bx) - r, x1: Math.max(ax, bx) + r, z0: Math.min(az, bz) - r, z1: Math.max(az, bz) + r,
  });
  // 直的一段栏杆的碰撞：按不超过 16 米一段加
  const straight = (ax, az, bx, bz, r, y0, h) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 16));
    for (let k = 0; k < n; k++) wall(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, ax + ((bx - ax) * (k + 1)) / n, az + ((bz - az) * (k + 1)) / n, r, y0, h);
  };
  // 两岸坡顶：桥和桥之间一段段的栏杆（立在 0.25 米高的压顶上）
  let z = CH.z0;
  for (const b of BRIDGES) { C.spans.push([z, b.z - b.h]); z = b.z + b.h; }
  C.spans.push([z, CH.z1]);
  for (const [z0, z1] of C.spans) for (const x of [CH.x0, CH.x1]) {
    C.rails.push([[x, 0.25, z0], [x, 0.25, z1]]);
    straight(x, z0, x, z1, 0.2, -0.6, 1.3);
  }
  // 两头挡墙顶上的栏杆；南头快速路的路堤压在挡墙上，那一段由路堤的端墙挡着
  for (const [zh, sd] of [[CH.z0, -1], [CH.z1, 1]]) {
    const q = net.nearest(CH.cx, zh, 30, { ok: e => e.kind === 'freeway' });
    const gaps = q && net.pointAt(q.e, q.u).y < 4 ? [[q.x - q.e.hw - 0.6, q.x + q.e.hw + 0.6]] : [];
    let x = CH.x0;
    const seg = (a, b) => { if (b - a < 0.5) return; C.rails.push([[a, 0.25, zh], [b, 0.25, zh]]); straight(a, zh, b, zh, 0.2, -0.6, 1.3); };
    for (const [g0, g1] of gaps) { seg(x, g0); x = g1; }
    seg(x, CH.x1);
    C.heads.push({ z: zh, sd });
  }
  // 桥：两边的栏杆（坡道口那一侧让开坡道），桥面板、桥墩墙的碰撞
  for (const b of BRIDGES) {
    const z0 = b.z - b.h, z1 = b.z + b.h, A = ACCESS.find(a => a.b === b);
    for (const sd of [-1, 1]) {
      const zp = b.z + sd * (b.h - 0.17), mouth = A && A.s === sd;
      const x0 = mouth ? RX0 + RHW : CH.x0;
      C.parapets.push({ z: zp, x0, x1: CH.x1, sd, b });
      straight(x0, zp, CH.x1, zp, 0.18, -1, 1.15);
    }
    if (A) {
      // 坡道口（人行道断开的那一块）：桥面板的碰撞只到坡道口下面 0.3 米，坡道刚下去那几米的车不会撞到桥面板
      const zm0 = A.s > 0 ? b.z + b.hw : z0, zm1 = A.s > 0 ? z1 : b.z - b.hw, mx0 = RX0 - RHW, mx1 = RX0 + RHW;
      if (A.s > 0) col(CH.x0, z0, CH.x1, zm0, 0, -1); else col(CH.x0, zm1, CH.x1, z1, 0, -1);
      col(CH.x0, zm0, mx0, zm1, 0, -1);
      col(mx1, zm0, CH.x1, zm1, 0, -1);
      col(mx0, zm0, mx1, zm1, -0.3, -1);
      b.mouth = { x0: mx0, x1: mx1, z0: zm0, z1: zm1 };
    } else col(CH.x0, z0, CH.x1, z1, 0, -1);
    for (const px of PIERS) col(px - 0.5, z0 + 0.6, px + 0.5, z1 - 0.6, -1, CH.y - 0.2);
  }
  col(CH.x0, CH.z0 - 0.6, CH.x1, CH.z0, 0, CH.y - 0.2);
  col(CH.x0, CH.z1, CH.x1, CH.z1 + 0.6, 0, CH.y - 0.2);
  // 坡道外侧（东边）的栏杆：坡道比旁边的渠底高出半米以上的那一段
  for (const A of ACCESS) {
    const pts = [];
    for (let d = 0; d <= RL + 0.01; d += 2) {
      const r = ramp(d);
      if (r.y - bankY(r.xe + 0.3) < 0.45) break;
      pts.push([r.xe - 0.12, r.y, A.z0 + A.s * d]);
    }
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], c = pts[k];
      wall(a[0], a[2], c[0], c[2], 0.15, Math.min(a[1], c[1]) - 0.4, Math.max(a[1], c[1]) + 1.15);
    }
    C.ar.push({ A, rail: pts });
  }
  // 桥上的牌子：河名（朝路面），坡道口旁边的警示牌
  for (const b of BRIDGES) {
    const zp = b.z - b.h + 0.36;
    L.signs.push({ text: '清水河', sub: 'QINGSHUI RIVER', x: CH.x1 - 9, y: 0.62, z: zp, w: 2.6, h: 0.62, ry: 0, bg: '#1f4f7a', fg: '#ffffff' });
  }
  for (const A of ACCESS) {
    const zp = A.z0 - A.s * 0.36;
    L.signs.push({ text: '河道维修通道', sub: '汛期禁止进入 · 注意车辆', x: RX0 + RHW + 2.2, y: 0.62, z: zp, w: 2.8, h: 0.62, ry: A.s > 0 ? Math.PI : 0, bg: '#f2c230', fg: '#1a1a1a' });
  }
  return C;
}

// ---------- 网格 ----------
export function buildChannel(scene, C, W) {
  if (!C) return;
  const T = window.THREE;
  const chunks = new Map();
  const at = (x, z) => {
    const k = Math.floor(x / 192) + ',' + Math.floor(z / 192);
    let b = chunks.get(k);
    if (!b) chunks.set(k, (b = new GeoBuilder()));
    return b;
  };
  const lc = hex => { const c = lin(hex); return [c.r, c.g, c.b]; };
  const C_CON = lc(0xa19c91), C_WALL = lc(0x98938a), C_DARK = lc(0x121314), C_BR = lc(0xb4aea2), C_SOFF = lc(0x86817a);
  // 四边形：法线按给定的方向（tri 会自己调绕序）
  const quad = (G, a, b, c, d, n, k) => { G.tri(a, b, c, n[0], n[1], n[2], k[0], k[1], k[2], 0); G.tri(a, c, d, n[0], n[1], n[2], k[0], k[1], k[2], 0); };
  // 四边形：法线由几何算出来，朝上（sgn = 1）或朝某一边
  const quadN = (G, a, b, c, d, k, up = 1) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    if (ny * up < 0) { nx = -nx; ny = -ny; nz = -nz; }
    quad(G, a, b, c, d, [nx, ny, nz], k);
  };

  // 河道断面：西坡顶 → 西坡脚 → 低水槽 → 东坡脚 → 东坡顶
  const SEC = [[CH.x0, 0], [CH.t0, CH.y], [CH.cx - DIP.hw, CH.y], [CH.cx, CH.y - DIP.d], [CH.cx + DIP.hw, CH.y], [CH.t1, CH.y], [CH.x1, 0]];
  // 岸坡和渠底：每 8 米一节（坡道那几段，岸坡被坡道盖住，照样画在下面）
  for (let z = CH.z0; z < CH.z1 - 0.01; z += 8) {
    const z1 = Math.min(CH.z1, z + 8), G = at(CH.cx, (z + z1) / 2);
    for (let i = 0; i < SEC.length - 1; i++) {
      const a = SEC[i], b = SEC[i + 1];
      quadN(G, [a[0], a[1], z], [b[0], b[1], z], [b[0], b[1], z1], [a[0], a[1], z1], C_CON);
    }
  }
  // 坡顶的压顶（桥和桥之间）
  for (const [z0, z1] of C.spans) for (const x of [CH.x0, CH.x1]) at(x, (z0 + z1) / 2).box(x, 0.125, (z0 + z1) / 2, 0.6, 0.25, z1 - z0, 0xaca69b);
  // 两头的挡墙：墙面（从断面到地面）、压顶、三个涵洞口（黑洞洞的，带一圈混凝土框和铁栅）
  const ST = new GeoBuilder();
  for (const h of C.heads) {
    const G = at(CH.cx, h.z), n = [0, 0, -h.sd];
    for (let i = 0; i < SEC.length - 1; i++) {
      const a = SEC[i], b = SEC[i + 1];
      quad(G, [a[0], a[1], h.z], [b[0], b[1], h.z], [b[0], 0, h.z], [a[0], 0, h.z], n, C_WALL);
    }
    G.box(CH.cx, 0.125, h.z, CH.x1 - CH.x0 + 0.6, 0.25, 0.6, 0xaca69b);
    const zf = h.z - h.sd * 0.02;
    for (const cx of [CH.cx - 6.5, CH.cx, CH.cx + 6.5]) {
      const w = 3.6, yb = CH.y - (cx === CH.cx ? 0.05 : 0), yt = CH.y + 2.4;
      quad(G, [cx - w / 2, yb, zf], [cx + w / 2, yb, zf], [cx + w / 2, yt, zf], [cx - w / 2, yt, zf], n, C_DARK);
      const fz = h.z - h.sd * 0.12;
      G.box(cx, yt + 0.2, fz, w + 0.8, 0.4, 0.24, 0x959085);
      for (const s of [-1, 1]) G.box(cx + s * (w / 2 + 0.2), (yb + yt) / 2, fz, 0.4, yt - yb, 0.24, 0x959085);
      for (let k = 1; k < 6; k++) ST.box(cx - w / 2 + (w * k) / 6, (yb + yt) / 2, h.z - h.sd * 0.08, 0.07, yt - yb, 0.07, 0x4a4f53);
    }
  }
  // 桥：桥面板的底和两侧、坡道口的桥面、两边的栏杆（混凝土栏杆：底座、一排小立柱、扶手，每隔几米一根方墩）、桥下两道桥墩墙
  const cyl = new T.CylinderGeometry(1, 1, 1, 12);
  for (const b of BRIDGES) {
    const z0 = b.z - b.h, z1 = b.z + b.h, G = at(CH.cx, b.z);
    quad(G, [CH.x0, -1, z0], [CH.x1, -1, z0], [CH.x1, -1, z1], [CH.x0, -1, z1], [0, -1, 0], C_SOFF);
    for (const [zz, sd] of [[z0, -1], [z1, 1]]) quad(G, [CH.x0, -1, zz], [CH.x1, -1, zz], [CH.x1, 0.02, zz], [CH.x0, 0.02, zz], [0, 0, sd], C_BR);
    if (b.mouth) {
      const m = b.mouth;
      quad(G, [m.x0, 0.004, m.z0], [m.x1, 0.004, m.z0], [m.x1, 0.004, m.z1], [m.x0, 0.004, m.z1], [0, 1, 0], C_CON);
    }
    for (const px of PIERS) {
      const zl = z1 - z0 - 1.2, yb = CH.y - 0.1, yt = -1;
      G.box(px, (yb + yt) / 2, b.z, 1.0, yt - yb, zl - 1.0, 0x9a958a);
      for (const s of [-1, 1]) G.geo(cyl, px, (yb + yt) / 2, b.z + s * (zl / 2 - 0.5), 0.5, yt - yb, 0.5, 0x9a958a);
    }
  }
  for (const p of C.parapets) {
    const G = at((p.x0 + p.x1) / 2, p.z), len = p.x1 - p.x0, mx = (p.x0 + p.x1) / 2;
    G.box(mx, 0.11, p.z, len, 0.22, 0.36, 0xbbb5a9);
    G.box(mx, 0.92, p.z, len, 0.16, 0.4, 0xc3bdb1);
    const np = Math.max(2, Math.round(len / 10));
    const posts = [];
    for (let k = 0; k <= np; k++) posts.push(p.x0 + 0.25 + ((len - 0.5) * k) / np);
    for (const x of posts) G.box(x, 0.56, p.z, 0.5, 1.12, 0.5, 0xc2bcb0);
    for (let k = 0; k < np; k++) {
      const a = posts[k] + 0.25, c = posts[k + 1] - 0.25, nb = Math.max(1, Math.round((c - a) / 0.42));
      for (let q = 0; q < nb; q++) G.box(a + ((c - a) * (q + 0.5)) / nb, 0.53, p.z, 0.13, 0.62, 0.13, 0xbdb7ab);
    }
  }
  // 维修坡道：路面和西边的斜面、东边的挡土墙、坡道顶上那头的端面（在桥下）
  for (const a of C.ar) {
    const A = a.A;
    let prev = null;
    for (let d = 0; d <= RL + 0.01; d += 2) {
      const r = ramp(d), z = A.z0 + A.s * d, cur = { r, z, gb: bankY(r.xe) };
      if (prev) {
        const p = prev.r, G = at(r.c, z);
        quadN(G, [CH.x0, 0, prev.z], [p.xw, p.y, prev.z], [r.xw, r.y, z], [CH.x0, 0, z], C_CON);
        quadN(G, [p.xw, p.y, prev.z], [p.xe, p.y, prev.z], [r.xe, r.y, z], [r.xw, r.y, z], C_CON);
        if (p.y - prev.gb > 0.01 || r.y - cur.gb > 0.01) quad(G, [p.xe, p.y, prev.z], [r.xe, r.y, z], [r.xe, cur.gb, z], [p.xe, prev.gb, prev.z], [1, 0, 0], C_WALL);
      }
      prev = cur;
    }
    const r0 = ramp(0);
    at(r0.c, A.z0).tri([CH.x0, 0, A.z0], [r0.xe, 0, A.z0], [r0.xe, bankY(r0.xe), A.z0], 0, 0, -A.s, C_WALL[0], C_WALL[1], C_WALL[2], 0);
  }
  const mat = channelMat();
  for (const G of chunks.values()) {
    const m = new T.Mesh(G.build(), mat);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    CHUNKS.push(m);
  }

  // 钢栏杆：立柱每 2.4 米一根，上下两道扶手（坡道上的跟着坡度斜）
  const steel = 0x8d9499;
  const railLine = pts => {
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], c = pts[k], dx = c[0] - a[0], dy = c[1] - a[1], dz = c[2] - a[2], hl = Math.hypot(dx, dz);
      if (hl < 0.05) continue;
      const ry = Math.atan2(dx, dz), rx = -Math.atan2(dy, hl), L3 = Math.hypot(hl, dy);
      for (const yy of [1.05, 0.55]) ST.box((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 + yy, (a[2] + c[2]) / 2, 0.06, 0.06, L3, steel, 0, ry, rx);
      const n = Math.max(1, Math.round(hl / 2.4));
      for (let q = k === 1 ? 0 : 1; q <= n; q++) {
        const f = q / n;
        ST.box(a[0] + dx * f, a[1] + dy * f + 0.54, a[2] + dz * f, 0.07, 1.08, 0.07, steel);
      }
    }
  };
  for (const r of C.rails) {
    // 长的直栏杆切成 12 米一段，每段的扶手各是一根
    const [a, c] = r, n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[2] - a[2]) / 12)), pts = [];
    for (let k = 0; k <= n; k++) pts.push([a[0] + ((c[0] - a[0]) * k) / n, a[1], a[2] + ((c[2] - a[2]) * k) / n]);
    railLine(pts);
  }
  for (const a of C.ar) if (a.rail.length > 1) railLine(a.rail);
  if (!ST.empty) {
    const m = new T.Mesh(ST.build(), std(0xffffff, 0.5, 0.65, { vertexColors: true }));
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
  }

  // 低水槽里的水（和海用同一种水面材质，着色器里按位置把这一条染成浅浅的、往南流的河水）
  const wm = W && W.water;
  if (wm) {
    const w = 2 * DIP.hw * (1 - 0.03 / DIP.d) + 0.1;
    const water = new T.Mesh(new T.PlaneGeometry(w, CH.z1 - CH.z0), wm);
    water.rotation.x = -Math.PI / 2;
    water.position.set(CH.cx, WATER_Y, (CH.z0 + CH.z1) / 2);
    water.receiveShadow = false;
    scene.add(water);
  }
}
