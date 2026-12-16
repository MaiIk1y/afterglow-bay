// 导航：在城市道路网上找最短路线（路口为节点、街道为边），给小地图和大地图画路线
import { N, P, BOUNDS } from './const.js';
import { Beam } from './missions.js';

const NN = N + 1;               // 每边路口数
const id = (i, j) => j * NN + i;
const clampC = v => Math.min(N * P, Math.max(0, v));

const dist = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// 一个点到附近两条道路中线（竖向一条、横向一条）的投影：投影点、离路距离、所在路段两端的路口
function snaps(x, z) {
  const cx = clampC(x), cz = clampC(z);
  const ri = Math.round(cx / P), rj = Math.round(cz / P);
  const j0 = Math.min(N - 1, Math.floor(cz / P)), i0 = Math.min(N - 1, Math.floor(cx / P));
  const v = { x: ri * P, z: cz, a: id(ri, j0), b: id(ri, j0 + 1) };
  const h = { x: cx, z: rj * P, a: id(i0, rj), b: id(i0 + 1, rj) };
  for (const s of [v, h]) s.off = dist(x, z, s.x, s.z);
  return [v, h];
}
const nx = k => (k % NN) * P, nz = k => ((k / NN) | 0) * P;

// 从 (sx,sz) 沿道路到 (tx,tz) 的路线，返回折线点列 [[x,z], ...]
export function route(sx, sz, tx, tz) {
  const S = snaps(sx, sz), Tg = snaps(tx, tz);
  const D = new Float64Array(NN * NN).fill(Infinity), prev = new Int32Array(NN * NN).fill(-1);
  const seed = new Int8Array(NN * NN).fill(-1), done = new Uint8Array(NN * NN);
  S.forEach((s, si) => {
    for (const k of [s.a, s.b]) {
      const c = s.off + dist(s.x, s.z, nx(k), nz(k));
      if (c < D[k]) { D[k] = c; seed[k] = si; }
    }
  });
  for (;;) {
    let u = -1, best = Infinity;
    for (let k = 0; k < D.length; k++) if (!done[k] && D[k] < best) { best = D[k]; u = k; }
    if (u < 0) break;
    done[u] = 1;
    const ui = u % NN, uj = (u / NN) | 0;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const vi = ui + di, vj = uj + dj;
      if (vi < 0 || vj < 0 || vi > N || vj > N) continue;
      const v = id(vi, vj);
      if (best + P < D[v]) { D[v] = best + P; prev[v] = u; seed[v] = seed[u]; }
    }
  }
  // 最好的终点接法；同一路段上的起终点可以直接沿路走
  let cost = Infinity, end = -1, ts = null, direct = null;
  for (const t of Tg) {
    for (const k of [t.a, t.b]) {
      const c = D[k] + dist(nx(k), nz(k), t.x, t.z) + t.off;
      if (c < cost) { cost = c; end = k; ts = t; direct = null; }
    }
    for (const s of S) if (s.a === t.a && s.b === t.b) {
      const c = s.off + dist(s.x, s.z, t.x, t.z) + t.off;
      if (c <= cost) { cost = c; ts = t; direct = s; }
    }
  }
  let pts;
  if (direct) pts = [[sx, sz], [direct.x, direct.z], [ts.x, ts.z], [tx, tz]];
  else {
    const nodes = [];
    for (let k = end; k >= 0; k = prev[k]) nodes.push([nx(k), nz(k)]);
    nodes.reverse();
    const s = S[seed[end]] || S[0];
    pts = [[sx, sz], [s.x, s.z], ...nodes, [ts.x, ts.z], [tx, tz]];
  }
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
