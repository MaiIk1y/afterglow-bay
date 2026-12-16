// 任务：快递、约车、街头竞速、偷车订单
import { N, P, DIRS, nodeOk } from './const.js';
import { rand, pick, chance, d2, dist, clamp } from './util.js';
import { randomAddress, districtAt } from './world.js';
import { beamMat } from './materials.js';
import { Car } from './vehicles.js';
import { Char, randomLook, resumeWalk } from './people.js';
const T = window.THREE;

const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
const DOCK = { x: -36, z: 262, district: '旧港码头 7 号仓', label: '交车点' };
const INFO = {
  courier: { title: '同城急送', brief: '取件，然后在时限内送达。' },
  ride: { title: '晚霞约车', brief: '开车接上乘客，平稳送到目的地。' },
  race: { title: '街头竞速', brief: '按顺序冲过所有检查点。需要开车来。' },
  heist: { title: '偷车订单', brief: '偷走跑车开去码头，警察会立刻盯上你。' },
};

export class Beam {
  constructor(scene, color, r, h) {
    this.mat = beamMat(color);
    this.mesh = new T.Mesh(new T.CylinderGeometry(r, r, h, 28, 1, true).translate(0, h / 2, 0), this.mat);
    this.mesh.renderOrder = 4;
    this.mesh.visible = false;
    scene.add(this.mesh);
    this.arrow = new T.Mesh(new T.ConeGeometry(0.7, 1.4, 4).rotateX(Math.PI), new T.MeshBasicMaterial({ color }));
    this.arrow.visible = false;
    scene.add(this.arrow);
  }
  show(x, y, z, on = true, arrow = true) {
    this.mesh.visible = on; this.arrow.visible = on && arrow;
    if (!on) return;
    this.mesh.position.set(x, y, z);
    this.arrow.position.set(x, y + 4.2 + Math.sin(performance.now() / 300) * 0.4, z);
    this.arrow.rotation.y += 0.04;
  }
  color(c) { this.mat.uniforms.uC.value.setHex(c); this.arrow.material.color.setHex(c); }
}

export class Missions {
  constructor(G) {
    this.G = G;
    this.active = null;
    this.cool = 0;
    this.givers = G.W.places.givers.map(g => Object.assign({}, g));
    for (const g of this.givers) {
      const ch = new Char({ skin: pick([0xe0ac86, 0xc68a62, 0xf1c9a5]), shirt: g.color, pants: 0x2a2f3a, hair: 0x1b1410 }, 'giver');
      ch.place(g.x, g.z, g.h);
      ch.state = 'idle';
      G.people.alloc(ch);
      G.chars.push(ch);
      g.char = ch;
      g.beam = new Beam(G.scene, g.color, 1.3, 26);
    }
    this.beam = new Beam(G.scene, 0xffcf4a, 4.5, 70);
    this.beam2 = new Beam(G.scene, 0xffcf4a, 4.5, 30);
  }
  objective() { return this.active ? { text: this.active.text, timer: this.active.timer } : null; }
  targets() { return this.active ? this.active.targets() : []; }
  update(dt) {
    const G = this.G, p = G.playerPos;
    this.cool -= dt;
    for (const g of this.givers) {
      g.beam.show(g.x, 0.15, g.z, !this.active, false);
      const ch = g.char;
      ch.h = g.h;
      if (!this.active && d2(p.x, p.z, g.x, g.z) < 400) ch.h = Math.atan2(p.x - g.x, p.z - g.z);
    }
    if (!this.active) {
      if (G.state !== 'play' || this.cool > 0) { this.beam.show(0, 0, 0, false); this.beam2.show(0, 0, 0, false); return; }
      for (const g of this.givers) {
        const r = G.playerCar ? 7 : 3.2;
        if (d2(p.x, p.z, g.x, g.z) < r * r) {
          G.prompt = `${G.touchHint('E')}接活：${g.name} · ${INFO[g.id].title}`;
          if (G.inp.action) this.start(g);
          break;
        }
      }
      this.beam.show(0, 0, 0, false); this.beam2.show(0, 0, 0, false);
      return;
    }
    const a = this.active;
    a.update(dt);
    if (!this.active) return;
    const t = a.targets();
    const main = t.find(x => !x.small), next = t.find(x => x.small);
    if (main) { this.beam.color(main.color || 0xffcf4a); this.beam.mesh.scale.set(main.r / 4.5, 1, main.r / 4.5); this.beam.show(main.x, main.y ?? 0.1, main.z); }
    else this.beam.show(0, 0, 0, false);
    if (next) { this.beam2.mesh.scale.set(next.r / 4.5, 1, next.r / 4.5); this.beam2.show(next.x, 0.1, next.z, true, false); this.beam2.mat.uniforms.uA.value = 0.4; }
    else this.beam2.show(0, 0, 0, false);
  }
  start(g) {
    const G = this.G;
    const K = { courier: Courier, ride: Ride, race: Race, heist: Heist }[g.id];
    if (g.id === 'race' && !G.playerCar) { G.hud.toast('小雷：开着车来找我！', 'warn'); this.cool = 2; return; }
    this.giver = g;
    this.active = new K(this, g);
    G.hud.banner(INFO[g.id].title, INFO[g.id].brief, '#' + g.color.toString(16).padStart(6, '0'), 3.2);
    G.sfx.blip();
  }
  win(reward, msg) {
    const G = this.G, id = this.giver.id;
    this.cleanup();
    G.save.done[id] = (G.save.done[id] || 0) + 1;
    G.addMoney(reward);
    G.hud.banner('任务完成', `${msg}  +$${reward.toLocaleString('en-US')}`, '#ffcf4a', 3.6);
    G.sfx.win();
    G.achieve('first_job');
    G.persist();
    this.cool = 3;
  }
  fail(msg) {
    const G = this.G;
    this.cleanup();
    G.hud.banner('任务失败', msg, '#ff6a4d', 3.2);
    G.sfx.fail();
    this.cool = 3;
  }
  cancel() { if (this.active) this.cleanup(); }
  cleanup() {
    if (this.active && this.active.cleanup) this.active.cleanup();
    this.active = null;
    this.G.raceHold = false;
    this.beam.show(0, 0, 0, false); this.beam2.show(0, 0, 0, false);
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
    let i = clamp(Math.round(g.x / P), 0, N), j = clamp(Math.round(g.z / P), 0, N);
    let d = Math.floor(Math.random() * 4);
    const seen = new Set([i + ',' + j]);
    this.cps = [];
    for (let k = 0; k < 9; k++) {
      const opts = [d, (d + 1) % 4, (d + 3) % 4].filter(o => nodeOk(i + DIRS[o][0], j + DIRS[o][1]) && !seen.has(i + DIRS[o][0] + ',' + (j + DIRS[o][1])));
      if (!opts.length) break;
      d = chance(0.55) && opts.includes(d) ? d : pick(opts);
      i += DIRS[d][0]; j += DIRS[d][1];
      seen.add(i + ',' + j);
      this.cps.push({ x: i * P, z: j * P });
    }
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
