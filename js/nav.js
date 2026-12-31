// 导航：在道路网上找最短路线（单行路只能顺着开），给小地图和大地图画路线
import { NET } from './roads.js';
import { CITY } from './city.js';
import { HARBORS } from './deck.js';
import { Beam } from './missions.js';
import { clamp } from './util.js';

const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
// y：这一点的高度（在高架上还是桥下）；不知道高度的点（地图上点的导航点）先找地面上的路（不算高架和河道里的维修通道）
// 知道高度时：只有点真的在桥面上（横向在桥宽以内）才算在高架/匝道上，否则找地面上的路
const near = (x, z, y) => {
  let q = null;
  if (y !== undefined) {
    q = NET.nearest(x, z, 60, { y, dy: 4 });
    if (q && q.e.deck && q.d > q.e.hw + 1) q = NET.nearest(x, z, 60, { y, dy: 4, ok: e => !e.deck }) || q;
  } else q = NET.nearest(x, z, 60, { ok: e => !e.deck && e.kind !== 'channel' });
  return q || NET.nearest(x, z, 60) || NET.nearest(x, z, 4000);
};

// 从 (sx,sz) 沿道路到 (tx,tz) 的路线，返回折线点列 [[x,z], ...]；sy：起点高度
// 按有向路段找最短路：单行只能顺着开，快速路中间有隔离墙不能掉头，只能按自己所在的那半边往前开
const dirsOf = q => (q.e.oneway ? [1] : q.e.median ? [q.lat >= 0 ? 1 : -1] : [1, -1]);
export function route(sx, sz, tx, tz, sy, ty) {
  const net = NET, S = near(sx, sz, sy), Q = near(tx, tz, ty);
  if (!S || !Q) return [[sx, sz], [tx, tz]];
  const sd = dirsOf(S);
  const { C, via } = net.fromPoint(S.e, S.u, sd);
  const e = Q.e;
  // 到终点那条路：从 a 端开进来（顺着 a→b），或者从 b 端开进来（双向路才行）
  let best = Infinity, endD = -1;
  for (const dir of e.oneway ? [1] : [1, -1]) {
    const d = net.dirId(e, dir), c = C[d] + (dir > 0 ? Q.u : e.len - Q.u) * e.cm;
    if (c < best) { best = c; endD = d; }
  }
  // 同一条路上、终点就在前面：直接开过去
  let direct = false;
  if (S.e === e) for (const dir of sd) if ((Q.u - S.u) * dir >= 0 && Math.abs(Q.u - S.u) * e.cm <= best) direct = true;
  const pts = [[sx, sz]];
  if (direct) net.slice(e, S.u, Q.u, pts);
  else if (best < Infinity) {
    // 倒着找回起点：每段路是从哪段开过来的
    const legs = [];
    let k = endD, guard = 0;
    while (k >= 0 && guard++ < 8000) { legs.push(k); k = via[k]; }
    // k 现在是 -2 / -3：出发时往哪个方向开
    net.slice(S.e, S.u, k === -2 ? S.e.len : 0, pts);
    for (let i = legs.length - 1; i >= 1; i--) {
      const g = net.edges[legs[i] >> 1], fwd = !(legs[i] & 1);
      net.slice(g, fwd ? 0 : g.len, fwd ? g.len : 0, pts);
    }
    net.slice(e, endD & 1 ? e.len : 0, Q.u, pts);
  } else pts.push([S.x, S.z], [Q.x, Q.z]);
  pts.push([tx, tz]);
  // 去掉重合点
  return pts.filter((p, i) => i === 0 || dist(p[0], p[1], pts[i - 1][0], pts[i - 1][1]) > 0.5);
}

// 在海上：直接指过去。岛大致是个长方形，被岛挡住就从外面的角上绕；目标在岸上，先到最近的码头，再走马路
const ISLE = [CITY.seaX + 14, -900, 1836, CITY.quayZ - 14], CORNER = [[-190, 1130], [1980, 1130], [1980, -1040], [-190, -1040]];
const inland = (x, z) => x > ISLE[0] && x < ISLE[2] && z > ISLE[1] && z < ISLE[3];
function blocked(ax, az, bx, bz) {
  let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
  for (const [p, q] of [[-dx, ax - ISLE[0]], [dx, ISLE[2] - ax], [-dz, az - ISLE[1]], [dz, ISLE[3] - az]]) {
    if (Math.abs(p) < 1e-9) { if (q < 0) return false; continue; }
    const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 > t0;
}
const length = L => { let n = 0; for (let i = 1; i < L.length; i++) n += dist(L[i - 1][0], L[i - 1][1], L[i][0], L[i][1]); return n; };
export function seaRoute(ax, az, bx, bz) {
  if (!blocked(ax, az, bx, bz)) return [[ax, az], [bx, bz]];
  let best = null, bl = Infinity;
  const seen = CORNER.map(c => [blocked(ax, az, c[0], c[1]), blocked(c[0], c[1], bx, bz)]);
  for (let i = 0; i < 4; i++) if (!seen[i][0]) for (const s of [0, 1, -1, 2]) {      // 从角 i 出发，再沿着岛边走 0、1、2 个角
    const L = [[ax, az]], n = Math.abs(s), e = Math.sign(s) || 1; let j = i; L.push(CORNER[j]);
    for (let k = 0; k < n; k++) { j = (j + e + 4) % 4; L.push(CORNER[j]); }
    if (seen[j][1]) continue; L.push([bx, bz]); const l = length(L); if (l < bl) { bl = l; best = L; }
  }
  return best || [[ax, az], [bx, bz]];
}
function boatRoute(ax, az, bx, bz, ty) {
  if (!inland(bx, bz)) return seaRoute(ax, az, bx, bz);
  let best = null, bl = Infinity;
  for (const h of HARBORS) { const L = seaRoute(ax, az, h.px ?? h.x, h.pz ?? h.z), l = length(L) + dist(h.x, h.z, bx, bz) * 1.35; if (l < bl) { bl = l; best = [L, h]; } }
  return best[0].concat(route(best[1].x, best[1].z, bx, bz, undefined, ty));
}

// 导航状态：当前目标（自己标的点优先，其次是任务目标）和路线
// 自己标的导航点用青色（粉色留给任务联系人阿梅）
export const WP_COLOR = 0x38d6ff;
const hex = c => '#' + c.toString(16).padStart(6, '0');
export class Nav {
  constructor(G) {
    this.G = G;
    this.waypoint = null;
    this.path = null;
    this.len = 0;
    this.color = hex(0xffcf4a);
    this.t = 0;
    this.key = '';
    this.beam = new Beam(G.scene, WP_COLOR, 2.2, 60);
  }
  // 在大地图上点一下：设导航点；点在已有导航点附近（tol 米内）就取消。返回 true 表示设下了新点
  setWaypoint(x, z, tol = 20) {
    x = clamp(x, -400, 1890); z = clamp(z, -950, 1230);
    const w = this.waypoint;
    const on = !(w && dist(w.x, w.z, x, z) < tol);
    this.waypoint = on ? { x, z } : null;
    this.key = '';
    this.update(0);
    return on;
  }
  target() {
    if (this.waypoint) return { x: this.waypoint.x, z: this.waypoint.z, color: WP_COLOR };
    const t = this.G.missions.targets().find(o => !o.small);
    return t ? { x: t.x, z: t.z, y: t.y, color: t.color || 0xffcf4a } : null;
  }
  update(dt) {
    const G = this.G, p = G.playerPos;
    const w = this.waypoint;
    if (w && G.state === 'play' && dist(p.x, p.z, w.x, w.z) < 14) { this.waypoint = null; G.hud.toast('到达导航点'); G.sfx.blip(); }
    const wp = this.waypoint;
    this.beam.show(wp ? wp.x : 0, 0.1, wp ? wp.z : 0, !!wp && G.state === 'play', false);
    const t = this.target();
    if (!t || G.state !== 'play') { this.path = null; this.len = 0; this.key = ''; return; }
    // 目标换了立刻重算，否则每 0.3 秒按玩家位置更新
    const key = Math.round(t.x) + ',' + Math.round(t.z);
    this.t -= dt;
    if (key !== this.key || this.t <= 0) {
      this.key = key; this.t = 0.3;
      this.color = hex(t.color);
      if (dist(p.x, p.z, t.x, t.z) < 12) { this.path = null; this.len = 0; return; }
      const c = G.playerCar, sea = c ? c.isBoat : (G.pc.on || G.player.swim) && !inland(p.x, p.z);
      this.path = sea ? boatRoute(p.x, p.z, t.x, t.z, t.y) : route(p.x, p.z, t.x, t.z, p.y, t.y); this.len = length(this.path);
    }
  }
}
