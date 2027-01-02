// 水上赛会：三场水上竞速。浮标门要一道一道过；跳台、栈桥底下都在赛道上。
// 对手自己认路：看前面的弯有多急收油，抢内线、让船，落后了会拼命追，领先多了会松一口气。
import { Job } from './job.js';
import { Beam } from './missions.js';
import { CAMP } from './beachsite.js';
import { KICK, KICKS, FLOAT_Y } from './deck.js';
import { seaY, SEA_Y } from './sea.js';
import { fullLook } from './people.js';
import { GeoBuilder } from './geo.js';
import { vcMat, U } from './materials.js';
import { clamp, damp, lerp, pick, rand } from './util.js';
const T = window.THREE, { sin, cos, atan2, hypot, abs, min, max, round, floor, PI } = Math;
const wrap = a => a - 2 * PI * round(a / (2 * PI)), nth = n => `第 ${n} 名`;
export const clockOf = t => `${floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

// pts：[x, z, 门的半宽, 种类]。半宽 0 是只用来定路线的点；'p' 栈桥的桩子就是门；第一个点是起点线、也是终点线
export const RACES = [
  { id: 'sea0', n: '海湾一圈', d: '水上摩托，两圈，从栈桥底下穿过去', boat: 'jetski', laps: 2, gap: 4.5, me: 3, sk: [0.79, 0.925], need: [3, 2, 1], pay: 600,
    pts: [[-157, 488, 15], [-157, 552, 13, 'p'], [-158, 640, 13], [-196, 716, 13], [-265, 765, 14], [-350, 785, 14], [-415, 730, 14], [-425, 640, 14], [-400, 540, 14], [-392, 450, 14], [-360, 360, 14], [-285, 322, 14], [-205, 338, 13], [-163, 380, 0], [-157, 424, 0]] },
  { id: 'sea1', n: '三连跳', d: '水上摩托，两圈，三座跳台一路飞', boat: 'jetski', laps: 2, gap: 4.5, me: 4, sk: [0.84, 0.95], need: [3, 2, 1], pay: 900,
    pts: [[-157, 372, 15], [-157, 424, 0], [-157, 505, 13], [-157, 552, 13, 'p'], [-158, 630, 13], [-168, 730, 0], [-178, 815, 13], [-170, 900, 13], [-205, 968, 13], [-272, 950, 13], [-318, 872, 13], [-326, 780, 13], [-319, 695, 12], [-310, 640, 0], [-297, 588, 0], [-280, 505, 13], [-268, 420, 13], [-245, 345, 13], [-200, 316, 13]] },
  { id: 'sea2', n: '远海大圈', d: '四十尺竞速快艇，一大圈，外海的浪不留情', boat: 'gofast', laps: 1, gap: 7.5, me: 2, sk: [0.86, 0.955], need: [3, 2, 1], pay: 1400, surge: 0.35,
    pts: [[-404, 400, 22], [-385, 280, 20], [-325, 160, 20], [-272, 30, 20], [-258, -110, 20], [-300, -255, 20], [-415, -335, 20], [-555, -305, 20], [-640, -180, 20], [-650, -10, 20], [-595, 160, 20], [-600, 340, 20], [-668, 510, 20], [-660, 700, 20], [-600, 880, 20], [-470, 985, 20], [-320, 965, 20], [-248, 865, 20], [-292, 768, 16], [-322, 690, 14], [-376, 625, 0], [-404, 560, 0]] },
];
for (const R of RACES) { R.low = true; R.fmt = nth; }

// 对手：名字、衣服、船的颜色
const L0 = (o, s) => fullLook(Object.assign({ outfit: o }, s)), CREW = [
  ['阿浪', L0('m_tee', { head: 'm4', skin: 0xc68f62, hair: 0x15100e, shirt: 0x16171a, accent: 0xf2c014, pants: 0x1d2327, shoes: 0xeeeeea }), [0xf2c014, 0x16171a]],
  ['红姐', L0('f_tee', { female: true, head: 'f3', skin: 0xe0ac86, hair: 0x3a1410, shirt: 0xc9281e, pants: 0x1a1c20, shoes: 0xeeeeea }), [0xd8341c, 0xf3f2ee]],
  ['大鹏', L0('m_tee', { head: 'm1', skin: 0x9a6a46, hair: 0x15100e, shirt: 0xf3f2ee, pants: 0x28323c, shoes: 0x23262a, build: 1.12 }), [0x1230a0, 0xf3f2ee]],
  ['飞仔', L0('m_hoodie', { head: 'm6', skin: 0xe6c0a0, hair: 0x6b4a1c, shirt: 0x1fa58a, pants: 0x26272b, shoes: 0xeeeeea }), [0x1fa58a, 0xf3f2ee]],
  ['豆花', L0('f_tee', { female: true, head: 'f5', skin: 0xe6c0a0, hair: 0x15100e, shirt: 0xd21f6a, pants: 0x2b2f36, shoes: 0xeeeeea }), [0xf3f2ee, 0xd21f6a]],
];
const MINE = [0xff6a1a, 0xf6f4ee];

// ---------- 赛道：穿过所有点的一条光滑的线，每隔 3 米左右一个点 ----------
class Way {
  constructor(pts) {
    const N = pts.length, X = [], Z = []; this.at = [];
    for (let i = 0; i < N; i++) {
      const a = pts[(i + N - 1) % N], b = pts[i], c = pts[(i + 1) % N], d = pts[(i + 2) % N], l = hypot(c[0] - b[0], c[1] - b[1]), n = max(4, round(l / 3)), t0 = Math.sqrt(hypot(b[0] - a[0], b[1] - a[1])), t1 = Math.sqrt(l), t2 = Math.sqrt(hypot(d[0] - c[0], d[1] - c[1])); this.at.push(X.length);
      // 向心 Catmull–Rom：点的间距不匀也不会打圈
      const m = (j, k) => [(c[j] - b[j]) + t1 * ((b[j] - a[j]) / t0 - (c[j] - a[j]) / (t0 + t1)), (c[j] - b[j]) + t1 * ((d[j] - c[j]) / t2 - (d[j] - b[j]) / (t1 + t2))], mx = m(0), mz = m(1);
      for (let k = 0; k < n; k++) { const t = k / n, t2_ = t * t, t3 = t2_ * t, h1 = 2 * t3 - 3 * t2_ + 1, h2 = t3 - 2 * t2_ + t, h3 = -2 * t3 + 3 * t2_, h4 = t3 - t2_; X.push(h1 * b[0] + h2 * mx[0] + h3 * c[0] + h4 * mx[1]); Z.push(h1 * b[1] + h2 * mz[0] + h3 * c[1] + h4 * mz[1]); }
    }
    const n = (this.n = X.length); this.X = X; this.Z = Z; this.S = [0]; for (let i = 1; i < n; i++) this.S.push(this.S[i - 1] + hypot(X[i] - X[i - 1], Z[i] - Z[i - 1])); this.len = this.S[n - 1] + hypot(X[0] - X[n - 1], Z[0] - Z[n - 1]);
    // 弯有多急（1 / 半径），前后几个点平均一下
    const H = (this.H = X.map((_, i) => atan2(X[(i + 1) % n] - X[(i + n - 1) % n], Z[(i + 1) % n] - Z[(i + n - 1) % n]))), C = H.map((_, i) => wrap(H[(i + 2) % n] - H[(i + n - 2) % n]) / 12); this.C = C.map((_, i) => { let s = 0; for (let k = -4; k <= 4; k++) s += C[(i + k + n) % n]; return s / 9; });
  }
  s(s) { return ((s % this.len) + this.len) % this.len; }
  i(s) { s = this.s(s); let a = 0, b = this.n - 1; while (a < b) { const m = (a + b + 1) >> 1; if (this.S[m] <= s) a = m; else b = m - 1; } return a; }
  // 路线上 s 米处：位置、朝向
  p(s, o) { s = this.s(s); const i = this.i(s), j = (i + 1) % this.n, L = (j ? this.S[j] : this.len) - this.S[i], f = (s - this.S[i]) / L; o.x = lerp(this.X[i], this.X[j], f); o.z = lerp(this.Z[i], this.Z[j], f); o.h = this.H[i] + wrap(this.H[j] - this.H[i]) * f; return o; }
  // (x, z) 在路线上的哪儿：只在上一次的位置前后 90 米里找，免得跳到旁边那段上去
  near(x, z, s0) { const c = this.i(s0); let b = c, bd = 1e12; for (let k = -30; k <= 30; k++) { const i = (c + k + this.n) % this.n, d = (this.X[i] - x) ** 2 + (this.Z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } const h = this.H[b], dx = x - this.X[b], dz = z - this.Z[b]; return { s: this.S[b] + dx * sin(h) + dz * cos(h), lat: -dx * cos(h) + dz * sin(h), d: Math.sqrt(bd) }; }
}

// ---------- 浮标：左边橙色、右边青色；撞一下会荡开，再慢慢漂回来 ----------
const buoyGeo = (() => { const M = {}; return right => {
  if (M[right]) return M[right]; const g = new GeoBuilder(), cy = (r0, r1, y0, y1, c, e) => g.geo(new T.CylinderGeometry(r1, r0, 1, 18, 1, true), 0, (y0 + y1) / 2, 0, 1, y1 - y0, 1, c, e), A = right ? 0x12a6b4 : 0xf25a1c, B = 0xf7f4ea;
  cy(0.62, 0.86, -0.5, -0.1, 0x22313a); cy(0.86, 0.84, -0.1, 0.5, A); cy(0.84, 0.79, 0.5, 1.0, B); cy(0.79, 0.72, 1.0, 1.55, A); cy(0.72, 0.64, 1.55, 2.0, B); cy(0.64, 0.5, 2.0, 2.42, A); cy(0.5, 0.2, 2.42, 2.62, A); cy(0.2, 0.01, 2.62, 2.66, A); for (const y of [0.5, 1.0, 1.55, 2.0]) g.geo(new T.TorusGeometry(1, 0.03, 5, 20).rotateX(PI / 2), 0, y, 0, 0.86 - y * 0.1, 1, 0.86 - y * 0.1, 0x22313a);
  g.geo(new T.CylinderGeometry(0.05, 0.05, 0.3, 8), 0, 2.78, 0, 1, 1, 1, 0x22313a); g.geo(new T.SphereGeometry(0.11, 12, 8), 0, 2.98, 0, 1, 1, 1, right ? 0x9ff4ff : 0xffc08a, 2.6);
  return (M[right] = g.build()); }; })();
class Buoys {
  constructor(G, list) {
    this.G = G; this.list = list; this.o = new T.Object3D(); this.m = [0, 1].map(k => { const L = list.filter(b => b.right === !!k), m = new T.InstancedMesh(buoyGeo(!!k), vcMat('static'), max(1, L.length)); L.forEach((b, i) => { b.i = i; b.m = m; }); m.count = L.length; m.castShadow = true; m.frustumCulled = false; G.scene.add(m); return m; });
    for (const b of list) Object.assign(b, { dx: 0, dz: 0, vx: 0, vz: 0, tx: 0, tz: 0, ph: rand(0, 6) }); this.update(0);
  }
  update(dt) {
    const G = this.G, cp = G.camera.position, t = G.clock;
    for (const b of this.list) {
      if (b.vx || b.vz || b.dx || b.dz) { b.vx += (-b.dx * 1.6 - b.vx * 1.1) * dt; b.vz += (-b.dz * 1.6 - b.vz * 1.1) * dt; b.dx += b.vx * dt; b.dz += b.vz * dt; b.tx = damp(b.tx, clamp(b.vz * 0.12, -0.7, 0.7), 5, dt); b.tz = damp(b.tz, clamp(-b.vx * 0.12, -0.7, 0.7), 5, dt); if (abs(b.dx) + abs(b.dz) + abs(b.vx) + abs(b.vz) < 0.02) b.dx = b.dz = b.vx = b.vz = 0; }
      const x = b.x + b.dx, z = b.z + b.dz; if (dt && (x - cp.x) ** 2 + (z - cp.z) ** 2 > 420 * 420) continue;
      this.o.position.set(x, seaY(x, z) + 0.04 * sin(t * 1.9 + b.ph), z); this.o.rotation.set(0.07 * sin(t * 1.3 + b.ph) + b.tx, b.ph, 0.07 * sin(t * 1.1 + b.ph * 2) + b.tz); this.o.updateMatrix(); b.m.setMatrixAt(b.i, this.o.matrix);
    }
    for (const m of this.m) m.instanceMatrix.needsUpdate = true;
  }
  // 船碰到浮标：返回碰上了没有
  hit(c) {
    let n = false; const s = sin(c.h), q = cos(c.h), hl = c.t.len / 2, hw = c.t.wid / 2;
    for (const b of this.list) { const dx = b.x + b.dx - c.x, dz = b.z + b.dz - c.z; if (abs(dx) > 9 || abs(dz) > 9) continue; const f = clamp(dx * s + dz * q, -hl, hl), ex = dx - s * f, ez = dz - q * f, d = hypot(ex, ez) || 1e-3, R = 0.8 + hw; if (d >= R || c.y > SEA_Y + 2.4) continue; const nx = ex / d, nz = ez / d, v = max(2, c.vx * nx + c.vz * nz); b.dx += nx * (R - d); b.dz += nz * (R - d); b.vx = nx * v * 0.9 + c.vx * 0.3; b.vz = nz * v * 0.9 + c.vz * 0.3; c.vx *= 0.975; c.vz *= 0.975; n = true; }
    return n;
  }
  remove() { for (const m of this.m) { this.G.scene.remove(m); m.dispose(); } }
}

// ---------- 起终点的充气拱门 ----------
function banner(t) { const c = document.createElement('canvas'); c.width = 1536; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, 1536, 128); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) { g.fillStyle = '#1c2428'; g.fillRect(i * 32, j * 32, 32, 32); g.fillRect(1536 - 192 + i * 32, j * 32, 32, 32); } g.fillStyle = '#d2451c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 92px "ZCOOL QingKe HuangYou","Noto Sans SC",sans-serif'; g.fillText(t, 768, 68); const x = new T.CanvasTexture(c); x.encoding = T.sRGBEncoding; x.anisotropy = 4; return x; }
class Arch {
  constructor(G, x, z, h, w) {
    this.G = G; this.x = x; this.z = z; const g = new GeoBuilder(), H = 7.6, R = 0.72, cy = new T.CylinderGeometry(1, 1, 1, 18), el = new T.TorusGeometry(1.5, R, 14, 10, PI / 2), A = 0xf25a1c, B = 0xf7f4ea;
    for (const e of [-1, 1]) { const X = e * w; g.geo(cy, X, 0.05, 0, 1.5, 0.5, 1.5, 0x2c3a42); for (let i = 0; i < 6; i++) g.geo(cy, X, 0.3 + (i + 0.5) * (H - 1.8) / 6, 0, R, (H - 1.8) / 6, R, i % 2 ? B : A); g.geo(el, X - e * 1.5, H - 1.5, 0, 1, 1, 1, A, 0, e > 0 ? 0 : PI); }
    const n = 7, L = (w - 1.5) * 2 / n; for (let i = 0; i < n; i++) g.geo(cy, -w + 1.5 + L * (i + 0.5), H, 0, R, L, R, i % 2 ? B : A, 0, 0, 0, PI / 2);
    this.o = new T.Group(); const m = new T.Mesh(g.build(), vcMat('static')); m.castShadow = true; this.o.add(m); const bw = w * 2 - 5, bh = bw / 12; this.tex = banner('晚霞杯　水上赛　起点 · 终点');
    this.mat = new T.MeshStandardMaterial({ map: this.tex, roughness: 0.8, emissive: 0xffffff, emissiveMap: this.tex, emissiveIntensity: 0 }); this.geo = new T.PlaneGeometry(bw, bh); for (const e of [0, 1]) { const q = new T.Mesh(this.geo, this.mat); q.position.set(0, H - R - bh / 2 + 0.05, e ? -0.06 : 0.06); q.rotation.y = e ? PI : 0; this.o.add(q); }
    this.o.position.set(x, SEA_Y, z); this.o.rotation.y = h; G.scene.add(this.o); this.legs = [-1, 1].map(e => ({ x: x + e * w * cos(h), z: z - e * w * sin(h) }));
  }
  update(night) { const t = this.G.clock; this.o.position.y = (SEA_Y + seaY(this.x, this.z)) / 2; this.o.rotation.z = 0.008 * sin(t * 0.9); this.mat.emissiveIntensity = 0.55 * night; }
  remove() { this.G.scene.remove(this.o); this.tex.dispose(); this.mat.dispose(); this.geo.dispose(); this.o.children[0].geometry.dispose(); }
}

// ---------- 下一道门：水面上一道光帘，箭头告诉你过门以后往哪边拐 ----------
function arrows(up) { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, 128); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(255,255,255,.5)'); g.fillStyle = q; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#fff'; g.lineWidth = 15; g.lineJoin = g.lineCap = 'round'; for (let i = 0; i < 4; i++) { const x = 64 + i * 128; g.beginPath(); if (up) { g.moveTo(x - 30, 76); g.lineTo(x, 46); g.lineTo(x + 30, 76); } else { g.moveTo(x - 15, 34); g.lineTo(x + 15, 64); g.lineTo(x - 15, 94); } g.stroke(); } const t = new T.CanvasTexture(c); t.wrapS = T.RepeatWrapping; return t; }
class Curtain {
  constructor(G) { this.G = G; this.tx = [arrows(true), arrows(false)]; this.mt = this.tx.map(map => new T.MeshBasicMaterial({ map, color: 0xffd24a, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, opacity: 0.8, toneMapped: false, fog: false })); this.geo = new T.PlaneGeometry(1, 1).translate(0, 0.5, 0); this.m = new T.Mesh(this.geo, this.mt[0]); this.m.visible = false; this.m.renderOrder = 5; G.scene.add(this.m); this.bm = [0, 1].map(() => new Beam(G.scene, 0xffd24a, 0.32, 26)); }
  show(g, turn, dt, last) {
    const m = this.m; m.visible = !!g; if (!g) { for (const b of this.bm) b.show(0, 0, 0, false); return; } const k = abs(turn) > 0.24 ? 1 : 0, y = seaY(g.x, g.z); m.material = this.mt[k]; m.position.set(g.x, y + 0.1, g.z); m.rotation.y = g.h + PI; m.scale.set(g.w * 2 - 1.4, 4.2, 1); const r = round(g.w / 5), d = turn > 0 ? -1 : 1; this.tx[k].repeat.set(k ? r * d : r, 1);
    this.tx[1].offset.x = (this.tx[1].offset.x - dt * 0.55) % 1; this.mt[k].color.setHex(last ? 0x7dffa8 : 0xffd24a); this.mt[k].opacity = 0.62 + 0.2 * sin(this.G.clock * 5); g.ends.forEach((e, i) => { this.bm[i].color(last ? 0x7dffa8 : 0xffd24a); this.bm[i].show(e.x, SEA_Y, e.z, true, false); });
  }
  remove() { const S = this.G.scene; S.remove(this.m); this.geo.dispose(); for (const t of this.tx) t.dispose(); for (const m of this.mt) m.dispose(); for (const b of this.bm) { S.remove(b.mesh); S.remove(b.arrow); b.mesh.geometry.dispose(); } }
}

const UP = ['第一了！稳住！', '领先！别回头看！', '漂亮，把他们甩开！'], DN = ['后面追上来了！', '被超了，贴住他的尾浪！', '别急，弯里抢回来！'], MISS = ['漏门了，掉头补上！', '那道门没过，回去！'];

export class Regatta extends Job {
  constructor(M, g, L) {
    super(M, g, L); this.text = '准备…'; this.rows = []; this.k = 1; this.lap = 1; this.up = undefined; this.air = 0; this.jumps = 0; this.place = 1; this.lost = 0; this.stuck = 0; this.q = { x: 0, z: 0, h: 0 }; this.note = null; this.gapT = 0; this.gap = '';
    this.G.hud.banner(L.n, '', '#35c8e0', 2); this.fade(() => this.setup(), () => this.count(() => this.begin(), '冲！'));
  }
  setup() {
    const G = this.G, L = this.L, F = G.fleet, P = (this.way = new Way(L.pts)); if (G.playerCar) G.pc.exit(true); F.clear = true; G.surge = L.surge || 0;
    // 路上的船先请走（泊着、抛锚的不动）
    for (const b of F.list.slice()) if (b.kind !== 'owned' && b.kind !== 'moored' && b.kind !== 'show' && b !== G.playerCar) { if (b.x < -130) F.remove(b); }
    for (const b of F.list) if (b.kind === 'owned' && !b.moored && b.x < -130) F.dock(b.own);
    this.gates = L.pts.map(([x, z, w, k], i) => { const s = P.S[P.at[i]], h = P.H[P.at[i]], rx = -cos(h), rz = sin(h); return { x, z, w, k, s, h, ends: [-1, 1].map(e => ({ x: x + rx * w * e, z: z + rz * w * e, right: e > 0 })) }; }).filter(g => g.w);
    this.kicks = L.pts.map(([x, z], i) => (KICKS.some(k => hypot(k.x - x, k.z - z) < 4) ? P.S[P.at[i]] : -1)).filter(s => s >= 0);
    this.buoys = new Buoys(G, this.gates.filter((g, i) => i && g.k !== 'p').flatMap(g => g.ends)); const g0 = this.gates[0]; this.arch = new Arch(G, g0.x, g0.z, g0.h, g0.w + 0.6); this.curtain = new Curtain(G);
    // 起跑：一字排开，船头离线几米
    const n = L.boat === 'gofast' ? 5 : 6, back = L.boat === 'gofast' ? 15 : 8, order = CREW.slice(0, n - 1); this.riv = []; let j = 0;
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * L.gap, me = i === L.me, x = g0.x - cos(g0.h) * o - sin(g0.h) * back, z = g0.z + sin(g0.h) * o - cos(g0.h) * back, c = me ? null : order[j++], b = this.boat(L.boat, x, z, g0.h, { paint: me ? MINE : c[2] }); b.keep = false; b.wake();
      if (me) { this.b = b; this.D = -back; b.lent = true; } else { this.pilot(b, c[1]); this.riv.push({ b, name: c[0], D: -back, off: o * 0.8, want: o * 0.8, sk: lerp(L.sk[0], L.sk[1], (j - 1) / (n - 2)), go: rand(0.05, 0.4), t: rand(0, 2), slow: 0, fin: 0 }); }
    }
    { const s = this.riv.map(r => r.sk).sort(() => Math.random() - 0.5); this.riv.forEach((r, i) => (r.sk = s[i])); }
    const b = this.b; G.pc.enterCar(b); b.engineWarm = true; G.cam.yaw = g0.h; G.cam.pitch = 0.2; G.cam.blend = 1; G.cam.by = undefined; G.raceHold = true;
    this.bark({ sea0: '浮标从中间过，左边橙、右边青。两圈，前三名都有奖。', sea1: '看见跳台别躲，油门拧到底冲上去！', sea2: '外海浪大，船会飞起来，落水前把船头摆正。' }[L.id]);
  }
  begin() { this.up = 0; this.text = '从浮标中间过'; this.G.raceHold = false; }
  get done() { return this.fin > 0; }
  targets() {
    if (!this.gates || this.done) return []; const n = this.gates.length, g = this.gates[this.k % n], q = this.gates[(this.k + 1) % n], L = [{ x: g.x, z: g.z, r: 1, low: 0.01, flat: true, color: 0xffd24a, label: this.left === 1 ? '终点' : '下一道门' }];
    if (this.left > 1) L.push({ x: q.x, z: q.z, r: 1, small: true, color: 0xffffff }); for (const r of this.riv) if (!r.fin) L.push({ x: r.b.x, z: r.b.z, r: 1, small: true, foe: true }); return L;
  }
  get left() { return this.gates.length * this.L.laps - this.k + 1; }
  say2(t, s = 1.6, bad = false) { this.note = [t, s, bad]; }

  // ---------- 对手怎么开 ----------
  race(r, dt) {
    const b = r.b, P = this.way, t = b.t, len = P.len; b.hp = max(b.hp, t.hp * 0.4); if (this.up === undefined || (r.go -= dt) > 0) { b.ctl.thr = 0; b.ctl.hb = true; return; } b.ctl.hb = false;
    const q = P.near(b.x, b.z, P.s(r.D)); let d = q.s - P.s(r.D); d -= len * round(d / len); r.D += d; r.lat = q.lat; if (!r.fin && r.D >= len * this.L.laps) { r.fin = this.up; this.home1(r); }
    // 跟你差多少：落后就拼一点，领先多了就松一点
    const e = clamp((this.D - r.D) / 220, -1, 1); r.t -= dt; if (r.t <= 0) { r.t = rand(1.2, 3); r.mood = rand(-0.02, 0.02); } b.tune = r.sk + (r.mood || 0) + (e > 0 ? 0.115 * e : 0.11 * e);
    const v = b.speed, big = t.len > 8, look = big ? 16 + v * 0.95 : 7 + v * 0.62, s = P.s(r.D), mw = (this.gates.find(g => g.s > s - 4) || this.gates[0]).w - 3.2;
    // 前面有船：往空的一边让
    const sh = sin(b.h), ch = cos(b.h); for (const o of [this.b, ...this.riv.map(x => x.b)]) { if (o === b) continue; const dx = o.x - b.x, dz = o.z - b.z, f = dx * sh + dz * ch, l = -dx * ch + dz * sh; if (f < -t.len * 0.4 || f > t.len + v * 0.7 || abs(l) > t.wid + 1.7) continue; r.want += (l > 0 ? -1 : 1) * 7 * dt * (f < t.len * 1.2 ? 1.6 : 1); }
    r.want = clamp(r.want - r.want * 0.12 * dt, -mw, mw); let w = r.want;
    // 跳台：对得上就冲上去，对不上就绕开
    for (const k of this.kicks) { let f = k - s; f -= len * round(f / len); if (f > -9 && f < 46) w = abs(w) < 4.4 ? clamp(w, -1.7, 1.7) : Math.sign(w) * max(abs(w), KICK.W / 2 + t.wid / 2 + 2.6); }
    r.off += clamp(w - r.off, -4.5 * dt, 4.5 * dt); const p = P.p(s + look, this.q), tx = p.x - cos(p.h) * r.off, tz = p.z + sin(p.h) * r.off, a = wrap(atan2(tx - b.x, tz - b.z) - b.h); b.ctl.steer = clamp(-(a - b.yr * (big ? 0.75 : 0.28)) * 2.6, -1, 1);
    // 弯有多急就收多少油
    let vm = 99; const om = t.turn * 0.62; for (let f = 4; f < 16 + v * 1.5; f += 6) { const c = abs(P.C[P.i(s + f)]); if (c > 0.004) vm = min(vm, om * 0.86 / c + max(0, f - 8) * 0.22); } if (abs(a) > 0.7) vm = min(vm, 13); b.ctl.thr = v < vm ? 1 : v > vm + 4 ? -0.35 : 0.15;
    // 卡住了：过一会儿放回赛道上
    r.slow = v < 2.2 ? r.slow + dt : 0; if (r.slow > 2.6) { r.slow = 0; const n = P.p(s + 4, this.q); b.reset(n.x - cos(n.h) * r.off, n.z + sin(n.h) * r.off, n.h); b.wake(); b.vx = sin(n.h) * 8; b.vz = cos(n.h) * 8; }
  }
  // 对手到终点以后：慢慢开走
  home1(r) { if (!this.done && this.riv.filter(x => x.fin).length === 1) this.bark(`${r.name}冲线了！`); }

  // 自己开到哪儿了、有没有漏门
  mine(dt) {
    const G = this.G, b = this.b, P = this.way, N = this.gates.length, L = this.L, g = this.gates[this.k % N], q = P.near(b.x, b.z, P.s(this.D)); let d = q.s - P.s(this.D); d -= P.len * round(d / P.len); this.D += d; this.off = q.d;
    const fx = b.x - g.x, fz = b.z - g.z, f = fx * sin(g.h) + fz * cos(g.h), l = -fx * cos(g.h) + fz * sin(g.h), f0 = this.f0; this.f0 = f;
    if (f0 !== undefined && f0 <= 0 && f > 0 && f - f0 < 6) {
      if (abs(l) < g.w + 1.2) {
        const nx = this.gates[(this.k + 1) % N]; this.k++; this.f0 = undefined; this.miss = 0; G.sfx.tone(this.left ? 1180 : 1560, 0.07, 0.13, 'triangle'); const c = (this.k - 1) * 1; if (c % N === 0) { if (this.left > 0) { this.lap++; this.say2(this.lap === L.laps ? '最后一圈' : `第 ${this.lap} 圈`, 2); this.bark(this.lap === L.laps ? '最后一圈了，油门拧到底！' : '好，再来一圈！'); } }
        if (this.left <= 0) return this.finish();
      } else if (abs(l) < 120) { this.miss = 1; this.say2('漏了一道门，掉头补上', 3, true); G.sfx.tone(220, 0.22, 0.14, 'sawtooth'); if (G.clock - (this.said || 0) > 9) { this.said = G.clock; this.bark(MISS); } }
    }
    // 名次只算到还没过的那道门为止
    const lim = this.gates[this.k % N].s + P.len * floor(this.k / N); this.R = min(this.D, lim + 1);
  }
  rank() { let n = 1; for (const r of this.riv) if (r.fin || r.D > this.R) n++; return n; }

  finish() {
    const G = this.G; this.fin = this.up; this.place = 1 + this.riv.filter(r => r.fin).length; this.time = this.up; this.text = '冲线！'; G.hud.banner(nth(this.place), clockOf(this.time), this.place <= 3 ? '#ffcf4a' : '#9fb3bd', 2.4); if (this.place <= 3) G.sfx.win(); else G.sfx.star(); if (G.sfx.cheer) G.sfx.cheer(this.place === 1 ? 1 : 0.6);
    this.later(2.6, () => this.fade(() => this.back(), () => this.close()));
  }
  tow(why) { const P = this.way, p = P.p(min(this.D, this.R) - 6, this.q), b = this.b; b.reset(p.x, p.z, p.h); b.wake(); this.D = min(this.D, this.R) - 6; this.f0 = undefined; this.lost = this.stuck = 0; this.say2(`${why}，救生艇把你拖回赛道`, 2.4, true); this.G.cam.yaw = p.h; this.G.cam.blend = 1; }

  step(dt) {
    const G = this.G, b = this.b; if (!b) return; this.buoys.update(dt); this.arch.update(U.uNight.value);
    for (const r of this.riv) this.race(r, dt); for (const c of [b, ...this.riv.map(r => r.b)]) { if (this.buoys.hit(c) && c === b && !(this.bump > 0)) { this.bump = 0.7; G.sfx.thud(); } for (const l of this.arch.legs) { const dx = c.x - l.x, dz = c.z - l.z, d = hypot(dx, dz), R = 1.5 + c.t.wid / 2; if (d < R && d > 0.01) { c.x += dx / d * (R - d); c.z += dz / d * (R - d); c.bounce(dx / d, dz / d, 0, sin(c.h), cos(c.h), 0, 1e9, null, G, l.x, l.z); } } } this.bump = max(0, (this.bump || 0) - dt);
    const N = this.gates.length, g = this.gates[this.k % N], nx = this.gates[(this.k + 1) % N]; this.curtain.show(this.done ? null : g, this.left === 1 ? 0 : wrap(atan2(nx.x - g.x, nx.z - g.z) - g.h) * 0.6 + wrap(nx.h - g.h) * 0.4, dt, this.left === 1);
    b.hp = max(b.hp, b.t.hp * 0.3);
    if (this.up === undefined) return this.show(dt); this.up += dt; if (this.done) return this.show(dt);
    if (G.wanted >= 1) return this.M.fail('水警来了，比赛散了');
    if (G.playerCar !== b) { this.gone = (this.gone || 0) + dt; this.text = `回到艇上（${Math.ceil(10 - this.gone)}）`; if (this.gone > 10) return this.M.fail('你弃赛了'); return this.show(dt); } if (this.gone) { this.gone = 0; this.text = '从浮标中间过'; }
    this.mine(dt); if (this.done || this.M.active !== this) return this.show(dt);
    // 飞起来多久
    if (!b.grounded) this.fly = (this.fly || 0) + dt; else if (this.fly) { if (this.fly > 0.75) { this.jumps++; this.air = max(this.air, this.fly); this.say2(`飞了 ${this.fly.toFixed(1)} 秒`, 1.4); } this.fly = 0; }
    this.lost = this.off > 95 ? this.lost + dt : 0; this.stuck = b.speed < 1.3 && abs(b.ctl.thr) > 0.3 ? this.stuck + dt : 0; if (this.lost > 7) this.tow('开出去太远'); else if (this.stuck > 3.2) this.tow('卡住了');
    const n = this.rank(); if (n !== this.place && this.up > 4) { if (G.clock - (this.sayP || 0) > 7) { this.sayP = G.clock; if (n === 1) this.bark(UP); else if (n > this.place) this.bark(DN); } G.sfx.tone(n < this.place ? 990 : 330, 0.09, 0.1, 'triangle'); } this.place = n;
    // 别人都到了还差得远：不等了
    if (this.riv.every(r => r.fin) && this.up > max(...this.riv.map(r => r.fin)) + 25) return this.M.fail('别人都上岸了，你还在海里');
    this.show(dt);
  }
  show(dt) {
    const L = this.L, n = this.note; if (n && (n[1] -= dt) <= 0) this.note = null; const N = this.riv.length + 1;
    if ((this.gapT -= dt) <= 0 && this.up > 3 && !this.done) { this.gapT = 0.5; const A = this.riv.filter(r => !r.fin), a = A.filter(r => r.D > this.R).sort((p, q) => p.D - q.D)[0], c = A.filter(r => r.D <= this.R).sort((p, q) => q.D - p.D)[0], v = max(9, this.b.speed); this.gap = a ? `前面 ${a.name}　差 ${((a.D - this.R) / v).toFixed(1)} 秒` : this.place === 1 && c ? `领先${c.name} ${((this.R - c.D) / v).toFixed(1)} 秒` : ''; }
    const G = this.gates.length, i = (this.k - 1) % G + 1; this.G.hud.score({ l: L.laps > 1 ? `第 ${min(this.lap, L.laps)}/${L.laps} 圈` : '水上赛', n: `${this.up === undefined ? '–' : this.place}/${N}`, r: this.done ? clockOf(this.time) : `门 ${min(i, G)}/${G}`, c: n ? n[0] : this.up === undefined ? '' : this.gap, bad: n && n[2] });
  }
  back() { const G = this.G, p = CAMP.me; if (G.playerCar) G.pc.exit(true); G.player.place(p.x, p.z, p.h); G.player.state = 'player'; G.player.swim = false; G.cam.yaw = p.h; G.cam.pitch = 0.1; G.cam.blend = 1; for (const b of this.boats.slice()) { if (b.driver) { G.peds.remove(b.driver); b.driver = null; } G.fleet.remove(b); } this.boats.length = 0; this.end(); this.b = null; }
  close() {
    const S = this.G.save, L = this.L, k = L.id + 't', t0 = S.best[k]; if (!t0 || this.time < t0) S.best[k] = round(this.time * 10) / 10; const rows = [['用时', clockOf(this.time)], ...(t0 ? [['最快', clockOf(min(t0, this.time))]] : []), ['飞起来', `${this.jumps} 次${this.air ? `，最久 ${this.air.toFixed(1)} 秒` : ''}`]];
    const n = this.place, m = this.score(n, n > 3 ? 0 : L.pay * (4 - n) / 3, rows, { title: L.n, msg: nth(n) }); this.G.hud.sub(m === 3 ? pick(['这片海湾，今天你说了算！', '奖杯摆桌上了，金的那个是你的。']) : m ? pick(['上台了！再来一场，冲第一？', '不错，弯里再早点给油就赢了。']) : pick(['跑熟了线路就快了，再来？', '别跟浪较劲，挑浪谷走。']), this.g.who);
  }
  end() { const G = this.G; for (const k of ['buoys', 'arch', 'curtain']) if (this[k]) { this[k].remove(); this[k] = null; } this.gates = null; G.fleet.clear = false; G.surge = 0; if (this.b) this.b.lent = false; }
}
