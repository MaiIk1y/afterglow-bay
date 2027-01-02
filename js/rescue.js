// 海岸救生队：出海救人。落水的人体力一点点往下掉；靠上去要慢，开快了浪会把人打下去；
// 离得近就抛救生圈，人抓住了拉回船边。船上座位有限，坐满了先送回沙滩。
import { Job } from './job.js';
import { POST } from './beachsite.js';
import { seaY, SEA_Y } from './sea.js';
import { FLOAT, fullLook } from './people.js';
import { groundAt } from './world.js';
import { GeoBuilder } from './geo.js';
import { vcMat, U } from './materials.js';
import { clamp, damp, lerp, pick, rand } from './util.js';
const T = window.THREE, { sin, cos, atan2, hypot, abs, min, max, round, PI } = Math, V3 = T.Vector3;
const L0 = (o, s) => fullLook(Object.assign({ outfit: o }, s)), clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(0).padStart(2, '0')}`;

// 出发的地方；沙滩边上放人下船的地方
const OUT = { x: -96, z: 250, h: -PI / 2 }, DROP = { x: -83, z: 246, r: 9 };
// 船上的座位：后排三个、船头两边各两个
const SEATS = [[-0.62, 0.79, -3.98, 0, 0.36], [0.62, 0.79, -3.98, 0, 0.36], [0, 0.79, -3.98, 0, 0.36], [0.80, 0.90, 2.15, -1.72, 0.64], [-0.80, 0.90, 2.15, 1.72, 0.64], [0.66, 0.90, 3.0, -1.9, 0.64], [-0.66, 0.90, 3.0, 1.9, 0.64]];
const TEE = (c, p, s, h, hair, f) => (f ? L0('f_shorts', { female: true, head: h, skin: s, hair, shirt: c, pants: p, shoes: s }) : L0('m_shorts', { head: h, skin: s, hair, shirt: c, pants: p, shoes: s }));
const VEST = (h, s, hair, f) => L0(f ? 'f_tee' : 'm_tee', { female: !!f, head: h, skin: s, hair, shirt: 0xff7a1a, accent: 0xf6f0e0, pat: 'stripe', pants: 0x23303a, shoes: 0xeeeeea });

// 谁、在哪儿、体力多少、每秒掉多少、喊什么；late 过多少秒才喊起来；hull 抱着翻了的船；deck 站在着火的船上
export const SHIFTS = [
  { id: 'save0', n: '周末值班', d: '风平浪静，四个人游远了回不来', seats: 3, pay: 700, need: [650, 1050, 1400], par: 150, time: 15.2, wx: 'clear', shark: { t: 46, who: 3 }, cur: [-0.12, 0.05],
    who: [['小胖子', TEE(0xf2c014, 0x1c6fd0, 0xe0ac86, 'm3', 0x15100e), -178, 318, 88, 0.42, '我的游泳圈漂走了！'], ['红泳衣姑娘', TEE(0xd8341c, 0xd8341c, 0xe6c0a0, 'f3', 0x2a1712, 1), -262, 352, 80, 0.46, '腿抽筋了！快来！'], ['冲浪的小伙', TEE(0x1fa58a, 0x23303a, 0xb87e58, 'm4', 0x15100e), -272, 462, 92, 0.42, '板子不见了，浪太远了！'], ['潜水的大叔', TEE(0x23303a, 0x23303a, 0xc68f62, 'm5', 0x8a8a86), -388, 352, 84, 0.40, '有鲨鱼！有鲨鱼啊！', { late: 38 }]] },
  { id: 'save1', n: '风浪天', d: '雷雨里翻了一条帆船，五个人漂在大浪里', seats: 4, pay: 1100, need: [800, 1350, 1750], par: 165, time: 16.4, wx: 'storm', surge: 0.25, cur: [-0.38, 0.3], wreck: [-430, 330, 0.9],
    who: [['船长', VEST('m5', 0xc68f62, 0xc8c8c2), -430, 330, 96, 0.28, '我抱着船底，先救他们！', { hull: [1.75, 0.6] }], ['大副', VEST('m2', 0xb07c58, 0x15100e), -430, 330, 90, 0.34, '抓不住了，手滑！', { hull: [-1.75, -1.2] }], ['厨师', VEST('m3', 0xe0ac86, 0x3a2418), -462, 356, 78, 0.44, '我不太会游泳！'], ['帆手小艾', VEST('f4', 0xe0ac86, 0x2a1712, 1), -404, 296, 84, 0.44, '这边！看这边！'], ['实习生', VEST('m6', 0xe6c0a0, 0x15100e), -452, 282, 72, 0.44, '浪太大了，我喝了好几口！']] },
  { id: 'save2', n: '游艇起火', d: '深夜，外海，七个人和一条快炸的游艇', seats: 5, pay: 1700, need: [1100, 1700, 2200], par: 185, time: 22.4, wx: 'cloudy', surge: 0.1, cur: [-0.1, 0.1], fire: [-500, 400, 2.2, 88], shark: { t: 34 },
    who: [['船东', L0('m_suit', { head: 'm5', skin: 0xe0ac86, hair: 0x8a8a86, shirt: 0xf0ece0, pants: 0x3a3a3c }), 0, 0, 100, 0.2, '火烧过来了！快靠过来！', { deck: 1 }], ['船东太太', L0('f_dress', { female: true, head: 'f3', skin: 0xe6c0a0, hair: 0x2a1712, shirt: 0xb02a4a }), 0, 0, 100, 0.2, '我不会游泳！我不敢跳！', { deck: -1 }], ['调酒师', L0('m_shirt', { head: 'm2', skin: 0xc68f62, hair: 0x15100e, shirt: 0xf3f2ee, pants: 0x1a1c20 }), -474, 372, 84, 0.40, '咳咳……这边还有人！'], ['吉他手', L0('m_jacket', { head: 'm4', skin: 0xe0ac86, hair: 0x3a2418, shirt: 0x26272b, pants: 0x2a3a52 }), -534, 434, 86, 0.38, '喂——！灯照过来！'], ['模特', L0('f_dress', { female: true, head: 'f5', skin: 0xe0ac86, hair: 0x15100e, shirt: 0xe8c24a }), -466, 430, 80, 0.40, '水好冷……'], ['水手', VEST('m1', 0xb07c58, 0x15100e), -546, 376, 94, 0.36, '先救别人，我还能撑！'], ['厨娘', L0('f_blouse', { female: true, head: 'f2', skin: 0xc68f62, hair: 0x2a2018, shirt: 0xf3f2ee, pants: 0x3b3f46 }), -512, 462, 78, 0.38, '救命！救命啊！']] },
];

// ---------- 救生艇上多出来的东西：两侧的救生圈、顶棚边的字、闪着的蓝灯 ----------
const ringGeo = () => { if (ringGeo.g) return ringGeo.g; const g = new GeoBuilder(); for (let i = 0; i < 8; i++) g.geo(new T.TorusGeometry(0.36, 0.085, 10, 6, PI / 4), 0, 0, 0, 1, 1, 1, i % 2 ? 0xf7f4ea : 0xf2541e, 0, 0, 0, i * PI / 4); for (let i = 0; i < 4; i++) g.geo(new T.TorusGeometry(0.095, 0.012, 5, 12), 0.36 * cos(i * PI / 2 + PI / 4), 0.36 * sin(i * PI / 2 + PI / 4), 0, 1, 1, 1, 0x2c3a42, 0, 0, PI / 2, i * PI / 2 + PI / 4); return (ringGeo.g = g.build()); };
function plate() { const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#d8341c'; g.fillRect(0, 0, 1024, 128); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '900 88px "Noto Sans SC",sans-serif'; g.fillText('海 岸 救 生', 400, 68); g.font = '700 62px Oswald,sans-serif'; g.fillText('RESCUE', 860, 69); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }
class Kit {
  constructor(G) {
    this.G = G; const o = (this.o = new T.Group()); o.matrixAutoUpdate = false; this.rings = [-1, 1].map(e => { const m = new T.Mesh(ringGeo(), vcMat('static')); m.position.set(e * 0.76, 1.28, 0.55); m.rotation.y = PI / 2; m.castShadow = true; o.add(m); return m; });
    this.tex = plate(); this.mat = new T.MeshStandardMaterial({ map: this.tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: 0 }); this.geo = new T.PlaneGeometry(2.0, 0.25); for (const e of [-1, 1]) { const m = new T.Mesh(this.geo, this.mat); m.position.set(e * 0.985, 2.40, -0.62); m.rotation.y = e * PI / 2; o.add(m); }
    const g = new GeoBuilder(); g.geo(new T.CylinderGeometry(0.075, 0.085, 0.13, 14), 0, 2.60, 0.28, 1, 1, 1, 0x2f6bff, 1.5); g.geo(new T.CylinderGeometry(0.1, 0.1, 0.05, 14), 0, 2.52, 0.28, 1, 1, 1, 0x22313a); this.lamp = new T.Mesh(g.build(), vcMat('static')); o.add(this.lamp); G.scene.add(o);
  }
  update(b, dt) { const e = b.sync(); this.o.matrix.fromArray(e); this.o.matrixWorldNeedsUpdate = true; this.mat.emissiveIntensity = 0.5 * U.uNight.value; const on = (this.G.clock * 2.2) % 1 < 0.45; if (on && Math.random() < dt * 40) this.G.fx.glow.emit(e[4] * 2.66 + e[8] * 0.28 + e[12], e[5] * 2.66 + e[9] * 0.28 + e[13], e[6] * 2.66 + e[10] * 0.28 + e[14], b.vx, 0, b.vz, 0.09, 0.9 + 1.3 * U.uNight.value, 0.5, 0.15, 0.4, 1, 0.55); }
  remove() { this.G.scene.remove(this.o); this.tex.dispose(); this.mat.dispose(); this.geo.dispose(); this.lamp.geometry.dispose(); }
}

// ---------- 抛出去的救生圈和后面那根绳子 ----------
const N = 18;
class Ring {
  constructor(G) {
    this.G = G; this.st = 'ready'; this.t = 0; this.x = this.y = this.z = 0; this.m = new T.Mesh(ringGeo(), vcMat('static')); this.m.castShadow = true; this.m.visible = false; G.scene.add(this.m);
    const g = (this.g = new T.BufferGeometry()), I = []; this.p = new Float32Array(N * 6); g.setAttribute('position', (this.a = new T.BufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage))); for (let i = 0; i < N - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(I);
    this.rm = new T.MeshBasicMaterial({ color: 0xe8b24a, side: T.DoubleSide }); this.r = new T.Mesh(g, this.rm); this.r.frustumCulled = false; this.r.visible = false; G.scene.add(this.r); this.d = new V3(); this.c = new V3(); this.s = new V3();
  }
  rope(x0, y0, z0, sag) {
    const cp = this.G.camera.position, P = this.p, { d, c, s } = this; d.set(this.x - x0, this.y - y0, this.z - z0);
    for (let i = 0; i < N; i++) { const t = i / (N - 1), x = x0 + d.x * t, z = z0 + d.z * t; let y = y0 + d.y * t - sag * 4 * t * (1 - t); y = max(y, seaY(x, z) + 0.03); c.set(cp.x - x, cp.y - y, cp.z - z); s.crossVectors(d, c).normalize().multiplyScalar(0.016 + c.length() * 0.0006); P[i * 6] = x + s.x; P[i * 6 + 1] = y + s.y; P[i * 6 + 2] = z + s.z; P[i * 6 + 3] = x - s.x; P[i * 6 + 4] = y - s.y; P[i * 6 + 5] = z - s.z; }
    this.a.needsUpdate = true; this.rm.color.setHex(0xe8b24a).convertSRGBToLinear().multiplyScalar(1 - 0.82 * U.uNight.value);
  }
  remove() { const S = this.G.scene; S.remove(this.m); S.remove(this.r); this.g.dispose(); this.rm.dispose(); }
}

// ---------- 翻了的帆船：船底朝天，龙骨竖着 ----------
function hullGeo() {
  const g = new GeoBuilder(), n = 22, L = 9.2, W = 1.55, D = 1.0, w = t => W * Math.pow(max(0, 1 - Math.pow(abs(t * 2 - 0.9) / 1.1, 2.6)), 0.62), pos = [], col = [], idx = [], c0 = new T.Color(0x7c2a22).convertSRGBToLinear(), c1 = new T.Color(0xf3f0e6).convertSRGBToLinear(), M = 12;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= M; j++) { const t = i / n, a = (j / M) * PI, k = w(t), y = D * Math.pow(sin(a), 0.8) * (0.35 + 0.65 * Math.min(1, k / W)) - 0.32; pos.push(-cos(a) * k, y, (t - 0.5) * L); const c = y > 0.12 ? c0 : c1; col.push(c.r, c.g, c.b); }
  for (let i = 0; i < n; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j, b = a + M + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); q.setAttribute('color', new T.Float32BufferAttribute(col, 3)); q.setAttribute('emit', new T.Float32BufferAttribute(new Float32Array(pos.length / 3), 1)); q.setIndex(idx); q.computeVertexNormals();
  g.box(0, 1.15, -0.1, 0.13, 1.3, 1.35, 0x7c2a22, 0, 0, 0.12); g.box(0, 1.82, -0.02, 0.34, 0.2, 1.5, 0x3a3f44); g.box(0, 0.85, -3.5, 0.07, 0.95, 0.5, 0xf3f0e6, 0, 0, 0.1); return [q, g.build()];
}

// ---------- 落水的人 ----------
class Soul {
  constructor(J, [n, look, x, z, sta, rate, cry, o = {}]) {
    Object.assign(this, { J, n, sta, rate, cry, late: o.late || 0, hull: o.hull, deck: o.deck, st: 'sea', t: rand(0, 9), dip: 0, grip: 0, cryT: rand(1, 5), low: 0 }); const c = (this.ch = J.person(look, x, z, rand(0, 6), SEA_Y - FLOAT)); c.kind = 'passenger'; this.sea0();
    if (this.late) { c.visible = false; this.st = 'late'; } else if (this.deck) this.st = 'deck';
  }
  sea0() { const c = this.ch; c.state = 'sos'; c.swim = true; c.sos = 1; c.grounded = true; c.speed = c.vx = c.vz = c.vy = 0; c.fall = 0; c.climbT = undefined; c.car = null; c.seatAt = null; }
  get x() { return this.ch.x; } get z() { return this.ch.z; }
  get wait() { return this.st === 'sea' || this.st === 'deck' || this.st === 'ring'; }
  // 体力往下掉；到 0 就来不及了
  tire(k, dt) { this.sta -= k * dt; if (this.sta <= 0 && this.st !== 'gone') { this.sta = 0; this.st = 'gone'; this.t = 0; this.J.lose(this); } }
  update(dt) {
    const J = this.J, c = this.ch, b = J.b; this.t += dt; if (this.st === 'late') { if (J.up > this.late) { this.st = 'sea'; c.visible = true; J.say2(`又有人喊救命：${this.n}`, 2.6, true); J.bark('西边又来了一个，快！'); } return; }
    if (c.slain && this.wait) { this.sta = 0; this.st = 'gone'; J.lose(this); } if (this.cool > 0) this.cool -= dt;
    switch (this.st) {
      case 'deck': { const y = J.yacht; if (!y || y.gone) { this.jump(); break; } const q = J.at(y, this.deck * 0.9, 0, -y.t.L * 0.5 + 1.35); c.x = q.x; c.z = q.z; c.y = q.y; c.h = y.h + PI; c.state = 'wave'; c.swim = false; c.grounded = true; this.tire(this.rate, dt); const g = J.gap(c.x, c.z); if (g.d < 3.4 && b.speed < 4.2) this.climb(); this.shout(dt, 90); break; }
      case 'sea': case 'ring': {
        c.state = 'sos'; c.swim = true; c.sos = this.st === 'sea' ? 1 : 0; if (this.hull && !J.wreck) this.hull = null;
        if (this.hull) { const w = J.wreck, s = sin(w.h), q = cos(w.h), [o, f] = this.hull; c.x = w.x + q * o + s * f; c.z = w.z - s * o + q * f; c.h = w.h - Math.sign(o) * PI / 2; } else if (this.st === 'sea') { c.x += J.L.cur[0] * dt; c.z += J.L.cur[1] * dt; if (b) c.h += clamp(Math.atan2(sin(atan2(b.x - c.x, b.z - c.z) - c.h), cos(atan2(b.x - c.x, b.z - c.z) - c.h)), -1, 1) * 1.6 * dt; }
        // 体力越少，被浪埋下去的时候越多
        const lo = 1 - this.sta / 100; this.dip = damp(this.dip, max(0, sin(this.t * (1.1 + 0.7 * lo)) - 0.72 + 0.62 * lo) * 0.55 + (this.wash > 0 ? 0.5 : 0), 5, dt); this.wash = max(0, (this.wash || 0) - dt); c.swimPh += dt * 3.2; c.y = damp(c.y, seaY(c.x, c.z) - FLOAT + 0.17 - this.dip, 9, dt); if (this.dip > 0.3 && Math.random() < dt * 9) J.G.fx.wet.emit(c.x + rand(-0.3, 0.3), seaY(c.x, c.z), c.z + rand(-0.3, 0.3), 0, rand(0.5, 1.4), 0, 0.4, 0.2, 0.5, 0.9, 0.95, 0.98, 0.8, 5, 0, seaY(c.x, c.z) - 0.1);
        if (this.st === 'ring') break; this.tire(this.rate, dt); if (this.st !== 'sea' || !b) break; const g = J.gap(c.x, c.z), v = b.speed;
        if (g.d < 8 && v > 8.5) { this.sta = max(3, this.sta - 9 * dt * (1 - g.d / 10)); this.wash = 0.5; J.warn('开太快了，浪把人打下去了'); }
        if (g.d < 0.45) { const p = 0.45 - g.d; c.x += g.nx * p; c.z += g.nz * p; if (v > 4.6 && !(this.cool > 0)) { this.cool = 1.5; this.sta = max(4, this.sta - 12 - v * 1.1); this.wash = 1; c.x += g.nx * 1.4; c.z += g.nz * 1.4; J.G.sfx.thud(); J.say2('撞到人了！慢一点', 2, true); J.hits++; } }
        if (g.d < 1.75 && v < 3.6) { if ((this.grip += dt) > 0.55) this.climb(); } else this.grip = max(0, this.grip - dt); this.shout(dt, 70); break;
      }
      // 翻进船里：先到船帮，再坐下
      case 'climb': { this.k = min(1, this.k + dt / (this.leap ? 0.95 : 1.15)); const k = this.k, e = this.to, a = this.from, f = k < 0.62 ? k / 0.62 : 1, s = f * f * (3 - 2 * f), y = this.leap ? lerp(a[1], e[1], s) + 1.1 * sin(PI * f) : lerp(a[1], e[1], clamp(f * 1.5, 0, 1)) + 0.35 * sin(PI * f); const q = J.at(b, lerp(a[0], e[0], this.leap ? s : clamp(f * 1.9 - 0.9, 0, 1)), y, lerp(a[2], e[2], s)); c.x = q.x; c.z = q.z; c.y = q.y; c.h = b.h - Math.sign(a[0] || 1) * PI / 2; c.climbT = this.leap ? undefined : f * 0.99; c.swim = false; c.grounded = !this.leap || k > 0.6; if (k >= 1) this.sit(); break; }
      case 'gone': c.sos = 0; c.y -= dt * 0.35; if (this.t > 3.4 && !this.off) { this.off = true; J.drop(c); } break;
    }
  }
  shout(dt, R) { const J = this.J, c = this.ch, b = J.b; if ((this.cryT -= dt) > 0 || !b || hypot(b.x - c.x, b.z - c.z) > R) return; this.cryT = rand(7, 12); if (J.G.clock - (J.cryA || 0) < 3.2 || J.G.hud.talking) return; J.cryA = J.G.clock; J.G.hud.sub(this.cry, this.n); }
  jump() { const c = this.ch; this.st = 'sea'; this.deck = null; this.sta = min(this.sta, 52); this.rate = 0.5; this.sea0(); }
  climb() {
    const J = this.J, c = this.ch, b = J.b, i = J.seat(this); if (i < 0) { J.warn('座位满了，先送回沙滩'); return; } const q = J.local(b, c.x, c.z); this.leap = this.st === 'deck'; this.seat = i; this.st = 'climb'; this.k = 0; this.from = [q.x, c.y - b.y, q.z]; const e = Math.sign(q.x) || 1, z = clamp(q.z, -3.6, 1.2); this.to = [e * 1.0, 0.36, z]; c.sos = 0; c.state = 'sos'; J.G.sfx.splash(0.4);
  }
  sit() { const J = this.J, c = this.ch, s = SEATS[this.seat]; this.st = 'aboard'; c.climbT = undefined; c.state = 'seated'; c.car = J.b; c.swim = false; c.visible = true; c.seatAt = { x: s[0], y: s[1], z: s[2], h: s[3], floor: s[4] }; J.took(this); }
  // 到岸边了：下船，走上沙滩
  land(i) { const J = this.J, c = this.ch, b = J.b, q = J.at(b, (i % 2 ? -1 : 1) * 1.9, 0, 2.4); c.seatAt = null; c.car = null; c.place(q.x, q.z, PI / 2); c.y = max(groundAt(q.x, q.z, true), SEA_Y - FLOAT); c.swim = SEA_Y - c.y > 1.1; Object.assign(c, { visible: true, state: 'goto', gotoSpd: rand(2.0, 2.7), tx: -52 - rand(0, 5), tz: 237 + J.landed * 1.5 }); c.onArrive = () => { c.state = Math.random() < 0.5 ? 'wave' : 'idle'; c.speed = c.vx = c.vz = 0; c.h = c.h0 = -PI / 2 + rand(-0.4, 0.4); }; this.st = 'safe'; J.G.sfx.splash(0.35); }
}

export class Rescue extends Job {
  constructor(M, g, L) {
    super(M, g, L); const G = this.G; this.text = '准备出海…'; this.souls = []; this.pts = 0; this.landed = 0; this.lostN = 0; this.hits = 0; this.throws = 0; this.caught = 0; this.up = undefined; this.note = null; this.old = { t: G.time, w: G.weather.state, l: G.weather.left };
    G.hud.banner(L.n, '', '#ff7a5a', 2); this.fade(() => this.setup(), () => this.begin());
  }
  setup() {
    const G = this.G, L = this.L, F = G.fleet; if (G.playerCar) G.pc.exit(true); F.clear = true; for (const b of F.list.slice()) if (b.kind !== 'owned' && b.kind !== 'moored' && b.kind !== 'show' && (b.x < -130 || hypot(b.x - OUT.x, b.z - OUT.z) < 40)) F.remove(b); for (const b of F.list) if (b.kind === 'owned' && !b.moored && b.x < -60) F.dock(b.own);
    G.time = L.time; G.weather.force(L.wx); G.weather.left = 900; G.surge = L.surge || 0;
    const b = (this.b = this.boat('console', OUT.x, OUT.z, OUT.h, { paint: [0xd8341c, 0xf4f2ea] })); b.lent = true; b.keep = false; b.wake(); G.pc.enterCar(b); G.cam.yaw = OUT.h; G.cam.pitch = 0.2; G.cam.blend = 1; this.kit = new Kit(G); this.ring = new Ring(G);
    if (L.wreck) { const [x, z, h] = L.wreck, o = new T.Group(); this.geo = hullGeo(); this.geo.forEach((g, i) => { const m = new T.Mesh(g, i ? vcMat('static') : vcMat('dbl', { side: T.DoubleSide, roughness: 0.45 })); m.castShadow = true; o.add(m); }); o.rotation.order = 'YXZ'; G.scene.add(o); this.wreck = { x, z, h, o }; }
    if (L.fire) { const [x, z, h, t] = L.fire, y = (this.yacht = this.boat('cruiser', x, z, h, { paint: 0 })); y.keep = false; y.mine2 = true; this.blow = t; }
    this.souls = L.who.map(w => new Soul(this, w)); this.total = L.who.length;
  }
  begin() { this.up = 0; this.bark({ save0: '三个人，都在西南边。靠过去要慢，够近就按 E 抛救生圈！', save1: '浪大，别顶着浪硬冲！先救体力低的！', save2: `油箱烧穿就要炸，你还有一分多钟！先接船上那两位！` }[this.L.id]); }
  say2(t, s = 1.8, bad = false) { this.note = [t, s, bad]; }
  warn(t) { if (this.G.clock - (this.wT || -9) < 2.2) return; this.wT = this.G.clock; this.say2(t, 2, true); this.G.sfx.tone(260, 0.16, 0.1, 'sawtooth'); }

  // ---------- 位置换算 ----------
  at(b, x, y, z) { const e = b.sync(); return { x: e[0] * x + e[4] * y + e[8] * z + e[12], y: e[1] * x + e[5] * y + e[9] * z + e[13], z: e[2] * x + e[6] * y + e[10] * z + e[14] }; }
  local(b, x, z) { const s = sin(b.h), c = cos(b.h), dx = x - b.x, dz = z - b.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
  // 离船帮多远、往外的方向
  gap(x, z) { const b = this.b, q = this.local(b, x, z), w = b.t.wid / 2 * (q.z > b.t.L * 0.2 ? 1 - 0.7 * clamp((q.z / b.t.L - 0.2) / 0.3, 0, 1) : 1), l = b.t.L / 2, dx = max(abs(q.x) - w, 0) * Math.sign(q.x), dz = max(abs(q.z) - l, 0) * Math.sign(q.z), s = sin(b.h), c = cos(b.h); let d = hypot(dx, dz), ux, uz; if (d > 0.01) { ux = dx / d; uz = dz / d; } else { d = abs(q.x) - w; ux = Math.sign(q.x) || 1; uz = 0; } return { d, nx: ux * c + uz * s, nz: -ux * s + uz * c, q }; }
  seat() { const L = this.L, n = this.souls.filter(s => s.st === 'aboard' || s.st === 'climb'); if (n.length >= L.seats) return -1; for (let i = 0; i < SEATS.length; i++) if (!n.some(s => s.seat === i)) return i; return -1; }
  get aboard() { return this.souls.filter(s => s.st === 'aboard' || s.st === 'climb').length; }
  get waiting() { return this.souls.filter(s => s.wait || s.st === 'late').length; }

  // ---------- 记分 ----------
  took(s) { const G = this.G; s.got = round(s.sta); G.sfx.blip(); this.say2(`${s.n}上船了　体力 ${s.got}%`, 2); if (this.aboard >= this.L.seats && this.waiting) this.bark('坐满了，先送回来！'); else if (!this.waiting) this.bark('都上船了？快送回来！'); }
  lose(s) { this.lostN++; this.pts = max(0, this.pts - 150); this.say2(`${s.n}没撑住，被水警的潜水员接走了`, 3, true); this.G.sfx.fail(); }
  drop(c) { const i = this.folk.indexOf(c); if (i >= 0) this.folk.splice(i, 1); this.G.peds.remove(c); }

  // ---------- 抛救生圈 ----------
  toss(dt) {
    const G = this.G, b = this.b, R = this.ring, K = this.kit; R.t += dt; const q0 = this.at(b, 0.95 * (R.side || 1), 1.35, -0.6), hand = this.at(b, 0.7 * (R.side || 1), 1.9, -0.8);
    if (R.st === 'ready') {
      R.m.visible = R.r.visible = false; K.rings[1].visible = true; let T1 = null, bd = 19; for (const s of this.souls) if (s.st === 'sea') { const d = hypot(s.x - b.x, s.z - b.z); if (d < bd) { bd = d; T1 = s; } } this.aim = T1; if (!T1) return;
      if (this.seat() < 0) return; G.prompt = `${G.touchHint('E')}抛救生圈：${T1.n}（${round(bd)} 米）`; if (!G.inp.action) return; R.who = T1; R.st = 'fly'; R.t = 0; R.side = Math.sign(this.local(b, T1.x, T1.z).x) || 1; const h = this.at(b, 0.7 * R.side, 1.9, -0.8); R.a = [h.x, h.y, h.z]; R.T = 0.5 + bd * 0.034;
      // 船越快、浪越大越不准
      const e = max(0, b.speed - 3.5) * 0.55 + 0.4; R.to = [T1.x + rand(-e, e) + b.vx * 0.12, T1.z + rand(-e, e) + b.vz * 0.12]; this.throws++; G.sfx.burst(700, 0.18, 0.12, 'bandpass'); return;
    }
    K.rings[1].visible = false; R.m.visible = R.r.visible = true; const s = R.who;
    if (R.st === 'fly') { const k = min(1, R.t / R.T), w = seaY(R.to[0], R.to[1]); R.x = lerp(R.a[0], R.to[0], k); R.z = lerp(R.a[2], R.to[1], k); R.y = lerp(R.a[1], w + 0.05, k) + 3.0 * 4 * k * (1 - k) * (R.T / 1.1); R.m.rotation.set(R.t * 7, atan2(R.to[0] - R.a[0], R.to[1] - R.a[2]), 0.3); if (k >= 1) { R.st = 'float'; R.t = 0; G.fx.splash(R.x, w, R.z, 0.55); G.sfx.splash(0.45); } }
    else if (R.st === 'float') {
      const w = seaY(R.x, R.z), d = hypot(s.x - R.x, s.z - R.z); R.y = w + 0.04; R.m.rotation.set(PI / 2, 0, R.t); if (s.st !== 'sea') this.reel(); else if (d < 3.4 && R.t < 6) { s.hull = null; const v = min(d, 2.2 * dt); if (d > 0.5) { s.ch.x += (R.x - s.x) / d * v; s.ch.z += (R.z - s.z) / d * v; } else { s.st = 'ring'; s.hull = null; R.st = 'pull'; R.t = 0; this.caught++; this.say2(`${s.n}抓住了！稳住，别开快`, 2); G.sfx.blip(); } } else if (R.t > 0.9) { this.say2('抛偏了，再来', 1.6, true); this.reel(); }
    } else if (R.st === 'pull') {
      if (s.st !== 'ring') { this.reel(); } else {
        const c = s.ch, g = this.gap(c.x, c.z), v = 3.1; if (g.d < 1.15) { const i = this.seat(); if (i >= 0) { s.ringed = true; s.climb(); } else { s.st = 'sea'; this.warn('座位满了，先送回沙滩'); } this.reel(); }
        else { c.x -= g.nx * v * dt; c.z -= g.nz * v * dt; c.x += b.vx * dt; c.z += b.vz * dt; c.h = atan2(b.x - c.x, b.z - c.z); this.slip = b.speed > 6.2 ? (this.slip || 0) + dt : 0; if (this.slip > 0.5) { this.slip = 0; s.st = 'sea'; s.sta = max(4, s.sta - 8); s.wash = 1; this.say2('太快了，绳子脱手了！', 2, true); G.sfx.fail(); this.reel(); } }
        R.x = c.x + sin(c.h) * 0.35; R.z = c.z + cos(c.h) * 0.35; R.y = seaY(R.x, R.z) + 0.08; R.m.rotation.set(PI / 2 - 0.25, 0, 0); if (Math.random() < dt * 14) G.fx.wet.emit(R.x, R.y, R.z, rand(-0.5, 0.5), rand(0.6, 1.4), rand(-0.5, 0.5), 0.45, 0.3, 0.8, 0.9, 0.95, 0.98, 0.8, 6, 0, R.y - 0.15);
      }
    } else { const k = min(1, R.t / 0.9); R.x = lerp(R.x, q0.x, min(1, dt * 5)); R.z = lerp(R.z, q0.z, min(1, dt * 5)); R.y = lerp(max(R.y, seaY(R.x, R.z) + 0.05), q0.y, k * k); R.m.rotation.x = PI / 2 * (1 - k); if (k >= 1) R.st = 'ready'; }
    R.m.position.set(R.x, R.y, R.z); R.rope(hand.x, hand.y, hand.z, R.st === 'pull' ? 0.15 : 0.5);
  }
  reel() { this.ring.st = 'back'; this.ring.t = 0; }

  // ---------- 鲨鱼：绕着人转，越转越近；船开过去就把它吓跑 ----------
  fish(dt) {
    const G = this.G, S = this.L.shark, K = G.shark; if (!S || this.up < S.t || this.endT) return; if (this.fin0 && K.st !== 'film') { this.fin0 = false; this.calm = 30; } if ((this.calm = max(0, (this.calm || 0) - dt)) > 0) return;
    if (!this.fin0) { const L = this.souls.filter(s => s.st === 'sea' && !s.hull), s = S.who !== undefined && this.souls[S.who].st === 'sea' ? this.souls[S.who] : L.sort((a, b) => hypot(b.x - this.b.x, b.z - this.b.z) - hypot(a.x - this.b.x, a.z - this.b.z))[0]; if (!s) return; this.prey = s; this.fin0 = true; this.R = 17; this.run = 0; const bx = s.x - this.b.x, bz = s.z - this.b.z, bl = hypot(bx, bz) || 1; this.A = atan2(bx, bz); K.x = s.x + bx / bl * 32; K.z = s.z + bz / bl * 32; K.y = SEA_Y - 3; K.h = 0; K.v = 5; K.pitch = 0; K.jaw = 0; K.play((d, q) => this.swim(d, q), 1.05); this.say2(`鲨鱼盯上了${s.n}！用船把它赶开`, 3, true); G.sfx.fail(); }
  }
  swim(dt, K) {
    const s = this.prey, b = this.b, w = seaY(K.x, K.z); if (!b || this.M.active !== this) { K.st = 'leave'; K.t = 0; return; }
    if (this.run > 0 || s.st !== 'sea') { if (!(this.run > 0)) this.run = 7; this.run -= dt; const a = atan2(K.x - s.x, K.z - s.z); K.h += Math.atan2(sin(a - K.h), cos(a - K.h)) * 2.4 * dt; K.v = damp(K.v, 10, 2, dt); K.x += sin(K.h) * K.v * dt; K.z += cos(K.h) * K.v * dt; K.y = damp(K.y, w - 3.2, 0.8, dt); if (this.run <= 0) { this.fin0 = false; this.calm = 14; K.reset(); } return; }
    const d = hypot(b.x - K.x, b.z - K.z), ds = hypot(b.x - s.x, b.z - s.z); if (d < 11 || ds < 8) { this.run = 7; this.say2('鲨鱼被赶走了', 2); return; }
    this.R = max(1.6, this.R - 0.42 * dt); this.A += 5.4 / max(3, this.R) * dt; const tx = s.x + sin(this.A) * this.R, tz = s.z + cos(this.A) * this.R, a = atan2(tx - K.x, tz - K.z), dd = hypot(tx - K.x, tz - K.z); K.h += Math.atan2(sin(a - K.h), cos(a - K.h)) * min(1, 4.5 * dt); K.v = damp(K.v, clamp(4 + dd * 0.9, 4, 12), 3, dt); K.x += sin(K.h) * K.v * dt; K.z += cos(K.h) * K.v * dt; K.y = damp(K.y, w - 0.62, 1.6, dt); K.jaw = damp(K.jaw, this.R < 4 ? 1 : 0, 3, dt);
    if (this.R < 2 && hypot(K.x - s.x, K.z - s.z) < 2.6) { s.sta = max(0.5, s.sta - 42); s.wash = 1.4; this.G.fx.splash(s.x, w, s.z, 1.2); this.G.sfx.splash(0.9); this.R = 15; this.say2(`${s.n}被咬了一口！快去！`, 2.6, true); }
  }

  // ---------- 着火的游艇 ----------
  burn(dt) {
    const y = this.yacht, G = this.G, t = this.blow - this.up; if (!y || y.gone) { this.yacht = null; return; } if (this.boom) return; const near = hypot(y.x - G.camera.position.x, y.z - G.camera.position.z) < 620, k = clamp(1.25 - t / 90, 0.3, 1.2);
    if (near) this.blaze(y, k, dt);
    if (!(this.tk > t) && t < 20.5 && t > 0) { this.tk = t; } if (t < 12 && t > 0 && floor10(t) !== this.beep) { this.beep = floor10(t); G.sfx.tone(880, 0.06, 0.1, 'square'); }
    if (t <= 0) { this.boom = true; for (const s of this.souls) if (s.st === 'deck') { s.jump(); const a = y.h + PI; s.ch.x = y.x + sin(a) * (y.t.L * 0.5 + 6); s.ch.z = y.z + cos(a) * (y.t.L * 0.5 + 6) + s.sta * 0.02; } const b = this.b, d = hypot(b.x - y.x, b.z - y.z); for (const o of [[0, 2, 0], [0, 2.4, 4], [0, 2, -4]]) { const q = this.at(y, ...o); G.arms.explode(q.x, q.y, q.z, { r: 7, dmg: 60, by: 'sea' }); } y.hp = 0; y.dead = true; y.fire = 0.6; y.wake(); this.say2('油箱炸了！', 2.4, true); if (d < 26) { const k = 1 - d / 26; b.vx += (b.x - y.x) / (d || 1) * 12 * k; b.vz += (b.z - y.z) / (d || 1) * 12 * k; b.damage(b.t.hp * 0.4 * k, G); } for (const s of this.souls) if (s.st === 'sea' && hypot(s.x - y.x, s.z - y.z) < 22) { s.sta = max(8, s.sta - 20); s.wash = 1.5; } this.bark('炸了！还有人在水里，快找！'); }
  }

  // 三处火头：前甲板、飞桥、两侧舷窗；上面翻着黑烟，火星往上飘，船和周围的水面映得发红
  blaze(y, k, dt) {
    const fx = this.G.fx, g = fx.glow; let n = dt * 150 * k; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) { const r = Math.random(), e = Math.random() < 0.5 ? 1 : -1, q = r < 0.42 ? this.at(y, rand(-1.5, 1.5), 2.3, rand(2.2, 4.8)) : r < 0.74 ? this.at(y, rand(-1.3, 1.3), 3.7, rand(-0.6, 2.4)) : this.at(y, e * rand(1.9, 2.25), rand(1.9, 2.7), rand(-1.6, 2.6)), h = rand(0.4, 1.15), s = rand(1.5, 3.4); g.emit(q.x, q.y, q.z, rand(-0.5, 0.5) + 0.5, rand(1.8, 5.4), rand(-0.5, 0.5), h, s, s * 0.3, 1, rand(0.30, 0.62), rand(0.05, 0.16), rand(0.55, 0.95), -2.2, 0.5); }
    if (Math.random() < dt * 22 * k) { const q = this.at(y, rand(-1, 1), 4.9, rand(-0.5, 3.5)); fx.smoke(q.x, q.y, q.z, 0.92, 3.4); } if (Math.random() < dt * 26 * k) { const q = this.at(y, rand(-1.4, 1.4), 4, rand(-1, 4)); g.emit(q.x, q.y, q.z, rand(-1, 2.4), rand(3, 7), rand(-1.6, 1.6), rand(1.2, 2.6), 0.13, 0.05, 1, 0.55, 0.16, 1, -0.6, 0.5); }
    if (Math.random() < dt * 15) { const q = this.at(y, rand(-1, 1), 3.2, rand(0, 3)); g.emit(q.x, q.y, q.z, 0, 0, 0, 0.34, 13, 16, 1, 0.40, 0.10, 0.20 * k, 0, 0); } if (Math.random() < dt * 20) { const e = Math.random() < 0.5 ? 1 : -1, q = this.at(y, e * rand(3, 7), 0, rand(-5, 7)); g.emit(q.x, seaY(q.x, q.z) + 0.2, q.z, 0, 0, 0, 0.4, 5, 6.5, 1, 0.36, 0.08, 0.15 * k, 0, 0); }
  }

  // ---------- 每帧 ----------
  step(dt) {
    const G = this.G, b = this.b; if (!b) return; this.kit.update(b, dt); b.hp = max(b.hp, b.t.hp * 0.25);
    if (this.wreck) { const w = this.wreck, o = w.o; o.position.set(w.x, seaY(w.x, w.z) - 0.05, w.z); o.rotation.set(0.05 * sin(G.clock * 0.7), w.h, 0.07 * sin(G.clock * 0.9 + 1)); for (const k of [-3, 0, 3]) { const x = w.x + sin(w.h) * k, z = w.z + cos(w.h) * k, g = this.gap(x, z), R = 1.3; if (g.d < R) { const p = R - g.d; b.x -= g.nx * p; b.z -= g.nz * p; b.bounce(-g.nx, -g.nz, 0, sin(b.h), cos(b.h), 0, 1e9, null, G, x, z); } } }
    for (const s of this.souls) s.update(dt); if (this.up === undefined) return this.show(dt); this.up += dt; if (this.endT) return this.show(dt); if (this.yacht) this.burn(dt); this.toss(dt); this.fish(dt);
    if (G.wanted >= 1) return this.M.fail('警察找上门了，这班值不成了');
    if (G.playerCar !== b) { this.gone = (this.gone || 0) + dt; this.text = `回到救生艇上（${Math.ceil(25 - this.gone)}）`; if (this.gone > 25) return this.M.fail('救生艇没人开，水警接手了'); return this.show(dt); } this.gone = 0;
    // 送到岸边：慢下来，一个一个下船
    const on = this.souls.filter(s => s.st === 'aboard'), dd = hypot(b.x - DROP.x, b.z - DROP.z); const shore = b.x > DROP.x - 3 && abs(b.z - DROP.z) < 28; if (on.length && (dd < DROP.r + 3 || shore) && b.speed < 3.2) { this.offT = (this.offT ?? 0.3) - dt; if (this.offT <= 0) { this.offT = 0.55; const s = on[0]; s.land(this.landed); this.landed++; const n = 150 + 2 * s.got + (s.ringed ? 30 : 0); this.pts += n; this.say2(`+${n}　${s.n}得救了`, 2); G.sfx.cash(); } } else this.offT = 0.3;
    // 开上沙滩搁浅了：队友们把船推回水里
    if (b.x > -79 && b.speed < 0.5 && !(on.length && shore) && abs(G.inp.thr || 0) > 0.2) { if ((this.dryT = (this.dryT || 0) + dt) > 1.8) { this.dryT = -3; this.fade(() => { b.reset(-90, clamp(b.z, -20, 830), -PI / 2); b.wake(); G.cam.yaw = -PI / 2; G.cam.blend = 1; this.say2('搁浅了，大家帮你把船推回水里', 2.4); }); } } else this.dryT = min(0, this.dryT || 0);
    const near = this.souls.filter(s => s.wait).sort((p, q) => hypot(p.x - b.x, p.z - b.z) - hypot(q.x - b.x, q.z - b.z))[0], full = this.aboard >= this.L.seats; this.to1 = full || (!near && this.aboard) ? null : near;
    // 靠近的时候镜头拉近，看清人在哪一侧
    const fo = this.souls.find(s => s.st === 'climb' || s.st === 'ring') || (near && hypot(near.x - b.x, near.z - b.z) < 26 && !full ? near : null); G.cam.focus = fo && b.speed < 11 ? { x: fo.x, z: fo.z, k: 1 } : null;
    this.text = this.to1 ? `${this.to1.n}　体力 ${Math.ceil(this.to1.sta)}%` : this.aboard ? `送回沙滩${dd < 40 ? '：慢慢靠进光圈' : ''}` : this.waiting ? '等下一个求救的' : '都安全了';
    if (!this.waiting && !this.aboard) return this.finish(); this.show(dt);
  }
  targets() {
    const b = this.b; if (!b || this.up === undefined || this.endT) return []; const Y = s => (s.st === 'deck' ? s.ch.y : seaY(s.x, s.z) - 0.15), lo = s => (hypot(s.x - b.x, s.z - b.z) < 34 ? 1.1 : undefined), col = s => (s.sta > 55 ? 0x7dffa8 : s.sta > 28 ? 0xffd24a : 0xff5a46), L = []; if (this.to1) L.push({ x: this.to1.x, y: Y(this.to1), z: this.to1.z, r: 1.1, low: lo(this.to1), flat: true, color: col(this.to1), label: this.to1.n }); else if (this.aboard) L.push({ x: DROP.x, z: DROP.z, y: SEA_Y - 0.1, r: DROP.r, low: hypot(DROP.x - b.x, DROP.z - b.z) < 70 ? 2.2 : undefined, color: 0x7dffa8, label: '救生站' });
    for (const s of this.souls) if (s.wait && s !== this.to1) L.push({ x: s.x, y: Y(s), z: s.z, r: 0.8, low: lo(s), small: true, color: col(s) }); if (this.fin0 && this.G.shark.st === 'film' && !(this.run > 0)) L.push({ x: this.G.shark.x, z: this.G.shark.z, r: 1, small: true, foe: true }); return L;
  }
  finish() {
    const G = this.G, L = this.L, n = this.landed; this.endT = this.up; if (!n) return this.M.fail('一个都没救回来'); const all = n === this.total, q = max(0, round((L.par - this.up) * 5)); this.avg = round(this.souls.reduce((a, s) => a + (s.st === 'safe' ? s.got : 0), 0) / n); this.bonus = (all ? 200 : 0) + (all ? q : 0); this.pts += this.bonus; if (G.sfx.cheer) G.sfx.cheer(all ? 1 : 0.5); G.hud.banner(all ? '全员得救！' : `救回 ${n} 个人`, all && this.bonus > 200 ? `全员 +200　省时 +${q}` : '', '#7dffa8', 2.6); this.later(2.8, () => this.fade(() => this.back(), () => this.close()));
  }
  show(dt) {
    const n = this.note, L = this.L; if (n && (n[1] -= dt) <= 0) this.note = null; const t = this.blow ? this.blow - (this.up || 0) : 0, f = !n && this.yacht && !this.boom && this.up !== undefined ? `油箱还能撑 ${Math.ceil(t)} 秒` : '';
    this.G.hud.score({ l: `船上 ${this.aboard}/${L.seats}`, n: round(this.pts), r: `等救 ${this.waiting}`, need: L.need, c: n ? n[0] : f, bad: n ? n[2] : f && t < 25 });
  }
  back() {
    const G = this.G, p = POST.me; if (G.playerCar) G.pc.exit(true); G.player.place(p.x, p.z, p.h); G.player.state = 'player'; G.player.swim = false; G.cam.yaw = p.h; G.cam.pitch = 0.1; G.cam.blend = 1; for (const c of this.folk.slice()) this.drop(c); for (const b of this.boats.slice()) G.fleet.remove(b); this.boats.length = 0; this.end(); this.b = null;
  }
  close() {
    const L = this.L, n = this.landed, k = `${L.id}t`, S = this.G.save, rows = [['救回来', `${n} / ${this.total} 人`], ['平均体力', `${this.avg}%`], ['用时', clock(this.endT)], ...(this.throws ? [['抛救生圈', `${this.caught} / ${this.throws} 次抓住`]] : [])]; if (n === this.total && (!S.best[k] || this.endT < S.best[k])) S.best[k] = round(this.endT);
    const m = this.score(this.pts, L.pay * n / this.total, rows, { title: L.n, msg: n === this.total ? '全员得救' : `救回 ${n} 人` }); this.G.hud.sub(m === 3 ? pick(['这身手，救生队该给你留个位置。', '一个没少，漂亮！']) : m ? pick(['干得不错，下次先救体力低的。', '人回来就好。靠近的时候再慢一点。']) : pick(['别急着冲，浪会把人推远。', '先看谁体力最低，再决定往哪儿开。']), this.g.who);
  }
  end() {
    const G = this.G; G.cam.focus = null; for (const k of ['kit', 'ring']) if (this[k]) { this[k].remove(); this[k] = null; } if (this.wreck) { G.scene.remove(this.wreck.o); for (const g of this.geo) g.dispose(); this.wreck = null; } if (this.fin0 && G.shark.st === 'film') G.shark.reset(); this.fin0 = false; G.fleet.clear = false; G.surge = 0; if (this.b) this.b.lent = false;
    for (const s of this.souls) { s.ch.seatAt = null; s.ch.sos = 0; } this.souls = []; if (this.old) { G.weather.force(this.old.w); G.weather.left = this.old.l; this.old = null; }
  }
}
const floor10 = t => Math.floor(t < 5 ? t * 2 : t);
