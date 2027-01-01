// 云顶车会：下山漂移赛。借一辆调好的车，顺着封了路的山道一路漂到山脚。
// 漂着走的每一米都算分，角度越大、车速越快分越高；贴着弯心的反光柱过、连着弯漂，倍数往上涨；撞上护栏就清零。
import { Job } from './job.js';
import { CLOSED } from './ai.js';
import { NET } from './roads.js';
import { fineAt } from './hillroad.js';
import { BENDS, beside } from './guard.js';
import { onTerrain } from './terrain.js';
import { randomLook } from './people.js';
import { GeoBuilder } from './geo.js';
import { vcMat } from './materials.js';
import { kitOf } from './vehicles.js';
import { clamp, pick, rand } from './util.js';
const T = window.THREE, { sin, cos, atan2, hypot, abs, min, max, round, PI, sign } = Math;

// legs：[路, 从哪 (米), 到哪 (米)]，起点写 null 是从坡顶那个路口出发，终点写 null 是到路口为止
export const DRIFTS = [
  { id: 'drift0', n: '云顶下山', d: '海燕 RS，三个弯，先找找手感', car: 'haiyan', paint: 0xf2c014, t: 80, legs: [[464, null, 34]], need: [900, 2200, 4000] },
  { id: 'drift1', n: '东岭下山', d: '红隼 GT，四个急弯一个接一个', car: 'kestrel', paint: 0x1f9aa0, t: 75, legs: [[468, null, 34]], need: [1000, 2400, 4300] },
  { id: 'drift2', n: '从塔顶到山脚', d: '雷蹄，翻过山脊一口气下到城边', car: 'thunder', paint: 0x9e1b1b, t: 130, legs: [[466, null, null], [464, null, 34]], need: [1800, 4200, 7200] },
];
export const MEET = { x: 264.8, z: -292.2, h: PI / 2 + 0.5, me: { x: 266.6, z: -291.2, h: -PI / 2 - 0.5 } };
const HILLS = [464, 465, 466, 467, 468, 469], wrap = a => a - 2 * PI * round(a / (2 * PI));

// ---------- 弯心的反光柱：软的，撞倒了自己弹回来 ----------
let postG = null;
function postGeo() {
  if (postG) return postG; const g = new GeoBuilder(), c = new T.CylinderGeometry(1, 1, 1, 10), R = 0.05;
  g.geo(c, 0, 0.02, 0, 0.13, 0.04, 0.13, 0x23262a); g.geo(c, 0, 0.5, 0, R, 0.96, R, 0xf2601f); for (const y of [0.56, 0.74]) g.geo(c, 0, y, 0, R + 0.004, 0.09, R + 0.004, 0xf6f8fa, 0.9); g.geo(c, 0, 0.99, 0, R * 0.8, 0.03, R * 0.8, 0xd9500f);
  return (postG = g.build());
}
class Posts {
  constructor(G, list) {
    this.G = G; this.list = list; const m = (this.mesh = new T.InstancedMesh(postGeo(), vcMat('static'), list.length)); m.frustumCulled = false; m.castShadow = true; G.scene.add(m);
    this.M = new T.Matrix4(); this.Q = new T.Quaternion(); this.A = new T.Vector3(); this.P = new T.Vector3(); this.S = new T.Vector3(1, 1, 1); for (const p of list) { p.a = 0; p.va = 0; p.ax = 1; p.az = 0; } list.forEach((_, i) => this.put(i)); m.instanceMatrix.needsUpdate = true;
  }
  put(i) { const p = this.list[i]; this.A.set(p.az, 0, -p.ax); this.Q.setFromAxisAngle(this.A, p.a); this.M.compose(this.P.set(p.x, p.y, p.z), this.Q, this.S); this.mesh.setMatrixAt(i, this.M); }
  // 被车推倒：朝车走的方向
  push(p, vx, vz) { const v = hypot(vx, vz) || 1; p.ax = vx / v; p.az = vz / v; p.a = max(p.a, 1.1); p.va = min(6, v * 0.4); }
  update(dt) {
    let on = false; this.list.forEach((p, i) => { if (!p.a && !p.va) return; p.va += (-70 * p.a - 4.2 * p.va) * dt; p.a = clamp(p.a + p.va * dt, -1.35, 1.35); if (abs(p.a) < 0.004 && abs(p.va) < 0.05) p.a = p.va = 0; this.put(i); on = true; }); if (on) this.mesh.instanceMatrix.needsUpdate = true;
  }
  remove() { this.G.scene.remove(this.mesh); this.mesh.dispose(); }
}
// 点到车身外沿的距离（俯视）
const gapTo = (c, p) => { const s = sin(c.h), q = cos(c.h), dx = p.x - c.x, dz = p.z - c.z; return hypot(max(0, abs(dx * q - dz * s) - c.t.wid / 2), max(0, abs(dx * s + dz * q) - c.t.len / 2)); };

const HEY = ['漂亮！', '就是这个味道！', '别收油！', '好角度！', '接着来，别断！'], OUCH = ['护栏可不长眼睛。', '哎，轻点，这车是借你的。', '没事，接着漂。'];

export class Drift extends Job {
  constructor(M, g, L) {
    super(M, g, L); const G = this.G; this.pts = 0; this.pot = 0; this.mul = 1; this.top = 1; this.idle = 0; this.far = 0; this.ang = 0; this.clips = 0; this.s = 0; this.out = 0; this.away = 0; this.stuck = 0; this.text = '准备…'; this.note = null; this.said = 0;
    G.hud.banner(L.n, '', '#ff8a3c', 2);
    this.fade(() => this.setup(), () => this.count(() => this.begin(), '漂起来！'));
  }

  // ---------- 路线 ----------
  plan() {
    let s = 0;
    this.legs = this.L.legs.map(([id, a, b]) => { const e = NET.edges[id], u0 = a ?? e.len - e.rb - 1, u1 = b ?? e.ra, l = { e, u0, u1, dir: sign(u1 - u0), s0: s, len: abs(u1 - u0) }; s += l.len; return l; }); this.len = s;
    const at = (l, u) => l.s0 + (u - l.u0) * l.dir, marks = []; this.bends = [];
    for (const l of this.legs) {
      const on = BENDS.filter(b => b.e === l.e && (b.um - l.u0) * l.dir > 0 && (b.um - l.u1) * l.dir < 0).map(b => { const a = at(l, b.u0), c = at(l, b.u1); return { b, l, s0: min(a, c), s1: max(a, c), slid: 0, in: -b.out }; }).sort((p, q) => p.s0 - q.s0);
      const post = (sm, side, kind) => { const P = beside(l.e, l.u0 + (sm - l.s0) * l.dir, side * (l.e.hw - (kind ? 0.2 : 0.45))); marks.push({ s: sm, x: P.x, y: P.y, z: P.z, kind, d: 99, sl: false }); };
      let from = l.s0 + 34;
      for (const q of on) {
        // 直道上左右交替，最后一根在弯的外侧：正好从外线切进去
        const n = Math.floor((q.s0 - 16 - from) / 40); for (let i = 0; i <= n && n >= 0; i++) post(q.s0 - 16 - i * 40, (i % 2 ? -1 : 1) * q.b.out, 0);
        for (const k of q.b.deg > 100 ? [0.28, 0.5, 0.72] : [0.5]) post(q.s0 + (q.s1 - q.s0) * k, q.in, 1); from = q.s1 + 22;
      }
      this.bends.push(...on);
    }
    marks.sort((a, b) => a.s - b.s); this.marks = marks; this.mk = 0; this.bk = 0;
  }
  // 车在路线上的哪儿：走了多少米、离中线多远
  where() {
    const c = this.c, q = NET.nearest(c.x, c.z, 60, { y: c.y, dy: 7, ok: e => this.legs.some(l => l.e === e) }); if (!q) return null; const l = this.legs.find(l => l.e === q.e), s = l.s0 + clamp((q.u - l.u0) * l.dir, 0, l.len);
    return abs(s - this.s) > 70 ? null : { s, l, u: q.u, lat: q.lat, off: abs(q.lat) - l.e.hw };
  }
  put(s, back = 0) { const l = this.legs.find(l => s <= l.s0 + l.len) || this.legs[this.legs.length - 1], u = l.u0 + (s - l.s0) * l.dir, P = fineAt(l.e, u), h = atan2(P.tx * l.dir, P.tz * l.dir); this.c.reset(P.x - sin(h) * back, P.z - cos(h) * back, h, P.y); this.c.wake(); return h; }

  setup() {
    const G = this.G, L = this.L; if (G.playerCar) G.pc.exit(true); this.plan();
    // 山上封路：车不再往里开，已经在山上的先请走；自己的车停在路线上就挪到集合点旁边
    for (const id of HILLS) CLOSED.add(id);
    for (const c of G.cars.slice()) {
      if (!c.active || !onTerrain(c.x, c.z) || c.club) continue; const q = NET.nearest(c.x, c.z, 9, { ok: e => HILLS.includes(e.id) }), mine = c.kind === 'owned' || c === G.lastCar; if (!q || (c.kind === 'parked' && q.d > q.e.hw + 1)) continue;
      if (!mine) { if (!c.show && !c.mission) G.removeCar(c); } else if (q.d < q.e.hw + 1.5 && this.legs.some(l => l.e === q.e)) { c.reset(271.5, -288.6, PI / 2 - 0.25, 50.6); c.sync(); }
    }
    const c = (this.c = this.car(L.car, L.paint, 0, 0, 0)); c.kit = kitOf(c); c.lent = true; const h = this.put(1.5); G.pc.enterCar(c); c.engineWarm = true; c.sync(); G.cam.yaw = h; G.cam.pitch = 0.22; G.cam.blend = 1; G.raceHold = true;
    this.posts = new Posts(G, this.marks);
    // 弯道外侧看热闹的人，站在护栏后面
    for (const q of this.bends) if (q.b.deg > 100) { const n = pick([3, 4, 4]); for (let i = 0; i < n; i++) { const P = beside(q.l.e, q.b.um + (i - (n - 1) / 2) * rand(3.4, 4.6) + 2, q.b.out * (q.l.e.hw + rand(2.0, 3.4))), f = this.person(randomLook(), P.x, P.z, atan2(P.tz * q.b.out, -P.tx * q.b.out)); f.kind = 'passenger'; f.state = i % 2 ? 'wave' : 'idle'; f.still = true; f.fan = q; } }
    this.bark({ drift0: '带着方向，点一下空格，车尾就甩出来了。', drift1: '这段弯一个接一个，松开方向它自己会收。', drift2: '雷蹄劲大，手上轻一点。一路漂到山脚，我在山顶看着。' }[L.id]);
  }
  begin() { this.timer = this.L.t; this.text = '带着方向点空格，漂着下山'; this.G.raceHold = false; }
  targets() { const l = this.legs && this.legs[this.legs.length - 1]; if (!l || !this.go) return []; const P = fineAt(l.e, l.u1); return [{ x: P.x, z: P.z, y: P.y, r: 5, color: 0xff8a3c, label: '终点' }]; }

  // ---------- 算分 ----------
  say2(t, sec = 1.3, bad = false) { this.note = [t, sec, bad]; }
  up(n) { this.mul = min(5, this.mul + n); this.top = max(this.top, this.mul); }
  bank(end) { const n = round(this.pot * this.mul); this.pot = 0; if (n > 0) { this.pts += n; this.say2(`漂移 +${n}`); this.G.sfx.tone(880 + min(600, n), 0.08, 0.1, 'triangle'); } if (end) this.mul = 1; return n; }
  // 撞了、出了路面：手里没结的分没了，倍数清零
  drop(why) { if (this.pot < 1 && this.mul <= 1.01) return; this.pot = 0; this.mul = 1; this.say2(`${why}，连漂断了`, 1.7, true); this.G.sfx.tone(220, 0.22, 0.14, 'sawtooth'); }
  tow(why) { this.drop(why); this.put(max(1, this.s - 4)); this.timer = max(0, this.timer - 3); this.away = this.stuck = this.out = 0; this.say2(`${why}，拖回路上 −3 秒`, 2, true); this.G.cam.blend = 1; }

  step(dt) {
    const G = this.G, c = this.c; if (this.posts) this.posts.update(dt); if (!c || this.done) return this.show();
    if (c.dead) return this.M.fail('把借来的车撞报废了'); if (G.wanted >= 1) return this.M.fail('把警察招上山了，车会散了');
    if (!this.go) { c.lastImpact = 0; return this.show(); }
    if (G.playerCar !== c) { this.gone = (this.gone || 0) + dt; this.text = `回到车上（${Math.ceil(8 - this.gone)}）`; if (this.gone > 8) return this.M.fail('你把车丢下了'); return this.show(); } if (this.gone) { this.gone = 0; this.text = '带着方向点空格，漂着下山'; }
    const b0 = Math.ceil(this.timer); this.timer = max(0, this.timer - dt); if (this.timer < 5 && Math.ceil(this.timer) !== b0) G.sfx.blip();

    const q = this.where(), v = c.speed, ang = abs(atan2(c.slip, max(0.1, c.vf))) * 57.3, slide = !!c.sl && ang > 8 && v > 5; let ds = 0;
    if (q) { ds = max(0, q.s - this.s); if (q.s > this.s) this.s = q.s; }
    const on = q && q.off < 0.35; this.out = on ? 0 : this.out + dt; if (this.out > 0.35) this.drop('出了路面');
    // 出去太远、卡住不动、掉头往回开：拖回来
    this.away = !q || q.off > 9 ? this.away + dt : 0; this.stuck = v < 1.2 && abs(c.ctl.thr) > 0.3 ? this.stuck + dt : 0; if (this.away > 2.2 || this.out > 6) return this.tow('出了路面'); if (this.stuck > 2.4) return this.tow('卡住了'); if (q && q.s < this.s - 45) return this.tow('方向反了');
    if (c.lastImpact > 0) { const hit = c.lastImpact; c.lastImpact = 0; if (hit > 4) { this.drop('撞上了'); if (G.clock - this.said > 9) { this.said = G.clock; this.bark(OUCH); } } }
    if (slide && on) {
      const k = clamp((ang - 4) / 27, 0.2, 1.45) * clamp(v / 15, 0.6, 1.7); this.pot += ds * 2.4 * k; this.far += ds; this.ang = max(this.ang, min(90, ang)); this.idle = 0; if (this.pot > 260) this.bank(false);      // 攒够一截就先结一次，别一撞全没了
    } else if (this.pot > 0 || this.mul > 1) { this.idle += dt; if (this.idle > 1.5) this.bank(true); }
    // 弯：漂着过了大半个弯，结一次分、倍数加 0.5
    for (; this.bk < this.bends.length && this.s > this.bends[this.bk].s1 + 2; this.bk++) {
      const w = this.bends[this.bk]; if (w.slid > (w.s1 - w.s0) * 0.5) { this.pot += 60; const n = this.bank(false); this.up(0.5); this.say2(`过弯 +${n}　倍数 ×${this.mul.toFixed(1)}`, 1.6); if (w.b.deg > 100) { this.cheer(w); if (G.clock - this.said > 7) { this.said = G.clock; this.bark(HEY); } } }
    }
    const w = this.bends[this.bk]; if (w && slide && on && this.s > w.s0) w.slid += ds;
    // 反光柱：车身离它多近
    for (let i = this.mk; i < this.marks.length && this.marks[i].s < this.s + 9; i++) {
      const m = this.marks[i], d = gapTo(c, m); if (d < m.d) m.d = d; if (slide && d < 3) m.sl = true; if (d < 0.03 && !m.hit) { m.hit = true; this.posts.push(m, c.vx, c.vz); G.sfx.burst(500, 0.07, 0.25, 'lowpass'); }
    }
    for (; this.mk < this.marks.length && this.s > this.marks[this.mk].s + 3.5; this.mk++) {
      const m = this.marks[this.mk]; if (m.d > 1.7 || !m.sl) continue; this.clips++; const close = m.d < 0.6, n = m.kind ? (close ? 80 : 50) : close ? 50 : 30; this.pot += n; this.up(m.kind ? 0.2 : 0.1); this.say2(`${m.kind ? (close ? '擦着弯心' : '贴弯心') : '过杆'} +${n}`, 1); G.sfx.tone(m.kind ? 1480 : 1175, 0.07, 0.12, 'triangle');
    }
    if (this.s >= this.len - 1 || this.timer <= 0) this.stop(this.s >= this.len - 1);
    if (this.note && (this.note[1] -= dt) <= 0) this.note = null; this.now = slide && on ? ang : 0; this.show();
  }
  show() { const n = this.note, left = this.legs && this.go ? `还有 ${max(0, round((this.len - this.s) / 10) * 10)} 米` : ''; this.G.hud.score({ l: `连漂 ×${this.mul.toFixed(1)}`, n: this.pts, r: left, need: this.L.need, c: n ? n[0] : this.pot >= 1 ? `${this.now ? `${round(this.now)}°　` : ''}+${round(this.pot)}` : '', bad: !!(n && n[2]) }); }
  cheer(w) { for (const f of this.folk) if (f.fan === w) { f.state = 'wave'; } this.G.sfx.cheer && this.G.sfx.cheer(0.5); }

  // ---------- 到终点 / 时间到 ----------
  stop(ok) {
    const G = this.G; this.bank(true); this.done = true; this.ok = ok; this.rest = ok ? this.timer : 0; const add = round(this.rest * 15); if (add) this.pts += add; this.timer = null; G.raceHold = true; this.text = ok ? '到山脚了！' : '时间到'; this.note = [ok ? `到终点　剩余时间 +${add}` : '时间到了', 9, !ok]; G.sfx.star();
    this.later(1.0, () => this.fade(() => this.home(), () => this.close()));
  }
  home() {
    const G = this.G, c = this.c; if (G.playerCar) G.pc.exit(true); this.c = null; c.mission = false; c.kind = 'wreck'; G.removeCar(c); const p = MEET.me; G.player.place(p.x, p.z, p.h); G.player.state = 'player'; G.cam.yaw = p.h; G.cam.pitch = 0.1; G.cam.blend = 1; G.raceHold = false;
  }
  close() {
    const rows = [['漂了多远', `${round(this.far)} 米`], ['最大角度', `${round(this.ang)}°`], ['最高倍数', `×${this.top.toFixed(1)}`], ['过杆、贴弯心', `${this.clips} / ${this.marks.length}`]], g = this.g, m = this.score(this.pts, 150 + this.pts * 0.12, rows);
    this.G.hud.sub(m === 3 ? pick(['这条山路以后归你管了。', '我录下来了，回去慢慢学。']) : m ? pick(['有点意思，再跑一趟？', '手法对了，胆子再大一点。']) : pick(['别急，先慢后快。', '松开方向它自己会收，别跟它较劲。']), g.who);
  }
  end() { if (this.posts) this.posts.remove(); this.posts = null; for (const id of HILLS) CLOSED.delete(id); if (this.c) { this.c.kit = null; this.c.lent = false; } }
}
