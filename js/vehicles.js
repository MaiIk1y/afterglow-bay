// 载具：车型数据、写实车身模型（carmodel.js）、街机物理、车辆间碰撞
import { carModel, makeCarMat, setCarPaint, GLASS_MAT, wheelGeos, partMat, contactShadowMat, STYLES } from './carmodel.js';
import { collideCircle, groundAt } from './world.js';
import { waterAt } from './sea.js';
import { onTerrain } from './terrain.js';
import { hillH, hillSlope } from './hillroad.js';
import { chanSlope } from './channel.js';
import { clamp, damp, pick } from './util.js';
const T = window.THREE;

// 常见车漆：白、黑、银、灰最多，其次深蓝、红、米色等（跟真实街上的比例差不多）
const PAINTS = [0xe9e9e6, 0xe9e9e6, 0xf3f2ee, 0x16171a, 0x16171a, 0x24262a, 0xa4a9ae, 0xa4a9ae, 0x5b6066, 0x6e737a, 0x1f3556, 0x9e1b1b, 0x2c5aa0, 0xb8a98c, 0x2f4f3f, 0x5a4030, 0x7a1f2b, 0xd8661c];
const SPORT_PAINTS = [0xc8161d, 0xf2c014, 0xf06a10, 0x1d5fd0, 0x3aa856, 0x16171a, 0xf3f2ee, 0x8a8f96];
// style 对应 carmodel.js 里的外形，eng 对应 engine-audio.js 里的发动机声音；price 新车价（车行、手机网站、保险费都按它算）；
// len、wid 是车身尺寸（米），max 最高速（米/秒），wr 轮胎半径
export const VT = {
  pebble: { eng: 'i4', cn: '小石子', price: 8500, style: 'hatch', len: 3.9, wid: 1.76, max: 36, acc: 9, grip: 8.0, turn: 2.35, mass: 0.9, hp: 90 },
  lumen: { eng: 'i4', cn: '流明', price: 18000, style: 'sedan', len: 4.7, wid: 1.84, max: 43, acc: 10, grip: 7.6, turn: 2.15, mass: 1.2, hp: 110 },
  kestrel: { eng: 'v6s', cn: '红隼 GT', price: 68000, style: 'sports', len: 4.45, wid: 1.95, max: 62, acc: 15.5, grip: 7.2, turn: 2.25, mass: 1.1, hp: 100, paints: [0xc8161d, 0xf2c014, 0x1f9aa0, 0x16171a, 0xf3f2ee] },
  thunder: { eng: 'v8m', cn: '雷蹄', price: 46000, style: 'muscle', len: 4.9, wid: 1.98, max: 54, acc: 13.5, grip: 6.0, turn: 1.95, mass: 1.4, hp: 130, paints: [0x16171a, 0x9e1b1b, 0x1f3556, 0xd8661c, 0x2f4f3f, 0xf3f2ee] },
  taxi: { eng: 'i4', cn: '出租车', price: 15000, style: 'sedan', len: 4.7, wid: 1.84, max: 43, acc: 10, grip: 7.6, turn: 2.15, mass: 1.2, hp: 110, taxi: true, paints: [0xf0b417] },
  police: { eng: 'v8', cn: '巡逻警车', price: 60000, style: 'sedan', len: 4.8, wid: 1.88, max: 47, acc: 11.5, grip: 7.8, turn: 2.2, mass: 1.5, hp: 170, police: true, paints: [0xf3f2ee] },
  mule: { eng: 'v8', cn: '骡子皮卡', price: 28000, style: 'pickup', len: 5.2, wid: 2.0, max: 39, acc: 8.5, grip: 6.6, turn: 1.85, mass: 1.7, hp: 150 },
  hauler: { eng: 'diesel', cn: '货运厢车', price: 26000, style: 'van', len: 5.4, wid: 2.05, max: 33, acc: 7, grip: 6.2, turn: 1.75, mass: 2.2, hp: 180, paints: [0xf3f2ee, 0xe9e9e6, 0xa4a9ae, 0x1f3556, 0x9e1b1b] },
  // 新车：跑车和 SUV
  jiying: { eng: 'v10', cn: '疾影 SR', price: 320000, style: 'super', len: 4.6, wid: 2.02, max: 78, acc: 19, grip: 8.4, turn: 2.3, mass: 1.15, hp: 95, paints: SPORT_PAINTS },
  liuxing: { eng: 'v8f', cn: '流星 GT', price: 165000, style: 'gt', len: 4.75, wid: 1.96, max: 68, acc: 16.5, grip: 7.8, turn: 2.2, mass: 1.3, hp: 110, paints: [0x16171a, 0xa4a9ae, 0x1f3556, 0x9e1b1b, 0xf3f2ee, 0x2f4f3f] },
  haiyan: { eng: 'i4s', cn: '海燕 RS', price: 74000, style: 'roadster', len: 4.2, wid: 1.82, max: 60, acc: 15, grip: 8.6, turn: 2.5, mass: 0.95, hp: 85, paints: [0xc8161d, 0xf3f2ee, 0x1d5fd0, 0xf2c014, 0x16171a] },
  shanmao: { eng: 'v6', cn: '山猫', price: 42000, style: 'suv', len: 4.75, wid: 1.95, max: 46, acc: 10.5, grip: 7.0, turn: 1.95, mass: 1.8, hp: 150 },
  // 豪车
  yunhe: { eng: 'v12', cn: '云鹤', price: 280000, style: 'limo', len: 5.6, wid: 2.0, max: 60, acc: 12.5, grip: 7.2, turn: 1.9, mass: 2.0, hp: 190, paints: [0x0e0f12, 0x15233f, 0xf1efe9, 0x5a1420, 0x8c9095, 0x1f3a30] },
  yanyang: { eng: 'v8l', cn: '岩羊', price: 195000, style: 'boxy', len: 4.9, wid: 2.0, max: 52, acc: 12, grip: 7.0, turn: 1.95, mass: 2.1, hp: 220, paints: [0x4a5340, 0x16171a, 0xe9e7df, 0xa58a5c, 0x7d8288, 0x274a63] },
  baihong: { eng: 'v12s', cn: '白虹', price: 1650000, style: 'hyper', len: 4.68, wid: 2.06, max: 92, acc: 23, grip: 9.4, turn: 2.35, mass: 1.15, hp: 110, paints: [0xf4f4f2, 0x16171a, 0xe85f0c, 0x0f56b8, 0xc8161d, 0x9aa0a6] },
  hupo: { eng: 'i6', cn: '琥珀', price: 210000, style: 'cabrio', len: 4.95, wid: 1.97, max: 63, acc: 14.5, grip: 7.6, turn: 2.1, mass: 1.35, hp: 120, paints: [0x9b1c22, 0xf1efe9, 0x14284d, 0x2c4a3e, 0x16171a, 0xb08a4e] },
};
for (const k in VT) {
  const t = VT[k], st = STYLES[t.style];
  t.wr = st.wr;
  t.sporty = ['super', 'gt', 'roadster', 'sports', 'muscle', 'hyper', 'cabrio'].includes(t.style);
}
export const TRAFFIC_MIX = ['pebble', 'pebble', 'lumen', 'lumen', 'lumen', 'lumen', 'taxi', 'taxi', 'shanmao', 'shanmao', 'thunder', 'kestrel', 'liuxing', 'haiyan', 'jiying', 'mule', 'mule', 'hauler', 'yunhe', 'yanyang', 'hupo'];
export const PARK_MIX = ['pebble', 'pebble', 'lumen', 'lumen', 'lumen', 'shanmao', 'shanmao', 'thunder', 'kestrel', 'liuxing', 'haiyan', 'jiying', 'mule', 'mule', 'hauler', 'taxi', 'yunhe', 'yanyang', 'hupo'];
// 山上别墅门口停的车
export const RICH_MIX = ['yunhe', 'yunhe', 'yanyang', 'yanyang', 'yanyang', 'hupo', 'hupo', 'liuxing', 'liuxing', 'jiying', 'haiyan', 'shanmao', 'baihong'];
export const randomPaint = type => pick(VT[type].paints || PAINTS);
// 新车能选哪些颜色（车行、手机网站）
const STOCK = [0xf3f2ee, 0xa4a9ae, 0x5b6066, 0x16171a, 0x1f3556, 0x2c5aa0, 0x9e1b1b, 0x2f4f3f, 0xb8a98c, 0xd8661c];
export const paintsOf = type => VT[type].paints || STOCK;
// 车行喷漆：换成别的颜色；出租车、警车这类固定涂装就从普通色里挑
export const respray = (type, cur) => {
  const own = (VT[type].paints || PAINTS).filter(p => p !== cur);
  return pick(own.length ? own : PAINTS.filter(p => p !== cur));
};

// 警灯：红蓝两块，闪烁时自发光（不参与色调映射，亮的时候就是纯色）
const POL_R = new T.MeshBasicMaterial({ color: 0xff2020, toneMapped: false });
const POL_B = new T.MeshBasicMaterial({ color: 0x2050ff, toneMapped: false });
const POL_GEO = new T.BoxGeometry(0.5, 0.1, 0.24);
export function flashPolice(t, active) {
  const on = Math.floor(t * 6) % 2 === 0;
  POL_R.color.setRGB(active && on ? 1 : 0.18, 0.02, 0.02);
  POL_B.color.setRGB(0.02, 0.05, active && !on ? 1 : 0.18);
}
// 夜里车灯亮度（main.js 每帧设置）
export const CAR_LIGHT = { night: 0 };

const BRAKE = 26, COAST = 2.2, REV_MAX = 11, DRAG = 0.0009, GRAV = 19, WALL_MU = 0.4;
const tmpP = { x: 0, z: 0 }, SL = [0, 0];
let carId = 0;
// 漂移套件（见 Car.slide）：g 侧滑时还剩多少抓地力，max 最多甩开多少弧度，p 动力倍数
const KITS = { haiyan: { g: 1.6, max: 0.92, p: 1 }, kestrel: { g: 1.5, max: 0.92, p: 1 }, thunder: { g: 1.4, max: 0.95, p: 1.08 } };
export const kitOf = c => KITS[c.type] || { g: clamp(1.2 + c.t.grip * 0.045, 1.35, 1.6), max: 0.92, p: 1 };

export class Car {
  constructor(scene, type, paint) {
    this.id = ++carId;
    this.type = type;
    this.t = VT[type];
    this.paint = paint ?? randomPaint(type);
    this.model = carModel(type, this.t);
    this.mat = makeCarMat(this.paint);
    this.mesh = new T.Mesh(this.model.body, this.mat);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.rotation.order = 'YXZ';
    this.glass = new T.Mesh(this.model.glass, GLASS_MAT);
    this.mesh.add(this.glass);
    scene.add(this.mesh);
    if (this.t.police && this.model.bar) {
      const bar = this.model.bar;
      const r = new T.Mesh(POL_GEO, POL_R); r.position.set(0.3, bar.y, bar.z);
      const b = new T.Mesh(POL_GEO, POL_B); b.position.set(-0.3, bar.y, bar.z);
      this.mesh.add(r, b);
    }
    this.ctl = { thr: 0, steer: 0, hb: false };
    this.kind = 'parked';
    this.driver = null;
    this.ai = null;
    this.reset(0, 0, 0);
  }
  // y：大概的高度（路面高度）；高架桥上下的路靠它分开
  reset(x, z, h, y = 0) {
    this.x = x; this.z = z; this.h = h; this.y = groundAt(x, z, false, y);
    this.vx = 0; this.vz = 0; this.vy = 0; this.av = 0;
    this.steer = 0; this.vf = 0; this.slip = 0; this.spin = 0; this.sl = 0;
    this.roll = 0; this.troll = 0; this.pitch = 0; this.tpitch = 0; this.accP = 0;
    this.grounded = true; this.air = 0; this.lastImpact = 0;
    this.hp = this.t.hp; this.dead = false; this.fire = 0; this.exploded = false; this.flat = 0;
    this.sleep = true; this.active = true; this.siren = false;
    this.wet = 0; this.drowned = false;   // 掉进深水里多久了；发动机进水熄火
    this.ctl.thr = 0; this.ctl.steer = 0; this.ctl.hb = false;
    if (this.wreckGeo) { this.mat.userData.u.uWreck.value = 0; this.glass.visible = true; this.wreckGeo = false; }
    this.sync();
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  setPaint(p) { this.paint = p; setCarPaint(this.mat, p); }
  // 烧毁：车漆烧黑、车窗碎掉
  makeWreck() { this.wreckGeo = true; this.mat.userData.u.uWreck.value = 1; this.glass.visible = false; }
  wake() { this.sleep = false; }

  // 漂移套件（this.kit = { g 侧滑时的抓地力, max 车头最多甩开多少, p 动力 }）：带着方向点一下手刹，车尾就甩出去；之后方向管甩开多少，
  // 松开方向自己收正，不会打转。一直拉着手刹不放就会甩过头，原地掉头。vf、vr 是这一帧的前向、侧向速度；返回 true：力和转向都算好了（结果在 SL 里）
  slide(vf, vr, thr, hb, dt, G) {
    const K = this.kit, v = Math.hypot(vf, vr), b = Math.atan2(vr, vf);
    if (!this.sl) { if (!hb || vf < 7 || Math.abs(this.steer) < 0.15) return false; this.sl = 1e-3; this.sq = this.hT = 0; }
    this.hT = hb ? this.hT + dt : 0; const want = -this.steer * (K.max + Math.max(0, this.hT - 0.55) * 2.2); this.sq = Math.abs(b) < 0.12 && Math.abs(want) < 0.12 ? this.sq + dt : 0;
    if (v < 4 || vf < 0.3 || this.sq > 0.3) { if (Math.abs(b) > 1.2 && hb) this.av = Math.sign(b) * 3; this.sl = 0; return false; }
    this.sl += dt; const w = (G && G.wetGrip) || 1, sr = v / this.t.max;
    vf += (thr > 0.01 ? this.t.acc * K.p * (G && this === G.playerCar ? G.accK : 1) * thr * Math.max(0, 1 - sr * sr) : thr < -0.01 ? BRAKE * 0.6 * thr : -COAST) * dt;
    if (hb) vf -= 6 * dt; vf -= vf * Math.abs(vf) * DRAG * dt; vr *= Math.exp(-K.g * w * dt);
    // 车身摆到“行进方向 + 甩开的角度”；往回收、换边的时候快一些
    const s = Math.sin(this.h), c = Math.cos(this.h), go = Math.atan2(s * vf - c * vr, c * vf + s * vr), b1 = Math.atan2(vr, vf);
    this.h = go + b1 + (want - b1) * (1 - Math.exp(-(want * b1 < 0 ? 5 : Math.abs(want) < Math.abs(b1) ? 3.4 : 3.1) * dt)); SL[0] = vf; SL[1] = vr; return true;
  }
  // 街机式驾驶物理：前向/侧向速度分解，侧向按抓地力衰减，转向角速度随车速变化
  update(dt, G) {
    if (this.sleep || !this.active) return;
    if (this.show) {
      // 名车馆的展车：不会动，打着了照样会烧会炸
      this.vx = this.vz = this.av = 0;
      if (this.dead && !this.exploded && (this.fire -= dt) <= 0) { this.exploded = true; if (G && G.onExplode) G.onExplode(this); }
      if (!this.dead || this.exploded) this.sleep = true;
      return;
    }
    const t = this.t, c = this.ctl;
    const s = Math.sin(this.h), co = Math.cos(this.h);
    let vf = this.vx * s + this.vz * co;
    let vr = -this.vx * co + this.vz * s;
    const thr = this.dead || this.drowned ? 0 : c.thr, hb = this.dead || c.hb;
    this.steer = damp(this.steer, this.dead ? 0 : c.steer, 8, dt);
    const vf0 = vf;
    // 山坡、高架的坡道、河道的岸坡和维修坡道：重力沿坡面的分量（上坡减速、下坡加速）；路面的坡度小于滑行阻力，停在坡上不会自己溜。
    // 山区里开在高架桥上的时候不算桥下山坡的坡度；河道的岸坡上横着开，车会往坡下滑
    const onT = onTerrain(this.x, this.z) && this.y - hillH(this.x, this.z) < 0.5;
    const cs = onT ? null : chanSlope(this.x, this.z, this.y), sl = onT ? hillSlope(this.x, this.z) : cs;
    let up = 0;
    if (this.grounded) {
      if (sl) up = sl[0] * s + sl[1] * co;
      else if (this.y > 0.3) up = clamp((groundAt(this.x + s * 1.5, this.z + co * 1.5, false, this.y) - groundAt(this.x - s * 1.5, this.z - co * 1.5, false, this.y)) / 3, -0.3, 0.3);
    }
    if (up) vf -= 9.8 * up / Math.sqrt(1 + up * up) * dt;
    if (!this.grounded || this.dead) this.sl = 0;
    if (this.kit && this.grounded && !this.dead && this.slide(vf, vr, thr, hb, dt, G)) { vf = SL[0]; vr = SL[1]; }
    else if (this.grounded) {
      if (thr > 0.01) {
        if (vf < -0.5) vf += BRAKE * thr * dt;
        else { const sr = vf / t.max; vf += t.acc * (G && this === G.playerCar ? G.accK : 1) * thr * Math.max(0, 1 - sr * sr) * dt; }
      } else if (thr < -0.01) {
        if (vf > 0.5) vf -= BRAKE * -thr * dt;
        else vf -= t.acc * 0.7 * -thr * Math.max(0, 1 + vf / REV_MAX) * dt;
      } else {
        const d = COAST * dt;
        vf = Math.abs(vf) < d ? 0 : vf - Math.sign(vf) * d;
      }
      if (hb) { const d = (this.dead ? 6 : 10) * dt; vf = Math.abs(vf) < d ? 0 : vf - Math.sign(vf) * d; }
      vf -= vf * Math.abs(vf) * DRAG * dt;
      // 雨天路滑：抓地力按路面湿度打折（G.wetGrip）
      const grip = (hb ? t.grip * 0.16 : t.grip * (Math.abs(vr) > 5 ? 0.55 : 1)) * ((G && G.wetGrip) || 1) * (G && this === G.playerCar ? G.gripK : 1);
      if (cs) { const gr = -cs[0] * co + cs[1] * s; vr -= (9.8 * gr) / Math.sqrt(1 + cs[0] * cs[0] + cs[1] * cs[1]) * dt; }
      vr *= Math.exp(-grip * dt);
      const yaw = this.steer * t.turn * Math.tanh(vf / 5) / (1 + Math.abs(vf) / 38) * (hb ? 1.5 : 1);
      this.h -= yaw * dt;
    }
    this.h += this.av * dt;
    this.av *= Math.exp(-3.5 * dt);
    this.vx = s * vf - co * vr;
    this.vz = co * vf + s * vr;
    this.vf = vf; this.slip = vr;
    this.accP = damp(this.accP, clamp(-(vf - vf0) / Math.max(dt, 1e-3) * 0.004, -0.05, 0.05), 6, dt);

    const ox = this.x, oz = this.z;
    this.x += this.vx * dt;
    this.z += this.vz * dt;

    // 山坡、河道岸坡太陡（顺着走的方向超过约 33°）车开不上去，像撞上土坡：退回去，往坡上的速度去掉（斜着开可以开上去）
    if (this.grounded && sl) {
      const sl2 = onT ? hillSlope(this.x, this.z) : chanSlope(this.x, this.z, this.y), sp = Math.hypot(this.vx, this.vz);
      if (sl2 && sp > 0.3 && (sl2[0] * this.vx + sl2[1] * this.vz) / sp > 0.65) {
        this.x = ox; this.z = oz;
        const gm = Math.hypot(sl2[0], sl2[1]), nx = sl2[0] / gm, nz = sl2[1] / gm, vu = this.vx * nx + this.vz * nz;
        if (vu > 0) { this.vx -= vu * 1.2 * nx; this.vz -= vu * 1.2 * nz; this.impact(vu * 0.6, G); }
      }
    }
    // 高度：跳台、栈桥；台阶太高视为墙
    let g = groundAt(this.x, this.z, false, this.y);
    if (g - this.y > 0.6) {
      this.x = ox; this.z = oz;
      this.impact(Math.hypot(this.vx, this.vz), G);
      this.vx *= -0.3; this.vz *= -0.3;
      g = groundAt(this.x, this.z, false, this.y);
    }
    const wl = waterAt(this.x, this.z);
    if (wl - g > 0.12 && this.y < wl && this.wade(dt, G, wl, g)) return;
    if (this.grounded) {
      if (g >= this.y - 0.25) { this.vy = (g - this.y) / Math.max(dt, 1e-3); this.y = g; }
      else { this.grounded = false; this.air = 0; this.vy = Math.min(this.vy, 25); }
    }
    if (!this.grounded) {
      this.vy -= GRAV * dt;
      this.y += this.vy * dt;
      this.air += dt;
      if (this.y <= g) {
        const hit = -this.vy;
        this.y = g; this.vy = 0; this.grounded = true;
        if (G && G.onLand) G.onLand(this, this.air, hit);
        if (hit > 11) this.damage((hit - 11) * 2.5, G);
      }
    }
    // 与建筑碰撞：沿车身取三个圆
    const k = t.len / 2 - t.wid / 2, rad = t.wid / 2 + 0.04;
    for (let i = -1; i <= 1; i++) {
      const off = i * k;
      const bx = this.x + s * off, bz = this.z + co * off;
      tmpP.x = bx; tmpP.z = bz;
      const hit = collideCircle(tmpP, rad, this.y);
      if (!hit) continue;
      this.x += tmpP.x - bx; this.z += tmpP.z - bz;
      const vn = this.vx * hit.nx + this.vz * hit.nz;
      if (vn < 0) {
        const e = 0.28;
        const ix = -(1 + e) * vn * hit.nx, iz = -(1 + e) * vn * hit.nz;
        this.vx += ix; this.vz += iz;
        // 蹭着墙走：摩擦跟压在墙上的力气成正比，轻轻贴着只慢一点，不会像被粘住
        const tx = -hit.nz, tz = hit.nx, vt = this.vx * tx + this.vz * tz, fr = Math.sign(vt) * Math.min(Math.abs(vt), -vn * (1 + e) * WALL_MU);
        this.vx -= fr * tx; this.vz -= fr * tz;
        this.av += ((co * off) * ix - (s * off) * iz) * 0.07 / t.mass;
        this.impact(-vn, G, tmpP.x - hit.nx * rad, tmpP.z - hit.nz * rad);
      }
    }
    // 着火后爆炸倒计时
    if (this.dead && !this.exploded) {
      this.fire -= dt;
      if (this.fire <= 0) { this.exploded = true; if (G && G.onExplode) G.onExplode(this); }
    }
    if (!this.driver && this.speed < 0.05 && Math.abs(this.av) < 0.02 && this.grounded && !(this.dead && !this.exploded)) { this.vx = this.vz = 0; this.sleep = true; }
  }
  // 下水：浅水里蹚着走，越深越慢；到了深水先漂一会儿，发动机熄火，再头朝下慢慢沉到海底。返回 true：这一帧的高度已经算好
  wade(dt, G, wl, g) {
    const dep = wl - this.y;
    if (wl - g < 0.95 && !this.wet) {
      const k = Math.exp(-clamp((dep - 0.1) / 0.7, 0, 1) * 2.2 * dt);
      this.vx *= k; this.vz *= k;
      if (this.speed > 3 && G && G.onWade) G.onWade(this, wl);
      return false;
    }
    if (!this.wet) { if (G && G.onSplash) G.onSplash(this.x, wl, this.z, clamp(1.4 + this.speed * 0.06 - this.vy * 0.06, 1.4, 3.2), this); this.wet = 0.01; }
    this.wet += dt;
    if (this.wet > 0.6) this.drowned = true;
    const sink = Math.max(0, this.wet - 2.4), ty = Math.max(g, wl - 0.8 - sink * (0.25 + sink * 0.12));
    this.vy = damp(this.vy, clamp((ty - this.y) * 2.6, -6, 2.5), 3.5, dt);
    this.y += this.vy * dt;
    this.grounded = false; this.air = 0;
    const q = Math.exp(-1.5 * dt);
    this.vx *= q; this.vz *= q; this.av *= q;
    if (this.y <= g + 0.02) { this.y = g; this.vy = 0; this.grounded = true; if (!this.driver && this.wet > 6) { this.vx = this.vz = 0; this.sleep = true; } }
    if (G && G.onSink && dep < 3) G.onSink(this, wl);
    return true;
  }
  impact(v, G, px, pz) {
    if (v < 3.5) return;
    this.lastImpact = v;
    if (G && G.onImpact) G.onImpact(this, v, px ?? this.x, pz ?? this.z);
    this.damage((v - 3.5) * 3.0 / Math.sqrt(this.t.mass), G);
  }
  damage(d, G) {
    if (this.dead || d <= 0) return;
    // 玩家正在开的车按设置减伤（正常 / 低受损）
    if (G && this === G.playerCar && G.dmgMul) d *= G.dmgMul * (G.save.perk.plate && !this.mission ? 0.6 : 1);      // 防弹钢板：押运公司三趟全金牌送的
    this.hp -= d;
    if (this.hp <= 0) {
      this.hp = 0; this.dead = true; this.fire = 4.5; this.wake();     // 停着的车被打着火也要醒过来，才会倒计时爆炸
      if (G && G.onWrecked) G.onWrecked(this);
    }
  }
  sync() {
    const m = this.mesh;
    const t = this.t;
    // 车身俯仰：按前后轮下方地面高度
    const s = Math.sin(this.h), co = Math.cos(this.h), hl = t.len * 0.4;
    if (this.show) this.tpitch = this.troll = 0;
    else if (this.grounded) {
      const gF = groundAt(this.x + s * hl, this.z + co * hl, false, this.y), gB = groundAt(this.x - s * hl, this.z - co * hl, false, this.y);
      this.tpitch = -Math.atan2(gF - gB, hl * 2);
      // 山坡、河道岸坡上横着走：车身跟着左右地面的高低差侧倾
      if ((onTerrain(this.x, this.z) && this.y - hillH(this.x, this.z) < 0.5) || chanSlope(this.x, this.z, this.y)) {
        const hw = t.wid * 0.5;
        const gL = groundAt(this.x + co * hw, this.z - s * hw, false, this.y), gR = groundAt(this.x - co * hw, this.z + s * hw, false, this.y);
        this.troll = damp(this.troll, Math.atan2(gL - gR, t.wid), 10, 1 / 60);
      } else this.troll = damp(this.troll, 0, 10, 1 / 60);
    } else {
      this.tpitch = this.wet ? damp(this.tpitch, 0.08 + clamp((this.wet - 1.5) * 0.16, 0, 0.5), 1.2, 1 / 60) : damp(this.tpitch, clamp(-this.vy * 0.025, -0.35, 0.35), 3, 1 / 60);
    }
    const rollT = clamp(-this.steer * Math.abs(this.vf) * 0.0045 + this.slip * 0.006, -0.08, 0.08);
    this.roll = damp(this.roll, rollT, 8, 1 / 60);
    m.position.set(this.x, this.flat ? this.y - 0.07 : this.y, this.z);      // flat：四个胎都瘪了
    m.rotation.set(this.tpitch + this.accP, this.h, this.roll + this.troll);
    // 刹车灯、夜间车灯（有人开的车才亮）
    const u = this.mat.userData.u, c = this.ctl;
    const braking = !this.dead && (c.hb || (c.thr < -0.05 && this.vf > 0.5) || (c.thr > 0.05 && this.vf < -0.5));
    u.uBrake.value = damp(u.uBrake.value, braking ? 1 : 0, 18, 1 / 60);
    u.uLamp.value = this.dead || this.drowned || (!this.driver && (this.kind === 'parked' || this.show)) ? 0 : CAR_LIGHT.night;
  }
}

// 车轮（按轮毂样式分几个 InstancedMesh）和车底接触阴影
const SH_GEO = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const LOD_FAR2 = 40 * 40;
export class Wheels {
  constructor(scene, max = 560) {
    const geos = wheelGeos(), mat = partMat();
    this.sets = {};
    for (const k in geos) {
      const m = new T.InstancedMesh(geos[k], mat, max);
      m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.count = 0;
      scene.add(m);
      this.sets[k] = { mesh: m, n: 0 };
    }
    this.maxSh = Math.ceil(max / 4);
    this.shadow = new T.InstancedMesh(SH_GEO, contactShadowMat(), this.maxSh);
    this.shadow.frustumCulled = false; this.shadow.count = 0; this.shadow.renderOrder = 1;
    scene.add(this.shadow);
    this.max = max;
    this.base = new T.Matrix4(); this.m = new T.Matrix4(); this.r = new T.Matrix4(); this.e = new T.Euler(0, 0, 0, 'YXZ');
    this.fr = new T.Frustum(); this.pm = new T.Matrix4(); this.sp = new T.Sphere();
  }
  // 只给镜头里看得见的车画轮子和接触阴影
  update(cars, dt, cam) {
    if (cam) this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const k in this.sets) this.sets[k].n = 0;
    let ns = 0;
    const B = this.base, M = this.m, R = this.r;
    for (const c of cars) {
      if (!c.active || !c.mesh.visible) continue;
      // 有两级模型的车：离镜头 40 m 以外换简化车身（车窗不透明、没有内饰），省三角形
      if (c.model.lod && cam) {
        const far = cam.position.distanceToSquared(c.mesh.position) > LOD_FAR2;
        const g = far ? c.model.lod : c.model.body;
        if (c.mesh.geometry !== g) c.mesh.geometry = g;
        c.glass.visible = !far && !c.wreckGeo;
      }
      const wd = c.model.wheel, set = this.sets[c.dead ? 'steel' : wd.rim];
      c.spin += (c.vf / wd.r) * dt;
      if (set.n + 4 > this.max) continue;
      if (cam) {
        this.sp.center.set(c.x, c.y + 0.6, c.z); this.sp.radius = 4;
        if (cam.position.distanceToSquared(this.sp.center) > 320 * 320 || !this.fr.intersectsSphere(this.sp)) continue;
      }
      this.e.set(c.tpitch + c.accP, c.h, c.roll * 0.3 + c.troll, 'YXZ');
      B.makeRotationFromEuler(this.e);
      B.setPosition(c.x, c.y, c.z);
      for (let w = 0; w < 4; w++) {
        const left = (w & 1) === 1, front = w < 2;
        M.makeTranslation(left ? -wd.x : wd.x, wd.r, front ? wd.zf : wd.zr);
        if (front) { R.makeRotationY(c.sl ? clamp(-Math.atan2(c.slip, Math.max(1, c.vf)), -0.72, 0.72) : -c.steer * 0.5); M.multiply(R); }
        // 左侧的轮子掉个头（轮毂朝外），转动方向也反过来
        if (left) { R.makeRotationY(Math.PI); M.multiply(R); }
        R.makeRotationX(left ? -c.spin : c.spin); M.multiply(R);
        R.makeScale(wd.w, wd.r, wd.r); M.multiply(R);
        M.premultiply(B);
        set.mesh.setMatrixAt(set.n++, M);
      }
      if (ns < this.maxSh) {
        M.makeTranslation(0, 0.03, (wd.zf + wd.zr) * 0.5);
        R.makeScale(c.t.wid + 0.45, 1, c.t.len + 0.5); M.multiply(R);
        M.premultiply(B);
        this.shadow.setMatrixAt(ns++, M);
      }
    }
    for (const k in this.sets) {
      const st = this.sets[k];
      st.mesh.count = st.n;
      st.mesh.instanceMatrix.needsUpdate = true;
    }
    this.shadow.count = ns;
    this.shadow.instanceMatrix.needsUpdate = true;
  }
}

// 车与车之间的碰撞：每辆车用三个圆近似
const CA = [0, 0, 0, 0, 0, 0], CB = [0, 0, 0, 0, 0, 0];
function circles(c, out) {
  const s = Math.sin(c.h), co = Math.cos(c.h), k = c.t.len / 2 - c.t.wid / 2;
  out[0] = c.x - s * k; out[1] = c.z - co * k;
  out[2] = c.x; out[3] = c.z;
  out[4] = c.x + s * k; out[5] = c.z + co * k;
}
export function collideCars(cars, G) {
  const n = cars.length;
  for (let i = 0; i < n; i++) {
    const a = cars[i];
    if (!a.active) continue;
    for (let j = i + 1; j < n; j++) {
      const b = cars[j];
      if (!b.active || (a.sleep && b.sleep)) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      if (dx * dx + dz * dz > 49) continue;
      if (Math.abs(a.y - b.y) > 1.5) continue;
      circles(a, CA); circles(b, CB);
      const ra = a.t.wid / 2, rb = b.t.wid / 2, md = ra + rb;
      let hitV = 0, hx = 0, hz = 0;
      for (let p = 0; p < 6; p += 2) for (let q = 0; q < 6; q += 2) {
        const ex = CB[q] - CA[p], ez = CB[q + 1] - CA[p + 1];
        const dd = ex * ex + ez * ez;
        if (dd >= md * md || dd < 1e-6) continue;
        const d = Math.sqrt(dd), nx = ex / d, nz = ez / d, pen = md - d;
        const wa = 1 / a.t.mass, wb = 1 / b.t.mass, ws = wa + wb;
        a.x -= nx * pen * wa / ws; a.z -= nz * pen * wa / ws;
        b.x += nx * pen * wb / ws; b.z += nz * pen * wb / ws;
        for (let r = 0; r < 6; r += 2) { CA[r] -= nx * pen * wa / ws; CA[r + 1] -= nz * pen * wa / ws; CB[r] += nx * pen * wb / ws; CB[r + 1] += nz * pen * wb / ws; }
        const vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        if (vn < 0) {
          const jj = (-(1 + 0.3) * vn) / ws;
          a.vx -= jj * wa * nx; a.vz -= jj * wa * nz;
          b.vx += jj * wb * nx; b.vz += jj * wb * nz;
          const oax = CA[p] - a.x, oaz = CA[p + 1] - a.z, obx = CB[q] - b.x, obz = CB[q + 1] - b.z;
          a.av += (oaz * (-jj * nx) - oax * (-jj * nz)) * 0.05 * wa;
          b.av += (obz * (jj * nx) - obx * (jj * nz)) * 0.05 * wb;
          if (-vn > hitV) { hitV = -vn; hx = (CA[p] + CB[q]) / 2; hz = (CA[p + 1] + CB[q + 1]) / 2; }
        }
        a.sleep = false; b.sleep = false;
      }
      if (hitV > 0 && G && G.onCarCrash) G.onCarCrash(a, b, hitV, hx, hz);
    }
  }
}
export { POL_R, POL_B };
