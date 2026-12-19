// 晚霞快速路：环城的高架快速路。西头在山脚路（x = 104）接地面，沿山脚北边往东，东北角一个大弯转向南，
// 顺着清水河正上方一直到港口路落地。晚霞大道上有一组菱形立交（南下、北上各一个出口、一个入口）。
// 这里搭快速路的路网，算防撞墙、桥墩、路灯、指路牌的位置，回答「这一点的桥面有多高」，最后建桥的网格。
// 桥面就是路面本身（路网里这几条路的折线带着高度）；车和人按自己现在的高度判断在桥上还是桥下。
import { PROFILE, CHANNEL as CH } from './city.js';
import { GeoBuilder, BOX0, inst, CHUNKS } from './geo.js';
import { concreteMat, haloMat, std, lin } from './materials.js';

export const DECK = 7.5;      // 主线桥面高度（米）
export const SLAB = 1.25;     // 桥面板厚度
const BAR = 0.5;              // 防撞墙宽度（在路面外侧）
const BAR_H = 0.85;           // 防撞墙高度
const SOLID = 5.5;            // 桥面离地不到这么高：下面是挡土墙填起来的实心路堤
const NAME = '晚霞快速路';
// 在哪几段东西向的路上加丁字路口（快速路和匝道落地的地方）：'i,j' → 节点的 x
const N1 = 240, N2 = 668;     // 主线上匝道分流、合流的地方（z）
const RX = 22.2, RL = 100;    // 匝道从主线外侧车道横移 RX 米，用 RL 米长的 S 弯（落地的地方在河道两岸的绿化带上）
const RAMP_C = 4.8;           // 匝道起点（终点）中线离主线中线多远：匝道外沿正好接上主线外沿
const TX = [710 - RAMP_C - RX, 710 + RAMP_C + RX];   // 匝道在晚霞大道上落地的丁字路口
export const FWY_SPLITS = { '1,0': [104], '10,7': TX, '10,13': [710] };

// 桥面板厚度：匝道薄一点（和主线叠在一起的地方，匝道的板底藏在主线的板里，不会和主线的板底打架）
export const thOf = e => (e.kind === 'ramp' ? SLAB - 0.1 : SLAB);
const ss01 = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
// 一段坡：s 从 0 到 L，高度从 0 升到 H；两头各 Lt 米是竖曲线（抛物线），中间是直坡
export function climb(s, L, H, Lt) {
  if (s <= 0) return 0;
  if (s >= L) return H;
  const g = H / (L - Lt);
  if (s < Lt) return (g * s * s) / (2 * Lt);
  if (s > L - Lt) { const r = L - s; return H - (g * r * r) / (2 * Lt); }
  return g * (s - Lt / 2);
}

// 主线中线（俯视）：西头丁字路口 → 小弯向东 → 山脚北边 → 东北角大弯 → 沿河道向南到港口路
function mainLine() {
  const P = [[104, 0]];
  const line = (x, z, step) => {
    const [x0, z0] = P[P.length - 1], n = Math.max(1, Math.round(Math.hypot(x - x0, z - z0) / step));
    for (let k = 1; k <= n; k++) P.push([x0 + ((x - x0) * k) / n, z0 + ((z - z0) * k) / n]);
  };
  const arc = (cx, cz, r, a0, a1, step) => {
    const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) * r) / step));
    for (let k = 1; k <= n; k++) { const a = a0 + ((a1 - a0) * k) / n; P.push([cx + r * Math.sin(a), cz + r * Math.cos(a)]); }
  };
  line(104, -1, 5);
  arc(137, -1, 33, -Math.PI / 2, -Math.PI, 3);
  line(620, -34, 6);
  arc(620, 56, 90, Math.PI, Math.PI / 2, 4);
  line(710, N1, 6); const i1 = P.length - 1;
  line(710, N2, 6); const i2 = P.length - 1;
  line(710, 840, 5);
  return { P, i1, i2 };
}

// 在路网里加上快速路：tee(x, z) 是 network.js 在东西向的路上切出来的丁字路口节点
export function addFreeway(net, tee) {
  const { P, i1, i2 } = mainLine();
  const s = [0];
  for (let k = 1; k < P.length; k++) s.push(s[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
  const Lm = s[s.length - 1];
  // 西头：出了小弯在平地上走几米，再用 170 米爬到桥面；南头：过了合流点开始下，到港口路停止线前落地
  const sD = s[i2] + 4, LD = Lm - 11.5 - sD;
  const pts = P.map((p, k) => [p[0], Math.min(climb(s[k] - 58, 170, DECK, 45), DECK - climb(s[k] - sD, LD, DECK, 40)), p[1]]);
  const W = tee(104, 0), S = tee(710, 840), T1 = tee(TX[0], 454), T2 = tee(TX[1], 454);
  const n1 = net.node(710, N1, DECK, { merge: true }), n2 = net.node(710, N2, DECK, { merge: true });
  const o = { name: NAME, median: true, deck: true };
  const e1 = net.edge(W, n1, PROFILE.freeway, Object.assign({ pts: pts.slice(0, i1 + 1), s0: 0 }, o));
  const e2 = net.edge(n1, n2, PROFILE.freeway, Object.assign({ pts: pts.slice(i1, i2 + 1), s0: s[i1] }, o));
  const e3 = net.edge(n2, S, PROFILE.freeway, Object.assign({ pts: pts.slice(i2), s0: s[i2] }, o));
  // 匝道：都是南北向，按 z 取点；横向位置和高度各是 z 的函数
  const ramp = (a, b, z0, z1, fx, fy, name) => {
    const q = [], n = Math.round(Math.abs(z1 - z0) / 4);
    for (let k = 0; k <= n; k++) { const z = z0 + ((z1 - z0) * k) / n; q.push([fx(z), fy(z), z]); }
    return net.edge(a, b, PROFILE.ramp, { name, deck: true, pts: q, s0: 0 });
  };
  const zj = 454, stop = 12.5;          // 晚霞大道中线；匝道停止线离中线的距离
  const yN = z => DECK - climb(z - (zj - stop - 156.5), 156.5, DECK, 40);   // 晚霞大道以北的两条匝道
  const yS = z => climb(z - (zj + stop), 156.5, DECK, 40);                  // 以南的两条
  const xw = 710 - RAMP_C, xe = 710 + RAMP_C;
  ramp(n1, T1, N1, zj, z => xw - RX * ss01((z - N1) / RL), yN, '晚霞大道 出口');
  ramp(T1, n2, zj, N2, z => xw - RX + RX * ss01((z - (N2 - RL)) / RL), yS, '晚霞快速路 入口');
  ramp(n2, T2, N2, zj, z => xe + RX * ss01((N2 - z) / RL), yS, '晚霞大道 出口');
  ramp(T2, n1, zj, N1, z => xe + RX - RX * ss01((N1 + RL - z) / RL), yN, '晚霞快速路 入口');
  net.freeway = [e1, e2, e3];
}

// ---------- 桥面查询 ----------
// 只放快速路和匝道的线段，8 米一格
const DC = 8;
let DG = null, DEDGES = [];
const dkey = (cx, cz) => (cx + 4096) * 16384 + (cz + 4096);
function indexDecks(net) {
  DG = new Map();
  DEDGES = net.edges.filter(e => e.deck);
  for (const e of DEDGES) for (let k = 0; k < e.pts.length - 1; k++) {
    const a = e.pts[k], b = e.pts[k + 1], m = e.hw + BAR + 0.2;
    const seg = { e, k, q: 0 };
    for (let cx = Math.floor((Math.min(a[0], b[0]) - m) / DC); cx <= Math.floor((Math.max(a[0], b[0]) + m) / DC); cx++)
      for (let cz = Math.floor((Math.min(a[2], b[2]) - m) / DC); cz <= Math.floor((Math.max(a[2], b[2]) + m) / DC); cz++) {
        const kk = dkey(cx, cz);
        let l = DG.get(kk);
        if (!l) DG.set(kk, (l = []));
        l.push(seg);
      }
  }
}
// 一点到某段桥面中线的投影（和 RoadNet.project 一样，这里自己算，免得引用路网对象）
const PR = { d: 0, lat: 0, py: 0, t: 0 };
function proj(e, k, x, z) {
  const p0 = e.pts[k], p1 = e.pts[k + 1];
  const dx = p1[0] - p0[0], dz = p1[2] - p0[2], L2 = dx * dx + dz * dz || 1;
  let t = ((x - p0[0]) * dx + (z - p0[2]) * dz) / L2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = p0[0] + dx * t, pz = p0[2] + dz * t;
  PR.t = t; PR.py = p0[1] + (p1[1] - p0[1]) * t;
  PR.d = Math.hypot(x - px, z - pz);
  PR.lat = ((x - px) * -dz + (z - pz) * dx) / Math.sqrt(L2);
  return PR;
}
// 每条桥面取离这一点最近的那一段（坡上相邻两段的端点高度不一样，不能随便拿一段的端点）
let QS = 0;
function nearestPerDeck(l, x, z) {
  const q = ++QS;
  for (const s of l) {
    const e = s.e, r = proj(e, s.k, x, z);
    if (e._q !== q || r.d < e._d) { e._q = q; e._d = r.d; e._py = r.py; }
  }
  return q;
}
// (x, z) 处、不高于 y + 1.2 米的最高桥面（含防撞墙底下那一条）；没有就是 -Infinity
export function deckAt(x, z, y) {
  if (!DG) return -Infinity;
  const l = DG.get(dkey(Math.floor(x / DC), Math.floor(z / DC)));
  if (!l) return -Infinity;
  const q = nearestPerDeck(l, x, z);
  let best = -Infinity;
  for (const s of l) {
    const e = s.e;
    if (e._q === q && e._d <= e.hw + BAR && e._py <= y + 1.2 && e._py > best) best = e._py;
  }
  return best;
}
// 是不是开在（走在）高架桥上：脚下就是桥面，而且桥面离桥下地面有一层楼高
export function onFreeway(x, z, y) {
  const d = deckAt(x, z, y);
  return d > 1.5 && y - d < 0.8;
}
// 这一点是不是在桥面板里面（相机用：别让镜头穿过桥面）
export function inDeck(x, y, z) {
  if (!DG) return false;
  const l = DG.get(dkey(Math.floor(x / DC), Math.floor(z / DC)));
  if (!l) return false;
  const q = nearestPerDeck(l, x, z);
  for (const s of l) {
    const e = s.e;
    if (e._q === q && e._d <= e.hw + BAR && y < e._py + 0.1 && y > e._py - thOf(e) - 0.1) return true;
  }
  return false;
}
// 相机射线：从 (ox, oy, oz) 沿 d 方向，maxT 以内第一次碰到桥面板的距离
export function deckRay(ox, oy, oz, dx, dy, dz, maxT) {
  if (!DG) return maxT;
  for (let t = 0.3; t < maxT; t += 0.35) if (inDeck(ox + dx * t, oy + dy * t, oz + dz * t)) return t;
  return maxT;
}

// ---------- 布局：防撞墙、桥墩、路灯、指路牌（纯数据） ----------
// base(x, z)：桥下地面的高度（不算桥面）
export function layoutFreeway(L, net, col, base) {
  indexDecks(net);
  const F = { decks: [], barriers: [], piers: [], lamps: [], gantries: [], cushions: [], walls: [] };
  // 这一点在不在别的桥面的路面上（高度差不多）：分流、合流的地方两块桥面连在一起，不要墙。
  // 匝道刚分出来那几米，匝道外侧的墙和主线的墙在同一个地方：留匝道的，主线的让掉
  const onOther = (x, z, y, e) => {
    const l = DG.get(dkey(Math.floor(x / DC), Math.floor(z / DC)));
    if (l) for (const s of l) {
      if (s.e === e) continue;
      const r = proj(s.e, s.k, x, z);
      const lim = e.kind === 'freeway' && s.e.kind === 'ramp' ? s.e.hw + 0.3 : s.e.hw - 0.05;
      if (r.d <= lim && Math.abs(r.py - y) < 1.2) return true;
    }
    return false;
  };
  const wall = (ax, az, bx, bz, r, y0, h) => {
    const w = { seg: true, ax, az, bx, bz, r, y0, h, x0: Math.min(ax, bx) - r, x1: Math.max(ax, bx) + r, z0: Math.min(az, bz) - r, z1: Math.max(az, bz) + r };
    L.boxes.push(w);
    F.walls.push(w);
  };
  for (const e of DEDGES) {
    // 沿路每 2 米取一个断面：中线位置、高度、右侧法线（a→b 方向）、桥下地面、是不是实心路堤
    const S = [];
    const p = e.pts;
    for (let k = 0; k < p.length - 1; k++) {
      const a = p[k], b = p[k + 1], len = Math.hypot(b[0] - a[0], b[2] - a[2]), m = Math.max(1, Math.round(len / 2));
      for (let q = 0; q < m || (k === p.length - 2 && q === m); q++) {
        const t = q / m;
        let nx = e.nx[k] + (e.nx[k + 1] - e.nx[k]) * t, nz = e.nz[k] + (e.nz[k + 1] - e.nz[k]) * t;
        const nl = Math.hypot(nx, nz) || 1;
        nx /= nl; nz /= nl;
        const x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t;
        const g = Math.min(base(x + nx * e.hw, z + nz * e.hw), base(x, z), base(x - nx * e.hw, z - nz * e.hw));
        S.push({ u: e.cum[k] + len * t, x, y, z, nx, nz, g, solid: y - g < SOLID });
      }
    }
    const D = { e, S };
    F.decks.push(D);
    // 两侧防撞墙：桥面比地面高出 0.6 米以上、又不在别的桥面上的地方才有
    const hw = e.hw;
    for (const sd of [1, -1]) {
      const lo = sd * (hw + BAR / 2);
      // 每个断面：1 要墙；2 在别的桥面上（墙由那块桥面的墙接上）；0 贴地不要墙
      const pt = c => ({ x: c.x + c.nx * lo, y: c.y, z: c.z + c.nz * lo, ox: c.nx * sd, oz: c.nz * sd, g: c.g, solid: c.solid });
      const st = S.map(c => {
        const x = c.x + c.nx * lo, z = c.z + c.nz * lo;
        if (c.y - base(x, z) <= 0.6) return 0;
        return onOther(x, z, c.y, e) ? 2 : 1;
      });
      for (let i = 0; i < S.length; i++) {
        if (st[i] !== 1) continue;
        let j = i;
        while (j + 1 < S.length && st[j + 1] === 1) j++;
        // 和别的桥面交接的地方多接一个断面，两段墙首尾相连，中间不留缝
        const a = i > 0 && st[i - 1] === 2 ? i - 1 : i, b = j + 1 < S.length && st[j + 1] === 2 ? j + 1 : j;
        if (b > a) F.barriers.push({ pts: S.slice(a, b + 1).map(pt), sd, e });
        i = j;
      }
    }
    // 中间的隔离墩：快速路主线全程都有，到了平地丁字路口前面停
    if (e.median) {
      const u0 = net.nodes[e.a].junc ? e.ra + 4 : -1, u1 = net.nodes[e.b].junc ? e.len - e.rb - 4 : e.len + 1;
      const run = { pts: [], median: true, e };
      for (const c of S) if (c.u >= u0 && c.u <= u1) run.pts.push({ x: c.x, y: c.y, z: c.z, ox: c.nx, oz: c.nz, g: c.g, solid: true });
      if (run.pts.length >= 2) F.barriers.push(run);
    }
    // 实心路堤和桥面板交界的地方：路堤的端墙（桥下开过来的车会撞上）
    for (let i = 1; i < S.length; i++) {
      const A = S[i - 1], B = S[i];
      if (A.solid === B.solid || A.y - A.g < 0.6) continue;
      const c = A.solid ? A : B, w = hw + BAR;
      wall(c.x - c.nx * w, c.z - c.nz * w, c.x + c.nx * w, c.z + c.nz * w, 0.3, c.g - 1, c.y - thOf(e));
      D.ends = D.ends || [];
      D.ends.push(Object.assign({ dirU: A.solid ? 1 : -1 }, c));
    }
  }
  // 防撞墙的碰撞：每两个断面之间一段墙；实心路堤那段墙一直到地面
  for (const r of F.barriers) {
    const hr = r.median ? 0.3 : BAR / 2;
    for (let i = 1; i < r.pts.length; i++) {
      const A = r.pts[i - 1], B = r.pts[i];
      const th = thOf(r.e);
      const lowA = r.median ? A.y - 0.3 : A.solid ? A.g - 1 : A.y - th, lowB = r.median ? B.y - 0.3 : B.solid ? B.g - 1 : B.y - th;
      wall(A.x, A.z, B.x, B.z, hr, Math.min(lowA, lowB), Math.max(A.y, B.y) + BAR_H);
    }
  }

  // ---- 桥墩：桥面板下面每 30 米左右一排；不压在路上，主线两根圆柱 + 盖梁，匝道一根 ----
  // 过河的桥连人行道、栏杆一起让开；河道里的维修通道只要不压在路面上；河道坡顶的栏杆、两头的挡墙旁边不放
  const nearRoad = (x, z, m) => {
    const q = net.nearest(x, z, 24, { ok: g => !g.deck && g.kind !== 'channel' });
    if (q && q.d < q.e.hw + m + (q.e.bridge ? 4.6 : 0)) return true;
    const c = net.nearest(x, z, 12, { ok: g => g.kind === 'channel' });
    if (c && c.d < c.e.hw + 1.1) return true;
    if (z > CH.z0 - 2 && z < CH.z1 + 2 && (Math.abs(x - CH.x0) < 1.6 || Math.abs(x - CH.x1) < 1.6)) return true;
    return x > CH.x0 - 1 && x < CH.x1 + 1 && (Math.abs(z - CH.z0) < 2 || Math.abs(z - CH.z1) < 2);
  };
  for (const D of F.decks) {
    const e = D.e, isRamp = e.kind === 'ramp', S = D.S;
    const cols = isRamp ? [0] : [-5.2, 5.2];
    let last = -99;
    for (let i = 0; i < S.length; i++) {
      const c = S[i];
      if (c.solid || c.u - last < 30) continue;
      // 离路堤端墙、桥面两头太近的不放
      if (D.ends && D.ends.some(q => Math.abs(q.u - c.u) < 6)) continue;
      if (isRamp) {
        // 匝道和主线挨在一起的那段，由主线的桥墩托着
        const l = DG.get(dkey(Math.floor(c.x / DC), Math.floor(c.z / DC)));
        let inMain = false;
        if (l) for (const s of l) if (s.e.kind === 'freeway' && proj(s.e, s.k, c.x, c.z).d < s.e.hw + 5.5) { inMain = true; break; }
        if (inMain) continue;
      }
      let ok = true;
      for (const lo of cols) if (nearRoad(c.x + c.nx * lo, c.z + c.nz * lo, 1.6)) { ok = false; break; }
      if (!ok) continue;
      const top = c.y - thOf(e);
      const pr = { x: c.x, z: c.z, y: top, nx: c.nx, nz: c.nz, ramp: isRamp, cols: [] };
      for (const lo of cols) {
        const px = c.x + c.nx * lo, pz = c.z + c.nz * lo, g = base(px, pz), rr = isRamp ? 0.65 : 0.75;
        pr.cols.push({ x: px, z: pz, g });
        col(px - rr, pz - rr, px + rr, pz + rr, top, g - 1);
      }
      F.piers.push(pr);
      last = c.u;
    }
  }

  // ---- 路灯：主线中间隔离墩上每 45 米一根双臂灯（按整条主线的里程排），匝道外侧每 40 米一根 ----
  // 灯的位置和路面着色器里画的光池对得上：主线在里程 ≡ 20（mod 45）处，匝道在 u ≡ 15（mod 40）处
  for (const D of F.decks) {
    const e = D.e, isRamp = e.kind === 'ramp', step = isRamp ? 40 : 45, off = isRamp ? 15 : 20;
    e.lampPh = isRamp ? -off : e.s0 - off;
    const u0 = net.nodes[e.a].junc ? e.ra + 6 : 0, u1 = net.nodes[e.b].junc ? e.len - e.rb - 6 : e.len - 0.5;
    for (let u = (((-e.lampPh) % step) + step) % step; u <= u1; u += step) {
      if (u < u0) continue;
      const P = net.pointAt(e, u), nx = -P.tz, nz = P.tx;
      if (isRamp) {
        const lo = e.hw + BAR / 2, x = P.x + nx * lo, z = P.z + nz * lo;
        if (onOther(x, z, P.y, e) || P.y - base(x, z) < 0.6) continue;
        F.lamps.push({ e, u, x, y: P.y, z, ax: -nx, az: -nz, arms: 1 });
      } else F.lamps.push({ e, u, x: P.x, y: P.y, z: P.z, ax: nx, az: nz, arms: 2 });
    }
  }

  // ---- 门架指路牌：出口前 120 米左右，横跨那个方向的车道 ----
  const main = net.freeway.map(id => net.edges[id]);
  const gantry = (e, z, dir) => {
    // 那个方向的车道在中线哪一侧：沿 a→b 开（dir = +1）在 a→b 的右侧
    const D = F.decks.find(d => d.e === e);
    let c = D.S[0];
    for (const q of D.S) if (Math.abs(q.z - z) < Math.abs(c.z - z)) c = q;
    const nx = c.nx * dir, nz = c.nz * dir, mid = 4.9;
    F.gantries.push({ x: c.x, y: c.y, z: c.z, nx, nz, l0: 0.55, l1: e.hw + BAR / 2 });
    const fz = dir > 0 ? -1 : 1;   // 牌子朝着开过来的车
    L.signs.push({ text: '晚霞大道 出口', sub: 'EXIT  晚霞广场 · 清水河', x: c.x + nx * mid, y: c.y + 6.7, z: c.z + nz * mid + fz * 0.32, w: 8.2, h: 2.5, ry: dir > 0 ? Math.PI : 0, bg: '#1f6b46', fg: '#ffffff' });
  };
  gantry(main[0], N1 - 125, 1);
  gantry(main[2], N2 + 115, -1);

  // ---- 分流处的防撞桶（黄黑相间）：出口匝道内侧（左侧）防撞墙的起点 ----
  for (const D of F.decks) {
    const e = D.e;
    if (e.kind !== 'ramp' || !net.nodes[e.a].merge) continue;
    const run = F.barriers.find(b => b.e === e && b.sd === -1);
    if (!run) continue;
    const tip = run.pts[0];
    const P = net.pointAt(e, 0);
    const h = Math.atan2(e.pts[Math.min(3, e.pts.length - 1)][0] - P.x, e.pts[Math.min(3, e.pts.length - 1)][2] - P.z);
    const c = { x: tip.x - Math.sin(h) * 1.6, y: tip.y, z: tip.z - Math.cos(h) * 1.6, h };
    F.cushions.push(c);
    wall(tip.x, tip.z, tip.x - Math.sin(h) * 3.2, tip.z - Math.cos(h) * 3.2, 0.45, tip.y - 0.3, tip.y + 0.95);
  }
  return F;
}

// ---------- 网格 ----------
// 防撞墙断面（横向位置 o：负的朝路面，正的朝外；y 从桥面算起）：底下一小段直的，再是陡坡、缓坡，顶上平的
const PROF_E = [[-0.25, 0], [-0.2, 0.08], [-0.12, 0.32], [-0.06, BAR_H], [0.25, BAR_H], [0.25, 0]];
const PROF_M = [[-0.3, 0], [-0.24, 0.08], [-0.15, 0.32], [-0.08, BAR_H], [0.08, BAR_H], [0.15, 0.32], [0.24, 0.08], [0.3, 0]];
export function buildFreeway(scene, F, W) {
  if (!F) return;
  const T = window.THREE;
  const chunks = new Map();
  const at = (x, z) => {
    const k = Math.floor(x / 192) + ',' + Math.floor(z / 192);
    let b = chunks.get(k);
    if (!b) chunks.set(k, (b = new GeoBuilder()));
    return b;
  };
  const col = hex => { const c = lin(hex); return [c.r, c.g, c.b]; };
  const C_DECK = col(0xaaa69d), C_SOFF = col(0x928e86), C_BAR = col(0xc4c0b6);
  const quad = (G, a, b, c, d, n, k) => { G.tri(a, b, c, n[0], n[1], n[2], k[0], k[1], k[2], 0); G.tri(a, c, d, n[0], n[1], n[2], k[0], k[1], k[2], 0); };

  // 桥面板：两侧的立面（实心路堤那段一直到地面）、板底、路面外沿到防撞墙那一条顶面
  for (const D of F.decks) {
    const e = D.e, S = D.S, w = e.hw + BAR, th = thOf(e);
    for (let i = 1; i < S.length; i++) {
      const A = S[i - 1], B = S[i];
      if (A.y - A.g < 0.05 && B.y - B.g < 0.05) continue;
      const G = at((A.x + B.x) / 2, (A.z + B.z) / 2);
      const solid = A.solid && B.solid;
      const gb = Math.min(A.g, B.g) - 0.6;
      const botA = solid ? gb : A.y - th, botB = solid ? gb : B.y - th;
      for (const sd of [1, -1]) {
        const ax = A.x + A.nx * w * sd, az = A.z + A.nz * w * sd, bx = B.x + B.nx * w * sd, bz = B.z + B.nz * w * sd;
        const n = [((A.nx + B.nx) / 2) * sd, 0, ((A.nz + B.nz) / 2) * sd];
        quad(G, [ax, botA, az], [bx, botB, bz], [bx, B.y, bz], [ax, A.y, az], n, C_DECK);
        const il = e.hw - 0.05;
        quad(G, [A.x + A.nx * il * sd, A.y + 0.012, A.z + A.nz * il * sd], [B.x + B.nx * il * sd, B.y + 0.012, B.z + B.nz * il * sd], [bx, B.y + 0.012, bz], [ax, A.y + 0.012, az], [0, 1, 0], C_DECK);
      }
      if (!solid) quad(G, [A.x - A.nx * w, A.y - th, A.z - A.nz * w], [A.x + A.nx * w, A.y - th, A.z + A.nz * w], [B.x + B.nx * w, B.y - th, B.z + B.nz * w], [B.x - B.nx * w, B.y - th, B.z - B.nz * w], [0, -1, 0], C_SOFF);
    }
    // 实心路堤的端墙
    for (const c of D.ends || []) {
      const G = at(c.x, c.z), tx = c.nz * c.dirU, tz = -c.nx * c.dirU;
      quad(G, [c.x - c.nx * w, c.g - 0.6, c.z - c.nz * w], [c.x + c.nx * w, c.g - 0.6, c.z + c.nz * w], [c.x + c.nx * w, c.y - th, c.z + c.nz * w], [c.x - c.nx * w, c.y - th, c.z - c.nz * w], [tx, 0, tz], C_DECK);
    }
  }

  // 防撞墙：断面沿折线挤出，两头封口
  for (const r of F.barriers) {
    const prof = r.median ? PROF_M : PROF_E, P = r.pts;
    for (let i = 1; i < P.length; i++) {
      const A = P[i - 1], B = P[i], G = at((A.x + B.x) / 2, (A.z + B.z) / 2);
      const ox = (A.ox + B.ox) / 2, oz = (A.oz + B.oz) / 2;
      for (let k = 0; k < prof.length - 1; k++) {
        const p = prof[k], q = prof[k + 1];
        let no = -(q[1] - p[1]), ny = q[0] - p[0];
        const nl = Math.hypot(no, ny) || 1;
        no /= nl; ny /= nl;
        quad(G, [A.x + A.ox * p[0], A.y + p[1], A.z + A.oz * p[0]], [B.x + B.ox * p[0], B.y + p[1], B.z + B.oz * p[0]],
          [B.x + B.ox * q[0], B.y + q[1], B.z + B.oz * q[0]], [A.x + A.ox * q[0], A.y + q[1], A.z + A.oz * q[0]], [ox * no, ny, oz * no], C_BAR);
      }
    }
    for (const [c, f] of [[P[0], 1], [P[P.length - 1], P.length - 2]]) {
      const o = P[f], tx = c.x - o.x, tz = c.z - o.z, tl = Math.hypot(tx, tz) || 1;
      const n = [tx / tl, 0, tz / tl], G = at(c.x, c.z);
      const v = prof.map(p => [c.x + c.ox * p[0], c.y + p[1], c.z + c.oz * p[0]]);
      for (let k = 1; k < v.length - 1; k++) G.tri(v[0], v[k], v[k + 1], n[0], n[1], n[2], C_BAR[0], C_BAR[1], C_BAR[2], 0);
    }
  }

  // 桥墩：圆柱 + 盖梁
  const cyl = new T.CylinderGeometry(1, 1, 1, 14);
  for (const p of F.piers) {
    const G = at(p.x, p.z), ry = Math.atan2(-p.nz, p.nx);
    const capH = p.ramp ? 0.85 : 1.1, capL = p.ramp ? 7.2 : 17.2, capD = p.ramp ? 1.4 : 1.7, rr = p.ramp ? 0.65 : 0.75;
    G.box(p.x, p.y - capH / 2, p.z, capL, capH, capD, 0xa6a299, 0, ry);
    for (const c of p.cols) {
      const y0 = c.g - 0.6, y1 = p.y - capH + 0.05;
      if (y1 > y0 + 0.2) G.geo(cyl, c.x, (y0 + y1) / 2, c.z, rr, y1 - y0, rr, 0xa6a299);
    }
  }
  // 分流处的防撞桶
  for (const c of F.cushions) {
    const G = at(c.x, c.z);
    for (let k = 0; k < 4; k++) {
      const f = (k - 1.5) * 0.8;
      G.box(c.x + Math.sin(c.h) * f, c.y + 0.47, c.z + Math.cos(c.h) * f, 0.9, 0.94, 0.78, k % 2 ? 0x26272a : 0xe2b21c, 0, c.h);
    }
  }

  const mat = concreteMat();
  for (const G of chunks.values()) {
    const m = new T.Mesh(G.build(), mat);
    m.castShadow = true; m.receiveShadow = true;
    scene.add(m);
    CHUNKS.push(m);
  }

  // 路灯杆、门架：钢的
  const ST = new GeoBuilder(), heads = [], halos = [];
  for (const l of F.lamps) {
    const y0 = l.y + BAR_H, top = l.y + 10.9;
    ST.geo(cyl, l.x, (y0 + top) / 2, l.z, 0.13, top - y0, 0.13, 0x6c7176);
    const ry = Math.atan2(-l.az, l.ax);
    for (const s of l.arms === 2 ? [1, -1] : [1]) {
      const ax = l.ax * s, az = l.az * s, L = l.arms === 2 ? 2.6 : 2.4;
      ST.box(l.x + ax * L * 0.5, top - 0.25, l.z + az * L * 0.5, L, 0.11, 0.11, 0x6c7176, 0, ry);
      heads.push({ x: l.x + ax * L, y: top - 0.42, z: l.z + az * L, ry });
      halos.push({ x: l.x + ax * L, y: top - 0.5, z: l.z + az * L, c: 0xfff0dc });
    }
  }
  for (const g of F.gantries) {
    const ry = Math.atan2(-g.nz, g.nx), x0 = g.x + g.nx * g.l0, z0 = g.z + g.nz * g.l0, x1 = g.x + g.nx * g.l1, z1 = g.z + g.nz * g.l1;
    for (const [x, z] of [[x0, z0], [x1, z1]]) ST.box(x, g.y + BAR_H + 3.85, z, 0.36, 7.7, 0.36, 0x7b8186);
    const span = g.l1 - g.l0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    for (const yy of [g.y + 8.25, g.y + 5.25]) ST.box(cx, yy, cz, span, 0.22, 0.22, 0x7b8186, 0, ry);
    for (let k = 0; k <= 6; k++) {
      const f = g.l0 + (span * k) / 6;
      ST.box(g.x + g.nx * f, g.y + 6.75, g.z + g.nz * f, 0.1, 3.0, 0.1, 0x7b8186, 0, ry);
    }
  }
  if (!ST.empty) {
    const m = new T.Mesh(ST.build(), std(0xffffff, 0.45, 0.6, { vertexColors: true }));
    m.castShadow = true;
    scene.add(m);
  }
  const hm = W && W.lampHeadMat ? W.lampHeadMat : new T.MeshBasicMaterial({ color: lin(0x8a8a80) });
  inst(scene, BOX0, hm, heads, (o, h) => { o.position.set(h.x, h.y, h.z); o.rotation.y = h.ry; o.scale.set(0.85, 0.16, 0.42); }, false, false);
  inst(scene, new T.PlaneGeometry(1, 1), haloMat(), halos, (o, h) => { o.position.set(h.x, h.y, h.z); o.scale.set(5, 5, 5); }, false, false);
}
