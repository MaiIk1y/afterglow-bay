// 武器：种类和数值、背包、瞄准开枪、近战、投掷、爆炸、掉落物，还有路人、司机、警察的反应。
// 模型和火光弹孔在 guns.js，声音在 gunsound.js，举枪挥棍的动作在 people/pose.js，准星和武器轮盘在 armhud.js。
import { Guns, Shots, CASES, PHONE } from './guns.js';
import { GunSound } from './gunsound.js';
import { ArmHud } from './armhud.js';
import { rayWorld, groundAt, losBlocked } from './world.js';
import { waterAt } from './sea.js';
import { onTerrain } from './terrain.js';
import { knockDown, flee, moveChar, toward } from './people.js';
import { ejectChar } from './player.js';
import { clamp, damp, dampAngle, rand, chance, d2, fmtMoney } from './util.js';
const T = window.THREE;
const { sin, cos, hypot, atan2, PI } = Math;

// hold：怎么拿。cls 姿势，tilt 握把倾角，butt 枪托贴肩的地方 [y, z]，sight 瞄准线高度，left 左手（位置、指根方向、掌心方向），
// mag 弹匣、bolt 枪机（换弹时左手去的地方），muz 枪口，ej 抛壳口
const UNDER = { f: [-0.45, 0.10, 0.89], n: [-0.25, 0.97, 0] }, CUP = { p: [0.020, -0.012, 0.018], f: [-0.45, -0.25, 0.86], n: [-0.86, 0, -0.45] }, FORE = { f: [0, 0, 1], n: [-1, 0, 0] };
export const WEAPONS = {
  fist: { cn: '拳头', grp: 1, kind: 'melee', dmg: 15, reach: 1.45, time: 0.44, hit: 0.36, desc: '永远带在身上' },
  bat: { cn: '棒球棍', grp: 1, kind: 'melee', dmg: 44, reach: 1.95, time: 0.80, hit: 0.52, price: 80, desc: '白蜡木，一棍子能把人放倒', hold: { cls: 'bat', tilt: 0 } },
  knife: { cn: '猎刀', grp: 1, kind: 'melee', dmg: 52, reach: 1.55, time: 0.56, hit: 0.44, price: 160, desc: '出手快，近身才够得着', hold: { cls: 'knife', tilt: 0 } },
  pistol: { cn: '手枪「海鸥」', grp: 2, kind: 'gun', side: true, dmg: 27, rof: 5.2, mag: 15, max: 180, rel: 1.6, spA: 0.35, spH: 1.8, blo: 0.55, range: 150, kick: 0.8, cam: 0.012, fov: 47, price: 650, box: [30, 45], desc: '轻便可靠，15 发',
    hold: { cls: 'pistol', tilt: 0.23, sight: 0.0855, left: CUP, mag: [0, -0.09, -0.02], bolt: [0, 0.075, -0.03], muz: [0, 0.0635, 0.156], ej: [-0.013, 0.070, 0.050] } },
  revolver: { cn: '左轮「铁锚」', grp: 2, kind: 'gun', side: true, dmg: 66, rof: 1.9, mag: 6, max: 72, rel: 2.3, spA: 0.25, spH: 2.0, blo: 1.4, range: 170, kick: 1.5, cam: 0.034, fov: 45, price: 1600, box: [12, 60], desc: '六发大威力，后坐力也大',
    hold: { cls: 'pistol', tilt: 0.25, sight: 0.104, left: CUP, mag: [0.02, 0.06, 0.04], bolt: [0, 0.095, -0.01], muz: [0, 0.078, 0.226] } },
  smg: { cn: '冲锋枪「蜂鸟」', grp: 3, kind: 'gun', side: true, dmg: 19, rof: 13, auto: true, mag: 32, max: 384, rel: 1.9, spA: 0.75, spH: 2.4, blo: 0.26, range: 120, kick: 0.45, cam: 0.0075, fov: 46, price: 2800, box: [64, 90], desc: '射速快，近距离压制',
    hold: { cls: 'long', tilt: 0.21, butt: [0.036, -0.296], sight: 0.116, left: { p: [0, -0.005, 0.156], ...FORE }, mag: [0, -0.06, 0.115], bolt: [0.03, 0.074, 0.05], muz: [0, 0.066, 0.262], ej: [-0.021, 0.068, 0.068] } },
  shotgun: { cn: '霰弹枪「浪涌」', grp: 4, kind: 'gun', dmg: 13, pel: 9, rof: 1.15, mag: 7, max: 70, rel: 0.52, shell: true, spA: 2.3, spH: 3.0, blo: 0.6, range: 60, kick: 1.7, cam: 0.045, fov: 48, price: 3400, box: [14, 70], desc: '泵动，近处一枪一个',
    hold: { cls: 'long', tilt: 0.55, butt: [0.005, -0.36], sight: 0.092, left: { p: [0, 0.02, 0.437], ...UNDER }, mag: [0, 0.02, 0.17], bolt: [0, 0.02, 0.40], muz: [0, 0.078, 0.767], ej: [-0.024, 0.072, 0.195] } },
  rifle: { cn: '步枪「信天翁」', grp: 5, kind: 'gun', dmg: 32, rof: 9.6, auto: true, mag: 30, max: 360, rel: 2.1, spA: 0.32, spH: 2.4, blo: 0.30, range: 260, kick: 0.6, cam: 0.0105, fov: 36, price: 7200, box: [60, 120], desc: '全自动，远近都好用',
    hold: { cls: 'long', tilt: 0.28, butt: [0.037, -0.28], sight: 0.140, left: { p: [0, 0.046, 0.354], ...UNDER }, mag: [0, -0.06, 0.14], bolt: [0.03, 0.09, -0.05], muz: [0, 0.074, 0.670], ej: [-0.022, 0.074, 0.08] } },
  sniper: { cn: '狙击枪「灯塔」', grp: 6, kind: 'gun', dmg: 150, rof: 0.75, mag: 5, max: 50, rel: 2.6, spA: 0.02, spH: 4.0, blo: 2, range: 700, kick: 2.0, cam: 0.05, fov: 40, scope: 15, price: 13500, box: [10, 150], desc: '高倍瞄准镜，滚轮调倍率',
    hold: { cls: 'long', tilt: 0.20, butt: [0.004, -0.33], sight: 0.142, left: { p: [0, 0.028, 0.39], ...UNDER }, mag: [0, -0.03, 0.14], bolt: [-0.05, 0.053, 0.01], muz: [0, 0.074, 0.982], ej: [-0.02, 0.09, 0.10] } },
  grenade: { cn: '手雷', grp: 7, kind: 'throw', dmg: 150, mag: 1, max: 12, time: 0.85, price: 260, box: [1, 260], desc: '按住瞄准键看落点', hold: { cls: 'throw', tilt: 0 } },
  rocket: { cn: '火箭筒「海啸」', grp: 8, kind: 'gun', proj: true, dmg: 220, rof: 0.6, mag: 1, max: 12, rel: 2.7, spA: 0.2, spH: 1.2, blo: 1, range: 400, kick: 1.6, cam: 0.05, fov: 44, price: 26000, box: [1, 700], desc: '一发掀翻一辆车',
    hold: { cls: 'launcher', tilt: 0.22, butt: [0.030, -0.192], sight: 0.186, left: { p: [0, 0, 0.258], ...FORE }, mag: [0, 0.115, 0.55], bolt: [0, 0.115, 0.50], muz: [0, 0.115, 0.566] } },
};
for (const id in WEAPONS) WEAPONS[id].id = id;
export const W_LIST = Object.keys(WEAPONS);
export const newWeapons = () => ({ own: {}, cur: 'fist', armor: 0 });
const PUFF = { box: [0.62, 0.60, 0.56], dirt: [0.45, 0.36, 0.25], sand: [0.78, 0.68, 0.50] };
const WR = { t: 0 }, V = new T.Vector3(), M4 = new T.Matrix4(), M5 = new T.Matrix4(), Q = new T.Quaternion();

// 射线和三角形网格（车身、车窗）求交：打中返回距离，法线写进 TRI。
// 一台车有两万多个三角形：先按 30 厘米一格分组，射线碰得到哪几格的盒子才细算哪几格
const TRI = { nx: 0, ny: 0, nz: 0 };
function triSet(g) {
  if (g.userData.rp) return g.userData.rp;
  const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, m = n / 3, v = new Float32Array(n * 3), id = new Uint16Array(m), cell = new Map(), num = [], fl = Math.floor;
  for (let i = 0; i < n; i++) { const k = ix ? ix.getX(i) : i, o = i * 3; v[o] = p.getX(k); v[o + 1] = p.getY(k); v[o + 2] = p.getZ(k); }
  for (let i = 0, o = 0; i < m; i++, o += 9) {
    const key = fl((v[o] + v[o + 3] + v[o + 6]) / 0.9) * 4096 + fl((v[o + 1] + v[o + 4] + v[o + 7]) / 0.9) * 64 + fl((v[o + 2] + v[o + 5] + v[o + 8]) / 0.9);
    let c = cell.get(key); if (c === undefined) { cell.set(key, c = num.length); num.push(0); } id[i] = c; num[c]++;
  }
  const N = num.length, t = new Float32Array(n * 3), box = new Float32Array(N * 6), at = new Uint32Array(N + 1), to = new Uint32Array(N);
  for (let c = 0; c < N; c++) { at[c + 1] = at[c] + num[c] * 9; to[c] = at[c]; box.fill(1e9, c * 6, c * 6 + 3); box.fill(-1e9, c * 6 + 3, c * 6 + 6); }
  for (let i = 0, o = 0; i < m; i++, o += 9) {
    const c = id[i], q = c * 6; let k = to[c]; to[c] += 9;
    for (let j = 0; j < 9; j += 3) for (let d = 0; d < 3; d++) { const w = v[o + j + d]; t[k++] = w; if (w - 1e-4 < box[q + d]) box[q + d] = w - 1e-4; if (w + 1e-4 > box[q + d + 3]) box[q + d + 3] = w + 1e-4; }
  }
  return (g.userData.rp = { t, box, at });
}
export function rayGeo(g, ox, oy, oz, dx, dy, dz, max) {
  const S = triSet(g), p = S.t, B = S.box, ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let best = max;
  for (let k = 0, q = 0; q < B.length; k++, q += 6) {
    let a = (B[q] - ox) * ix, b = (B[q + 3] - ox) * ix, lo = a < b ? a : b, hi = a < b ? b : a;
    a = (B[q + 1] - oy) * iy; b = (B[q + 4] - oy) * iy; if (a > b) { const w = a; a = b; b = w; } if (a > lo) lo = a; if (b < hi) hi = b;
    a = (B[q + 2] - oz) * iz; b = (B[q + 5] - oz) * iz; if (a > b) { const w = a; a = b; b = w; } if (a > lo) lo = a; if (b < hi) hi = b;
    if (hi < 0 || lo > hi || lo > best) continue;
    for (let i = S.at[k], e = S.at[k + 1]; i < e; i += 9) {
      const ax = p[i], ay = p[i + 1], az = p[i + 2], e1x = p[i + 3] - ax, e1y = p[i + 4] - ay, e1z = p[i + 5] - az, e2x = p[i + 6] - ax, e2y = p[i + 7] - ay, e2z = p[i + 8] - az;
      const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, a = e1x * hx + e1y * hy + e1z * hz;
      if (a > -1e-9 && a < 1e-9) continue;
      const f = 1 / a, sx = ox - ax, sy = oy - ay, sz = oz - az, u = f * (sx * hx + sy * hy + sz * hz);
      if (u < 0 || u > 1) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz);
      if (v < 0 || u + v > 1) continue;
      const t = f * (e2x * qx + e2y * qy + e2z * qz);
      if (t <= 0.001 || t >= best) continue;
      best = t; const nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x, l = hypot(nx, ny, nz) || 1, s = nx * dx + ny * dy + nz * dz > 0 ? -1 : 1;
      TRI.nx = nx / l * s; TRI.ny = ny / l * s; TRI.nz = nz / l * s;
    }
  }
  return best;
}
// 载入以后每种车先分好组，第一枪打到车就不会卡一下
export const prepRay = m => { triSet(m.body); if (m.glass) triSet(m.glass); };
// 射线到一段线段（人的躯干）最近的距离：返回打中的距离，没打中返回 max
function rayCap(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, r, max) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, wx = ox - ax, wy = oy - ay, wz = oz - az;
  const b = dx * ux + dy * uy + dz * uz, c = ux * ux + uy * uy + uz * uz, d = dx * wx + dy * wy + dz * wz, e = ux * wx + uy * wy + uz * wz, D = c - b * b;
  let s = D > 1e-9 ? (e - b * d) / D : 0; s = s < 0 ? 0 : s > 1 ? 1 : s;
  const t = s * b - d; if (t < 0) return max;
  const px = wx + dx * t - ux * s, py = wy + dy * t - uy * s, pz = wz + dz * t - uz * s, q = px * px + py * py + pz * pz;
  if (q > r * r) return max;
  const h = t - Math.sqrt(r * r - q);
  return h > 0 && h < max ? h : max;
}

export class Arsenal {
  constructor(G, scene) {
    this.G = G;
    this.guns = new Guns(scene); this.shots = new Shots(G, scene);
    this.S = G.save.weapons && G.save.weapons.own ? G.save.weapons : (G.save.weapons = newWeapons());
    this.snd = new GunSound(G.sfx, () => { const e = G.camera.matrixWorld.elements, l = hypot(e[0], e[2]) || 1; return { x: e[12], y: e[13], z: e[14], rx: e[0] / l, rz: e[2] / l }; });
    G.sfx.tink = (x, y, z) => this.snd.tink(x, y, z);
    this.last = 'fist'; this.cool = 0; this.rel = 0; this.bloom = 0; this.hip = 0; this.want = 0; this.tog = false; this.scopeK = 0; this.zoomK = 1; this.combo = 1;
    this.cam = { aim: 0, fov: 48, dist: 2.1, side: 0.68, scope: 0, kick: 0, kickY: 0 };
    this.pt = { x: 0, y: 0, z: 0, d: 50, what: '', ch: null };
    this.props = [];      // 任务里能打坏的东西（货堆）
    this.marks = [];      // 自己判断打没打中的东西（靶子、飞碟）：ray(ox, oy, oz, dx, dy, dz, H) 更近就改 H，hit(H, dmg, w) 被打中
    this.nades = []; this.rockets = []; this.drops = []; this.gunT = 0; this.noiseT = 0; this.wheel = false; this.inCar = false; this.dirs = [];
    const ch = G.player; this.cur = WEAPONS[this.S.cur] && (this.S.cur === 'fist' || this.S.own[this.S.cur]) ? this.S.cur : 'fist';
    ch.wp = this.cur === 'fist' ? null : WEAPONS[this.cur]; ch.aimH = ch.h; ch.aimP = 0;
    // 手雷落点预览、掉落物
    this.dots = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), new T.MeshBasicMaterial({ color: new T.Color(1.6, 1.1, 0.5), transparent: true, opacity: 0.8, depthWrite: false, fog: false }), 30);
    this.cash = new T.InstancedMesh(new T.BoxGeometry(0.15, 0.035, 0.07), new T.MeshStandardMaterial({ color: new T.Color(0x5f8f62).convertSRGBToLinear(), roughness: 0.8 }), 24);
    this.halo = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-PI / 2), new T.ShaderMaterial({
      vertexShader: 'varying vec2 q; varying vec3 c; void main(){ q = uv * 2.0 - 1.0; c = instanceColor; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 q; varying vec3 c; void main(){ float r = length(q); float a = smoothstep(1.0, 0.2, r) * 0.35 + smoothstep(0.10, 0.0, abs(r - 0.8)) * 0.6; if (r > 1.0) discard; gl_FragColor = vec4(c * a, 1.0); }',
      transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 40);
    for (let i = 0; i < 40; i++) this.halo.setColorAt(i, V.set(0.3, 0.9, 0.4) && new T.Color(0.3, 0.9, 0.4));
    for (const m of [this.dots, this.cash, this.halo]) { m.count = 0; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 3; scene.add(m); }
    this.hud = new ArmHud(G, this, WEAPONS, W_LIST);
  }
  get w() { return WEAPONS[this.cur]; }
  get armor() { return this.S.armor || 0; }
  ammo(id = this.cur) { return this.S.own[id]; }
  has(id) { return id === 'fist' || !!this.S.own[id]; }
  // 买到、捡到：没有就给枪（带满弹匣），有就只加子弹。返回是不是真的加了东西
  give(id, ammo = 0, quiet = false) {
    const w = WEAPONS[id]; if (!w) return false;
    let o = this.S.own[id], isNew = false;
    if (!o) { o = this.S.own[id] = { m: w.kind === 'throw' ? 0 : w.mag || 0, a: 0 }; isNew = true; }
    const a0 = o.a; if (w.max) o.a = Math.min(w.max, o.a + ammo);
    if (w.kind === 'throw' && !o.m && o.a) { o.m = 1; o.a--; }
    if (isNew && !quiet) this.G.hud.toast(`拿到了${w.cn}`);
    this.G.persist();
    return isNew || o.a > a0;
  }
  // 借来的枪（靶场、押运）：自己的先收着，还回去以后原样拿回来；借的时候只有借来的能用，也不会存进存档
  lend(L, first) {
    const S = this.S === this.lent ? this.mine : this.S; this.mine = S; this.lent = { cur: 'fist', own: {}, armor: S.armor };
    for (const [id, a] of L) this.lent.own[id] = { m: WEAPONS[id].mag || 0, a };
    this.S = this.lent; this.cur = 'fist'; this.back = null; this.autoRel = 0; this.select(first || L[0][0]);
  }
  giveBack() {
    const L = this.lent, S = this.mine; if (!L) return; this.lent = this.mine = null; if (this.S !== L) return;
    S.armor = L.armor; this.S = S; this.cur = 'fist'; this.back = null; this.autoRel = 0; this.rel = 0; const ch = this.G.player; ch.rel = ch.relN = 0; ch.wp = null; const id = S.cur; S.cur = 'fist'; if (id !== 'fist') this.select(id); else this.sw = 0.0001;
  }
  setArmor(v) { this.S.armor = clamp(v, 0, 100); this.G.persist(); }

  // 掏出、收起手机：手上的武器先放一边
  phone(on) { if (!!this.ph === on) return; const ch = this.G.player; this.ph = on; this.rel = ch.rel = ch.relN = 0; this.tog = false; this.want = this.hip = this.bloom = 0; ch.atk = 0; this.sw = 0.0001; }
  get held() { return this.ph ? PHONE : this.cur === 'fist' ? null : WEAPONS[this.cur]; }

  // ---------- 切换武器 ----------
  select(id) {
    if (this.ph) this.G.phone.hide();      // 拿着手机时按数字键：先收起手机
    if (!this.has(id) || id === this.cur) return;
    const ch = this.G.player; this.last = this.cur; this.cur = this.S.cur = id;
    this.rel = 0; ch.rel = 0; ch.relN = 0; this.tog = false; this.want = 0; this.sw = 0.0001; this.bloom = 0; ch.atk = 0;
    this.snd.draw(id !== 'fist'); this.snd.warm(id); this.G.persist();
  }
  next(dir) {
    const L = W_LIST.filter(k => this.has(k)); if (L.length < 2) return;
    this.select(L[(L.indexOf(this.cur) + dir + L.length) % L.length]);
  }
  slot(n) {
    const L = W_LIST.filter(k => WEAPONS[k].grp === n && this.has(k)); if (!L.length) return;
    const i = L.indexOf(this.cur); this.select(L[(i + 1) % L.length]);
  }

  // ---------- 开车、开船时开枪 ----------
  // 只能用单手拿得住的枪；手上是别的，按下瞄准就换成身上最好的那把，下车再换回来
  drive(st, quiet) {
    const G = this.G, c = G.playerCar, ch = G.player;
    if (!c) { if (this.dv) this.tog = false; if (this.back) { if (this.cur === this.dvId && ch.state === 'player') this.select(this.back); this.back = null; } return false; }
    if (G.state !== 'play' || ch.state !== 'seated' || !ch.visible || c.sunk) return false;
    if (this.w.side) return true;
    if ((st.dvAim || st.dvEdge || st.aimEdge) && !quiet && !this.wheel && this.sw <= 0) {
      const L = ['smg', 'pistol', 'revolver'].filter(k => this.has(k)), k = L.find(k => this.ammo(k).m + this.ammo(k).a > 0) || L[0];
      if (k) { const was = this.cur; this.select(k); this.dvId = k; this.back = was; } else if (this.cur !== 'fist' && !(this.dvTip > G.clock)) { this.dvTip = G.clock + 8; G.hud.toast('开着车只能用手枪、左轮和冲锋枪', 'warn'); }
    }
    return false;
  }
  // ---------- 每帧（在 player.update 之前） ----------
  update(dt, st) {
    const G = this.G, ch = G.player, pc = G.pc, w = this.w, a = this.ammo();
    this.cool -= dt; this.hip -= dt; this.want -= dt; this.gunT -= dt; this.noiseT -= dt;
    this.bloom = Math.max(0, this.bloom - dt * (2.2 + this.bloom * 3.2));
    const quiet = G.hud.talking || G.busy || this.ph;       // 对话、店里、手机打开时不开枪
    const dv = (this.dv = this.drive(st, quiet)), on = dv || (G.state === 'play' && !G.playerCar && !ch.swim && !pc.climb && ch.state === 'player');
    if (ch.fightT > 0) ch.fightT -= dt;
    if (G.state === 'play') {
      if (st.slot) this.slot(st.slot);
      this.wheelTick(dt, st);
    } else { this.wheel = false; this.tog = false; }
    // 换枪动作：一半的时候换到手上
    if (this.sw > 0) {
      const s0 = this.sw; this.sw += dt / 0.42; ch.swap = this.sw;
      if (s0 < 0.5 && this.sw >= 0.5) ch.wp = this.held;
      if (this.sw >= 1) { this.sw = 0; ch.swap = 0; }
    }
    const busy = this.sw > 0;
    if (st.aimEdge) this.tog = !this.tog;
    const gun = w.kind === 'gun', aimKey = on && !quiet && !this.wheel && (gun || w.kind === 'throw') && ((dv ? st.dvAim : st.aim) || this.tog);
    const fire = on && !quiet && !this.wheel && (dv ? st.dvFire : st.fire), edge = on && !quiet && !this.wheel && (dv ? st.dvEdge : st.fireEdge);
    if (gun && (edge || (w.auto && fire))) { this.want = Math.max(this.want, 0.25); this.hip = 1.3; }
    // 换弹
    if (gun && a && on && st.reload && this.rel <= 0 && a.m < w.mag && (!dv || aimKey)) this.reload();      // 车里 R 键平时是换电台，瞄准时才是换弹
    this.relTick(dt, on, fire);
    const aiming = on && !busy && gun && (aimKey || this.hip > 0);
    ch.aiming = aiming && !(this.rel > 0 && !w.shell); this.aimKey = aimKey && gun; this.dvT = dv && (aiming || this.rel > 0) ? 1.4 : (this.dvT || 0) - dt;
    // 镜头
    const C = this.cam, sc = w.scope && this.aimKey && !busy && this.rel <= 0;
    this.scopeK = damp(this.scopeK, sc ? 1 : 0, sc ? 9 : 16, dt); if (this.scopeK < 0.001) this.scopeK = 0;
    C.scope = sc && this.scopeK > 0.72 ? 1 : 0;
    if (C.scope && st.zoom) this.zoomK = clamp(this.zoomK * Math.pow(1.18, st.zoom), 0.32, 1.7);
    C.aim = this.aimKey ? 1 : aiming ? 0.5 : w.kind === 'throw' && aimKey ? 0.8 : 0;
    C.fov = w.scope ? w.scope * this.zoomK : w.fov || 50; C.dist = w.hold && w.hold.cls === 'launcher' ? 2.35 : 2.1; C.side = w.hold && w.hold.cls === 'launcher' ? 0.78 : 0.68;
    ch.hideBody = !!C.scope;
    // 准星指着哪里
    if (aiming || aimKey || (w.kind === 'throw' && ch.atk > 0)) {
      this.look();
      const p = this.pt, hx = ch.x, hy = ch.y + (dv ? (G.playerCar.isBoat ? 0.9 + G.playerCar.t.len * 0.03 : 1.05) : 1.46 * ch.hs), hz = ch.z, dx = p.x - hx, dy = p.y - hy, dz = p.z - hz, L = hypot(dx, dz), th = atan2(dx, dz), tp = atan2(dy, L);
      // 枪不在身子正中间：近处按实际枪的位置修正一点
      const off = L > 1 && !dv ? Math.asin(clamp(0.12 / L, -0.3, 0.3)) : 0;
      ch.aimH = dampAngle(ch.aimH, th + off, aiming && ch.anim && ch.anim.aimk > 0.4 ? 28 : 60, dt); ch.aimP = damp(ch.aimP, clamp(tp, -1.25, 1.25), 28, dt);
    } else if (!(ch.fightT > 0)) { ch.aimH = ch.h; ch.aimP = damp(ch.aimP, 0, 6, dt); }
    // 开火
    if (on && gun && a && !busy) {
      const up = !ch.anim || ch.anim.aimk > 0.62 || C.scope;
      if (this.rel > 0 && w.shell && edge && a.m > 0) { this.rel = 0; ch.rel = 0; }
      if (this.want > 0 && this.cool <= 0 && this.rel <= 0 && up) { if (a.m > 0) this.fire(); else { this.want = 0; if (edge) this.snd.dry(); this.cool = 0.25; this.reload(); } }
    } else if (on && !busy && w.kind === 'melee') { if (fire && !(ch.atk > 0) && this.cool <= 0) this.strike(); }
    else if (on && !busy && w.kind === 'throw') { if (edge && !(ch.atk > 0) && a && a.m > 0) { ch.atk = 0.001; ch.atkK = 'throw'; ch.atkHand = 0; ch.fightT = 0.9; this.look(); } }
    if (ch.atk > 0) this.atkTick(dt, on);
    this.menace(dt);
    this.preview(aimKey && w.kind === 'throw' && a && a.m > 0);
    if (dv) C.kick = C.kickY = 0;
    if (!on) { this.hip = 0; ch.aiming = false; if ((G.playerCar && !(this.sw > 0 && this.w.side)) || ch.swim) this.tog = false; ch.atk = 0; }
    this.flying(dt); this.dropTick(dt);
  }
  // 拿枪指着人：路人掉头就跑；指着停在面前的车，司机下车逃走，车留给你
  menace(dt) {
    const G = this.G, p = this.pt, me = G.player;
    if (!this.aimKey || this.scopeK > 0.5 || this.dv) { this.menT = 0; return; }
    const c = p.car, near = p.d < 13;
    if (near && c && c.ai && !c.ai.police && !c.ai.mode && c.driver && !c.driver.slain && c.speed < 3.2 && !c.dead) {
      c.ctl.hb = true; this.menT = (this.menCar === c ? this.menT : 0) + dt; this.menCar = c;
      if (this.menT > 0.55) { const d = c.driver; this.menT = 0; c.ai = null; c.ctl.thr = 0; c.ctl.hb = true; c.kind = 'traffic'; ejectChar(d, c, false); flee(d, me.x, me.z, rand(8, 13)); if (!G.peds.peds.includes(d)) G.peds.add(d); G.sfx.door && G.sfx.door(); this.crime('assault'); }
    } else {
      this.menT = Math.max(0, (this.menT || 0) - dt);
      const ch = p.ch; if (near && ch && ch.kind === 'clerk') G.rooms.staff.threat(ch, dt);
      if (near && ch && ch.kind === 'ped' && ch.state !== 'flee' && ch.state !== 'fight' && ch.state !== 'down' && ch.state !== 'seated') { flee(ch, me.x, me.z, rand(6, 11)); this.scare(ch.x, ch.z, 9, 0.6); }
    }
  }
  // 从镜头正中间看出去，指着的地方；人和镜头之间的东西不算
  look() {
    const G = this.G, e = G.camera.matrixWorld.elements, ch = G.player, p = this.pt, dx = -e[8], dy = -e[9], dz = -e[10];
    const car = this.dv ? G.playerCar : null, s = Math.max(0.05, (ch.x - e[12]) * dx + (ch.y + 1.5 - e[13]) * dy + (ch.z - e[14]) * dz + (car ? car.t.wid * 0.5 : 0.30)), ox = e[12] + dx * s, oy = e[13] + dy * s, oz = e[14] + dz * s;
    const h = this.trace(ox, oy, oz, dx, dy, dz, this.w.range || 120, { skip: ch, fat: 1, car }), t = Math.max(h.t, 2.2);
    p.x = ox + dx * t; p.y = oy + dy * t; p.z = oz + dz * t; p.d = t; p.what = h.what; p.ch = h.ch; p.car = h.car;
    return p;
  }

  // ---------- 射线：世界、车、人，谁先碰到算谁 ----------
  trace(ox, oy, oz, dx, dy, dz, max, o = {}) {
    const G = this.G, H = { t: max, what: '', kind: '', nx: -dx, ny: -dy, nz: -dz, car: null, ch: null, head: false, glass: 0, x: 0, y: 0, z: 0 };
    rayWorld(ox, oy, oz, dx, dy, dz, max, WR);
    if (WR.kind) { H.t = WR.t; H.what = WR.kind === 'water' ? 'water' : 'world'; H.kind = WR.kind; H.nx = WR.nx; H.ny = WR.ny; H.nz = WR.nz; H.box = WR.box; }
    for (const c of G.cars) {
      if (!c.active || c === o.car) continue;
      const rx = c.x - ox, ry = c.y + 0.7 - oy, rz = c.z - oz, b = rx * dx + ry * dy + rz * dz, R = c.t.len * 0.6 + 0.3;
      if (b < -R || b - R > H.t || rx * rx + ry * ry + rz * rz - b * b > R * R) continue;
      this.carHit(c, ox, oy, oz, dx, dy, dz, H);
    }
    if (G.boats) for (const b of G.boats) if (b.rayHit && b !== o.car) b.rayHit(ox, oy, oz, dx, dy, dz, H);
    for (const q of this.marks) q.ray(ox, oy, oz, dx, dy, dz, H);
    const pad = o.fat ? 0.03 : o.by === 'player' ? 0.05 : 0;
    for (const ch of G.chars) {
      if (ch === o.skip || !ch.visible || ch.state === 'seated' || (ch.slot < 0 && ch !== G.player)) continue;
      const rx = ch.x - ox, rz = ch.z - oz, b = rx * dx + rz * dz; if (b < -2 || b - 2 > H.t) continue;
      if (rx * rx + rz * rz - b * b > 9) { if (Math.abs(rx * dz - rz * dx) > 2.2) continue; }
      const k = pad ? pad + Math.min(0.12, Math.max(0, b) * 0.0024) : 0, s = ch.hs || 1; let t = H.t, head = false;
      if (ch.state === 'down' || ch.swim) {
        const c = sin(ch.h), q = cos(ch.h), L = ch.state === 'down' ? -1.55 * s : 0.8;
        t = rayCap(ox, oy, oz, dx, dy, dz, ch.x, ch.y + (ch.swim ? 1.3 : 0.16), ch.z, ch.x + c * L, ch.y + (ch.swim ? 1.35 : 0.18), ch.z + q * L, 0.20 + k, t);
      } else {
        const cr = !ch.anim ? 0 : ch.anim.duck > 0.5 ? 0.6 : ch.anim.crouch > 0.3 ? 0.4 : 0;
        t = rayCap(ox, oy, oz, dx, dy, dz, ch.x, ch.y + 0.2, ch.z, ch.x, ch.y + (1.38 - cr) * s, ch.z, 0.215 + k, t);
        const y = ch.y + (1.67 - cr) * s, fx = sin(ch.h) * 0.05, fz = cos(ch.h) * 0.05, h = rayCap(ox, oy, oz, dx, dy, dz, ch.x + fx, y - 0.04, ch.z + fz, ch.x + fx, y + 0.04, ch.z + fz, 0.115 + k * 0.5, t + 0.12);
        if (h < t + 0.12 && h < H.t) { t = h; head = true; }
      }
      if (t < H.t) { H.t = t; H.what = 'char'; H.ch = ch; H.car = null; H.head = head; H.glass = 0; H.nx = -dx; H.ny = -dy; H.nz = -dz; }
    }
    H.x = ox + dx * H.t; H.y = oy + dy * H.t; H.z = oz + dz * H.t;
    return H;
  }
  carHit(c, ox, oy, oz, dx, dy, dz, H) {
    c.mesh.updateMatrix(); M4.copy(c.mesh.matrix).invert(); const e = M4.elements;
    const lx = e[0] * ox + e[4] * oy + e[8] * oz + e[12], ly = e[1] * ox + e[5] * oy + e[9] * oz + e[13], lz = e[2] * ox + e[6] * oy + e[10] * oz + e[14];
    const ux = e[0] * dx + e[4] * dy + e[8] * dz, uy = e[1] * dx + e[5] * dy + e[9] * dz, uz = e[2] * dx + e[6] * dy + e[10] * dz, f = c.mesh.matrix.elements;
    const set = (t, what, kind) => { H.t = t; H.what = what; H.kind = kind; H.car = c; H.ch = null; H.nx = f[0] * TRI.nx + f[4] * TRI.ny + f[8] * TRI.nz; H.ny = f[1] * TRI.nx + f[5] * TRI.ny + f[9] * TRI.nz; H.nz = f[2] * TRI.nx + f[6] * TRI.ny + f[10] * TRI.nz; };
    let t = rayGeo(c.model.body, lx, ly, lz, ux, uy, uz, H.t); const body = t;
    if (t < H.t) set(t, 'car', 'metal');
    if (c.wreckGeo || !c.model.glass) return;
    const g = rayGeo(c.model.glass, lx, ly, lz, ux, uy, uz, H.t);
    if (g >= H.t) return;
    // 打穿车窗：里面坐着的人
    const S = c.model.seat || { x: 0.4, y: 0.57, z: -0.12 }; let hit = null, ht = body < 900 ? body + 0.25 : g + 3, head = false;
    for (const ch of this.G.chars) {
      if (ch.car !== c || ch.state !== 'seated') continue;
      const x = S.x * (ch.seatSide || 1), q = rayCap(lx, ly, lz, ux, uy, uz, x, S.y + 0.05, S.z, x, S.y + 0.52, S.z - 0.12, 0.23, ht), h = rayCap(lx, ly, lz, ux, uy, uz, x, S.y + 0.68, S.z - 0.16, x, S.y + 0.78, S.z - 0.16, 0.13, ht);
      if (h < ht || q < ht) { hit = ch; head = h < q; ht = Math.min(h, q); }
    }
    set(g, 'car', 'glass');
    if (hit) { H.what = 'char'; H.ch = hit; H.head = head; H.glass = g; }
  }

  // ---------- 开枪 ----------
  muzzle(ch, w) {
    const m = w.hold.muz;
    if (ch.gunOn && ch.gunM && !ch.hideBody) { const g = ch.gunM; return [g[0] * m[0] + g[4] * m[1] + g[8] * m[2] + g[12], g[1] * m[0] + g[5] * m[1] + g[9] * m[2] + g[13], g[2] * m[0] + g[6] * m[1] + g[10] * m[2] + g[14]]; }
    const h = ch.aimH ?? ch.h, p = ch.aimP || 0, s = sin(h), c = cos(h), cp = cos(p), L = 0.45 + m[2] * 0.6;
    return [ch.x - c * 0.10 + s * cp * L, ch.y + 1.44 + sin(p) * L, ch.z + s * 0.10 + c * cp * L];
  }
  fire() {
    const G = this.G, ch = G.player, w = this.w, a = this.ammo(), C = this.cam;
    a.m--; this.cool = 1 / w.rof; if (!w.auto) this.want = 0;
    const p = this.look(), mz = this.muzzle(ch, w), sp = this.spread() * PI / 180, car = this.dv ? G.playerCar : null;
    // 胸口到枪口之间有墙：子弹打在墙上
    const cx = ch.x, cy = ch.y + (car ? 1.05 : 1.42), cz = ch.z, ml = hypot(mz[0] - cx, mz[1] - cy, mz[2] - cz) || 1;
    const b = this.trace(cx, cy, cz, (mz[0] - cx) / ml, (mz[1] - cy) / ml, (mz[2] - cz) / ml, ml, { skip: ch, car }), wall = b.what === 'world';
    const o = wall ? [cx, cy, cz] : mz; let dx = p.x - o[0], dy = p.y - o[1], dz = p.z - o[2]; const L = hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    ch.kick = Math.min(2.2, (ch.kick || 0) + w.kick);
    if (w.proj) this.launch(o, dx, dy, dz, ch);
    else {
      let got = null; const P = []; this.shotN = (this.shotN || 0) + 1;
      // 霰弹：九颗先一起算好打到哪，再结算（不然第一颗把人打倒，后面的就从头顶飞过去了）
      for (let i = 0; i < (w.pel || 1); i++) { const v = scatter(dx, dy, dz, sp); P.push([this.trace(o[0], o[1], o[2], v[0], v[1], v[2], w.range, { skip: ch, by: 'player', car }), v[0], v[1], v[2]]); }
      for (let i = 0; i < P.length; i++) {
        const [h, x, y, z] = P[i];
        if ((!w.pel && (w.auto ? chance(0.5) : true)) || (w.pel && i % 3 === 0)) this.shots.tracer(mz[0], mz[1], mz[2], h.x, h.y, h.z, w.id === 'sniper' ? 0.03 : 0.016);
        const r = this.impact(h, x, y, z, w, 'player'); if (r && (!got || r > got)) got = r;
      }
      if (got) this.hud.hit(got);
      // 抛壳
      const g = ch.gunM, ej = w.hold.ej;
      if (g && ch.gunOn && ej && !w.shell && w.id !== 'sniper') { const x = g[0] * ej[0] + g[4] * ej[1] + g[8] * ej[2] + g[12], y = g[1] * ej[0] + g[5] * ej[1] + g[9] * ej[2] + g[13], z = g[2] * ej[0] + g[6] * ej[1] + g[10] * ej[2] + g[14], v = rand(1.6, 2.6); this.shots.casing(x, y, z, -g[0] * v + rand(-0.3, 0.3), rand(1.2, 2.2), -g[2] * v + rand(-0.3, 0.3), 0.005, w.id === 'rifle' ? 0.036 : 0.02); }
    }
    this.shots.flash(mz[0], mz[1], mz[2], dx, dy, dz, w.id === 'shotgun' || w.id === 'sniper' || w.id === 'rocket' ? 1.7 : w.id === 'revolver' ? 1.4 : w.id === 'smg' ? 0.8 : 1);
    this.snd.play(w.id, mz[0], mz[1], mz[2], 1);
    if (w.shell) { this.snd.pump(0.22); this.ejectT = 0.42; } else if (w.id === 'sniper') { this.snd.pump(0.42); this.ejectT = 0.6; }
    this.bloom = Math.min(5, this.bloom + w.blo); C.kick += w.cam; C.kickY += w.cam * rand(-0.35, 0.35); G.shake = Math.min(1, G.shake + w.cam * (this.scopeK > 0.5 ? 1 : 3));
    this.alarm(mz[0], mz[2], w.id === 'rocket' ? 90 : 60);
    if (a.m <= 0) this.autoRel = 0.45;
    if (this.want <= 0 && w.auto) this.want = 0;
  }
  // 现在的散布（度）
  spread() {
    const G = this.G, ch = G.player, w = this.w, k = this.aimKey ? 1 : 0, v = Math.min(1, ch.speed / 4);
    const b = G.save.bag, sk = (b.sk.aim ? 0.82 : 1) * (G.save.perk.aim ? 0.85 : 1) * (b.gear.lens ? 0.88 : 1) * (G.buff.steady > 0 ? 0.7 : 1);      // 书、镜片、眼药水
    return ((w.spA || 0) * k + (w.spH || 0) * (1 - k) + this.bloom * (k ? 0.55 : 1) + v * (k ? 0.5 : 1.0) * (w.scope && k ? 0.3 : 1) + (ch.grounded ? 0 : 2) + (this.dv ? 0.45 + Math.min(1.3, G.playerCar.speed * 0.035) : 0)) * sk;
  }
  // 子弹落点：弹孔、碎屑、伤害。返回 1 打中人、2 爆头、3 打死
  impact(h, dx, dy, dz, w, by, dmg = w.dmg) {
    const G = this.G, fx = G.fx, S = this.shots, cam = G.camera.position, near = d2(h.x, h.z, cam.x, cam.z) < 120 * 120, x = h.x, y = h.y, z = h.z;
    const fall = w.pel ? clamp(1.25 - h.t / 38, 0.15, 1) : w.id === 'sniper' ? 1 : clamp(1.2 - h.t / (w.range * 1.6), 0.45, 1); dmg *= fall;
    if (h.what === 'world') {
      if (h.box && h.box.prop && by === 'player') h.box.prop.hurt(dmg);
      if (!near) return 0;
      const thin = h.kind === 'thin' || h.kind === 'soft', dirt = h.kind === 'ground' && (onTerrain(x, z) || (x < -15 && z < 850)), c = dirt ? (x < -15 ? PUFF.sand : PUFF.dirt) : PUFF.box;
      if (!dirt) S.hole(x, y, z, h.nx, h.ny, h.nz, thin ? 1 : 0, w.pel ? 0.055 : 0.085);
      if (thin) { fx.sparks(x + h.nx * 0.05, y, z + h.nz * 0.05, 5, 4); this.snd.impact('metal', x, y, z); }
      else {
        for (let i = 0; i < (w.pel ? 2 : 4); i++) fx.soft.emit(x + h.nx * 0.05, y + h.ny * 0.05, z + h.nz * 0.05, h.nx * rand(0.6, 2.6) + rand(-0.5, 0.5), h.ny * rand(0.6, 2.4) + rand(-0.2, 0.7), h.nz * rand(0.6, 2.6) + rand(-0.5, 0.5), rand(0.35, 0.8), 0.07, rand(0.45, 0.85), c[0], c[1], c[2], 0.5, 0.4, 3);
        for (let i = 0; i < 3; i++) fx.soft.emit(x + h.nx * 0.05, y + h.ny * 0.05, z + h.nz * 0.05, h.nx * rand(1, 4) + rand(-1.4, 1.4), h.ny * 3 + rand(0.5, 3), h.nz * rand(1, 4) + rand(-1.4, 1.4), rand(0.4, 0.7), 0.05, 0.035, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, 1, 12, 0.3, y - 2);
        this.snd.impact('stone', x, y, z);
      }
      return 0;
    }
    if (h.what === 'water') { if (near) { fx.jet ? fx.jet(x, y, z, 0.35) : 0; for (let i = 0; i < 6; i++) fx.wet.emit(x, y, z, rand(-0.6, 0.6), rand(1.5, 4), rand(-0.6, 0.6), rand(0.3, 0.6), 0.14, 0.4, 0.86, 0.93, 0.97, 0.95, 10, 0.4, y - 0.1); this.snd.impact('water', x, y, z); } return 0; }
    if (h.glass || (h.what === 'car' && h.kind === 'glass')) {
      const t = h.glass || h.t, k = t - h.t, X = x + dx * k, Y = y + dy * k, Z = z + dz * k, c = h.car || (h.ch && h.ch.car);
      if (c && near) { S.hole(X, Y, Z, h.nx, h.ny, h.nz, 2, 0.075, c); for (let i = 0; i < 5; i++) fx.soft.emit(X, Y, Z, h.nx * rand(0.5, 2) + rand(-0.8, 0.8), rand(0, 1.6), h.nz * rand(0.5, 2) + rand(-0.8, 0.8), rand(0.3, 0.6), 0.04, 0.03, 0.8, 0.9, 0.95, 0.9, 11, 0.2, Y - 1.4); this.snd.impact('glass', X, Y, Z); }
    }
    if (h.what === 'car') {
      const c = h.car;
      if (h.kind === 'metal' && near) { S.hole(x, y, z, h.nx, h.ny, h.nz, 1, w.pel ? 0.045 : 0.065, c); fx.sparks(x, y, z, 4, 3.5); this.snd.impact('metal', x, y, z); }
      this.hurtCar(c, dmg * (by === 'cop' || by === 'thug' ? 0.45 : w.id === 'sniper' ? 0.15 : 0.12), by);     // 子弹打车：手枪三四十发、步枪近三十发才会着火
      return 0;
    }
    if (h.what === 'boat') { if (near) { fx.sparks(x, y, z, 4, 3.5); this.snd.impact('metal', x, y, z); } if (h.boat && h.boat.damage) h.boat.damage(dmg * 0.4, G); return 0; }
    if (h.what === 'mark') return by === 'player' ? h.mark.hit(h, dmg, w) || 0 : 0;
    if (h.what === 'shark') { this.snd.impact('flesh', x, y, z); if (G.shark.hit) G.shark.hit(dmg); return 1; }
    if (h.what === 'char') {
      if (near) { this.snd.impact('flesh', x, y, z); for (let i = 0; i < 4; i++) fx.soft.emit(x, y, z, -dx * rand(0.2, 1) + rand(-0.4, 0.4), rand(-0.1, 0.6), -dz * rand(0.2, 1) + rand(-0.4, 0.4), rand(0.25, 0.45), 0.06, 0.30, 0.42, 0.10, 0.09, 0.5, 1.5, 3); }
      return this.hurtChar(h.ch, dmg, { dx, dz, by, head: h.head, kind: 'shot' });
    }
    return 0;
  }
  hurtCar(c, d, by) {
    const G = this.G;
    if (by === 'player') { c.hitByPlayer = G.clock; if (c.ai && c.ai.police) this.crime('shootcop'); }
    c.damage(d * (c === G.playerCar ? 1.2 : c.takeMul || 1), G);
    if (c.ai && !c.ai.police && !c.ai.mode) this.scareCar(c, 10);
  }

  // ---------- 受伤、死亡 ----------
  hurtChar(ch, dmg, o = {}) {
    const G = this.G;
    if (ch === G.player) { G.hurt(dmg, { x: ch.x - (o.dx || 0) * 5, z: ch.z - (o.dz || 0) * 5, armor: true }); return 1; }
    if (ch.kind === 'giver' || ch.slain || ch.safe || (ch.gm && ch.gm.boss) || (ch.kind === 'passenger' && !(ch.car && ch.car.ai))) return 0;     // 联系人、任务里的乘客打不伤
    if (ch.prey) return ch.prey.hurt(ch, dmg * (o.head ? 3 : 1), o);      // 悬赏的人：打到服软就不打了
    const cop = ch.kind === 'cop', mine = o.by === 'player', dx = o.dx || 0, dz = o.dz || 0, p = G.playerPos;
    ch.hp -= dmg * (o.head ? 5 : 1) * (cop ? 0.8 : 1);
    if (ch.hp <= 0) { this.kill(ch, o); return 3; }
    if (mine && ch.kind !== 'thug' && !(o.kind === 'shot' && ch.shotN === this.shotN)) { if (o.kind === 'shot') ch.shotN = this.shotN; this.crime(cop ? 'shootcop' : o.kind === 'melee' ? 'assault' : 'shootped'); }      // 霰弹一枪好几颗，只算一次
    if (ch.state === 'seated') { if (ch.car && ch.car.ai && !ch.car.ai.police) this.scareCar(ch.car, 12); return o.head ? 2 : 1; }
    if (ch.kind === 'clerk') { G.rooms.staff.hurt(ch); return o.head ? 2 : 1; }
    if (ch.state === 'down') return 1;
    if (ch.gm) { G.gang.hurt(ch, o, dmg); return o.head ? 2 : 1; }
    if (o.down || (o.kind === 'shot' && chance(cop ? 0.10 : 0.3))) knockDown(ch, dx * 2.4, dz * 2.4, o.down ? 2 : 1.2, rand(1.6, 2.6));
    else if (!cop && ch.state !== 'fight' && (ch.kind === 'thug' || (o.kind === 'melee' && chance(0.4) && this.w.kind === 'melee'))) { ch.state = 'fight'; ch.timer = rand(10, 18); ch.cd = rand(0.2, 0.7); ch.vx = dx * 1.5; ch.vz = dz * 1.5; }
    else if (!cop && ch.state !== 'fight') { ch.vx += dx * 1.5; ch.vz += dz * 1.5; flee(ch, p.x, p.z, rand(7, 12)); if (ch.state === 'flee') ch.panic = 1; }
    if (cop) ch.stag = 0.45;
    if (o.kind === 'melee') this.scare(ch.x, ch.z, 14, 0.7);
    return o.head ? 2 : 1;
  }
  kill(ch, o = {}) {
    const G = this.G, mine = o.by === 'player', cop = ch.kind === 'cop', car = ch.state === 'seated' ? ch.car : null;
    ch.slain = true; ch.hp = 0; ch.aiming = false; ch.atk = 0; ch.fightT = 0;
    if (ch.kind === 'clerk') G.rooms.staff.killed(ch);
    if (car) {
      // 死在驾驶座上：人趴在方向盘上，车慢慢滑停
      if (car.driver === ch && car !== G.playerCar) { car.ai = null; car.siren = false; car.ctl.thr = 0; car.ctl.steer = rand(-0.3, 0.3); car.ctl.hb = false; if (car.kind === 'police') car.kind = 'traffic'; }
    } else {
      const k = o.kind === 'blast' ? 1 : 2.2;
      if (ch.state !== 'down') knockDown(ch, (o.vx ?? (o.dx || 0) * k), (o.vz ?? (o.dz || 0) * k), o.vy ?? 1.1, 28); else ch.timer = 28;
      // 掉在地上的东西
      if (ch.gm) G.gang.killed(ch, mine);
      else if (mine || cop) { if (cop) this.drop('ammo', ch.x, ch.y, ch.z, { id: 'pistol', n: 15 }); else if (chance(0.75)) this.drop('cash', ch.x, ch.y, ch.z, { n: Math.round(rand(12, 70)) }); }
    }
    ch.wp = null;
    if (mine && ch.kind !== 'thug') this.crime(cop ? 'killcop' : 'killped');
    const i = G.traffic.officers.indexOf(ch); if (i >= 0) G.traffic.officers.splice(i, 1);
  }
  crime(type) { this.G.crime(type); }

  // ---------- 动静：枪声把人吓跑，司机踩油门 ----------
  alarm(x, z, R) {
    const G = this.G;
    if (this.noiseT > 0) return; this.noiseT = 0.35;
    this.scare(x, z, R, 1); G.gang.noise(x, z, R * 0.8);
    for (const c of G.cars) if (c.ai && !c.ai.police && !c.ai.mode && c.driver && d2(c.x, c.z, x, z) < R * R * 0.45 && chance(0.6)) this.scareCar(c, rand(6, 11));
    this.crime('gunfire');
  }
  scare(x, z, R, k) {
    if (this.G.rooms.staff) this.G.rooms.staff.panic(x, z, Math.min(R, 22));
    for (const o of this.G.chars) if (o.kind === 'ped' && o.state !== 'fight' && d2(o.x, o.z, x, z) < R * R && chance(k)) flee(o, x + rand(-3, 3), z + rand(-3, 3), rand(6, 12)); else if (o.prey) o.prey.spook(x, z);
  }
  scareCar(c, t) { const ai = c.ai; if (!ai || ai.police || ai.mode) return; if (!(ai.scared > 0)) { ai.offT = 0; ai.fast = rand(15, 21); } ai.scared = Math.max(ai.scared || 0, t); }

  // ---------- 换弹 ----------
  reload() {
    const w = this.w, a = this.ammo(), ch = this.G.player;
    if (!a || this.rel > 0 || a.m >= w.mag || this.sw > 0) return;
    if (a.a <= 0) { if (this.noAmmo !== this.cur) { this.noAmmo = this.cur; this.G.hud.toast(`${w.cn}没有子弹了`, 'warn'); } return; }
    this.noAmmo = null; this.rel = 0.0001; ch.relN = w.shell ? 1 : 0; ch.rel = 0.001; this.hip = Math.min(this.hip, 0.3);
    this.snd.reload(w.shell ? 'shell' : 'mag', w.rel);
  }
  relTick(dt, on, fire) {
    const w = this.w, a = this.ammo(), ch = this.G.player;
    if (this.ejectT > 0 && (this.ejectT -= dt) <= 0) { const g = ch.gunM, ej = w.hold && w.hold.ej; if (g && ch.gunOn && ej) this.shots.casing(g[0] * ej[0] + g[4] * ej[1] + g[8] * ej[2] + g[12], g[1] * ej[0] + g[5] * ej[1] + g[9] * ej[2] + g[13], g[2] * ej[0] + g[6] * ej[1] + g[10] * ej[2] + g[14], -g[0] * 2, 1.8, -g[2] * 2, w.shell ? 0.010 : 0.007, w.shell ? 0.055 : 0.06); }
    if (this.autoRel > 0 && (this.autoRel -= dt) <= 0 && w.kind === 'gun' && a && a.m <= 0) this.reload();
    if (this.rel <= 0) { ch.rel = 0; return; }
    if (!on || w.kind !== 'gun') { this.rel = 0; ch.rel = 0; return; }
    this.rel += dt / w.rel; ch.rel = Math.min(0.999, this.rel);
    if (this.rel < 1) return;
    if (w.shell) { a.m++; a.a--; if (a.m < w.mag && a.a > 0 && !fire) { this.rel = 0.12; this.snd.reload('shell', w.rel); return; } this.snd.pump(0.02); this.cool = 0.35; }
    else { const n = Math.min(w.mag - a.m, a.a); a.m += n; a.a -= n; }
    this.rel = 0; ch.rel = 0; this.G.persist();
  }

  // ---------- 近战 ----------
  strike() {
    const G = this.G, ch = G.player, w = this.w, t = this.nearest(3.2, 1.9);
    ch.atk = 0.001; ch.atkK = w.id === 'fist' ? 'punch' : w.id; ch.atkHand = w.id === 'fist' ? (this.combo = -this.combo) : 0; ch.fightT = 3.2; this.didHit = false;
    // 附近有人就转向他，没有就朝镜头的方向
    ch.aimH = t ? atan2(t.x - ch.x, t.z - ch.z) : hypot(ch.vx, ch.vz) > 1 ? ch.h : G.cam.yaw; ch.aimP = 0; this.tgt = t;
    this.snd.swing(w.id === 'bat' ? 1.1 : w.id === 'knife' ? 1.5 : 0.7);
  }
  nearest(R, cone) {
    const G = this.G, ch = G.player, yaw = G.cam.yaw; let best = null, bs = 1e9;
    for (const o of G.chars) {
      if (o === ch || !o.visible || o.state === 'seated' || o.slain || o.kind === 'giver' || Math.abs(o.y - ch.y) > 1.4) continue;
      const d = hypot(o.x - ch.x, o.z - ch.z); if (d > R) continue;
      const a = Math.abs(wrap(atan2(o.x - ch.x, o.z - ch.z) - yaw)); if (a > cone && d > 1) continue;
      const s = d + a * 0.8 + (o.state === 'down' ? 1.2 : 0); if (s < bs) { bs = s; best = o; }
    }
    return best;
  }
  atkTick(dt, on) {
    const G = this.G, ch = G.player, w = this.w, thr = ch.atkK === 'throw', T0 = thr ? WEAPONS.grenade.time : w.time || 0.5, a0 = ch.atk;
    ch.atk += dt / T0;
    if (thr) { if (a0 < 0.52 && ch.atk >= 0.52) this.toss(); }
    else {
      const t = this.tgt; if (t && ch.atk < w.hit) ch.aimH = dampAngle(ch.aimH, atan2(t.x - ch.x, t.z - ch.z), 12, dt);
      if (a0 < w.hit && ch.atk >= w.hit) this.land(w);
    }
    if (ch.atk >= 1) { ch.atk = 0; this.cool = 0.04; }
  }
  // 挥到位的那一下：正前方够得着的人，或者车、墙
  land(w) {
    const G = this.G, ch = G.player, h = ch.aimH, s = sin(h), c = cos(h); let best = null, bd = w.reach;
    for (const o of G.chars) {
      if (o === ch || !o.visible || o.state === 'seated' || o.kind === 'giver' || Math.abs(o.y - ch.y) > 1.5) continue;
      let ox = o.x, oz = o.z; if (o.state === 'down') { ox -= sin(o.h) * 0.8; oz -= cos(o.h) * 0.8; }
      const dx = ox - ch.x, dz = oz - ch.z, d = hypot(dx, dz) - 0.12; if (d > bd || (d > 0.5 && (dx * s + dz * c) / (hypot(dx, dz) || 1) < 0.55)) continue;
      bd = d; best = o;
    }
    if (best) {
      const y = best.y + 1.3; this.snd.punch(best.x, y, best.z, w.id === 'bat' ? 1.3 : 0.9);
      const r = this.hurtChar(best, w.dmg * rand(0.85, 1.15), { dx: s, dz: c, by: 'player', kind: 'melee', down: w.id === 'bat' ? chance(0.75) : w.id === 'fist' ? chance(0.22) : chance(0.3) });
      this.hud.hit(r || 1); G.shake = Math.min(1, G.shake + 0.12); return;
    }
    const y = ch.y + 1.15, H = this.trace(ch.x, y, ch.z, s, -0.08, c, w.reach + 0.15, { skip: ch });
    if (H.what === 'car') { this.hurtCar(H.car, w.id === 'bat' ? 9 : 3, 'player'); if (w.id !== 'fist') G.fx.sparks(H.x, H.y, H.z, 4, 2.5); this.snd.impact(H.kind === 'glass' ? 'glass' : 'metal', H.x, H.y, H.z); if (H.kind === 'glass' && w.id === 'bat') this.shots.hole(H.x, H.y, H.z, H.nx, H.ny, H.nz, 2, 0.16, H.car); if (H.car.driver && H.car.driver !== ch && H.car.ai) this.scareCar(H.car, 8); G.shake += 0.1; }
    else if (H.what === 'world') { this.snd.impact('stone', H.x, H.y, H.z); G.fx.dust(H.x, H.y - 0.2, H.z, 0.6, 0.58, 0.55, 1); }
  }

  // ---------- 手雷、火箭弹 ----------
  aimVel() {
    const p = this.pt, ch = this.G.player, e = this.G.camera.matrixWorld.elements, x = ch.x - cos(ch.aimH) * 0.18, z = ch.z + sin(ch.aimH) * 0.18, y = ch.y + 1.75;
    const up = clamp(-e[9], -0.5, 0.9), D = hypot(p.x - x, p.z - z), v = clamp(9 + Math.min(D, 34) * 0.32, 8, 19), a = up * 0.9 + 0.38, dx = (p.x - x) / (D || 1), dz = (p.z - z) / (D || 1);
    return { x: x + dx * 0.35, y, z: z + dz * 0.35, vx: dx * cos(a) * v, vy: sin(a) * v, vz: dz * cos(a) * v };
  }
  toss() {
    const a = this.S.own.grenade; if (!a || a.m <= 0) return;
    a.m = 0; if (a.a > 0) { a.a--; a.m = 1; }
    this.look(); const v = this.aimVel(); this.nades.push(Object.assign(v, { t: 2.7, rx: rand(0, 6), ry: rand(0, 6), w: rand(6, 14), by: 'player' }));
    this.snd.swing(0.9); this.snd.warm('grenade'); this.G.persist();
    if (!a.m) { delete this.S.own.grenade; const id = this.has(this.last) && this.last !== 'grenade' ? this.last : 'fist'; setTimeout(() => this.cur === 'grenade' && !this.S.own.grenade && this.select(id), 320); }
  }
  launch(o, dx, dy, dz, ch) { this.rockets.push({ x: o[0], y: o[1], z: o[2], dx, dy, dz, v: 26, t: 6, by: 'player', from: ch }); this.G.fx.smoke(o[0] - dx * 1.4, o[1] - dy, o[2] - dz * 1.4, 0.2, 0.8); this.G.fx.smoke(o[0] - dx * 1.8, o[1], o[2] - dz * 1.8, 0.2, 1); }
  // 一步抛物线运动：碰到东西弹开
  hop(n, dt) {
    n.vy -= 12.5 * dt; let L = hypot(n.vx, n.vy, n.vz) * dt; if (L < 1e-4) return;
    const l = hypot(n.vx, n.vy, n.vz), dx = n.vx / l, dy = n.vy / l, dz = n.vz / l, h = this.trace(n.x, n.y, n.z, dx, dy, dz, L + 0.05, { skip: n.by === 'player' ? this.G.player : n.from || null });
    if (h.what && h.what !== 'water') {
      const t = Math.max(0, h.t - 0.05); n.x += dx * t; n.y += dy * t; n.z += dz * t;
      const vn = n.vx * h.nx + n.vy * h.ny + n.vz * h.nz, e = 0.38, f = 0.72; n.vx = (n.vx - vn * h.nx) * f - vn * h.nx * e; n.vy = (n.vy - vn * h.ny) * f - vn * h.ny * e; n.vz = (n.vz - vn * h.nz) * f - vn * h.nz * e;
      n.x += h.nx * 0.03; n.y += h.ny * 0.03; n.z += h.nz * 0.03; n.w *= 0.6; if (hypot(n.vx, n.vy, n.vz) < 0.7) { n.vx = n.vz = n.vy = 0; n.rest = true; }
      return Math.abs(vn);
    }
    n.x += dx * L; n.y += dy * L; n.z += dz * L;
    const gy = groundAt(n.x, n.z, false, n.y + 0.6) + 0.04; if (n.y < gy) { n.y = gy; if (n.vy < 0) n.vy *= -0.3; }     // 不会掉到地面以下
    const w = waterAt(n.x, n.z); if (n.y < w) { if (!n.wet) { n.wet = true; if (this.G.onSplash) this.G.onSplash(n.x, w, n.z, 0.25); } n.vx *= 0.9; n.vz *= 0.9; n.vy = Math.max(n.vy, -1.2); }
    return 0;
  }
  flying(dt) {
    const G = this.G;
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const n = this.nades[i]; n.t -= dt; n.rx += n.w * dt; n.ry += n.w * 0.6 * dt;
      if (!n.rest) { const v = this.hop(n, dt); if (v > 1.2) this.snd.bounce(n.x, n.y, n.z, v); } else { const g = groundAt(n.x, n.z, false, n.y) + 0.04; if (n.y - g > 0.1) n.rest = false; }
      if (n.t <= 0) { this.nades.splice(i, 1); this.explode(n.x, n.y, n.z, n.by === 'player' ? { by: n.by, r: 8.5, dmg: 170 } : { by: n.by, r: 6.5, dmg: 95 }); }
    }
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]; r.t -= dt; r.v = Math.min(62, r.v + 90 * dt); r.dy -= 0.012 * dt; const L = r.v * dt, h = this.trace(r.x, r.y, r.z, r.dx, r.dy, r.dz, L + 0.2, { skip: r.from });
      const n = Math.ceil(L / 0.5); for (let k = 0; k < n; k++) { const f = L * k / n; G.fx.soft.emit(r.x + r.dx * f, r.y + r.dy * f, r.z + r.dz * f, rand(-0.3, 0.3), rand(0, 0.5), rand(-0.3, 0.3), rand(0.7, 1.4), 0.22, 1.1, 0.78, 0.78, 0.80, 0.42, -0.1, 0.8); }
      G.fx.glow.emit(r.x - r.dx * 0.3, r.y, r.z - r.dz * 0.3, 0, 0, 0, 0.05, 0.8, 0.4, 1, 0.6, 0.2, 0.9);
      if (h.what || r.t <= 0) { this.rockets.splice(i, 1); this.explode(r.x + r.dx * Math.max(0, h.t - 0.25), r.y + r.dy * Math.max(0, h.t - 0.25), r.z + r.dz * Math.max(0, h.t - 0.25), { by: r.by, r: 9, dmg: 230, hit: h.car || (h.ch && h.ch.car) }); continue; }
      r.x += r.dx * L; r.y += r.dy * L; r.z += r.dz * L;
    }
  }
  // 爆炸：炸人、炸车。o.car 是自己爆炸的那辆车
  explode(x, y, z, o = {}) {
    const G = this.G, R = o.r || 8, cam = G.camera.position, dc = hypot(x - cam.x, y - cam.y, z - cam.z);
    if (dc < 300) G.fx.explosion(x, y, z);
    this.snd.play('boom', x, y, z, 1); G.shake = Math.min(2, G.shake + Math.max(0, 1.7 - dc / 28));
    const w = waterAt(x, z); if (w > -90 && y < w + 1.5 && G.onSplash) { G.onSplash(x, w, z, 2.2); }
    const open = (tx, ty, tz) => { const dx = tx - x, dy = ty - y - 0.5, dz = tz - z, l = hypot(dx, dy, dz) || 1; rayWorld(x, y + 0.5, z, dx / l, dy / l, dz / l, l, WR); return WR.kind === '' || WR.t > l - 0.6 ? 1 : 0.2; };
    for (const ch of G.chars.slice()) {
      if (ch.state === 'seated') { if (ch.car && ch.car !== G.playerCar) continue; if (ch === G.player) continue; }
      const dx = ch.x - x, dy = ch.y + 0.9 - y, dz = ch.z - z, d = hypot(dx, dy, dz); if (d > R) continue;
      const k = (1 - d / R) * open(ch.x, ch.y + 1, ch.z), l = hypot(dx, dz) || 1, nx = dx / l, nz = dz / l, dmg = (o.dmg || 150) * k;
      if (ch === G.player) { if (G.state === 'play') G.hurt(dmg * (o.car ? 0.5 : 0.6), { x, z, armor: true }); if (G.state !== 'play' && ch.state !== 'down') continue; if (k > 0.12) { knockDown(ch, nx * 9 * k, nz * 9 * k, 3 + 5 * k, 1.4); } continue; }
      if (ch.kind === 'giver') { continue; }
      if (k > 0.1) knockDown(ch, nx * 9 * k, nz * 9 * k, 3 + 5 * k, 2.6);
      this.hurtChar(ch, dmg, { dx: nx, dz: nz, by: o.by, kind: 'blast' });
    }
    for (const c of G.cars) {
      if (c === o.car || !c.active) continue;
      const d = hypot(c.x - x, c.y + 0.5 - y, c.z - z), RR = R + 1; if (d > RR) continue;
      const k = (1 - d / RR), l = hypot(c.x - x, c.z - z) || 1, nx = (c.x - x) / l, nz = (c.z - z) / l;
      c.wake(); c.vx += (nx * 11 * k) / c.t.mass; c.vz += (nz * 11 * k) / c.t.mass; c.av += (Math.random() - 0.5) * 3 * k; if (o.by === 'player') c.hitByPlayer = G.clock;
      c.damage((o.car ? 65 : (o.dmg || 150) * 0.9) * k * (c === G.playerCar ? 1.4 : 1), G);
      if (c === o.hit && !c.dead) { c.damage(c.t.hp * (c === G.playerCar ? 0.6 : 2), G); if (c.dead) c.fire = 0.12; }     // 火箭弹直接命中：当场炸掉
      if (c.ai && !c.ai.police && !c.ai.mode) this.scareCar(c, 10);
    }
    if (G.boats) for (const c of G.boats) {
      if (c === o.car || c.gone || c.t.fixed) continue;
      const d = Math.max(0, hypot(c.x - x, c.y + 0.5 - y, c.z - z) - c.t.len * 0.3), RR = R + 1; if (d > RR) continue;
      const k = 1 - d / RR, l = hypot(c.x - x, c.z - z) || 1;
      c.wake(); c.vx += ((c.x - x) / l) * 9 * k / Math.max(0.5, c.t.mass); c.vz += ((c.z - z) / l) * 9 * k / Math.max(0.5, c.t.mass); if (o.by === 'player') c.hitByPlayer = G.clock;
      c.damage((o.car ? 65 : (o.dmg || 150) * 0.9) * k, G);
    }
    for (const q of this.props.slice()) { const d = Math.max(0, hypot(q.x - x, q.y + 0.6 - y, q.z - z) - 0.8); if (d < R) q.hurt((o.dmg || 150) * (1 - d / R) * 2); }
    if (G.shark && G.shark.blast) G.shark.blast(x, z, R);
    this.scare(x, z, 75, 1);
    if (!o.car) for (let i = 0; i < 4; i++) this.shots.hole(x + rand(-1.5, 1.5), groundAt(x, z, false, y) + 0.01, z + rand(-1.5, 1.5), 0, 1, 0, 0, rand(0.2, 0.5));
    if (o.by === 'player' && G.state === 'play') this.crime('explode');
  }
  // 手雷会落在哪：画一串小点
  preview(on) {
    const m = this.dots; if (!on) { m.visible = false; return; }
    const n = Object.assign({ w: 0, by: 'player' }, this.aimVel()); let k = 0;
    for (let i = 0; i < 72 && k < 30; i++) { this.hop(n, 1 / 30); if (i % 3 === 0) { const s = 0.035 + 0.0022 * hypot(n.x - this.G.camera.position.x, n.z - this.G.camera.position.z); M4.makeScale(s, s, s).setPosition(n.x, n.y, n.z); m.setMatrixAt(k++, M4); } if (n.rest) break; }
    m.count = k; m.visible = k > 0; m.instanceMatrix.needsUpdate = true;
  }

  // ---------- 掉在地上的东西 ----------
  drop(kind, x, y, z, o) { if (this.drops.length > 22) this.drops.shift(); const a = rand(0, 6.28); this.drops.push(Object.assign({ kind, x: x + sin(a) * 0.5, z: z + cos(a) * 0.5, y: groundAt(x, z, true, y + 0.3), t: 90, a: rand(0, 6) }, o)); }
  dropTick(dt) {
    const G = this.G, ch = G.player, ok = G.state === 'play' && !G.playerCar;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i]; d.t -= dt; d.age = (d.age || 0) + dt;
      if (d.t <= 0) { this.drops.splice(i, 1); continue; }
      if (!ok || d.age < 0.6 || d2(d.x, d.z, ch.x, ch.z) > 1.5 || Math.abs(d.y - ch.y) > 1.2) continue;
      if (d.kind === 'cash') { G.addMoney(d.n); G.hud.toast(`捡到 ${fmtMoney(d.n)}`); G.sfx.cash(); }
      else if (d.kind === 'armor') { if (this.armor >= 100) continue; this.setArmor(this.armor + d.n); G.hud.toast('捡到防弹衣'); G.sfx.door(); }
      else {
        const w = WEAPONS[d.id], had = this.has(d.id);
        if (d.kind === 'ammo' && !had && !d.gun) { this.give(d.id, 0); } else if (!this.give(d.id, d.n || 0, had)) { continue; }
        if (had) G.hud.toast(`${w.cn}子弹 +${d.n}`); this.snd.draw(true);
      }
      this.drops.splice(i, 1);
    }
  }

  // ---------- 警察：一颗星只抓人；两颗星以上才掏枪，准头不高 ----------
  // 返回 true 表示这一帧的移动这里管了
  cop(ch, dt) {
    const G = this.G, stars = Math.floor(G.wanted), p = G.playerPos;
    if (ch.stag > 0) ch.stag -= dt;
    if (stars < 2 || G.state !== 'play') { ch.aiming = false; if (ch.wp && stars < 2) ch.wp = null; return false; }
    const dx = p.x - ch.x, dz = p.z - ch.z, dy = p.y - ch.y, d = hypot(dx, dz);
    ch.seeT = (ch.seeT || 0) - dt;
    if (ch.seeT <= 0) { ch.seeT = rand(0.25, 0.4); ch.see = d < 42 && Math.abs(dy) < 9 && !losBlocked(ch.x, ch.z, p.x, p.z) && this.clear(ch, p); }
    ch.wp = WEAPONS.pistol;
    if (!ch.see || ch.swim) { ch.aiming = false; return false; }
    // 贴身了就抓人
    if (d < 2.4 && !G.playerCar && !G.player.aiming) { ch.aiming = false; return false; }
    ch.aiming = true; ch.aimH = dampAngle(ch.aimH ?? ch.h, atan2(dx, dz), 9, dt); ch.aimP = damp(ch.aimP || 0, atan2(dy + (G.playerCar ? 0.9 : 1.2) - 1.45, d), 9, dt);
    const keep = stars >= 4 ? 8 : 11, go = d > keep ? 3.0 : 0;
    const [gx, gz] = toward(ch, p.x, p.z); moveChar(ch, gx, gz, go, dt, 8); if (!go) ch.h = dampAngle(ch.h, atan2(dx, dz), 7, dt);
    ch.shT = (ch.shT ?? rand(0.6, 1.4)) - dt;
    if (ch.shT <= 0 && !(ch.stag > 0) && ch.anim && ch.anim.aimk > 0.8) {
      ch.shT = rand(0.9, 2.0) - stars * 0.09;
      const v = hypot(G.playerVel.x, G.playerVel.z), acc = clamp(0.33 - d * 0.009 - v * 0.032 - (G.playerCar ? 0.07 : 0) + stars * 0.015, 0.04, 0.34);
      this.npcShot(ch, WEAPONS.pistol, { acc, dmg: rand(4, 7), by: 'cop', ty: p.y + (G.playerCar ? 0.95 : G.player.state === 'down' ? 0.2 : 1.15) });
      this.scare(ch.x, ch.z, 40, 0.8);
    }
    return true;
  }
  // 警察、打手朝你开一枪：acc 打中的机会，打偏的从身边飞过去；ty 瞄多高
  npcShot(ch, w, { acc, dmg, by, ty, hull = 7, wide = 1 }) {
    const G = this.G, p = G.playerPos, dx = p.x - ch.x, dz = p.z - ch.z, l0 = hypot(dx, dz) || 1, mz = this.muzzle(ch, w), ok = chance(acc), miss = ok ? 0 : rand(0.55, 1.3) * wide * (chance(0.5) ? 1 : -1), own = ch.gm && ch.gm.boat;
    let ux = p.x - dz / l0 * miss - mz[0], uy = ty + (ok ? 0 : rand(-0.3, 0.7) * wide) - mz[1], uz = p.z + dx / l0 * miss - mz[2]; const l = hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    for (let i = 0; i < (w.pel ? 5 : 1); i++) {
      // 霰弹：第一颗算伤害，其余几颗只是看得见的弹着点
      const u = i ? scatter(ux, uy, uz, 0.05) : [ux, uy, uz], h = this.trace(mz[0], mz[1], mz[2], u[0], u[1], u[2], 90, { skip: ch, car: own });
      this.shots.tracer(mz[0], mz[1], mz[2], h.x, h.y, h.z, 0.014);
      if (h.what === 'char' && (i || h.ch !== G.player)) continue;      // 打偏了也不伤路人
      this.impact(h, u[0], u[1], u[2], w, by, h.what === 'char' ? dmg : h.what === 'car' ? hull : 5);
    }
    ch.kick = Math.min(1.4, w.kick); this.shots.flash(mz[0], mz[1], mz[2], ux, uy, uz, w.pel ? 1.4 : 0.9); this.snd.play(w.id, mz[0], mz[1], mz[2], 0.8);
  }
  clear(ch, p) { const x = ch.x, y = ch.y + 1.5, z = ch.z, dx = p.x - x, dy = p.y + 1.2 - y, dz = p.z - z, l = hypot(dx, dy, dz) || 1; rayWorld(x, y, z, dx / l, dy / l, dz / l, l, WR); return WR.kind === '' || WR.t > l - 0.9; }

  // ---------- 路人还手 ----------
  brawl(ch, dt) {
    const G = this.G, p = G.playerPos, dx = p.x - ch.x, dz = p.z - ch.z, d = hypot(dx, dz);
    ch.fightT = 0.5; ch.timer -= dt; ch.aimH = atan2(dx, dz); ch.aimP = 0;
    if (ch.timer <= 0 || d > 22 || G.state !== 'play' || G.playerCar || ch.hp < 28 || (this.w.kind === 'gun' && G.player.aiming)) { ch.fightT = 0; ch.atk = 0; ch.state = 'flee'; ch.timer = rand(6, 10); ch.fx = p.x; ch.fz = p.z; return; }
    if (ch.atk > 0) {
      const a0 = ch.atk; ch.atk += dt / 0.52; moveChar(ch, dx, dz, 0, dt);
      if (a0 < 0.38 && ch.atk >= 0.38 && d < 1.55 && G.player.state === 'player') { this.snd.punch(p.x, p.y + 1.4, p.z, 0.9); G.hurt(rand(4, 8), { x: ch.x, z: ch.z, armor: true }); G.shake = Math.min(1, G.shake + 0.2); }
      if (ch.atk >= 1) { ch.atk = 0; ch.cd = rand(0.35, 1.1); }
    } else if (d < 1.25) { moveChar(ch, dx, dz, 0, dt); ch.h = dampAngle(ch.h, atan2(dx, dz), 8, dt); if ((ch.cd -= dt) <= 0) { ch.atk = 0.001; ch.atkK = 'punch'; ch.atkHand = chance(0.5) ? 1 : -1; } }
    else { const [gx, gz] = toward(ch, p.x, p.z); moveChar(ch, gx, gz, d < 3 ? 2.4 : 4.6, dt, 9); }
  }

  // ---------- 武器轮盘：按住 Q 打开，鼠标往哪边推就选哪个；轻点一下换回上一把 ----------
  wheelTick(dt, st) {
    if (st.wheel && !this.wheelT) { this.wheelT = 0.001; this.wx = this.wy = 0; this.pickId = this.cur; }
    if (this.wheelT) {
      this.wheelT += dt / (this.wheel ? 0.2 : 1);
      if (!this.wheel && this.wheelT > 0.16) { this.wheel = true; this.hud.openWheel(true); }
      if (this.wheel) { this.wx += st.lookX || 0; this.wy += st.lookY || 0; const l = hypot(this.wx, this.wy); if (l > 90) { this.wx *= 90 / l; this.wy *= 90 / l; } if (l > 26) this.pickId = this.hud.pick(this.wx, this.wy) || this.pickId; if (st.zoom) this.pickId = this.hud.step(this.pickId, st.zoom > 0 ? 1 : -1); }
      if (!st.wheel) { if (this.wheel) this.select(this.pickId); else if (this.has(this.last)) this.select(this.last !== this.cur ? this.last : this.cur === 'fist' ? this.cur : 'fist'); this.wheelT = 0; if (this.wheel) this.hud.openWheel(false); this.wheel = false; }
    }
  }

  // ---------- 画：手里的武器、地上的、飞着的 ----------
  render(dt) {
    const G = this.G, g = this.guns, cam = G.camera; g.begin();
    for (const ch of G.chars) {
      if (!ch.gunOn || !ch.wp || !ch.visible || ch.hideBody || ch.lodSkip) continue;
      if (ch.wp.id === 'grenade' && ch.atkK === 'throw' && ch.atk > 0.52) continue;
      g.put(ch.wp.id, ch.gunM, ch.wp === PHONE ? CASES[ch === G.player ? G.save.bag.case : ch.phc || 0][1] : undefined);
      if (ch.wp.id === 'rocket' && (ch !== G.player || (this.S.own.rocket && (this.S.own.rocket.m > 0 || this.rel > 0.5)))) { M4.fromArray(ch.gunM); M4.multiply(M5.makeTranslation(0, 0.115, 0.50)); g.put('shell', M4.elements); }
    }
    for (const n of this.nades) { M4.makeRotationX(n.rx).multiply(M5.makeRotationZ(n.ry)).setPosition(n.x, n.y, n.z); g.put('grenade', M4.elements); }
    for (const r of this.rockets) { Q.setFromUnitVectors(V.set(0, 0, 1), new T.Vector3(r.dx, r.dy, r.dz).normalize()); M4.makeRotationFromQuaternion(Q).setPosition(r.x, r.y, r.z); g.put('shell', M4.elements); }
    let nc = 0, nh = 0; const t = G.clock, col = this._c || (this._c = new T.Color());
    for (const d of this.drops) {
      if (d.t < 6 && Math.floor(d.t * 5) % 2) continue;
      if (d.kind === 'cash') { if (nc < 24) { M4.makeRotationY(d.a).setPosition(d.x, d.y + 0.03, d.z); this.cash.setMatrixAt(nc++, M4); } }
      else if (d.id) { M4.makeRotationY(d.a).multiply(M5.makeRotationZ(PI / 2)).setPosition(d.x, d.y + 0.035, d.z); g.put(d.id, M4.elements); }
      if (nh < 40) { const s = 0.75 + 0.06 * sin(t * 3 + d.a); M4.makeScale(s, 1, s).setPosition(d.x, d.y + 0.02, d.z); this.halo.setMatrixAt(nh, M4); d.kind === 'cash' ? col.setRGB(0.25, 0.75, 0.35) : col.setRGB(0.95, 0.62, 0.2); this.halo.setColorAt(nh++, col); }
    }
    this.cash.count = nc; this.cash.visible = nc > 0; if (nc) this.cash.instanceMatrix.needsUpdate = true;
    this.halo.count = nh; this.halo.visible = nh > 0; if (nh) { this.halo.instanceMatrix.needsUpdate = true; this.halo.instanceColor.needsUpdate = true; }
    g.end(); this.shots.update(dt, cam);
  }
  // 受伤时从哪边来的（界面上画一道红弧）
  from(x, z) { this.dirs.push({ x, z, t: 1 }); if (this.dirs.length > 4) this.dirs.shift(); }
  // 被捕、住院：手里的枪收起来
  reset() { const ch = this.G.player; this.rel = 0; ch.rel = 0; this.hip = 0; this.tog = false; ch.aiming = false; ch.atk = 0; ch.fightT = 0; ch.kick = 0; this.nades.length = this.rockets.length = 0; if (this.cur !== 'fist') this.select('fist'); }
}
const wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
// 在圆锥里随机偏一点
function scatter(dx, dy, dz, a) {
  const r = Math.sqrt(Math.random()) * Math.tan(a), q = Math.random() * 2 * PI, h = hypot(dx, dz) || 1e-6, lx = dz / h, lz = -dx / h, ux = dy * lz, uy = dz * lx - dx * lz, uz = -dy * lx, c = cos(q) * r, s = sin(q) * r;
  const x = dx + lx * c + ux * s, y = dy + uy * s, z = dz + lz * c + uz * s, l = hypot(x, y, z);
  return [x / l, y / l, z / l];
}
