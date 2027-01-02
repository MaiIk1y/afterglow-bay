// 晚霞押运：开装甲运钞车送钱。车被打坏、被撞坏会掉钱袋，劫匪会停下来抢；按 E 往车后撒一排钉刺，
// 追上来的车压上去就爆胎。三趟：三家店收款、深夜上山送金条、横穿全城被人追着打。
import { Job } from './job.js';
import { Tail } from './tail.js';
import { YARD, sackGeo, caseGeo } from './escortsite.js';
import { armorUp, NAVY, BEACONS } from './vankit.js';
import { spawnRunner, roadSpot } from './missions.js';
import { ejectChar } from './player.js';
import { fullLook } from './people.js';
import { thugLook } from './people/looks.js';
import { NET } from './roads.js';
import { groundAt } from './world.js';
import { GeoBuilder } from './geo.js';
import { vcMat, U } from './materials.js';
import { clamp, damp, pick, rand } from './util.js';
import { GOLD, RED } from './act.js';
const T = window.THREE, { sin, cos, atan2, hypot, abs, min, max, round, PI } = Math;
const clock = t => `${Math.floor(t / 60)}:${Math.floor(t % 60).toString().padStart(2, '0')}`, dd = (a, b) => hypot(a.x - b.x, a.z - b.z);

// 同事：阿虎坐副驾；交货的地方站着的两个保安
const GUARD = (head, skin, hat, h = 1) => fullLook({ outfit: 'm_jacket', head, hat: hat ? 'cap' : null, hatC: 0x1b2c3c, skin, hair: 0x15100e, shirt: 0x24384f, acc: 0x2b3036, pants: 0x1f2126, shoes: 0x1b1b1d, height: h, build: 1.12 });
export const HU = GUARD('m2', 0xb87a56, true, 1.02);
export const CREW = [GUARD('m4', 0xc68a62, true), GUARD('m6', 0xe0ac86, false, 1.02)];
const CLERK = [fullLook({ outfit: 'm_shirt', head: 'm5', skin: 0xe0ac86, hair: 0x15100e, shirt: 0x5b7a52, pants: 0x3a4046, shoes: 0x2b211b }), fullLook({ female: true, outfit: 'f_tee', head: 'f4', skin: 0xe6c0a0, hair: 0x3a2418, shirt: 0xf2a33c, pants: 0x35506b, pat2: 'denim', shoes: 0xeeeeea }), fullLook({ outfit: 'm_tee', head: 'm3', hat: 'cap', hatC: 0x2c6f4a, skin: 0xc68f62, hair: 0x15100e, shirt: 0x2c6f4a, pants: 0x4a4436, shoes: 0x1b1b1d })];

// 一趟 legs 里每一步：load 收款（door 店门，n 店名）、pass 路过、drop 交货；tail 是这一步里来几辆追兵：
// ram 开车撞、gun 副驾上有枪、two 车上两个枪手；first、gap 第一辆和后面每辆隔几秒，two 同时最多几辆，cut 哪几辆从前面路口插进来
export const RUNS = [
  { id: 'esc0', n: '日常收款', d: '三家店收现金，再送回公司；路上有人眼红', pay: 900, need: [950, 1250, 1520], par: 235, time: 10, slow: 0.5, wx: 'clear', k: 'sack', bv: 100, bags: 0, total: 9, from: YARD.van,
    hi: ['三家店，九袋现金，收完送回来。', '停进光圈里别动，店员会把钱袋推过来。'],
    legs: [
      { t: 'load', x: 628.9, z: 262.4, n: '五金行', door: [628.92, 270.9], clerk: 0 },
      { t: 'load', x: 295.2, z: 460.8, n: '宠物乐园', door: [295.21, 469.2], clerk: 1, rob: true, tail: { first: 5, gap: 12, two: 1, cars: ['ram'] } },
      { t: 'load', x: 532.4, z: 678.5, n: '第三街杂货', door: [540.9, 678.51], clerk: 2, tail: { first: 3, gap: 10, two: 2, cars: ['ram', 'gun'], cut: [1] } },
      { t: 'drop', x: YARD.in.x, z: YARD.in.z, n: '晚霞押运', tail: { first: 2, gap: 9, two: 2, cars: ['gun', 'ram', 'ram', 'gun'], cut: [1, 3] } },
    ] },
  { id: 'esc1', n: '夜路金条', d: '深夜从河口码头接八箱金条，送上山', pay: 1500, lose: 130, need: [1350, 1750, 2000], par: 190, time: 21.4, slow: 0.72, wx: 'cloudy', k: 'case', bv: 150, bags: 8, total: 8, from: { x: 800, z: 984, h: -PI / 2 },
    hi: ['八箱金条，送到电视塔底下的备用金库。', '山路黑，别开太快，也别停。'],
    legs: [{ t: 'drop', x: 879, z: -319, y: 73.7, n: '备用金库', tail: { first: 16, gap: 15, two: 2, cars: ['ram', 'gun', 'ram', 'gun', 'ram', 'two'], cut: [2], stop: 150 } }],
    block: [{ x: 1002, z: -107, guns: ['smg', 'pistol', 'shotgun'] }] },
  { id: 'esc2', n: '满城追车', d: '十二袋现金横穿全城，半个黑市都在等你', pay: 2400, need: [1700, 2050, 2300], par: 165, time: 16.0, slow: 0.45, wx: 'clear', k: 'sack', bv: 120, bags: 12, total: 12, from: YARD.van,
    hi: ['十二袋，送到金沙游艇会，船在等。', '消息走漏了，一路上都有人等着你。'],
    legs: [
      { t: 'pass', x: 594, z: 454, r: 17, n: '河西大道', tail: { first: 7, gap: 9, two: 2, cars: ['ram', 'gun', 'ram'], cut: [1] } },
      { t: 'pass', x: 330, z: 454, r: 17, n: '市中心', tail: { first: 3, gap: 8, two: 3, cars: ['gun', 'ram', 'two'], cut: [1, 2] } },
      { t: 'pass', x: 66, z: 322, r: 17, n: '老城', tail: { first: 3, gap: 8, two: 3, cars: ['ram', 'gun', 'ram'], cut: [0, 2] } },
      { t: 'drop', x: -33, z: 200, r: 6.5, n: '金沙游艇会', tail: { first: 2, gap: 8, two: 3, cars: ['two', 'ram'], cut: [1], stop: 90 } },
    ],
    block: [{ x: 462, z: 454, guns: ['pistol', 'smg'] }] },
];
const WHEELS = [['thunder', 0x1c1d21], ['lumen', 0x2b2e33], ['shanmao', 0x23262b], ['kestrel', 0x2a211c], ['mule', 0x2b2422]];

// ---------- 钉刺：车后面拖下来的一排 ----------
let strip = null;
const stripGeo = () => {
  if (strip) return strip; const g = new GeoBuilder(), cone = new T.ConeGeometry(0.035, 0.13, 5), W = 4.7;
  for (let i = 0; i < 12; i++) { const x = (i - 5.5) * W / 12; g.box(x, 0.02, (i % 2) * 0.05 - 0.025, W / 12 + 0.06, 0.03, 0.34, i % 2 ? 0x23272b : 0x2f353a, 0, (i % 2 ? 1 : -1) * 0.22); for (let k = 0; k < 4; k++) g.geo(cone, x + (k - 1.5) * 0.095, 0.095, ((k + i) % 2 - 0.5) * 0.17, 1, 1, 1, 0xc4ccd1); }
  for (const e of [-1, 1]) g.box(e * (W / 2 + 0.1), 0.05, 0, 0.16, 0.09, 0.3, 0xf2b52c); return (strip = g.build());
};
class Spikes {
  constructor(J, v) { this.J = J; this.t = 0; const s = sin(v.h), c = cos(v.h), b = v.t.len / 2 + 0.7; this.x = v.x - s * b; this.z = v.z - c * b; this.h = v.h; this.y = groundAt(this.x, this.z, true, v.y + 0.6); const m = (this.m = new T.Mesh(stripGeo(), vcMat('static'))); m.rotation.order = 'YXZ'; m.rotation.y = v.h; m.castShadow = m.receiveShadow = true; const f = groundAt(this.x + s, this.z + c, true, v.y + 0.6), r = groundAt(this.x - s, this.z - c, true, v.y + 0.6); m.rotation.x = -atan2(f - r, 2); J.G.scene.add(m); this.update(0); }
  // 从车尾甩出来、展开，十六秒后收掉
  update(dt) { this.t += dt; const m = this.m, k = min(1, this.t / 0.22), o = this.t > 15 ? max(0, 16 - this.t) : 1; m.position.set(this.x, this.y + (1 - k) * 0.5 + 0.005, this.z); m.scale.set(0.15 + 0.85 * k, max(0.01, o), 1); return this.t < 16; }
  hit(c) { const dx = c.x - this.x, dz = c.z - this.z, s = sin(this.h), q = cos(this.h); return this.t > 0.15 && this.t < 15.4 && abs(c.y - this.y) < 1.5 && abs(dx * q - dz * s) < 2.35 + c.t.wid * 0.35 && abs(dx * s + dz * q) < c.t.len * 0.42 + 0.25; }
  remove() { this.J.G.scene.remove(this.m); }
}

// ---------- 掉在路上的钱袋、金条箱 ----------
class Loot {
  constructor(J, x, y, z, vx, vy, vz) { Object.assign(this, { J, x, y, z, vx, vy, vz, t: 0, rest: false, a: rand(0, 6), b: 0, w: rand(5, 9) }); this.m = new T.Mesh(J.L.k === 'case' ? caseGeo() : sackGeo(), vcMat('static')); this.m.rotation.order = 'YXZ'; this.m.castShadow = true; J.G.scene.add(this.m); this.update(0); }
  update(dt) {
    this.t += dt; const box = this.J.L.k === 'case', lie = box ? 0 : 1.42, m = this.m;
    if (!this.rest) {
      this.vy -= 16 * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt; this.b += this.w * dt; const g = groundAt(this.x, this.z, true, this.y + 0.7);
      if (this.y <= g) { this.y = g; if (this.vy < -2) { this.J.G.sfx.thud(); this.J.G.fx.smoke(this.x, g + 0.15, this.z, 0.35, 0.7); } this.vy = this.vy < -2.2 ? -this.vy * 0.34 : 0; const f = Math.exp(-3.4 * max(dt, 0.016)); this.vx *= f; this.vz *= f; this.w *= 0.6; if (!this.vy && hypot(this.vx, this.vz) < 0.5) { this.rest = true; this.b = lie; } }
    }
    m.position.set(this.x, this.y + (this.rest && !box ? 0.2 : this.rest ? 0 : 0.12), this.z); m.rotation.set(this.rest ? lie : this.b, this.a, 0);
  }
  remove() { this.J.G.scene.remove(this.m); }
}

// ---------- 店员推的小推车，上面码着三袋 ----------
let cartG = null;
const cartGeo = () => {
  if (cartG) return cartG; const g = new GeoBuilder(), cyl = new T.CylinderGeometry(1, 1, 1, 9), R = 0xc8452c, tb = (x0, y0, z0, x1, y1, z1, r, c) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = hypot(dx, dy, dz); g.geo(cyl, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, r, l, r, c, 0, atan2(dx, dz), Math.acos(clamp(dy / l, -1, 1))); };
  g.box(0, 0.10, 0.30, 0.56, 0.02, 0.5, R); for (const e of [-1, 1]) { tb(e * 0.24, 0.10, 0.06, e * 0.24, 0.98, -0.16, 0.016, R); tb(e * 0.24, 0.98, -0.16, e * 0.24, 1.06, -0.32, 0.018, 0x1d1e20); g.geo(cyl, e * 0.31, 0.11, 0.03, 0.11, 0.06, 0.11, 0x1d1e20, 0, 0, 0, PI / 2); } for (const y of [0.3, 0.55, 0.8]) tb(-0.24, y, 0.06 - (y - 0.1) * 0.25, 0.24, y, 0.06 - (y - 0.1) * 0.25, 0.011, R);
  return (cartG = g.build());
};
class Cart {
  constructor(J, ch) { this.J = J; this.ch = ch; const o = (this.o = new T.Group()), a = new T.Mesh(cartGeo(), vcMat('static')); a.castShadow = true; o.add(a); this.b = [[-0.01, 0.11, 0.30, 0.9, 0], [0.02, 0.53, 0.27, 0.84, 1.4], [0, 0.93, 0.2, 0.72, 2.6]].map(([x, y, z, s, r]) => { const m = new T.Mesh(sackGeo(), vcMat('static')); m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.y = r; m.castShadow = true; o.add(m); return m; }); J.G.scene.add(o); this.n = 3; this.update(); }
  // 往车里搬了一袋：从上面拿
  take() { if (!this.n) return; this.b[--this.n].visible = false; }
  update() { const c = this.ch, o = this.o; o.position.set(c.x + sin(c.h) * 0.66, c.y, c.z + cos(c.h) * 0.66); o.rotation.y = c.h; o.visible = c.visible; }
  remove() { this.J.G.scene.remove(this.o); }
}

export class Escort extends Job {
  constructor(M, g, L) {
    super(M, g, L); Object.assign(this, { quiet: true, v: null, bags: 0, pts: 0, down: 0, fines: 0, spikes: 3, spT: 0, strips: [], loot: [], spun: [], tail: null, legI: -1, lostN: 0, backN: 0, sayT: 0, text: '…' });
    this.old = { w: M.G.weather.state, l: M.G.weather.left }; this.fade(() => this.setup(), () => this.start());
  }
  setup() {
    const G = this.G, L = this.L, F = L.from; if (G.playerCar) G.pc.exit(true); G.weather.force(L.wx); G.weather.left = 900; G.time = L.time; G.clockK = 1 - L.slow; G.player.state = 'player';
    this.clear(F.x, F.z, 7); const v = (this.v = this.car('hauler', NAVY, F.x, F.z, F.h, F.y || 0)); armorUp(v); v.t = Object.assign({}, v.t, { hp: 330, mass: 3.1, max: 35, acc: 8.4, grip: 6.6 }); v.hp = v.t.hp; v.lent = true;
    G.pc.enterCar(v); G.player.visible = true; this.hu = this.person(HU, F.x + 2, F.z, F.h); this.ride(this.hu, v); G.cam.yaw = F.h; G.cam.pitch = 0.12; G.cam.blend = 1; this.bags = L.bags; this.keep = 0.88;
    // 交货的地方：两个保安、一辆停着的同款车
    const D = L.legs[L.legs.length - 1]; if (D.x !== YARD.in.x) { const y = D.y || 1; for (const [i, o] of (D.y ? [[0, [-3.4, -6.2, 0.4]], [1, [3.2, -6.4, -0.3]]] : [[0, [-7.4, -2.6, 1.3]], [1, [-7.4, 2.8, 1.8]]])) { const c = this.person(CREW[i], D.x + o[0], D.z + o[1], o[2]); c.y = groundAt(c.x, c.z, true, y + 2); } }
    this.show(0);
  }
  start() { const L = this.L; this.up = 0; this.bark(L.hi[0]); this.later(3.4, () => this.hey(L.hi[1], 3.2)); this.leg(0); }
  // 阿虎说的话
  hey(t, s = 2.6) { const G = this.G; this.sayT = s; G.hud.sub(Array.isArray(t) ? pick(t) : t, '阿虎'); G.sfx.talk(); }
  tell(t, s = 2.2, bad = false) { this.note = [t, s, bad]; }
  // 把一块地方腾出来：没人要的普通车挪走
  clear(x, z, r) { const G = this.G; for (const c of G.cars.slice()) if (!c.mission && c !== G.playerCar && c.kind !== 'owned' && c.kind !== 'show' && hypot(c.x - x, c.z - z) < r) G.removeCar(c); }

  leg(i) {
    const L = this.L, w = (this.to = L.legs[i]); this.legI = i; const p = this.tail; this.tail = null;
    if (w.tail) { const q = w.tail, far = w; this.tail = new Tail(this, { max: q.cars.length, two: q.two, first: q.first, gap: q.gap, stop: q.stop || 130, lose: L.lose || 100, near: 46, re: true, cut: n => !!q.cut && q.cut.includes(n), make: n => this.foe(q.cars[n]), came: (n, c, cut) => this.warn(c, cut) }); }
    if (p) { const L0 = p.live; if (this.tail) { this.tail.list = L0; this.tail.path = p.path; } else { p.off = true; this.tail = p; } }
    if (w.t === 'load') { this.cart = null; this.load = null; this.man = this.person(CLERK[w.clerk], w.door[0], w.door[1], atan2(w.x - w.door[0], w.z - w.door[1])); this.man.y = groundAt(this.man.x, this.man.z, true, 1.2); this.man.kind = 'passenger'; }
  }
  foe(k) { const [type, paint] = pick(WHEELS); return { type, paint, look: thugLook(), gun: k === 'ram' ? null : k === 'two' ? 'smg' : pick(['pistol', 'pistol', 'smg']), keep: k === 'ram' ? 0 : 13, fast: 24 }; }
  warn(c, cut) { this.hey(cut ? ['前面路口冲出来一辆！', '小心，有车插进来了！', '前面那辆不对劲！'] : ['后面来车了！', '又来一辆，咬得很紧！', '后视镜里有尾巴！', '他们追上来了，撒钉子！']); }
  get foes1() { return this.tail ? this.tail.live : []; }

  // ---------- 钉刺 ----------
  nail(dt) {
    const G = this.G, v = this.v; this.spT = min(0, this.spT) ; if (this.spikes < 3) { this.rt = (this.rt || 0) + dt; if (this.rt > 20) { this.rt = 0; this.spikes++; } } else this.rt = 0;
    const s = sin(v.h), c = cos(v.h), behind = this.foes1.some(o => { const dx = o.x - v.x, dz = o.z - v.z, b = -(dx * s + dz * c); return b > 1 && b < 48; });
    if (behind && this.spikes) G.prompt = `${G.touchHint('E')}撒钉刺（还有 ${this.spikes} 排）`; if (G.inp.action && !this.load1) { if (this.spikes && v.speed > 2.5) { this.spikes--; this.strips.push(new Spikes(this, v)); G.sfx.burst(2600, 0.22, 0.2, 'highpass'); G.sfx.tone(420, 0.16, 0.12, 'square', 0, 0.5); } else if (!this.spikes) this.tell('钉刺用完了，等一会儿', 1.4, true); }
    for (let i = this.strips.length - 1; i >= 0; i--) { const q = this.strips[i]; if (!q.update(dt)) { q.remove(); this.strips.splice(i, 1); continue; } for (const o of this.foes1) if (q.hit(o)) this.burst(o); }
  }
  // 爆胎：打横、冒烟、停下来；司机弃车
  burst(c) {
    const G = this.G; c.ai = null; c.ctl.thr = 0; c.ctl.hb = true; c.ctl.steer = Math.random() < 0.5 ? -1 : 1; c.flat = 1; this.spun.push({ c, t: 0, d: c.ctl.steer }); this.gone1(c, '钉刺放倒一辆　+50'); G.sfx.burst(900, 0.3, 0.5); G.sfx.burst(3200, 0.5, 0.16, 'bandpass'); for (let i = 0; i < 4; i++) G.fx.sparks(c.x + rand(-1, 1), c.y + 0.2, c.z + rand(-1, 1), 8, 4);
    if (this.sayT <= 0) this.hey(['扎中了！', '哈，爆胎了！', '漂亮，少一个！']);
  }
  gone1(c, t) { if (c.counted) return; c.counted = true; this.down++; this.pts += 50; this.tell(t, 2); this.G.sfx.blip(); }
  wrecks(dt) {
    const G = this.G; for (let i = this.spun.length - 1; i >= 0; i--) {
      const q = this.spun[i], c = q.c; if (!c.active) { this.spun.splice(i, 1); continue; } q.t += dt; c.wake();
      if (q.t < 1.5 && c.speed > 3) { c.av += -q.d * 3.4 * dt; c.vx *= 1 - 0.5 * dt; c.vz *= 1 - 0.5 * dt; if (Math.random() < dt * 30) G.fx.smoke(c.x - sin(c.h) * 1.6 + rand(-0.8, 0.8), c.y + 0.2, c.z - cos(c.h) * 1.6 + rand(-0.8, 0.8), 0.55, 1.2); if (Math.random() < dt * 16) G.fx.sparks(c.x + rand(-1, 1), c.y + 0.1, c.z + rand(-1, 1), 3, 3); }
      c.ctl.hb = true; c.ctl.thr = 0; if (q.t > 1.5) c.ctl.steer = 0; if (!q.out && c.speed < 1 && q.t > 1) { q.out = true; const d = c.driver; if (d && d !== G.player && !d.slain) { ejectChar(d, c, false); d.state = 'flee'; d.timer = rand(8, 14); d.fx = G.playerPos.x; d.fz = G.playerPos.z; } c.driver = null; }
    }
    // 撞坏的、被打坏的追兵也算放倒；跑远了的车收走
    for (const c of this.cars.slice()) {
      if (c === this.v || !c.wave && c.wave !== 0) continue; if (!c.active) { this.cars.splice(this.cars.indexOf(c), 1); continue; }
      if (!c.counted && (c.dead || c.hp < c.t.hp * 0.3 || (c.driver && c.driver.slain))) { if (c.loot1) this.spill(c); if (!c.dead) { c.ai = null; c.ctl.hb = true; c.ctl.thr = 0; this.spun.push({ c, t: 1.6, d: 0 }); } this.gone1(c, '撞废一辆　+50'); if (this.sayT <= 0) this.hey(['那辆趴窝了！', '又解决一辆！']); }
      if (c.loot1 && !c.counted && c.hp < c.loot1) { this.spill(c); this.tell('钱袋掉出来了，捡回来！', 2.4); }
      if (dd(c, this.v) > 210 && !G.inView(c.x, c.z, 6)) { for (const o of G.chars) if (o.car === c && o.gm) o.gm.out = true; G.removeCar(c); this.cars.splice(this.cars.indexOf(c), 1); }
    }
  }

  // ---------- 掉钱袋、抢钱袋、捡回来 ----------
  word() { return this.L.k === 'case' ? '金条箱' : '钱袋'; }
  spillAt(x, y, z, vx, vz) { const a = rand(0, 6.28), k = rand(1, 2.4); this.loot.push(new Loot(this, x, y, z, vx * 0.55 + cos(a) * k, rand(2, 3.6), vz * 0.55 + sin(a) * k)); }
  spill(c) { c.loot1 = 0; this.spillAt(c.x, c.y + 1, c.z, c.vx, c.vz); }
  leak() {
    const v = this.v, G = this.G; if (v.dead) return; while (v.hp / v.t.hp < this.keep && this.keep > 0) { this.keep -= 0.12; if (!this.bags) continue; this.bags--; const s = sin(v.h), c = cos(v.h), b = v.t.len / 2 + 0.3; this.spillAt(v.x - s * b, v.y + 1.1, v.z - c * b, v.vx, v.vz); this.tell(`后门震开了，掉了一${this.L.k === 'case' ? '箱' : '袋'}！`, 2.6, true); G.sfx.fail(); if (this.sayT <= 0) this.hey([`掉了一${this.L.k === 'case' ? '箱' : '袋'}！要回去捡吗？`, '后门开了！有东西掉下去了！']); }
  }
  money(dt) {
    const v = this.v, G = this.G, u = this.L.k === 'case' ? '箱' : '袋';
    for (let i = this.loot.length - 1; i >= 0; i--) {
      const q = this.loot[i]; q.update(dt); const d = dd(q, v), foot = G.playerCar !== v && dd(q, G.playerPos) < 1.5; let end = '';
      if (q.t > 0.7 && ((d < 3.9 && v.speed < 7.5 && G.playerCar === v) || foot) && abs(q.y - v.y) < 3) { this.bags++; this.backN++; end = 'back'; this.tell(`捡回一${u}`, 1.8); G.sfx.cash(); if (this.sayT <= 0) this.hey(['捡回来了，走！', '拿到了！快开！']); }
      else if (q.t > 1.3) { const o = this.foes1.find(c => dd(c, q) < 3.4) || this.G.gang.alive.find(c => !c.car && dd(c, q) < 1.3); if (o) { end = 'gone'; this.tell(`一${u}${this.word() === '钱袋' ? '钱' : '金条'}被抢走了！`, 2.4, true); G.sfx.fail(); if (o.ai) { o.loot1 = o.hp - o.t.hp * 0.2; o.ai.mode = 'flee'; o.ai.gap = 0; o.ai.flee = G.playerPos; } this.lostN++; } else if (d > 240) { end = 'gone'; this.lostN++; } }
      if (end) { q.remove(); this.loot.splice(i, 1); }
    }
  }

  // ---------- 路障：两辆车横在路中间，后面站着枪手 ----------
  blocks() {
    const G = this.G, v = this.v; for (const B of this.L.block || []) {
      const d = hypot(B.x - v.x, B.z - v.z), S = (this.bl = this.bl || new Map()), q = S.get(B);
      if (!q && d < 260) { const e = NET.nearest(B.x, B.z, 30), P = NET.pointAt(e.e, e.u), a = atan2(P.tx, P.tz), s = sin(a), c = cos(a), y = e.y, W = []; this.clear(P.x, P.z, 9); for (const k of [-1, 1]) { const x = P.x + c * k * 2.75, z = P.z - s * k * 2.75, w = this.car(k > 0 ? 'shanmao' : 'thunder', k > 0 ? 0x23262b : 0x1c1d21, x, z, a + PI / 2 * k + 0.16 * k, y + 1); W.push(w); } const o = { W, e, a, said: 0, g: [], past: false }; S.set(B, o);
        // 枪手站在远的那一侧
        const far = (v.x - P.x) * s + (v.z - P.z) * c > 0 ? -1 : 1; B.guns.forEach((gun, i) => { const k = (i - (B.guns.length - 1) / 2) * 2.6, b = far * (4.6 + (i % 2) * 1.6), x = P.x + c * k + s * b, z = P.z - s * k + c * b, t = G.gang.add(x, z, a + (far > 0 ? PI : 0), { gun, hp: 90, view: 70, leash: 7, y: groundAt(x, z, true, y + 1.5) }); if (t) o.g.push(t); }); }
      else if (q) {
        if (q.said < 1 && d < 130) { q.said = 1; this.hey('前面有路障！别停，撞过去！', 3); } if (q.said < 2 && d < 62) { q.said = 2; G.gang.rouse(v.x, v.z, 90, q.g.find(t => !t.slain)); }
        if (!q.past && d < 7 && v.speed > 4) { q.past = true; this.pts += 50; this.tell('冲过路障　+50', 2.2); G.sfx.star(); } if (q.past && d > 190) { for (const t of q.g) if (!t.slain && t.gm) { t.gm.out = true; G.peds.remove(t); } q.g.length = 0; }
      }
    }
  }

  // ---------- 停车收款 ----------
  cash(dt) {
    const G = this.G, v = this.v, w = this.to, m = this.man, d = hypot(v.x - w.x, v.z - w.z), ok = d < (this.load ? 15 : 5.6) && v.speed < 1.2 && G.playerCar === v; this.load1 = false; if (!m) return;
    if (!this.load) { if (d < 70 && !this.near1) { this.near1 = true; this.clear(w.x, w.z, 6); } if (!ok) return; this.load = { t: 0, st: 0, n: 0 }; this.cart = new Cart(this, m); m.haul = 1; this.hey('车别动，我盯着后面。', 2); G.sfx.door(); if (w.rob) this.raid(); }
    const q = this.load; q.t += dt; this.cart.update(); this.load1 = ok;
    if (m.state === 'down' || m.state === 'getup') { m.haul = 0; return; } m.haul = 1;      // 被撞倒了：等他爬起来
    if (q.st === 0) {
      // 走到后门靠店这一侧
      const s = sin(v.h), c = cos(v.h), e = (m.x - v.x) * c - (m.z - v.z) * s > 0 ? 1 : -1, b = v.t.len / 2 + 0.75, x = v.x - s * b + c * e * 0.75, z = v.z - c * b - s * e * 0.75, l = hypot(x - m.x, z - m.z);
      Object.assign(m, { state: 'goto', gotoSpd: 2.0, tx: x, tz: z }); m.onArrive = null; if (l < 0.75 || (q.t > 12 && l < 4)) { q.st = 1; q.u = 0.4; q.vx = v.x; q.vz = v.z; m.state = 'idle'; m.still = true; m.speed = m.vx = m.vz = 0; m.h = m.h0 = atan2(v.x - s * b * 0.8 - m.x, v.z - c * b * 0.8 - m.z); }
    } else if (q.st === 1) {
      if (hypot(v.x - q.vx, v.z - q.vz) > 1.1) { q.st = 0; q.t = 0; m.still = false; if (!q.warn) { q.warn = 1; this.tell('车别动，还没装完！', 2, true); } return; } if (!ok) return; q.warn = 0;
      if ((q.u -= dt) <= 0) { q.u = 0.72; if (this.cart.n) { this.cart.take(); this.bags++; q.n++; G.sfx.thud(); G.sfx.cash(); this.tell(`装了 ${q.n} 袋`, 1.2); } else { q.st = 2; const k = this.man; k.still = false; Object.assign(k, { state: 'goto', gotoSpd: 2.1, tx: w.door[0], tz: w.door[1], goT: 0 }); const ct = this.cart; k.onArrive = () => { k.state = 'idle'; k.speed = k.vx = k.vz = 0; k.visible = false; k.haul = 0; ct.remove(); this.carts = (this.carts || []).filter(o => o !== ct); }; (this.carts = this.carts || []).push(ct); this.cart = null; this.man = null; this.load = null; this.load1 = false; this.near1 = false; this.spikes = 3; this.later(0.5, () => this.hey(['三袋，齐了，走！', '门锁好了，开车！'])); this.leg(this.legI + 1); } }
    }
  }
  // 收款的时候有人来抢：一辆车停在旁边，下来两个
  raid() {
    this.later(1.4, () => { const G = this.G, v = this.v, s = roadSpot(G, v.x, v.z, 55, 110, v); if (!s) return; const look = thugLook(), c = spawnRunner(G, s, 'lumen', 0x2b2e33, look, { mode: 'hunt', fast: 23, gap: 15 }); c.wave = 90; this.cars.push(c); if (this.tail) this.tail.list.push(c); for (const [i, gun] of ['pistol', 'pistol'].entries()) { const t = G.gang.add(i ? 0.38 : -0.38, i ? -1.0 : -0.1, 0, { car: c, gun, hp: 70, view: 60 }); if (t && i) t.seatSide = -1; } G.gang.rouse(); this.hey('那辆车冲我们来了！有枪！', 3); });
  }

  // ---------- 每帧 ----------
  step(dt) {
    const G = this.G, L = this.L, v = this.v; if (!v) return; this.sayT -= dt; if (this.carts) for (const c of this.carts) c.update(); if (this.up === undefined) return this.show(dt); this.lamp(dt); if (this.endT !== undefined) return this.show(dt);
    this.up += dt;
    if (v.dead) return this.M.fail('运钞车被打爆了'); if (v.drowned || v.wet > 1.2) return this.M.fail('运钞车泡水里了');
    // 撞了人：四姐去跟警察说，扣钱；闹大了就没法保你
    if (G.wanted >= 3) return this.M.fail('警察把运钞车扣下了'); if (G.wanted >= 1 && v.speed < 4.5 && !(v.ctl.thr > 0.2)) G.setWanted(0);      // 停着被人撞过去碰到的，不算你的
    if (G.wanted >= 1) { G.setWanted(0); this.fines++; this.pts -= 100; this.bark(['慢点开！刚才那下，警察那边我去说，钱从你工钱里扣。', '又伤到人了？扣你一百，注意点。']); this.tell('伤到路人　-100', 2.6, true); }
    if (G.playerCar !== v) { this.away = (this.away || 0) + dt; this.text = `回到运钞车上（${Math.ceil(30 - this.away)}）`; if (this.away > 30 || dd(G.playerPos, v) > 120) return this.M.fail('运钞车没人看着，被开走了'); } else this.away = 0;
    const w = this.to, d = hypot(w.x - v.x, w.z - v.z); if (this.tail) this.tail.step(dt, v, G.nav.len || d * 1.3); this.nail(dt); this.wrecks(dt); this.leak(); this.money(dt); this.blocks(); if (this.M.active !== this) return;
    if (G.playerCar === v) this.text = w.t === 'load' ? (this.load ? `正在装车：${w.n}（${this.load.n} / 3）` : `去「${w.n}」收款${d < 40 ? '：停进光圈里' : ''}`) : w.t === 'pass' ? `往${w.n}开，别停` : `送到${w.n}${d < 40 ? '：停进光圈里' : ''}`;
    if (w.t === 'load') this.cash(dt); else if (w.t === 'pass') { if (d < w.r) { G.sfx.blip(); this.leg(this.legI + 1); } } else if (d < (w.r || YARD.in.r) && v.speed < 1.4 && G.playerCar === v) return this.finish(); this.show(dt);
  }
  // 有人追的时候车顶黄灯闪
  lamp(dt) { const v = this.v, G = this.G; if (v.dead || !(this.foes1.length || G.gang.hot)) return; const i = (G.clock * 3.2) % 2 < 1 ? 0 : 1; if (Math.random() > dt * 45) return; const e = v.mesh.matrixWorld.elements, [x, y, z] = BEACONS[i]; G.fx.glow.emit(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], v.vx, 0, v.vz, 0.08, 0.8 + 1.3 * U.uNight.value, 0.5, 1, 0.55, 0.12, 0.6); }
  get cond() { return clamp(this.v ? this.v.hp / this.v.t.hp : 0, 0, 1); }
  get sum() { return max(0, round(this.pts + this.bags * this.L.bv + this.cond * 300 + (this.bonus || 0))); }
  targets() {
    const v = this.v, w = this.to; if (!v || this.up === undefined || this.endT !== undefined) return []; const T1 = [];
    if (this.G.playerCar !== v) T1.push({ x: v.x, z: v.z, y: v.y, r: 2.4, low: 4, color: GOLD, label: '运钞车' }); const d = hypot(w.x - v.x, w.z - v.z), r = w.t === 'pass' ? 6 : w.r || 5;
    if (!this.load) T1.push({ x: w.x, z: w.z, y: w.y, r, color: GOLD, low: d < 60 ? 2.6 : undefined, label: w.n, small: this.G.playerCar !== v }); for (const q of this.loot) T1.push({ x: q.x, y: q.y, z: q.z, r: 0.9, low: 2.4, small: true, color: 0xffd24a, label: this.word() });
    for (const c of this.cars) if (c.loot1 && c.active && !c.dead) T1.push({ x: c.x, z: c.z, r: 1, small: true, foe: true, color: 0xffb03a }); return T1.concat(this.tail ? this.tail.marks() : [], this.foes());
  }
  show(dt) {
    const n = this.note, L = this.L; if (n && (n[1] -= dt) <= 0) this.note = null; const out = this.loot.length; this.G.hud.score({ l: `${this.word()} ${this.bags}${L.bags || this.legI > 2 ? ` / ${L.total}` : ''}`, n: this.up === undefined ? 0 : this.sum, r: `车况 ${round(this.cond * 100)}%`, need: L.need, c: n ? n[0] : out ? `路上还有 ${out} ${L.k === 'case' ? '箱' : '袋'}` : `钉刺 ${this.spikes} / 3 排`, bad: n ? n[2] : !!out });
  }
  finish() {
    const G = this.G, L = this.L, v = this.v; this.endT = this.up; if (!this.bags) return this.M.fail(`${this.word()}一个都没送到`); this.bonus = clamp(round((L.par - this.up) * 3), 0, 200); if (this.tail) this.tail.quit(); v.ctl.thr = 0; v.ctl.hb = true; G.raceHold = true; this.hu.still = true; const all = this.bags >= L.total;
    for (const q of this.loot) q.remove(); this.loot.length = 0; if (G.sfx.cheer && all) G.sfx.cheer(0.5); G.hud.banner(all ? '一个不少！' : '送到了', `${this.word()} ${this.bags} / ${L.total}${this.bonus ? `　省时 +${this.bonus}` : ''}`, '#f2b84a', 2.6); this.hey(all ? ['全须全尾，漂亮！', '一袋没少，四姐得请客。'] : ['能到就不错了……', '回去怎么跟四姐说啊。']); G.sfx.win(); this.later(2.9, () => this.fade(() => this.back(), () => this.close()));
  }
  back() {
    const G = this.G, p = YARD.me; G.raceHold = false; if (G.playerCar) G.pc.exit(true); G.player.place(p.x, p.z, p.h); G.player.state = 'player'; G.cam.yaw = p.h; G.cam.pitch = 0.1; G.cam.blend = 1; this.fin = { bags: this.bags, sum: this.sum, cond: this.cond };
    for (const c of this.folk.slice()) { const i = this.folk.indexOf(c); this.folk.splice(i, 1); G.peds.remove(c); } G.gang.clear(); for (const c of this.cars.slice()) if (c.active) G.removeCar(c); this.cars.length = 0; this.end(); this.v = null;
  }
  close() {
    const L = this.L, F = this.fin, S = this.G.save, k = `${L.id}t`, all = F.bags >= L.total, rows = [[this.word(), `${F.bags} / ${L.total}`], ['车况', `${round(F.cond * 100)}%`], ['放倒追兵', `${this.down} 辆`], ['用时', clock(this.endT)], ...(this.backN ? [['捡回来', `${this.backN} 个`]] : []), ...(this.fines ? [['伤到路人', `-$${this.fines * 100}`]] : [])]; if (all && (!S.best[k] || this.endT < S.best[k])) S.best[k] = round(this.endT);
    const m = this.score(F.sum, max(0, L.pay * F.bags / L.total - this.fines * 100), rows, { title: L.n, msg: all ? '一个不少' : `送到 ${F.bags} 个` }); this.G.hud.sub(m === 3 ? pick(['这活儿干得漂亮，下次还找你。', '你比我那几个老司机都稳。']) : m ? pick(['钱到了就行。车下次给我爱惜点。', '不错，掉在路上的记得捡回来。']) : pick(['漏了一路啊……先练练车吧。', '后面有人追就撒钉子，别光顾着跑。']), this.g.who);
  }
  end() {
    const G = this.G; for (const q of this.loot) q.remove(); for (const q of this.strips) q.remove(); this.loot.length = this.strips.length = 0; if (this.cart) { this.cart.remove(); this.cart = null; } for (const c of this.carts || []) c.remove(); this.carts = null; if (this.v) this.v.lent = false; for (const o of this.folk) o.haul = 0; if (this.bl) { for (const q of this.bl.values()) for (const t of q.g) if (!t.slain && t.gm === null && dd(t, G.playerPos) > 150) G.peds.remove(t); this.bl = null; }
    G.raceHold = false; G.clockK = 1; if (this.old) { G.weather.force(this.old.w); G.weather.left = this.old.l; this.old = null; }
  }
}
