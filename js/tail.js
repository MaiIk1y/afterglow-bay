// 开车时的追兵（主线第十、十一章和押运支线共用）：从身后追上来，或者从前面的路口插进来；甩远了就不追了。
import { dist } from './util.js';
import { RED } from './act.js';
import { spawnRunner } from './missions.js';
import { NET } from './roads.js';
const { sin, cos, atan2 } = Math;

// 前面路口的横街里冲出来：沿导航线找三五秒以后会经过的路口，在不跟你同路的那条街上放车，车头朝着路口，
// 离路口多远按两边到路口的时间算。没有导航线、山路上没有横街，就返回 null
let JN = null;
const jkey = (x, z) => `${Math.round(x / 4)},${Math.round(z / 4)}`;
function junction(x, z) {
  if (!JN) { JN = new Map(); for (const n of NET.nodes) if (n.edges.length > 2) JN.set(jkey(n.x, n.z), n); }
  for (let i = -1; i <= 1; i++) for (let k = -1; k <= 1; k++) { const n = JN.get(jkey(x + i * 4, z + k * 4)); if (n && dist(n.x, n.z, x, z) < 5) return n; } return null;
}
const SIDE = new Set(['street', 'avenue']);
export function cutIn(G, v, minD = 60) {
  const p = G.playerPos, P = G.nav.path; if (!P) return null; const sp = Math.max(9, v), C = []; let L = 0;
  for (let i = 1; i < P.length && L < sp * 6; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1]; L += dist(a[0], a[1], b[0], b[1]); if (L < sp * 2.4) continue; const n = junction(b[0], b[1]); if (!n) continue;
    const ang = (x, z) => atan2(x - n.x, z - n.z), ban = [ang(a[0], a[1]), c ? ang(c[0], c[1]) : 9];
    for (const id of n.edges) {
      const e = NET.edges[id], dir = e.b === n.id ? 1 : -1; if (!SIDE.has(e.kind) || (e.oneway && dir < 0)) continue;
      const h = NET.heading(e, dir, false) + Math.PI, D = Math.min(e.len - 12, Math.max(30, 15 * L / sp + 4)); if (D < 28 || ban.some(q => q < 8 && Math.cos(q - h) > 0.85)) continue;
      const s = NET.lanePt(e, dir, e.len - D, e.lanes[0]); if (dist(s.x, s.z, p.x, p.z) < minD || G.inView(s.x, s.z, 4) || G.cars.some(o => dist(o.x, o.z, s.x, s.z) < 9)) continue; C.push({ x: s.x, z: s.z, y: s.y, h: s.h, e, dir, w: L });
    }
    if (C.length) break;
  }
  return C.length ? C[Math.floor(Math.random() * C.length)] : null;
}
export class Tail {
  // max 一共来几辆；two 同时最多几辆；first、gap 第一辆和后面每辆隔几秒；cut 第几辆从路口插进来（也可以是函数 n => 是不是）；
  // make(n) 给出 { type, paint, look, gun, keep, fast }；stop 离目的地多近就不再来新的；lose 离多远算甩掉，re 甩掉的那辆换个地方再来
  constructor(A, o) { this.A = A; this.G = A.G; this.o = o; this.list = []; this.n = 0; this.t = o.first; this.path = []; this.off = false; }
  get live() { return this.list.filter(c => c.active && !c.dead && c.ai && c.ai.mode === 'hunt'); }
  near(r) { const p = this.G.playerPos; return this.live.filter(c => dist(c.x, c.z, p.x, p.z) < r).length; }
  marks() { return this.live.map(c => ({ x: c.x, z: c.z, r: 1, small: true, foe: true, color: RED })); }
  // 你刚开过的路上、大约 d 米以前的地方（开得还不够远、那儿有车挡着就先不来）
  behind(d) {
    let q = null, L = 0; const T = this.path; for (let i = T.length - 1; i > 0; i--) { L += dist(T[i].x, T[i].z, T[i - 1].x, T[i - 1].z); if (L > d) { q = T[i - 1]; break; } }
    return q && !this.G.cars.some(c => dist(c.x, c.z, q.x, q.z) < 7) ? { x: q.x, z: q.z, y: q.y, h: q.h } : null;
  }
  // 每帧：v 是你开的车，left 是离目的地多远
  step(dt, v, left) {
    const G = this.G, o = this.o, p = G.playerPos, T = this.path, q = T[T.length - 1];
    if (!q || dist(q.x, q.z, p.x, p.z) > 4) { T.push({ x: p.x, z: p.z, y: v.y, h: atan2(v.vx, v.vz) }); if (T.length > 40) T.shift(); }
    if (!this.off && (this.t -= dt) <= 0 && this.n < o.max && this.live.length < o.two && left > (o.stop || 170)) {
      const cut = typeof o.cut === 'function' ? o.cut(this.n) : this.n === o.cut, c0 = cut ? cutIn(G, v.speed) : null, s = c0 || this.behind(o.near || 52); this.t = s ? o.gap : 0.5;
      if (s) {
        const n = this.n++, k = o.make(n), c = spawnRunner(G, s, k.type, k.paint, k.look, { mode: 'hunt', fast: k.fast || 23, gap: k.keep || 0 });
        if (!c0) { const u = Math.min(24, v.speed + 3); c.vx = sin(s.h) * u; c.vz = cos(s.h) * u; } c.wave = n; this.list.push(c); this.A.cars.push(c);
        if (k.gun) { G.gang.add(-0.38, -0.1, 0, { car: c, gun: k.gun, look: k.look, hp: 80, view: 60 }); G.gang.rouse(); } if (o.came) o.came(n, c, !!c0);
      }
    }
    // 甩远了就不追了
    for (const c of this.live) if (dist(c.x, c.z, p.x, p.z) > (o.lose || 260)) { c.lostT = (c.lostT || 0) + dt; if (c.lostT > (o.re ? 2.5 : 4) && !(o.re && G.inView(c.x, c.z, 4))) { this.drop(c); if (o.re && this.n > 0) { this.n--; this.t = Math.max(this.t, 1.5); } } } else c.lostT = 0;
  }
  drop(c) { for (const o of this.G.chars) if (o.car === c && o.gm) o.gm.out = true; this.G.removeCar(c); }
  // 快到地方了：掉头走人。真有人在追才返回 true
  quit() { const L = this.live, p = this.G.playerPos; this.off = true; for (const c of L) { c.ai.mode = 'flee'; c.ai.gap = 0; c.ai.flee = p; } if (L.length) for (const o of this.G.gang.list) if (o.car) o.gm.mode = 'wait'; return L.length > 0; }
}
