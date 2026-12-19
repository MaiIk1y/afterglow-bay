// 导航：在道路网上找最短路线（单行路只能顺着开），给小地图和大地图画路线
import { BOUNDS } from './const.js';
import { NET } from './roads.js';
import { Beam } from './missions.js';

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
    x = Math.min(BOUNDS.x1, Math.max(BOUNDS.x0, x));
    z = Math.min(BOUNDS.z1, Math.max(BOUNDS.z0, z));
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
      const path = route(p.x, p.z, t.x, t.z, p.y, t.y);
      let len = 0;
      for (let i = 1; i < path.length; i++) len += dist(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]);
      this.path = path; this.len = len;
    }
  }
}
