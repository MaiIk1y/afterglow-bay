// 导航：在道路网上找最短路线（单行路只能顺着开），给小地图和大地图画路线
import { BOUNDS } from './const.js';
import { NET } from './roads.js';
import { Beam } from './missions.js';

const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
const near = (x, z) => NET.nearest(x, z, 60) || NET.nearest(x, z, 4000);

// 从 (sx,sz) 沿道路到 (tx,tz) 的路线，返回折线点列 [[x,z], ...]
export function route(sx, sz, tx, tz) {
  const net = NET, S = near(sx, sz), Q = near(tx, tz);
  if (!S || !Q) return [[sx, sz], [tx, tz]];
  const { D, via } = net.fromPoint(S.e, S.u);
  const e = Q.e;
  // 到终点那条路：从 a 端开进来（顺着 a→b），或者从 b 端开进来（双向路才行）；同一条路上可以直接开过去
  let best = D[e.a] + Q.u, endN = e.a;
  if (!e.oneway && D[e.b] + (e.len - Q.u) < best) { best = D[e.b] + (e.len - Q.u); endN = e.b; }
  let direct = false;
  if (S.e === e && (Q.u >= S.u || !e.oneway) && Math.abs(Q.u - S.u) <= best) direct = true;
  const pts = [[sx, sz]];
  if (direct) net.slice(e, S.u, Q.u, pts);
  else if (best < Infinity) {
    // 倒着找回起点：每个节点是从哪条路开过来的
    const legs = [];
    let k = endN, guard = 0;
    while (via[k] >= 0 && guard++ < 4000) {
      const g = net.edges[via[k]], from = g.a === k ? g.b : g.a;
      legs.push([g, from, k]);
      k = from;
    }
    // k 现在是起点那条路的某一端
    net.slice(S.e, S.u, k === S.e.b ? S.e.len : 0, pts);
    for (let i = legs.length - 1; i >= 0; i--) {
      const [g, from] = legs[i];
      net.slice(g, from === g.a ? 0 : g.len, from === g.a ? g.len : 0, pts);
    }
    net.slice(e, endN === e.a ? 0 : e.len, Q.u, pts);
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
    return t ? { x: t.x, z: t.z, color: t.color || 0xffcf4a } : null;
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
      const path = route(p.x, p.z, t.x, t.z);
      let len = 0;
      for (let i = 1; i < path.length; i++) len += dist(path[i - 1][0], path[i - 1][1], path[i][0], path[i][1]);
      this.path = path; this.len = len;
    }
  }
}
