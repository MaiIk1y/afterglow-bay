// 任务：快递、约车、街头竞速、偷车订单、追车拦截、外卖连送；主线剧情也借用这里的光柱和目标显示
import { NET } from './roads.js';
import { rand, pick, chance, d2, dist, clamp } from './util.js';
import { randomAddress, districtAt } from './world.js';
import { beamMat } from './materials.js';
import { Car } from './vehicles.js';
import { Char, randomLook, resumeWalk } from './people.js';
import { CAST } from './people/looks.js';
import { makeAI, calmAI } from './ai.js';
import { ejectChar } from './player.js';
const T = window.THREE;

const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
// 交车点（旧港七号仓）：位置在城市布局里定，Missions 建好时填进来
const DOCK = { x: 0, z: 0, district: '旧港码头 7 号仓', label: '交车点' };
export const INFO = {
  courier: { title: '同城急送', brief: '取件，然后在时限内送达。' },
  ride: { title: '晚霞约车', brief: '开车接上乘客，平稳送到目的地。' },
  race: { title: '街头竞速', brief: '按顺序冲过所有检查点。需要开车来。' },
  heist: { title: '偷车订单', brief: '偷走跑车开去码头，警察会立刻盯上你。' },
  takedown: { title: '追车拦截', brief: '有人开车骗保逃跑。追上去把车撞坏，或者把它堵停。需要开车来。' },
  food: { title: '外卖连送', brief: '三份夜宵，送到三个地方，顺序随你，限时送完有额外奖励。' },
};
export const DOCK_POS = DOCK;

// ---------- 追车类任务的公用工具 ----------
// 在离 (x,z) minD–maxD 米的路上找个车道位置（不在路口里、不上快速路和匝道、不在河道里）；away 给定时车头朝远离它的方向
export function roadSpot(G, x, z, minD, maxD, away, ok) {
  const net = NET;
  for (let t = 0; t < 80; t++) {
    const a = Math.random() * Math.PI * 2, r = rand(minD, maxD);
    const q = net.nearest(x + Math.cos(a) * r, z + Math.sin(a) * r, 40, { ok: e => e.kind !== 'ramp' && e.kind !== 'freeway' && e.kind !== 'channel' });
    if (!q) continue;
    const e = q.e;
    if (q.u < e.ra + 10 || q.u > e.len - e.rb - 10) continue;
    let dir = e.oneway || chance(0.5) ? 1 : -1;
    if (away && !e.oneway) {
      const P = net.pointAt(e, q.u);
      if (((P.x - away.x) * P.tx + (P.z - away.z) * P.tz) * dir < 0) dir = -dir;
    }
    const p = net.lanePt(e, dir, dir > 0 ? q.u : e.len - q.u, e.lanes[0]);
    const dd = dist(p.x, p.z, x, z);
    if (dd < minD * 0.8 || dd > maxD * 1.15) continue;
    if (ok && !ok(p.x, p.z)) continue;
    let clear = true;
    for (const c of G.cars) if (d2(c.x, c.z, p.x, p.z) < 81) { clear = false; break; }
    if (!clear) continue;
    return { x: p.x, z: p.z, h: p.h, y: p.y, e, dir };
  }
  return null;
}
// 比赛路线：从 (x,z) 附近的路口出发，沿街道、大道经过 n 个路口，不走回头路。
// 返回 { start 起点路口, first 第一段路 { e, dir }, cps [{ x, z, n 路口编号 }] }
const RACE_OK = new Set(['street', 'avenue']);
export function raceWalk(x, z, n, tries = 30) {
  const net = NET;
  const q = net.nearest(x, z, 120, { ok: e => RACE_OK.has(e.kind) });
  if (!q) return null;
  const start = q.u < q.e.len / 2 ? q.e.a : q.e.b;
  let best = null;
  for (let t = 0; t < tries; t++) {
    let nid = start, inE = null, inDir = 0, first = null;
    const seen = new Set([nid]), cps = [];
    for (let k = 0; k < n; k++) {
      const opts = net.exits(nid, inE, inDir).filter(o => RACE_OK.has(o.e.kind) && !seen.has(net.far(o.e, o.dir)));
      if (!opts.length) break;
      const st = inE ? opts.find(o => Math.abs(o.turn) < 0.5) : null;
      const o = st && chance(0.5) ? st : pick(opts);
      if (!first) first = { e: o.e, dir: o.dir };
      inE = o.e; inDir = o.dir; nid = net.far(o.e, o.dir);
      seen.add(nid);
      const nd = net.nodes[nid];
      cps.push({ x: nd.x, z: nd.z, n: nid });
    }
    if (!best || cps.length > best.cps.length) best = { start, first, cps };
    if (cps.length === n) break;
  }
  return best;
}
// 放一辆带司机、由 AI 开的任务车（逃跑、比赛、追撞）
export function spawnRunner(G, spot, type, paint, look, opts = {}) {
  const car = new Car(G.scene, type, paint);
  car.reset(spot.x, spot.z, spot.h, spot.y || 0);
  car.kind = 'mission'; car.mission = true; car.sleep = false;
  makeAI(car, opts);
  const drv = new Char(look || randomLook(), 'driver');
  drv.state = 'seated'; drv.car = car;
  if (G.peds.add(drv)) car.driver = drv;
  const sp = opts.hold ? 0 : Math.min(opts.fast || 10, 12);
  car.vx = Math.sin(spot.h) * sp; car.vz = Math.cos(spot.h) * sp;
  G.cars.push(car);
  return car;
}
// 再塞一个乘客进去
export function addRider(G, car, look) {
  const ch = new Char(look, 'passenger');
  ch.state = 'seated'; ch.car = car; ch.seatSide = -1;
  return G.peds.add(ch) ? ch : null;
}
// 车被拦下：车上的人全跑掉，车停住
export function bail(G, car) {
  for (const ch of G.chars.slice()) if (ch.car === car && ch !== G.player) ejectChar(ch, car, false);
  car.driver = null; car.ai = null;
  car.ctl.thr = 0; car.ctl.hb = true; car.ctl.steer = 0;
}
// 任务结束：把车还给普通车流（没人开的车留在原地，远了自动清掉）
export function releaseCar(car) {
  if (!car || !car.active) return;
  car.mission = false; car.takeMul = 0;
  if (car.ai) calmAI(car.ai);
  car.kind = car.dead ? 'wreck' : car.ai && car.driver ? 'traffic' : 'stolen';
}
// 追车判定：车况低于三成，或者被玩家开车堵住 2.5 秒，算拦下；离太远算跟丢
export function chaseCheck(G, car, st, dt, lose = 350) {
  if (car.dead || !car.ai || car.hp < car.t.hp * 0.3) return 'stopped';     // 司机被打死、车况太差也算
  const p = G.playerPos, dd = dist(p.x, p.z, car.x, car.z);
  st.box = G.playerCar && dd < 10 && car.speed < 1.5 ? (st.box || 0) + dt : Math.max(0, (st.box || 0) - dt);
  if (st.box > 2.5) return 'stopped';
  if (dd > lose) return 'lost';
  return null;
}
export const hpPct = car => Math.max(0, Math.round((car.hp / car.t.hp) * 100));

export class Beam {
  constructor(scene, color, r, h) {
    this.mat = beamMat(color);
    this.mesh = new T.Mesh(new T.CylinderGeometry(r, r, h, 28, 1, true).translate(0, h / 2, 0), this.mat);
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.arrow = new T.Mesh(new T.ConeGeometry(0.7, 1.4, 4).rotateX(Math.PI), new T.MeshBasicMaterial({ color: new T.Color(color).convertSRGBToLinear(), toneMapped: false }));
    this.arrow.visible = false;
    scene.add(this.arrow);
  }
  show(x, y, z, on = true, arrow = true, up = 4.2, k = 1) {
    this.mesh.visible = on; this.arrow.visible = on && arrow;
    if (!on) return;
    this.mesh.position.set(x, y, z);
    this.arrow.position.set(x, y + up + Math.sin(performance.now() / 300) * 0.4 * k, z); this.arrow.scale.setScalar(k);
    this.arrow.rotation.y += 0.04;
  }
  color(c) { this.mat.uniforms.uC.value.setHex(c); this.arrow.material.color.setHex(c); }
}

export class Missions {
  // jobs：新支线的登记表（jobs.js），键是联系人的 id
  constructor(G, jobs = {}) {
    this.G = G; this.jobs = jobs; this.late = []; this.redo = null;
    this.active = null;
    this.cool = 0;
    Object.assign(DOCK, G.W.places.dock);
    this.givers = G.W.places.givers.map(g => Object.assign({}, g));
    for (const g of this.givers) {
      const ch = new Char(CAST[g.id] || { shirt: g.color }, 'giver');
      ch.place(g.x, g.z, g.h);
      ch.state = 'idle';
      G.people.alloc(ch);
      G.chars.push(ch);
      g.char = ch;
      g.beam = new Beam(G.scene, g.color, 1.3, 26);
    }
    this.beam = new Beam(G.scene, 0xffcf4a, 4.5, 70);
    this.smalls = [0, 1, 2].map(() => new Beam(G.scene, 0xffcf4a, 4.5, 30));
    this.storyBeam = new Beam(G.scene, 0xfff1c0, 1.8, 48);
  }
  objective() { return this.active ? { text: this.active.text, timer: this.active.timer } : null; }
  targets() { return this.active ? this.active.targets() : []; }
  hideBeams() {
    this.beam.show(0, 0, 0, false);
    for (const b of this.smalls) b.show(0, 0, 0, false);
  }
  later(t, fn) { this.late.push({ t, fn }); }
  update(dt) {
    const G = this.G, p = G.playerPos;
    this.cool -= dt;
    for (let i = this.late.length - 1; i >= 0; i--) { const j = this.late[i]; if ((j.t -= dt) <= 0) { this.late.splice(i, 1); j.fn(); } }
    if (this.redo && (this.active || (this.redo.t -= dt) <= 0 || G.state !== 'play')) this.redo = null;
    // 主线标记（白金色光柱）；落在某个联系人身上时，那人的普通任务先不接
    const mk = !this.active && G.story ? G.story.marker() : null;
    for (const g of this.givers) {
      const host = !!mk && mk.giver === g.id;
      g.beam.show(g.x, g.y || 0.15, g.z, !this.active && !host && !(G.shop && G.shop.open), false);
      const ch = g.char;
      ch.h = g.h;
      // 走近了先看着你；开口说过话就一直看着
      if (!this.active && d2(p.x, p.z, g.x, g.z) < 400) ch.h = Math.atan2(p.x - g.x, p.z - g.z);
    }
    const lo = mk && mk.low;      // 屋里的目标：贴着地面一圈微光，不挡视线
    this.storyBeam.mesh.scale.set(lo ? 0.36 : 1, lo ? lo / 48 : 1, lo ? 0.36 : 1);
    this.storyBeam.show(mk ? mk.x : 0, mk && mk.y !== undefined ? mk.y : 0.15, mk ? mk.z : 0, !!mk && G.state !== 'title', !lo);
    if (!this.active) {
      this.hideBeams();
      if (G.state !== 'play' || this.cool > 0 || G.hud.talking || G.busy) return;
      const r = G.playerCar ? 8.5 : 3.2, mr = mk && mk.foot ? (G.playerCar ? 0 : mk.foot) : r;
      if (mk && d2(p.x, p.z, mk.x, mk.z) < mr * mr) {
        G.prompt = `${G.touchHint('E')}主线 · 第 ${mk.n} 章「${mk.title}」`;
        G.claimed = true;
        if (G.inp.action) G.story.start(this, mk);
        return;
      }
      for (const g of this.givers) {
        if (mk && mk.giver === g.id) continue;
        if (d2(p.x, p.z, g.x, g.z) < r * r) {
          G.prompt = `${G.touchHint('E')}接活：${g.name} · ${INFO[g.id].title}`;
          G.claimed = true;
          if (G.inp.action) this.start(g);
          break;
        }
      }
      return;
    }
    const a = this.active;
    a.update(dt);
    if (!this.active) return;
    const t = a.targets();
    const main = t.find(x => !x.small);
    if (main && main.area) this.beam.show(0, 0, 0, false);      // 一片地方：只在小地图上画圈
    else if (main && main.tip) { this.beam.color(main.color || 0xffcf4a); this.beam.show(main.x, main.y ?? 0.1, main.z, true, true, main.tip, 0.34); this.beam.mesh.visible = false; }      // 一个人：头顶一个小箭头
    else if (main) { this.beam.color(main.color || 0xffcf4a); this.beam.mesh.scale.set(main.r / 4.5, main.low ? main.low / 70 : 1, main.r / 4.5); this.beam.show(main.x, main.y ?? 0.1, main.z, true, !main.low); }
    else this.beam.show(0, 0, 0, false);
    let k = 0;
    for (const s of t) {
      if (!s.small || s.foe || s.area || k >= this.smalls.length) continue;
      const b = this.smalls[k++];
      b.color(s.color || 0xffcf4a);
      b.mesh.scale.set(s.r / 4.5, s.low ? s.low / 30 : 1, s.r / 4.5);
      b.show(s.x, s.y ?? 0.1, s.z, true, false);
      b.mat.uniforms.uA.value = 0.4;
    }
    for (; k < this.smalls.length; k++) this.smalls[k].show(0, 0, 0, false);
  }
  // 刚做完（或者没做成）的新支线：过一会儿之内按 E 可以原样再来一次。别的东西都没占用 E 的时候才提示
  again(inp) {
    const G = this.G, r = this.redo; if (!r || G.prompt || G.claimed || G.busy || this.cool > 1.6 || G.hud.talking) return;
    G.prompt = `${G.touchHint('E')}再来一次：${r.L ? r.L.n : INFO[r.g.id].title}`; G.claimed = true;
    if (inp.action) { this.redo = null; this.begin(r.g, r.L); }
  }
  // 新支线：先看条件够不够，有好几关的先选一关
  start(g) {
    const G = this.G, J = this.jobs[g.id];
    if (J) {
      const no = J.no && J.no(G); if (no) { G.hud.sub(no, g.who || g.name.split(' · ').pop()); G.sfx.talk(); this.cool = 2; return; }
      const go = () => (J.levels ? J.choose(this, g, J) : this.begin(g, null));
      if (J.hello && !G.save.met[g.id]) { G.save.met[g.id] = 1; G.hud.say(J.hello, go); } else go();
      return;
    }
    this.begin(g, null);
  }
  begin(g, L) {
    const G = this.G, J = this.jobs[g.id];
    const K = J ? J.K : { courier: Courier, ride: Ride, race: Race, heist: Heist, takedown: Takedown, food: Food }[g.id];
    if (g.id === 'race' && (!G.playerCar || G.playerCar.isBoat)) { G.hud.toast('小雷：开着车来找我！', 'warn'); this.cool = 2; return; }
    if (g.id === 'takedown' && (!G.playerCar || G.playerCar.isBoat)) { G.hud.toast('阿梅：你得开辆车来，才追得上他。', 'warn'); this.cool = 2; return; }
    this.giver = g; this.redo = null; G.hud.result(null);
    this.active = new K(this, g, L); this.active.L = L || null;
    if (this.active.bad) { const why = this.active.bad; this.active = null; G.hud.toast(typeof why === 'string' ? why : '现在附近没法开始，换个地方再试', 'warn'); this.cool = 2; return; }
    G.hud.banner(L ? L.n : INFO[g.id].title, L ? L.d : INFO[g.id].brief, '#' + g.color.toString(16).padStart(6, '0'), 3.2);
    G.sfx.blip();
  }
  // card：成绩卡（新支线用）；没有就是一条横幅
  win(reward, msg, card) {
    const G = this.G, id = this.giver.id, L = this.active && this.active.L;
    this.cleanup();
    if (id === 'story') { G.story.complete(reward, msg); this.cool = 4; return; }
    G.save.done[id] = (G.save.done[id] || 0) + 1;
    G.addMoney(reward);
    if (card) { card.pay = reward; G.hud.result(card); this.redo = { g: this.giver, L, t: 14 }; }
    else G.hud.banner('任务完成', `${msg}  +$${reward.toLocaleString('en-US')}`, '#ffcf4a', 3.6);
    G.sfx.win();
    G.achieve('first_job');
    G.persist();
    this.cool = 3;
  }
  fail(msg, card) {
    const G = this.G, story = this.giver && this.giver.id === 'story', J = this.giver && this.jobs[this.giver.id], L = this.active && this.active.L;
    this.cleanup();
    if (J && G.state === 'play') this.redo = { g: this.giver, L, t: 14 };
    if (card) { card.fail = true; G.hud.result(card); G.sfx.fail(); this.cool = 3; return; }
    G.hud.banner('任务失败', story ? `${msg} · 回到白色光柱那里可以重来` : msg, '#ff6a4d', 3.6);
    G.sfx.fail();
    this.cool = 3;
  }
  cancel() { if (this.active) this.cleanup(); }
  cleanup() {
    if (this.active && this.active.cleanup) this.active.cleanup();
    this.active = null;
    this.G.raceHold = false;
    this.G.hud.stopSay();
    this.hideBeams();
  }
}

const near = (p, t, r) => d2(p.x, p.z, t.x, t.z) < r * r;

class Courier {
  constructor(M, g) {
    this.M = M; this.G = M.G;
    this.pick = randomAddress(this.G.W.blocks, g.x, g.z, 110, 260);
    this.stage = 0; this.timer = null;
    this.text = `去${this.pick.district}取包裹`;
  }
  targets() { const t = this.stage ? this.drop : this.pick; return [{ x: t.x, z: t.z, r: 3.5, color: 0xffcf4a, label: this.stage ? '送达点' : '取件点' }]; }
  update(dt) {
    const G = this.G, p = G.playerPos, r = G.playerCar ? 7.5 : 3.6;
    if (this.stage === 0) {
      if (near(p, this.pick, r)) {
        this.stage = 1;
        this.drop = randomAddress(G.W.blocks, this.pick.x, this.pick.z, 280, 620);
        this.dist = manhattan(this.pick, this.drop);
        this.timer = Math.round(this.dist / 12.5 + 24);
        this.text = `把包裹送到${this.drop.district}`;
        G.sfx.blip();
        G.hud.toast('拿到包裹了，快送过去！');
      }
    } else {
      this.timer -= dt;
      if (this.timer <= 0) return this.M.fail('超时了，客户取消了订单');
      if (near(p, this.drop, r)) this.M.win(Math.round(180 + this.dist * 0.9 + this.timer * 6), '包裹准时送达');
    }
  }
}

class Ride {
  constructor(M, g) {
    this.M = M; this.G = M.G;
    const G = this.G;
    this.pick = randomAddress(G.W.blocks, g.x, g.z, 90, 230);
    this.pass = new Char(randomLook(), 'passenger');
    this.pass.place(this.pick.x, this.pick.z, this.pick.h);
    this.pass.state = 'wave';
    G.people.alloc(this.pass); G.chars.push(this.pass);
    this.stage = 0; this.timer = null;
    this.text = `开车去${this.pick.district}接乘客`;
  }
  targets() {
    if (this.stage < 2) return [{ x: this.pick.x, z: this.pick.z, r: 3.5, color: 0x1aa6b7, label: '乘客' }];
    return [{ x: this.dest.x, z: this.dest.z, r: 3.5, color: 0x1aa6b7, label: '目的地' }];
  }
  cleanup() {
    const G = this.G, ch = this.pass;
    if (ch.state === 'seated') { const c = ch.car; ch.car = null; if (c) { const s = Math.sin(c.h), co = Math.cos(c.h); ch.place(c.x - co * 1.8, c.z + s * 1.8); } }
    ch.kind = 'ped';
    resumeWalk(ch, G.W.blocks);
    G.peds.peds.push(ch);
  }
  update(dt) {
    const G = this.G, car = G.playerCar, ch = this.pass;
    if (this.stage === 0) {
      this.text = car ? `开车去${this.pick.district}接乘客` : '先弄一辆车（靠近车按 F）';
      if (car && d2(car.x, car.z, ch.x, ch.z) < 81 && car.speed < 2.5) {
        this.stage = 1; this.car = car;
        const s = Math.sin(car.h), co = Math.cos(car.h);
        ch.state = 'goto'; ch.gotoSpd = 2.2;
        ch.tx = car.x - co * (car.t.wid / 2 + 0.5); ch.tz = car.z + s * (car.t.wid / 2 + 0.5);
        ch.onArrive = () => this.board();
        this.text = '等乘客上车…';
      }
    } else if (this.stage === 1) {
      if (!car || car !== this.car || car.speed > 3 || d2(car.x, car.z, ch.x, ch.z) > 225) {
        this.stage = 0; ch.state = 'wave'; ch.onArrive = null;
        ch.place(this.pick.x, this.pick.z, this.pick.h);
        G.hud.toast('乘客：你倒是停稳啊！', 'warn');
      }
      if (ch.state === 'goto' && dist(ch.x, ch.z, ch.tx, ch.tz) > 12) ch.place(ch.tx, ch.tz);
    } else {
      this.timer -= dt;
      if (car !== this.car) return this.M.fail('乘客生气地下车走了');
      if (this.timer <= 0) return this.M.fail('太慢了，乘客差评走人');
      const hurt = this.hp0 - this.car.hp;
      this.text = `送乘客到${this.dest.district}` + (hurt > 30 ? '（乘客：开稳点！）' : '');
      if (near(car, this.dest, 8.5) && car.speed < 3) {
        const tip = hurt < 15 ? 120 : 0;
        this.M.win(Math.round(150 + this.dist * 0.85 + this.timer * 5 + tip - Math.min(150, hurt * 2)), tip ? '准时送达，乘客给了小费' : '乘客送达');
      }
    }
  }
  board() {
    const G = this.G, ch = this.pass;
    ch.state = 'seated'; ch.car = this.car; ch.seatSide = -1;
    this.stage = 2;
    this.hp0 = this.car.hp;
    this.dest = randomAddress(G.W.blocks, this.pick.x, this.pick.z, 260, 600);
    this.dist = manhattan(this.pick, this.dest);
    this.timer = Math.round(this.dist / 13 + 22);
    G.sfx.door();
  }
}

class Race {
  constructor(M, g) {
    this.M = M; this.G = M.G;
    const G = this.G;
    this.car = G.playerCar;
    const R = raceWalk(g.x, g.z, 9);
    if (!R || R.cps.length < 4) { this.bad = true; return; }
    this.cps = R.cps;
    let total = dist(g.x, g.z, this.cps[0].x, this.cps[0].z);
    for (let k = 1; k < this.cps.length; k++) total += dist(this.cps[k - 1].x, this.cps[k - 1].z, this.cps[k].x, this.cps[k].z);
    this.par = Math.round(total / 20 + 8);
    this.timer = this.par;
    this.k = 0;
    this.count = 3.2;
    G.raceHold = true;
    this.text = '准备…';
  }
  targets() {
    const out = [];
    const c = this.cps[this.k];
    if (c) out.push({ x: c.x, z: c.z, r: 8, color: 0xff6a4d, label: this.k === this.cps.length - 1 ? '终点' : '检查点' });
    const n = this.cps[this.k + 1];
    if (n) out.push({ x: n.x, z: n.z, r: 8, small: true });
    return out;
  }
  update(dt) {
    const G = this.G;
    if (this.count > 0) {
      const before = Math.ceil(this.count);
      this.count -= dt;
      const now = Math.ceil(this.count);
      if (now !== before && now > 0) { G.hud.banner(String(now), '', '#ff6a4d', 0.8); G.sfx.blip(); }
      if (this.count <= 0) { G.raceHold = false; G.hud.banner('冲！', '', '#ffcf4a', 0.9); G.sfx.star(); }
      return;
    }
    if (G.playerCar !== this.car) return this.M.fail('你离开了赛车');
    this.timer -= dt;
    this.text = `检查点 ${this.k + 1}/${this.cps.length}`;
    if (this.timer <= 0) return this.M.fail('没在时限内跑完');
    const c = this.cps[this.k];
    if (near(this.car, c, 10)) {
      this.k++;
      G.sfx.blip();
      if (this.k >= this.cps.length) {
        const used = this.par - this.timer;
        const best = G.save.best.race;
        if (!best || used < best) { G.save.best.race = used; G.hud.toast(`新纪录 ${used.toFixed(1)} 秒`); }
        this.M.win(Math.round(400 + this.timer * 30), `用时 ${used.toFixed(1)} 秒`);
      }
    }
  }
  cleanup() { this.G.raceHold = false; }
}

class Heist {
  constructor(M, g) {
    this.M = M; this.G = M.G;
    const G = this.G;
    const s = Math.sin(g.h), c = Math.cos(g.h);
    const car = (this.car = new Car(G.scene, 'kestrel', pick([0xd8322a, 0xffcf4a, 0x1f9aa0])));
    car.reset(g.x + s * 3.6, g.z + c * 3.6, g.h - Math.PI / 2);
    car.kind = 'mission'; car.mission = true;
    G.cars.push(car);
    this.stage = 0; this.timer = null;
    this.text = '偷走那辆红隼 GT';
  }
  targets() {
    if (this.stage === 0) return [{ x: this.car.x, z: this.car.z, y: this.car.y, r: 3, color: 0xb97cff, label: '红隼 GT' }];
    return [{ x: DOCK.x, z: DOCK.z, r: 6, color: 0xb97cff, label: DOCK.label }];
  }
  update(dt) {
    const G = this.G, car = this.car;
    if (car.dead) return this.M.fail('车毁了，买家不要了');
    if (this.stage === 0) {
      if (G.playerCar === car) {
        this.stage = 1; this.timer = 150;
        G.setWanted(Math.max(G.wanted, 2));
        this.text = `把车开到${DOCK.district}`;
        G.hud.toast('警报响了！甩开或者硬闯过去', 'warn');
      }
    } else {
      this.timer -= dt;
      if (this.timer <= 0) return this.M.fail('买家等不及走了');
      this.text = G.playerCar === car ? `把车开到${DOCK.district}` : '回到红隼 GT 上';
      if (G.playerCar === car && near(car, DOCK, 9) && car.speed < 4) {
        const bonus = Math.round((car.hp / car.t.hp) * 800);
        G.pc.exit(true);
        car.kind = 'wreck'; car.mission = false;
        G.removeCar(car);
        this.car = null;
        this.M.win(1300 + bonus, `车况奖励 $${bonus}`);
      }
    }
  }
  cleanup() { if (this.car) { this.car.mission = false; this.car.kind = 'stolen'; } }
}

// 追车拦截：一辆车撞了别人还想骗保，开车逃跑。撞坏它或者把它堵停
class Takedown {
  constructor(M, g) {
    this.M = M; this.G = M.G;
    const G = this.G;
    const spot = roadSpot(G, G.playerPos.x, G.playerPos.z, 80, 150, G.playerPos) || roadSpot(G, G.playerPos.x, G.playerPos.z, 60, 220);
    if (!spot) { this.bad = true; return; }
    const type = pick(['lumen', 'thunder', 'pebble', 'mule', 'taxi']);
    this.car = spawnRunner(G, spot, type, undefined, randomLook(), { mode: 'flee', fast: rand(17.5, 20.5), flee: G.playerPos });
    this.car.takeMul = 2;
    this.st = {};
    this.timer = 120;
    this.text = `撞停那辆${this.car.t.cn}`;
  }
  targets() {
    const c = this.car;
    return [{ x: c.x, z: c.z, y: c.y, r: 3, color: 0xff5fa2, label: '骗保车' }];
  }
  update(dt) {
    const G = this.G, car = this.car;
    this.timer -= dt;
    const r = chaseCheck(G, car, this.st, dt, 340);
    this.text = `撞停那辆${car.t.cn}（车况 ${hpPct(car)}%）`;
    if (r === 'stopped') {
      bail(G, car);
      return this.M.win(Math.round(650 + this.timer * 9), '骗保的人跑了，车和证据都留下了');
    }
    if (r === 'lost') return this.M.fail('跟丢了');
    if (this.timer <= 0) return this.M.fail('让他跑掉了');
    if (!G.playerCar) this.text = `上车追！那辆${car.t.cn}要跑了`;
  }
  cleanup() { releaseCar(this.car); }
}

// 外卖连送：三份夜宵送三个地方，顺序随意；每送一份结一份钱，全部按时送到再给奖励
class Food {
  constructor(M, g) {
    this.M = M; this.G = M.G;
    const G = this.G;
    this.drops = [];
    for (let k = 0, tries = 0; k < 3 && tries < 60; tries++) {
      const a = randomAddress(G.W.blocks, g.x, g.z, 140, 430);
      if (this.drops.some(o => Math.abs(o.x - a.x) + Math.abs(o.z - a.z) < 130)) continue;
      this.drops.push(a); k++;
    }
    // 按“每次去最近的一家”估算路程，给足时间
    let x = g.x, z = g.z, total = 0;
    const left = this.drops.slice();
    while (left.length) {
      let bi = 0, bd = 1e9;
      left.forEach((o, i) => { const d = Math.abs(o.x - x) + Math.abs(o.z - z); if (d < bd) { bd = d; bi = i; } });
      total += bd; x = left[bi].x; z = left[bi].z; left.splice(bi, 1);
    }
    this.timer = Math.round(total / 11.5 + 35);
    this.got = 0;
    this.text = '';
    this.label();
  }
  label() { this.text = `把夜宵送到 ${3 - this.got} 个地方（送到 ${this.got}/3）`; }
  targets() {
    const p = this.G.playerPos;
    let best = null, bd = 1e18;
    for (const o of this.drops) { const d = d2(o.x, o.z, p.x, p.z); if (d < bd) { bd = d; best = o; } }
    return this.drops.map(o => ({ x: o.x, z: o.z, r: 3.5, color: 0x7bd84f, label: '外卖 · ' + o.district, small: o !== best }));
  }
  update(dt) {
    const G = this.G, p = G.playerPos, r = G.playerCar ? 7.5 : 3.6;
    this.timer -= dt;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const o = this.drops[i];
      if (!near(p, o, r)) continue;
      this.drops.splice(i, 1);
      this.got++;
      const pay = Math.round(120 + rand(0, 40) + Math.max(0, this.timer) * 1.5);
      G.addMoney(pay);
      G.sfx.cash();
      G.hud.toast(`送到一份 +$${pay}` + (this.drops.length ? `（还剩 ${this.drops.length} 份）` : ''));
      this.label();
    }
    if (!this.drops.length) {
      G.achieve('food3');
      return this.M.win(Math.round(300 + this.timer * 4), '三份夜宵全部按时送到');
    }
    if (this.timer <= 0) return this.M.fail(this.got ? `超时了，送到了 ${this.got} 份` : '超时了，夜宵都凉了');
  }
}
