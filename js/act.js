// 第二幕各章共用的东西：剧情镜头、黑屏转场、电话、送装备、临时人物和车船、能烧掉的货堆、开船追人。
// 每章是一个 Act：stage 是进行到第几步，step(dt) 每帧跑一次，cleanup() 不管成功失败都会收拾干净。
import { d2, clamp, rand } from './util.js';
import { Car } from './vehicles.js';
import { Char } from './people.js';
import { tideLook } from './people/looks.js';
import { WEAPONS } from './weapons.js';
import { GeoBuilder } from './geo.js';
import { vcMat } from './materials.js';
import { addBox, removeBox, groundAt } from './world.js';
import { seaY } from './sea.js';
import { releaseCar } from './missions.js';
import { drawPaper, LIVE } from './papers.js';
const T = window.THREE, { sin, cos, atan2, hypot, abs, min, max, PI } = Math;

export const GOLD = 0xfff1c0, RED = 0xff5a46;
export const near = (p, t, r) => d2(p.x, p.z, t.x, t.z) < r * r;
const wrap = a => a - 2 * PI * Math.round(a / (2 * PI)), $ = id => document.getElementById(id);

// ---------- 货堆：木箱摞在托盘上，盖着油布 ----------
let pileGeo = null, bobGeo = null;
function crate(g, x, y, z, s, ry, c = 0x8a6b47, e = 0x6a4e30) {
  const h = s * 0.82, t = 0.045; g.box(x, y + h / 2, z, s - 0.05, h - 0.03, s - 0.05, c, 0, ry);
  const co = cos(ry), si = sin(ry), at = (dx, dy, dz, w, hh, d, k = e) => g.box(x + dx * co + dz * si, y + dy, z - dx * si + dz * co, w, hh, d, k, 0, ry);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { at(a * (s / 2 - t / 2), h / 2, b * (s / 2 - t / 2), t * 2, h, t * 2); at(0, b > 0 ? h - t : t, a * (s / 2 - t / 4), s, t * 2, t * 1.5); at(a * (s / 2 - t / 4), b > 0 ? h - t : t, 0, t * 1.5, t * 2, s); }
  // 木板之间的缝、斜撑
  for (const a of [-1, 1]) for (const k of [0.36, 0.64]) { at(0, h * k, a * (s / 2 - 0.024), s - 0.12, 0.012, 0.006, 0x2f2216); at(a * (s / 2 - 0.024), h * k, 0, 0.006, 0.012, s - 0.12, 0x2f2216); }
  for (const k of [-0.17, 0.17]) at(0, h - 0.014, k * s, s - 0.12, 0.006, 0.012, 0x2f2216);
}
function goods() {
  if (pileGeo) return pileGeo;
  const g = new GeoBuilder();
  for (const x of [-0.66, 0.66]) { for (let i = 0; i < 6; i++) g.box(x, 0.13, -0.85 + i * 0.34, 1.22, 0.03, 0.22, 0xa98a5c); for (const k of [-0.5, 0, 0.5]) g.box(x + k, 0.06, 0, 0.1, 0.12, 1.9, 0x8a6c42); }
  for (const [x, z, s, r] of [[-0.8, -0.46, 0.86, 0.03], [-0.79, 0.45, 0.86, -0.05], [0.08, -0.45, 0.86, 0.02], [0.1, 0.47, 0.84, 0.06], [0.9, -0.42, 0.74, -0.08], [0.9, 0.42, 0.78, 0.1]]) crate(g, x, 0.15, z, s, r);
  for (const [x, z, s, r] of [[-0.72, -0.4, 0.8, -0.12], [0.1, -0.38, 0.78, 0.09], [-0.7, 0.46, 0.76, 0.16]]) crate(g, x, 0.86, z, s, r, 0x93734d);
  // 油布：盖住半边，四角垂下来，压着绳子
  g.box(0.42, 0.87, 0.42, 1.72, 0.05, 1.12, 0x2d5b66, 0, 0.05); g.box(0.42, 0.62, 1.0, 1.72, 0.56, 0.035, 0x28525c, 0, 0.05, 0.08); g.box(1.3, 0.62, 0.38, 0.035, 0.56, 1.1, 0x28525c, 0, 0.05, 0, 0.08);
  for (const x of [-0.05, 0.85]) { g.box(x, 0.9, 0.42, 0.03, 0.02, 1.16, 0xd8c9a0, 0, 0.05); g.box(x + 0.02, 0.5, 1.03, 0.03, 0.8, 0.02, 0xd8c9a0, 0, 0.05, 0.08); }
  return (pileGeo = g.build());
}
export class Pile {
  // turn：横过来摆
  constructor(A, x, z, turn = false) {
    this.A = A; this.G = A.G; this.x = x; this.z = z; this.y = groundAt(x, z, true, 3); this.hp = 230; this.fuse = 0; this.out = false; this.t = 0;
    const m = (this.mesh = new T.Mesh(goods(), vcMat('static'))); m.position.set(x, this.y, z); m.rotation.y = turn ? PI / 2 : 0; m.castShadow = m.receiveShadow = true; this.G.scene.add(m);
    const [w, d] = turn ? [1.05, 1.38] : [1.38, 1.05]; this.box = { x0: x - w, x1: x + w, z0: z - d, z1: z + d, y0: this.y, h: this.y + 1.35, prop: this }; addBox(this.box); this.G.arms.props.push(this);
  }
  hurt(d) { if (this.out) return; this.hp -= d; if (this.hp <= 0) this.blow(); else if (this.hp < 120 && !this.fuse) this.fuse = 5; }
  light() { if (!this.fuse) { this.fuse = 3.6; this.G.sfx.burst(900, 0.6, 0.25, 'bandpass'); } }
  blow() {
    const G = this.G; this.out = true; this.fuse = 0;
    G.arms.explode(this.x, this.y + 0.7, this.z, { r: 7, dmg: 120, by: 'player' });
    this.mesh.scale.set(1.05, 0.34, 1.05); this.mesh.material = this.A.char(); removeBox(this.box); this.drop();
  }
  update(dt) {
    const G = this.G, near = d2(this.x, this.z, G.camera.position.x, G.camera.position.z) < 160 * 160;
    if (this.fuse > 0) { this.fuse -= dt; if (near && Math.random() < dt * 26) G.fx.fire(this.x + rand(-1, 1), this.y + rand(0.3, 1.2), this.z + rand(-0.8, 0.8)); if (this.fuse <= 0) this.blow(); }
    if (this.out) { this.t += dt; const k = clamp(1.2 - this.t / 90, 0.25, 1); if (near && Math.random() < dt * 34 * k) G.fx.fire(this.x + rand(-1.1, 1.1), this.y + rand(0.2, 0.7), this.z + rand(-0.9, 0.9)); if (near && Math.random() < dt * 9) G.fx.smoke(this.x + rand(-0.6, 0.6), this.y + 1.6, this.z + rand(-0.6, 0.6), 0.9, 1.6); }
  }
  drop() { const P = this.G.arms.props, i = P.indexOf(this); if (i >= 0) P.splice(i, 1); }
  remove() { if (!this.out) removeBox(this.box); this.drop(); this.G.scene.remove(this.mesh); }
}
// 海上漂的货：箱子上绑着浮标和小旗
function floater() {
  if (bobGeo) return bobGeo;
  const g = new GeoBuilder(), ball = new T.SphereGeometry(1, 12, 8), cyl = new T.CylinderGeometry(1, 1, 1, 8); crate(g, 0, -0.42, 0, 0.95, 0.1); g.box(0, 0.385, 0, 0.98, 0.03, 0.16, 0xd8c9a0, 0, 0.1); g.box(0, 0.387, 0, 0.16, 0.03, 0.98, 0xd8c9a0, 0, 0.1);
  for (const [x, z] of [[0.62, 0.1], [-0.6, -0.2], [0.05, -0.64]]) g.geo(ball, x, 0.02, z, 0.24, 0.24, 0.24, 0xf26a1b);
  g.geo(cyl, 0, 1.1, 0, 0.022, 1.45, 0.022, 0xe8ebee); g.box(0.2, 1.68, 0, 0.4, 0.26, 0.02, 0xf26a1b); g.geo(ball, 0, 1.86, 0, 0.06, 0.06, 0.06, 0xffe08a, 1.5);
  return (bobGeo = g.build());
}
export class Float {
  constructor(A, x, z) { this.G = A.G; this.x = x; this.z = z; this.ph = rand(0, 6); this.mesh = new T.Mesh(floater(), vcMat('static')); this.mesh.castShadow = true; this.G.scene.add(this.mesh); this.t = 0; this.update(0); }
  update(dt) { this.t += dt; const m = this.mesh, y = seaY(this.x, this.z); m.position.set(this.x, y + 0.12 + 0.05 * sin(this.t * 1.7 + this.ph), this.z); m.rotation.set(0.09 * sin(this.t * 1.3 + this.ph), this.ph + this.t * 0.05, 0.08 * sin(this.t * 1.1 + this.ph * 2)); }
  remove() { this.G.scene.remove(this.mesh); }
}

// 船尾的船名：贴在 (0, y, z) 朝后，w 米宽，跟着船走
export class Plate {
  constructor(G, b, cn, { y = 3.2, z = -19.66, w = 2.8 } = {}) {
    this.G = G; this.b = b; const c = document.createElement('canvas'); c.width = 1024; c.height = 300; const g = c.getContext('2d'), F = '"ZCOOL QingKe HuangYou","Noto Sans SC",sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#122232'; g.strokeStyle = '#b98a3c'; g.lineWidth = 7; g.lineJoin = 'round'; g.font = `400 190px ${F}`; const L = [...cn]; L.forEach((k, i) => { const x = 512 + (i - (L.length - 1) / 2) * 236; g.strokeText(k, x, 118); g.fillText(k, x, 118); });
    g.font = `700 46px "Noto Sans SC",sans-serif`; [...'晚霞湾'].forEach((k, i) => g.fillText(k, 512 + (i - 1) * 92, 256));
    const t = new T.CanvasTexture(c); t.anisotropy = 4; t.encoding = T.sRGBEncoding; this.mat = new T.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.1, metalness: 0.35, roughness: 0.4, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.12 });
    this.mesh = new T.Mesh(new T.PlaneGeometry(w, w * 300 / 1024), this.mat); this.mesh.matrixAutoUpdate = false; this.off = new T.Matrix4().makeRotationY(PI).setPosition(0, y, z); G.scene.add(this.mesh); this.update();
  }
  update() { if (this.b.gone) { this.mesh.visible = false; return; } this.b.sync(); this.mesh.matrix.multiplyMatrices(this.b.mesh.matrix, this.off); this.mesh.matrixWorldNeedsUpdate = true; }
  remove() { this.G.scene.remove(this.mesh); this.mat.map.dispose(); this.mat.dispose(); this.mesh.geometry.dispose(); }
}

// ---------- 一章 ----------
export class Act {
  constructor(M, S) {
    this.M = M; this.S = S; this.G = M.G; this.stage = 0; this.timer = null; this.text = '…'; this.tm = 0;
    this.cars = []; this.boats = []; this.folk = []; this.props = []; this.jobs = []; this.fd = null; this.film = null; this.sheet = null;
    this.again = S.tries > 0;      // 失败以后重来：开场白少说几句
  }
  targets() { return []; }
  foes() { return this.G.gang.alive.map(c => ({ x: c.x, z: c.z, r: 1, small: true, foe: true, color: RED })); }

  // ---------- 说话 ----------
  talk(lines, next, text) { if (text) this.text = text; this.G.hud.say(lines, next); }
  // 电话：响两声再接
  phone(who, lines, next) {
    const s = this.G.sfx, w = who + '（电话）'; for (const t of [0, 0.62]) for (let i = 0; i < 4; i++) s.tone(i % 2 ? 1108 : 880, 0.07, 0.06, 'square', t + i * 0.08);
    this.G.hud.say(lines.map(l => (Array.isArray(l) ? l : [w, l])), next);
  }
  later(t, fn) { this.jobs.push({ t, fn }); }
  // 站到旁边按 E：按下的那一帧返回 true
  ask(t, r, text) {
    const G = this.G; if (G.hud.talking || G.busy || G.playerCar || G.player.state !== 'player' || !near(G.playerPos, t, r) || (t.y !== undefined && abs(G.playerPos.y - t.y) > 2)) return false;
    G.prompt = G.touchHint('E') + text; G.claimed = true; return !!G.inp.action;
  }
  get safe() { const s = this.G.player.state; return s !== 'down' && s !== 'dead' && this.G.state === 'play'; }

  // ---------- 黑一下屏（换时间、换地方） ----------
  fade(mid, done) { document.getElementById('fade').classList.add('on'); this.G.busy = true; this.fd = { t: 0, mid, done }; }
  // ---------- 剧情镜头 ----------
  // fn(t) 返回 [x, y, z, 看向 x, y, z, 视野]；t 是这个镜头开始后的秒数
  shoot(fn) { this.film = { t: 0, fn, v: {} }; this.G.busy = true; document.body.classList.add('cine'); this.roll(0); this.G.cam.vk = 1; }
  roll(dt) { const F = this.film; F.t += dt; const q = F.fn(F.t), v = F.v; [v.x, v.y, v.z, v.lx, v.ly, v.lz] = q; v.fov = q[6] || 45; this.G.cam.view = v; }
  // 对话镜头：先用 wide(t) 拍 hold 秒全景，然后谁在说话就拍谁。who 是 { 名字: 人 }；说话的人不在里面、或者没人说话，也用全景
  faces(who, wide, { d = 2.35, side = 0.6, fov = 33, hold = 0 } = {}) {
    return t => { const l = this.G.hud.line, c = t >= hold && l && who[l[0]]; if (!c) return wide(t); const s = sin(c.h), q = cos(c.h), y = c.y + (c.female ? 1.46 : 1.54); return [c.x + s * d + q * side, y + 0.08, c.z + q * d - s * side, c.x, y, c.z, fov]; };
  }
  cut() { if (!this.film) return; const G = this.G; this.film = null; G.cam.view = null; G.cam.vk = 0; G.busy = false; document.body.classList.remove('cine'); }

  // ---------- 走到一半的记号 ----------
  // mark('k')：这一章失败了再来，就从这儿接着（只在这次开游戏里有效；过了这章自动作废）
  mark(k) { this.S.cp = { n: this.S.save.ch, k }; }
  get from() { const c = this.S.cp; return this.again && c && c.n === this.S.save.ch ? c.k : null; }

  // ---------- 摊开一张纸看 ----------
  // 边看边说几句；说完按 E 放下，再接着往下
  read(kind, lines, done) {
    const P = $('paper'), cv = P.querySelector('canvas'); drawPaper(this.G, kind, cv, 0); P.classList.remove('ok'); P.classList.toggle('flat', !!LIVE[kind]); P.querySelector('p').lastChild.textContent = LIVE[kind] || '放下'; this.sheet = { done, ok: false, kind, cv, t: 0, dt: 0 }; this.G.busy = true; document.body.classList.add('cine', 'reading'); this.G.sfx.tone(1900, 0.05, 0.03, 'triangle', 0); this.G.sfx.tone(1300, 0.09, 0.03, 'triangle', 0.05);
    this.talk(lines, () => { if (this.sheet) { this.sheet.ok = true; P.classList.add('ok'); } });
  }
  fold() { const S = this.sheet; if (!S) return; this.sheet = null; this.G.busy = false; document.body.classList.remove('cine', 'reading'); if (S.done) S.done(); }

  // ---------- 同伴：坐你的车 ----------
  ride(ch, c) { ch.kind = 'passenger'; ch.state = 'seated'; ch.car = c; ch.seatSide = -1; ch.visible = true; ch.speed = 0; ch.onArrive = null; this.G.sfx.door(); }
  // 下车，走到 (x, z)，到了以后朝 h 站着
  hop(ch, x, z, h, spd = 1.7) {
    const c = ch.car, s = sin(c.h), q = cos(c.h), o = c.t.wid / 2 + 0.6; ch.car = null; ch.place(c.x - q * o, c.z + s * o, c.h); if (abs(ch.y - c.y) > 1.5) ch.y = c.y;
    Object.assign(ch, { visible: true, state: 'goto', gotoSpd: spd, tx: x, tz: z, h0: h ?? c.h }); ch.onArrive = () => { ch.state = 'idle'; ch.speed = 0; ch.vx = ch.vz = 0; }; this.G.sfx.door();
  }
  // 你把车停到旁边，过一会儿就坐进来；已经坐在你开的这辆车里就返回 true
  pickup(ch, dt) {
    const c = this.G.playerCar; if (!c || c.isBoat || c.dead) { this.pk = 0; return false; }
    if (ch.state === 'seated' && ch.car === c) return true;
    const from = ch.state === 'seated' && ch.car ? ch.car : ch; if (!near(c, from, 9) || c.speed > 2.5 || abs(c.y - from.y) > 3) { this.pk = 0; return false; }
    if ((this.pk = (this.pk || 0) + dt) < 0.7) return false; this.pk = 0; this.ride(ch, c); return true;
  }

  // ---------- 临时的人、车、船 ----------
  person(look, x, z, h, y) {
    const G = this.G, c = new Char(look, 'giver'); c.place(x, z, h); if (y !== undefined) c.y = y; c.h0 = h; c.state = 'idle'; if (G.people.alloc(c)) G.chars.push(c); this.folk.push(c); return c;
  }
  car(type, paint, x, z, h, y = 0) { const G = this.G, c = new Car(G.scene, type, paint); c.reset(x, z, h, y); c.kind = 'mission'; c.mission = true; G.cars.push(c); this.cars.push(c); return c; }
  // 路边空着的车位：按给的几个点依次试，挡着的是没人的普通车就清走
  free(spots, r = 4.6) {
    const G = this.G; for (const s of spots) { let ok = true; for (const c of G.cars) if (c.active && d2(c.x, c.z, s.x, s.z) < r * r) ok = false; if (ok) return s; }
    const s = spots[0]; for (const c of G.cars.slice()) if (d2(c.x, c.z, s.x, s.z) < r * r && c !== G.playerCar && !c.mission && (c.kind === 'parked' || c.kind === 'traffic' || c.kind === 'wreck')) G.removeCar(c);
    return s;
  }
  boat(type, x, z, h, o = {}) { const b = this.G.fleet.add(type, x, z, h, Object.assign({ kind: 'mission', lit: 1 }, o)); b.temp = true; this.boats.push(b); return b; }
  // 渔码头栈桥边的「黑旗 36」：优先用泊着的那条，被开走了就在栈桥头上放一条新的
  skiff() {
    const Z = this.S.pier, b = this.G.fleet.list.find(q => q.type === 'console' && q.kind === 'moored' && !q.dead && !q.gone && near(q, Z, 60)); if (b) { b.repair(); this.own = b; return b; } return this.boat('console', -131.5, 872, -PI / 2, { paint: 0 });
  }
  // 船上安排一个开船的
  pilot(b, look) { const d = new Char(look || tideLook(), 'driver'); d.state = 'seated'; d.car = b; d.seatSide = 1; d.visible = !b.t.inside; if (this.G.peds.add(d)) b.driver = d; b.ai = { mission: true, v: 0.8, pts: [[b.x, b.z]], i: 0 }; b.wake(); return d; }

  // 朝 (x, z) 开，速度 v 米/秒；离得近于 gap 就停；自己绕开码头和浅滩，卡住了会倒车
  sail(b, dt, x, z, v, gap = 0) {
    const F = this.G.fleet, A = b.ai; if (!A || b.dead || b.gone || b.sunk) { b.ctl.thr = 0; return; }
    if (!b.driver || b.driver.slain) { b.ctl.thr = 0; b.ctl.steer = 0.3; return; }
    const dx = x - b.x, dz = z - b.z, d = hypot(dx, dz); A.pts[0][0] = x; A.pts[0][1] = z; const M = b.t.max * (b.tune || 1); A.v = clamp(v / b.t.max, 0, 1);
    if (!b.far && F.unstick(b, dt)) return;
    if ((A.hT = (A.hT || 0) - dt) <= 0) { A.hT = 0.35; const h = atan2(dx, dz); A.off = d > 14 && !b.far ? F.heading(b, h, d - 6) - h : 0; }
    const a = wrap(atan2(dx, dz) + (A.off || 0) - b.h), want = d < gap ? 0 : abs(a) > 1.3 ? min(v, 13) : v;
    b.ctl.steer = clamp(-a * 1.9, -1, 1); b.ctl.hb = false; b.ctl.thr = b.vf > want + 5 ? -0.5 : b.vf > want + 0.6 ? 0 : clamp(0.25 + (want - b.vf) * 0.3 + want / M * 0.5, 0, 1);
    // 前面有船：让一让
    if (!b.far) { const s = sin(b.h), c = cos(b.h); for (const o of F.list) { if (o === b || o.gone) continue; const ox = o.x - b.x, oz = o.z - b.z, fw = ox * s + oz * c, sd = ox * c - oz * s, R = (b.t.len + o.t.len) * 0.6 + b.speed * 0.8; if (fw < 1 || fw > R || abs(sd) > (o.t.len * 0.4 + b.t.wid)) continue; b.ctl.steer = sd > 0 ? 0.8 : -0.8; if (fw < R * 0.45) b.ctl.thr = min(b.ctl.thr, 0.15); } }
  }

  // ---------- 送装备 ----------
  gift({ gun, n = 0, armor = 0, nade = 0, med = 0 }) {
    const G = this.G, A = G.arms, L = [];
    if (gun) { A.give(gun, n, true); L.push(WEAPONS[gun].cn); }
    if (nade) { A.give('grenade', nade, true); L.push(`手雷 ×${nade}`); }
    if (armor && A.armor < armor) { A.setArmor(armor); L.push('防弹衣'); }
    if (med) { G.save.bag.med = min(9, (G.save.bag.med || 0) + med); L.push(`急救包 ×${med}`); }
    if (gun && !G.playerCar) A.select(gun);
    if (L.length) G.hud.toast(`拿到了：${L.join('、')}`); G.sfx.cash(); G.persist();
  }
  // 烧焦的货堆用的材质
  char() { return Act.burnt || (Act.burnt = vcMat('static', { color: 0x2b2622 })); }

  // ---------- 每帧 ----------
  update(dt) {
    const G = this.G, p = G.playerPos; this.tm += dt;
    for (let i = this.jobs.length - 1; i >= 0; i--) { const j = this.jobs[i]; if ((j.t -= dt) <= 0) { this.jobs.splice(i, 1); j.fn(); if (this.M.active !== this) return; } }
    if (this.fd) {
      const F = this.fd; F.t += dt;
      if (F.mid && F.t > 0.7) { const f = F.mid; F.mid = null; f(); }
      if (F.t > 1.25) { this.fd = null; document.getElementById('fade').classList.remove('on'); if (!this.film) G.busy = false; if (F.done) F.done(); if (this.M.active !== this) return; }
    }
    if (this.film) this.roll(dt);
    { const s = this.sheet; if (s && LIVE[s.kind]) { s.t += dt; if ((s.dt += dt) > 0.07) { s.dt = 0; drawPaper(G, s.kind, s.cv, s.t); } } }
    if (this.sheet && this.sheet.ok && G.raw && (G.raw.action || G.raw.enter || G.raw.back)) { this.fold(); if (this.M.active !== this) return; }
    // 剧情人物：有人走近就看过去
    for (const c of this.folk) if (c.state === 'goto' && (c.goT = (c.goT || 0) + dt) > 7) { c.goT = 0; if (c.onArrive) c.onArrive(c); } else if (c.state === 'idle' && !c.still) { const t = near(p, c, 9) ? atan2(p.x - c.x, p.z - c.z) : c.h0; c.h += wrap(t - c.h) * (1 - Math.exp(-5 * dt)); }
    for (const q of this.props) q.update(dt);
    this.step(dt);
  }
  step() {}
  cleanup() {
    const G = this.G; this.cut(); if (this.sheet) { this.sheet.done = null; this.fold(); }
    if (this.fd) { this.fd = null; document.getElementById('fade').classList.remove('on'); G.busy = false; }
    G.gang.clear();
    for (const c of this.folk) G.peds.remove(c);
    for (const q of this.props) q.remove();
    for (const c of this.cars) releaseCar(c);
    for (const b of this.boats) {
      if (b.gone || !b.active) { b.kind = 'stolen'; continue; }      // 沉了的：交给船队收走
      if (b === G.playerCar || G.pc.on === b) { b.kind = 'stolen'; continue; }      // 人还在上面：留给他开
      if (b.driver && b.driver !== G.player) { G.peds.remove(b.driver); b.driver = null; }
      b.ai = null; b.kind = 'stolen'; b.dd > 160 * 160 || b.keep === false ? G.fleet.remove(b) : 0;
    }
    this.jobs.length = 0; if (this.end) this.end();
  }
}
