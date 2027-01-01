// 支线：东郊靶场。三组：圆靶速射（手枪）、街角清场（冲锋枪，别打到路人）、飞碟（霰弹枪）。
// 靶子自己算打没打中（Arsenal.marks），枪是借的，打完还回去。场地在 rangesite.js。
import { Job, medalOf } from './job.js';
import { RG } from './rangesite.js';
import { U } from './materials.js';
import { rand, pick, clamp } from './util.js';
const T = window.THREE, { PI, sin, cos, hypot, abs, min, max, sqrt } = Math;

export const RANGES = [
  { id: 'range0', n: '圆靶速射', d: '手枪，45 秒。圆靶从沙包后面弹起来，越打中间分越高，连着打中还有加成。', need: [150, 260, 380], gun: [['pistol', 400]], t: 45 },
  { id: 'range1', n: '街角清场', d: '冲锋枪，55 秒。红衣服的是坏人，蓝衣服的是路人，打错要扣分。坏人露头太久会先开枪。', need: [200, 360, 520], gun: [['smg', 600]], t: 55 },
  { id: 'range2', n: '飞碟', d: '霰弹枪，24 个飞碟。先一个一个飞，后面两个一起飞。打在它前面一点。', need: [90, 150, 205], gun: [['shotgun', 200]], t: 0 },
];

// ---------- 靶子上的画：一张大图，七种靶，外加飞碟 ----------
const CW = 146, CH = 320, BW = 0.64, BH = 1.4, COL = { tgt: 0, b1: 1, b2: 2, b3: 3, c1: 4, c2: 5, c3: 6 };
const BAD = ['b1', 'b2', 'b3'], GOOD = ['c1', 'c2', 'c3'];
let artMat = null;
function art() {
  if (artMat) return artMat;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round';
  const at = (i, f) => { g.save(); g.beginPath(); g.rect(i * CW, 0, CW, CH); g.clip(); g.translate(i * CW, 0); f(); g.restore(); };
  const circ = (x, y, r, k) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = k; g.fill(); }, poly = (k, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fillStyle = k; g.fill(); }, rr = (x, y, w, h, r, k) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); g.fillStyle = k; g.fill(); }, limb = (k, w, ...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = k; g.lineWidth = w; g.stroke(); };
  // 圆靶：木桩、木板、五圈
  at(0, () => {
    rr(64, 130, 18, 190, 3, '#8d6b43'); rr(64, 130, 6, 190, 3, '#a58152'); circ(73, 73, 72, '#d9bd8c'); circ(73, 73, 68, '#f4ead4');
    circ(73, 73, 58, '#c9402c'); circ(73, 73, 46, '#f4ead4'); circ(73, 73, 33, '#c9402c'); circ(73, 73, 19, '#f2c14a'); circ(73, 73, 5, '#7a2418');
  });
  // 人形靶：先画一圈木板边，再上色。p：衣服、裤子、头发的颜色和几样特征
  const fig = (i, p) => at(i, () => {
    const body = (edge, e) => {
      const k = q => edge || q, w = e || 0;
      limb(k(p.leg), 30 + w, [57, 222], [53, 330]); limb(k(p.leg), 30 + w, [89, 222], [93, 330]);
      if (p.skirt) { if (edge) limb(edge, w, [44, 190], [30, 268], [116, 268], [102, 190]); poly(k(p.skirt), [46, 180], [26, 270], [120, 270], [100, 180]); }
      for (const a of p.arms) limb(k(p.top), 25 + w, ...a);
      if (edge) { limb(edge, 50 + w, [60, 118], [60, 205]); limb(edge, 50 + w, [86, 118], [86, 205]); } rr(36, 90, 74, 138, 20, k(p.top));
      limb(k(p.skin), 20 + w, [73, 78], [73, 96]); circ(73, 52, 30 + w / 2, k(p.skin));
    };
    body('#d3b584', 15); if (p.back) p.back(); body(null); p.draw();
  });
  const eyes = (y = 50, k = '#1d1712') => { circ(62, y, 3.6, k); circ(84, y, 3.6, k); }, bull = (y = 142) => { circ(73, y, 25, '#f7efdc'); circ(73, y, 18, '#c9402c'); circ(73, y, 10, '#f7efdc'); circ(73, y, 4.5, '#c9402c'); };
  const heart = y => { circ(73, y, 24, '#f7efdc'); g.fillStyle = '#2f83b8'; g.beginPath(); g.moveTo(73, y + 14); g.bezierCurveTo(52, y - 2, 60, y - 16, 73, y - 5); g.bezierCurveTo(86, y - 16, 94, y - 2, 73, y + 14); g.fill(); };
  const gun = (x, y, s = 1) => { g.fillStyle = '#17191b'; g.save(); g.translate(x, y); g.scale(s, 1); g.fillRect(-6, -9, 40, 11); g.fillRect(-4, -4, 12, 25); g.restore(); };
  fig(1, { top: '#b5301f', leg: '#22242a', skin: '#e2ab84', arms: [[[44, 108], [26, 150], [52, 176]], [[102, 108], [124, 150], [96, 172]]], draw() {      // 蒙面的：毛线帽、眼罩、横条衫、拿着枪
    g.save(); g.beginPath(); g.rect(36, 90, 74, 138); g.clip(); for (let y = 96; y < 230; y += 26) { g.fillStyle = '#2a1512'; g.fillRect(30, y, 90, 11); } g.restore(); circ(73, 40, 31, '#1c1e22'); g.fillStyle = '#e2ab84'; g.fillRect(44, 42, 58, 20); rr(43, 30, 60, 14, 6, '#33363c'); rr(44, 42, 58, 17, 8, '#1c1e22'); circ(62, 50, 4.6, '#fff'); circ(84, 50, 4.6, '#fff'); circ(63, 50, 2.3, '#111'); circ(83, 50, 2.3, '#111'); limb('#6b2c1c', 3.4, [64, 70], [82, 67]); bull(); gun(64, 180, 1); circ(56, 180, 10, '#e2ab84'); } });
  fig(2, { top: '#7d1f1c', leg: '#3a2c2a', skin: '#c98d66', arms: [[[44, 108], [22, 166], [34, 206]], [[102, 108], [126, 130], [108, 100]]], draw() {      // 兜帽、围巾遮脸，一手钱袋、一手举枪
    g.beginPath(); g.arc(73, 50, 38, PI * 0.9, PI * 2.1); g.lineTo(104, 92); g.lineTo(42, 92); g.closePath(); g.fillStyle = '#5e1513'; g.fill(); circ(73, 54, 26, '#c98d66'); rr(46, 57, 54, 27, 8, '#1d1f24'); eyes(49); limb('#1d1712', 4, [54, 39], [67, 43]); limb('#1d1712', 4, [92, 39], [79, 43]); bull(); circ(34, 232, 25, '#b99d6a'); poly('#b99d6a', [26, 212], [42, 212], [46, 200], [22, 200]); g.fillStyle = '#4a3a1e'; g.font = '700 30px Oswald, sans-serif'; g.textAlign = 'center'; g.fillText('$', 34, 244); gun(106, 92, -1); circ(110, 98, 10, '#c98d66'); } });
  fig(3, { top: '#d0402a', leg: '#1f2126', skin: '#e8bd98', arms: [[[44, 108], [18, 138], [36, 176]], [[102, 108], [122, 150], [104, 196]]], back() { rr(38, 22, 70, 92, 30, '#1a1412'); }, draw() {      // 长头发、墨镜、皮夹克
    poly('#2a2c31', [38, 96], [60, 92], [52, 226], [37, 222]); poly('#2a2c31', [108, 96], [86, 92], [94, 226], [109, 222]); g.beginPath(); g.arc(73, 46, 32, PI, 0); g.fillStyle = '#1a1412'; g.fill(); rr(48, 43, 23, 14, 5, '#14161a'); rr(75, 43, 23, 14, 5, '#14161a'); g.fillStyle = '#14161a'; g.fillRect(68, 46, 10, 4); limb('#8f2a22', 4.5, [65, 69], [82, 67]); bull(148); gun(34, 184, 1); circ(36, 182, 10, '#e8bd98'); } });
  fig(4, { top: '#5f9ec4', leg: '#e2c6a4', skirt: '#4a88b0', skin: '#edc9a6', arms: [[[44, 108], [26, 152], [50, 184]], [[102, 108], [122, 152], [98, 186]]], back() { circ(73, 14, 15, '#d9d9d4'); }, draw() {      // 卖花的阿婆：银发盘髻、眼镜、花篮
    g.beginPath(); g.arc(73, 46, 32, PI, 0); g.fillStyle = '#d9d9d4'; g.fill(); eyes(52); g.strokeStyle = '#5a5146'; g.lineWidth = 2.6; for (const x of [62, 84]) { g.beginPath(); g.arc(x, 52, 9, 0, 7); g.stroke(); } g.beginPath(); g.arc(73, 62, 9, 0.3, PI - 0.3); g.stroke(); for (const [x, y] of [[48, 236], [66, 250], [92, 242], [104, 258], [44, 258]]) circ(x, y, 4, '#f4ead4'); heart(128); rr(44, 186, 58, 32, 8, '#a5773f'); limb('#8a6030', 5, [48, 190], [73, 158], [98, 190]); for (const [x, y, k] of [[52, 180, '#f2c14a'], [66, 173, '#f7f2ea'], [80, 176, '#f2a7c0'], [94, 181, '#f2c14a']]) { circ(x, y, 9, k); circ(x, y, 3, '#7c5a1c'); } } });
  fig(5, { top: '#3f9fbf', leg: '#2f5f86', skin: '#f0c9a4', arms: [[[44, 108], [30, 150], [40, 190]], [[102, 108], [124, 126], [112, 92]]], draw() {      // 吃冰棍的小孩：棒球帽、背带裤
    g.beginPath(); g.arc(73, 44, 32, PI, 0); g.fillStyle = '#f2c14a'; g.fill(); rr(70, 38, 46, 9, 4, '#d99a24'); eyes(55); circ(53, 64, 5, '#eaa98c'); circ(93, 64, 5, '#eaa98c'); g.strokeStyle = '#8a4a34'; g.lineWidth = 3; g.beginPath(); g.arc(73, 62, 10, 0.25, PI - 0.25); g.stroke(); rr(46, 168, 54, 62, 6, '#2f5f86'); limb('#2f5f86', 9, [52, 172], [54, 94]); limb('#2f5f86', 9, [94, 172], [92, 94]); heart(132); limb('#e8d8b0', 5, [112, 100], [112, 74]); rr(101, 40, 22, 38, 10, '#f28aa0'); circ(112, 98, 10, '#f0c9a4'); } });
  fig(6, { top: '#2e7f8f', leg: '#3b4f5c', skin: '#d9a47c', arms: [[[44, 108], [26, 158], [52, 190]], [[102, 108], [122, 158], [96, 190]]], draw() {      // 送快递的：鸭舌帽、抱着箱子
    g.beginPath(); g.arc(73, 42, 32, PI, 0); g.fillStyle = '#226472'; g.fill(); rr(36, 37, 50, 9, 4, '#1a4e5a'); eyes(54); limb('#7a4a30', 3.4, [63, 68], [83, 68]); g.fillStyle = '#e9e2cf'; g.fillRect(70, 94, 6, 50); rr(40, 158, 66, 54, 3, '#c79a62'); g.fillStyle = '#e6d3a8'; g.fillRect(67, 158, 12, 54); circ(44, 192, 10, '#d9a47c'); circ(102, 192, 10, '#d9a47c'); heart(126); } });
  // 木板上的旧弹孔、刮痕
  let s = 5; const q = () => (s = (s * 16807) % 2147483647) / 2147483647; g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 90; i++) { const x = q() * 1022, y = q() * 300; circ(x, y, 1.6 + q() * 1.8, 'rgba(40,26,16,.55)'); circ(x - 0.7, y - 0.9, 0.9, 'rgba(255,240,210,.5)'); }
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
  artMat = new T.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.8, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.03 });
  return artMat;
}
const geos = {};
function boardGeo(k) {
  if (geos[k]) return geos[k]; const i = COL[k], g = new T.PlaneGeometry(BW, BH).translate(0, BH / 2, 0), uv = g.attributes.uv;
  for (let n = 0; n < 4; n++) uv.setXY(n, (i * CW + 1 + uv.getX(n) * (CW - 2)) / 1024, 1 - (1 - uv.getY(n)) * (CH - 1) / 512); return (geos[k] = g);
}

// ---------- 立靶 ----------
// how：hinge 从地上翻起来、rise 从窗台下面升上来、slide 从墙边滑出来、rail 沿轨道横着走
class Board {
  constructor(R, kind, o) {
    Object.assign(this, { R, kind, how: 'hinge', y: 0, up: 3, from: 0, v: 0 }, o); this.bad = kind[0] === 'b'; this.ring = kind === 'tgt'; this.k = 0; this.t = 0; this.out = false; this.z0 = this.z;
    const m = (this.mesh = new T.Mesh(boardGeo(kind), art())); m.castShadow = true; m.rotation.order = 'YXZ'; m.rotation.y = -PI / 2; R.G.scene.add(m); R.G.arms.marks.push(this); this.pose();
  }
  pose() {
    const m = this.mesh, k = this.k, e = this.how === 'hinge' ? (this.out ? k : k < 1 ? k * k * (3 - 2 * k) : 1) : k * k * (3 - 2 * k); let lean = 0, y = this.y, z = this.z;
    if (this.how === 'hinge' || this.out) lean = (1 - e) * 1.52; else if (this.how === 'rise') y = this.y - (1 - e) * 1.35; else if (this.how === 'slide') z = this.z + this.from * (1 - e) * 1.15;
    m.position.set(this.x, y + 0.06, z); m.rotation.x = -lean; this.my = y + 0.06; this.mz = z; this.flat = lean > 0.6; m.visible = k > 0.01;
  }
  update(dt) {
    this.t += dt; if (this.v) { this.z += this.v * dt; const [a, b] = this.lim; if ((this.z > b && this.v > 0) || (this.z < a && this.v < 0)) this.v = -this.v; }
    if (this.out) { this.k -= dt * 5.5; if (this.k <= 0) return false; } else if (this.t < this.up) this.k = min(1, this.k + dt * (this.how === 'hinge' ? 5.5 : 4)); else { if (!this.late) { this.late = true; this.R.missed(this); } this.k -= dt * 4; if (this.k <= 0) return false; }
    this.pose(); return true;
  }
  // 射线：靶面朝西（-x）；先看落点在不在轮廓里
  ray(ox, oy, oz, dx, dy, dz, H) {
    if (this.out || this.flat || this.k < 0.25 || abs(dx) < 1e-4) return; const t = (this.x - ox) / dx; if (t < 0.5 || t >= H.t) return;
    const u = oz + dz * t - this.mz, v = oy + dy * t - this.my; if (abs(u) > 0.33 || v < 0 || v > 1.42) return; let p = 0;
    if (this.ring) { const r = hypot(u, v - 1.08); if (r > 0.315) { if (v > 0.8 || abs(u) > 0.05) return; p = 1; } else p = r < 0.085 ? 10 : r < 0.2 ? 8 : 5; }
    else if (hypot(u, v - 1.17) < 0.16) p = 15; else if (hypot(u, v - 0.78) < 0.115) p = 12; else if (abs(u) < (v > 0.45 && v < 1.0 ? 0.27 : 0.2) && v < 1.02) p = 8; else return;
    H.t = t; H.what = 'mark'; H.kind = 'wood'; H.mark = this; H.pts = p; H.car = H.ch = null; H.glass = 0; H.nx = -1; H.ny = H.nz = 0;
  }
  hit(h) { const G = this.R.G, p = h.pts; if (this.out) return 0; G.fx.sparks(h.x - 0.04, h.y, h.z, 5, 3.4); G.arms.snd.impact(this.ring ? 'metal' : 'stone', h.x, h.y, h.z); this.R.struck(this, p, h); return p >= 10 ? 2 : 1; }
  fall() { this.out = true; this.k = 1; }
  remove() { const M = this.R.G.arms.marks, i = M.indexOf(this); if (i >= 0) M.splice(i, 1); this.R.G.scene.remove(this.mesh); }
}

// ---------- 飞碟 ----------
let discGeo = null, discMat = null;
class Clay {
  constructor(R, s, v, el, az) {
    const [x, z, d] = RG.TRAPS[s]; this.R = R; this.x = x + 0.2; this.y = 1.1; this.z = z + d * 1.1; this.t = 0; this.vx = v * cos(el) * cos(az); this.vz = d * v * cos(el) * sin(az); this.vy = v * sin(el); this.dead = false;
    if (!discGeo) { discGeo = new T.LatheGeometry([[0, 0.032], [0.07, 0.032], [0.12, 0.012], [0.132, -0.014], [0.12, -0.02], [0, -0.012]].map(p => new T.Vector2(...p)), 18); discMat = new T.MeshStandardMaterial({ color: new T.Color(0xff6a1e).convertSRGBToLinear(), roughness: 0.6, emissive: new T.Color(0xff5a14).convertSRGBToLinear(), emissiveIntensity: 0.4, side: T.DoubleSide }); }
    this.mesh = new T.Mesh(discGeo, discMat); this.mesh.castShadow = true; this.mesh.scale.setScalar(1.25); R.G.scene.add(this.mesh); R.G.arms.marks.push(this); this.update(0);
  }
  update(dt) {
    this.t += dt; const k = Math.exp(-0.22 * dt); this.vx *= k; this.vz *= k; this.vy = this.vy * k - 7.4 * dt; this.x += this.vx * dt; this.y += this.vy * dt; this.z += this.vz * dt;
    if (this.y < 0.05 || this.x > RG.END + 6) { if (!this.dead) { this.dead = true; this.R.lost(this); this.pop(0.6); } return false; }
    this.mesh.position.set(this.x, this.y, this.z); this.mesh.rotation.set(0.22 * sin(this.t * 3), this.t * 24, 0.16); return !this.dead;
  }
  ray(ox, oy, oz, dx, dy, dz, H) {
    if (this.dead) return; const x = this.x - ox, y = this.y - oy, z = this.z - oz, b = x * dx + y * dy + z * dz; if (b < 0 || b > H.t) return; const r = 0.27 + b * 0.006; if (x * x + y * y + z * z - b * b > r * r) return;
    H.t = b; H.what = 'mark'; H.kind = 'clay'; H.mark = this; H.pts = 10; H.car = H.ch = null; H.glass = 0;
  }
  hit() { if (this.dead) return 0; this.dead = true; this.pop(1); this.R.broke(this); return 2; }
  // 碎开：橙色的碎片和一团灰
  pop(k) { const f = this.R.G.fx.soft; for (let i = 0; i < 22 * k; i++) f.emit(this.x, this.y, this.z, this.vx * 0.4 + rand(-4, 4), this.vy * 0.3 + rand(-2, 4), this.vz * 0.4 + rand(-4, 4), rand(0.4, 1.0), 0.09, 0.05, 1.0, 0.34, 0.08, 1, 9, 0.5, 0.05); for (let i = 0; i < 6; i++) f.emit(this.x, this.y, this.z, rand(-1, 1), rand(-0.5, 1), rand(-1, 1), rand(0.5, 1), 0.2, 0.9, 0.35, 0.30, 0.27, 0.4, 0.5, 2); this.R.G.arms.snd.impact('glass', this.x, this.y, this.z); }
  remove() { const M = this.R.G.arms.marks, i = M.indexOf(this); if (i >= 0) M.splice(i, 1); this.R.G.scene.remove(this.mesh); }
}

const GOODW = ['好！', '漂亮！', '就是这个手感。', '稳！', '正中！'], BADW = ['那是卖花的阿婆！看清楚再打！', '蓝衣服的是路人！', '哎哟，那是送快递的！', '手别那么快，先看清楚是谁。'], SLOW = ['别急，先看准星。', '深呼吸，慢一点。', '枪口抬高一点。', '瞄准了再扣。'];

export class Range extends Job {
  constructor(M, g, L) {
    super(M, g, L); const G = this.G; this.quiet = true; this.pts = 0; this.hits = 0; this.fired = 0; this.run = 0; this.top = 0; this.oops = 0; this.seen = 0; this.things = []; this.q = []; this.far = 0; this.text = '准备…'; this.g0 = { h: g.h }; this.miss = 0;
    G.hud.banner(L.n, '', '#e2a33a', 2);
    this.fade(() => this.setup(), () => this.count(() => this.begin()));
  }
  setup() {
    const G = this.G, s = RG.spot; if (G.playerCar) G.pc.exit(true); G.player.place(s.x, s.z, s.h); G.player.y = 0.05; G.cam.yaw = s.h; G.cam.pitch = 0.02; G.cam.blend = 1; this.g.h = PI / 2; G.arms.lend(this.L.gun); this.last = G.arms.ammo().m; this.board(0, this.left(), '');
    this.bark({ range0: '先拿手枪热热手。看准星，别看靶子。', range1: '红衣服的打，蓝衣服的别碰。听明白没有？', range2: '飞碟往哪飞，你就往它前头打。' }[this.L.id]);
  }
  left() { return this.L.t ? '' : `还剩 ${max(0, 24 - this.seen)} 个`; }
  begin() {
    if (this.L.t) this.timer = this.L.t; this.text = { range0: '把圆靶打下来', range1: '只打红衣服的', range2: '把飞碟打碎' }[this.L.id]; this.ct = 0; this.nx = 0.3; this.wave = 0;
  }
  // 下一批靶子
  next() {
    const n = this.wave++, P = RG.POSTS, used = this.things.map(q => q.slot), free = P.map((_, i) => i).filter(i => !used.includes(i)), take = () => { const i = pick(free); free.splice(free.indexOf(i), 1); return i; };
    if (this.L.id === 'range0') {
      const k = n < 3 ? 1 : n < 9 ? pick([1, 2, 2]) : pick([2, 2, 3]), up = clamp(3.4 - n * 0.07, 2.0, 3.4);
      if (n % 4 === 3 && !this.things.some(q => q.v)) this.add('tgt', { x: RG.RAIL, z: rand(476, 496), y: 0.1, v: pick([-1, 1]) * rand(2.2, 3.2 + n * 0.08), lim: [474, 498], up: up + 1.4, slot: 'rail' });
      for (let i = 0; i < k && free.length; i++) { const s = take(); this.later(i * 0.28 + 0.001, () => this.add('tgt', { x: P[s][0], z: P[s][1], up, slot: s })); }
      return clamp(2.5 - n * 0.05, 1.45, 2.5);
    }
    if (this.L.id === 'range1') {
      const k = n < 2 ? 1 : n < 7 ? 2 : pick([2, 3, 3]), up = clamp(3.1 - n * 0.06, 1.9, 3.1); let good = n > 0 && Math.random() < 0.62 ? 1 : 0;
      const spots = [...RG.WINS.map(([z, y], i) => ({ x: RG.FACE + 0.34, z, y, how: 'rise', slot: 'w' + i })), ...RG.DOORS.map(([z, f], i) => ({ x: RG.FACE + 0.34, z, y: 0, how: 'slide', from: f, slot: 'd' + i })), ...free.filter(i => i !== 2).map(i => ({ x: P[i][0], z: P[i][1], slot: i }))].filter(s => !used.includes(s.slot));
      if (n % 5 === 4 && !this.things.some(q => q.v)) this.add(pick(BAD), { x: RG.RAIL, z: rand(477, 495), y: 0.1, v: pick([-1, 1]) * rand(2.0, 3.0), lim: [474, 498], up: up + 1.6, slot: 'rail' });
      for (let i = 0; i < k && spots.length; i++) { const s = spots.splice(Math.floor(Math.random() * spots.length), 1)[0], kind = good && i === k - 1 ? pick(GOOD) : pick(BAD); this.later(i * rand(0.2, 0.5) + 0.001, () => this.add(kind, Object.assign({ up: kind[0] === 'c' ? up + 0.3 : up }, s))); }
      return clamp(2.7 - n * 0.05, 1.7, 2.7);
    }
    // 飞碟：前十个单飞，后面七对双飞
    const two = this.seen >= 10, s = Math.random() < 0.5 ? 0 : 1, go = (k, t) => this.later(t, () => { this.G.sfx.burst(700, 0.09, 0.3, 'bandpass'); this.things.push(new Clay(this, k, rand(15.5, 18), rand(0.52, 0.68), rand(0.42, 0.78))); });
    this.seen += two ? 2 : 1; this.G.sfx.tone(two ? 990 : 780, 0.09, 0.12, 'square'); go(s, 0.55); if (two) go(1 - s, 0.55 + rand(0.05, 0.5)); return two ? 4.7 : 3.1;
  }
  add(kind, o) { this.things.push(new Board(this, kind, o)); if (kind[0] !== 'c') this.seen++; this.G.sfx.burst(420, 0.05, 0.16, 'bandpass'); }
  mult() { return 1 + min(10, max(0, this.run - 1)) * 0.1; }
  plus(p, say) { this.run++; this.top = max(this.top, this.run); this.miss = 0; const n = Math.round(p * this.mult()); this.pts += n; this.hits++; this.note = [`${say} +${n}${this.run > 1 ? `　连中 ${this.run}` : ''}`, 1.3, false]; if (this.run === 6 || this.run === 14 || this.run === 24) this.bark(GOODW); }
  struck(b, p, h) {
    if (!this.go || this.done) { b.fall(); return; }
    if (!b.bad && !b.ring) { b.fall(); this.run = 0; this.oops++; this.pts = max(0, this.pts - 20); this.note = ['打到路人 -20', 1.6, true]; this.G.sfx.fail(); this.bark(BADW); return; }
    b.fall(); this.G.sfx.tone(p >= 10 ? 1320 : 990, 0.07, 0.14, 'triangle'); this.plus(p, b.ring ? (p === 10 ? '正中' : p === 8 ? '二圈' : p === 5 ? '外圈' : '打到木桩') : p === 15 ? '打中头' : p === 12 ? '打中靶心' : '打中');
  }
  // 靶子没打就收回去了；坏人露头太久算他先开枪
  missed(b) { if (!this.go || this.done || b.out) return; if (b.ring) { this.run = 0; } else if (b.bad) { this.run = 0; this.pts = max(0, this.pts - 5); this.note = ['他先开枪了 -5', 1.3, true]; this.G.sfx.burst(1600, 0.06, 0.25, 'highpass'); this.G.shake = max(this.G.shake, 0.25); } }
  broke() { this.plus(10, '打碎'); }
  lost() { if (this.done) return; this.run = 0; this.note = ['飞走了', 1, true]; if (++this.miss === 4) this.bark(SLOW); }

  step(dt) {
    const G = this.G, p = G.playerPos; artMat && (artMat.emissiveIntensity = 0.03 + 0.5 * U.uNight.value);
    for (let i = this.things.length - 1; i >= 0; i--) if (!this.things[i].update(dt)) { this.things[i].remove(); this.things.splice(i, 1); }
    if (this.fd && this.fd.mid) return;
    if (!G.arms.lent) return;
    // 数开了几枪：打空的一枪断连击（霰弹枪一枪算一次）
    const a = G.arms.ammo(); if (a && a.m < this.last && this.go) { this.fired += this.last - a.m; if (this.hits === this.h0) { this.dry = (this.dry || 0) + 1; if (this.L.id !== 'range1') this.run = 0; if (this.dry === 7) { this.bark(SLOW); this.dry = 0; } } else this.dry = 0; } this.last = a ? a.m : 0; this.h0 = this.hits;
    if (this.go && !this.done) {
      if (p.x > RG.LINE + 0.4 || p.x < 1258 || p.z < 470 || p.z > 502) { this.far += dt; this.text = `回到射击台后面（${Math.ceil(5 - this.far)}）`; if (this.far > 5) return this.M.fail('你走出了射击位'); } else if (this.far) { this.far = 0; this.text = { range0: '把圆靶打下来', range1: '只打红衣服的', range2: '把飞碟打碎' }[this.L.id]; }
      if (this.timer !== null) { const b = Math.ceil(this.timer); this.timer = max(0, this.timer - dt); if (this.timer < 5 && Math.ceil(this.timer) !== b) G.sfx.blip(); }
      const more = this.L.t ? this.timer > 1.5 : this.seen < 24; if (more && (this.nx -= dt) <= 0) this.nx = this.next();
      if (this.L.t ? this.timer <= 0 : !more && !this.things.length && !this.jobs.length) { this.done = true; this.later(0.9, () => this.close()); G.sfx.star(); this.text = '停火！'; }
    }
    if (this.note && (this.note[1] -= dt) <= 0) this.note = null;
    G.hud.score({ l: this.L.t ? `倍数 ×${this.mult().toFixed(1)}` : `连中 ${this.run}`, n: this.pts, r: this.L.t ? (this.fired ? `命中 ${Math.round(min(1, this.hits / this.fired) * 100)}%` : '') : this.left(), need: this.L.need, c: this.note ? this.note[0] : '', bad: this.note && this.note[2] });
  }
  close() {
    const acc = this.fired ? Math.round(min(1, this.hits / this.fired) * 100) : 0, rows = [[this.L.t ? '打下靶子' : '打碎飞碟', this.L.t ? `${this.hits} 个` : `${this.hits} / 24`], ['命中率', `${acc}%`], ['最长连中', `${this.top}`]]; if (this.L.id === 'range1') rows.push(['打到路人', `${this.oops} 次`]); rows.unshift(['得分', `${this.pts}`]);
    const m = this.score(this.pts, 120 + this.pts * 0.9, rows), g = this.g, G = this.G; g.h = this.g0.h;
    G.hud.sub(m === 3 ? '这手法，我教不了你什么了。' : m ? pick(['不错，再练练就是金牌。', '手上有准头。']) : pick(['手别抖，再来一次。', '枪是借你的，不急，慢慢打。']), g.who);
  }
  end() { const G = this.G; for (const q of this.things) q.remove(); this.things.length = 0; G.arms.giveBack(); this.g.h = this.g0.h; }
}
export const rangeAll = G => RANGES.every(L => medalOf(G, L.id) === 3);
