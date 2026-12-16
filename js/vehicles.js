// 载具：车型数据、低多边形模型、街机物理、车辆间碰撞
import { GeoBuilder } from './geo.js';
import { vcMat } from './materials.js';
import { collideCircle, groundAt } from './world.js';
import { clamp, damp, pick } from './util.js';
const T = window.THREE;

const PAINTS = [0xd94a3d, 0x2f6fd0, 0xf0f0ea, 0x2b2b30, 0x9aa3ad, 0x3c8f6a, 0xe0a030, 0x7b4bb5, 0x1f9aa0, 0xc7b79a, 0x8b2a3a, 0xff7a59];
export const VT = {
  pebble: { cn: '小石子', style: 'hatch', len: 3.8, wid: 1.76, max: 36, acc: 9, grip: 8.0, turn: 2.35, mass: 0.9, hp: 90, wr: 0.33 },
  lumen: { cn: '流明', style: 'sedan', len: 4.6, wid: 1.9, max: 43, acc: 10, grip: 7.6, turn: 2.15, mass: 1.2, hp: 110, wr: 0.36 },
  kestrel: { cn: '红隼 GT', style: 'sports', len: 4.5, wid: 2.0, max: 62, acc: 15.5, grip: 7.2, turn: 2.25, mass: 1.1, hp: 100, wr: 0.36, paints: [0xd8322a, 0xffcf4a, 0x1f9aa0, 0x2b2b30, 0xf0f0ea] },
  thunder: { cn: '雷蹄', style: 'muscle', len: 4.9, wid: 2.0, max: 54, acc: 13.5, grip: 6.0, turn: 1.95, mass: 1.4, hp: 130, wr: 0.38 },
  taxi: { cn: '出租车', style: 'sedan', len: 4.6, wid: 1.9, max: 43, acc: 10, grip: 7.6, turn: 2.15, mass: 1.2, hp: 110, wr: 0.36, taxi: true, paints: [0xf2b51f] },
  police: { cn: '巡逻警车', style: 'sedan', len: 4.8, wid: 1.95, max: 47, acc: 11.5, grip: 7.8, turn: 2.2, mass: 1.5, hp: 170, wr: 0.37, police: true, paints: [0xf4f4f0] },
  mule: { cn: '骡子皮卡', style: 'pickup', len: 5.1, wid: 2.05, max: 39, acc: 8.5, grip: 6.6, turn: 1.85, mass: 1.7, hp: 150, wr: 0.42 },
  hauler: { cn: '货运厢车', style: 'van', len: 5.4, wid: 2.1, max: 33, acc: 7, grip: 6.2, turn: 1.75, mass: 2.2, hp: 180, wr: 0.4 },
};
export const TRAFFIC_MIX = ['pebble', 'pebble', 'lumen', 'lumen', 'lumen', 'taxi', 'taxi', 'thunder', 'kestrel', 'mule', 'mule', 'hauler'];
export const randomPaint = type => pick(VT[type].paints || PAINTS);
// 车行喷漆：换成别的颜色；出租车、警车这类固定涂装就从普通色里挑
export const respray = (type, cur) => {
  const own = (VT[type].paints || PAINTS).filter(p => p !== cur);
  return pick(own.length ? own : PAINTS.filter(p => p !== cur));
};

const GLASS = 0x1c2a38, DARK = 0x26272b, HEAD = 0xfff2cf, TAIL = 0xff2a22;
const geoCache = new Map();
export function carGeometry(type, paint, wreck = false) {
  const key = type + '|' + paint + '|' + wreck;
  if (geoCache.has(key)) return geoCache.get(key);
  const t = VT[type], L = t.len, W = t.wid, hw = W / 2;
  const g = new GeoBuilder();
  const pc = wreck ? 0x2a2624 : paint, gl = wreck ? 0x101010 : GLASS, he = wreck ? 0 : 1.3, te = wreck ? 0 : 1.0;
  const cabin = (prof, w = 0.42) => g.prism(prof, -W * w, W * w, gl);
  const roof = (z0, z1, y, w = 0.43) => g.prism([[z0, y - 0.03], [z1, y - 0.05], [z1 - 0.02, y + 0.04], [z0 + 0.02, y + 0.05]], -W * w, W * w, pc);
  const lights = (yh, yt) => {
    for (const s of [-1, 1]) {
      g.box(s * (hw - 0.32), yh, L / 2 + 0.01, 0.42, 0.13, 0.06, wreck ? DARK : HEAD, he);
      g.box(s * (hw - 0.28), yt, -L / 2 - 0.01, 0.4, 0.12, 0.06, wreck ? DARK : TAIL, te);
    }
    g.box(0, yh - 0.25, L / 2 + 0.03, W * 0.98, 0.2, 0.12, DARK);
    g.box(0, yt - 0.32, -L / 2 - 0.03, W * 0.98, 0.2, 0.12, DARK);
    g.box(0, yh - 0.1, L / 2 + 0.02, W * 0.4, 0.12, 0.05, 0x17181b);
    g.box(0, yt - 0.18, -L / 2 - 0.08, 0.5, 0.14, 0.02, 0xf2f2ea);
  };
  const mirrors = (z, y) => { for (const s of [-1, 1]) g.box(s * (hw + 0.07), y, z, 0.14, 0.1, 0.2, pc); };
  switch (t.style) {
    case 'hatch':
      g.prism([[-L / 2, 0.3], [L / 2, 0.3], [L / 2, 0.62], [L / 2 - 0.35, 0.82], [-L / 2 + 0.05, 0.88], [-L / 2, 0.8]], -hw, hw, pc);
      cabin([[-L / 2 + 0.08, 0.86], [L * 0.12, 0.84], [-L * 0.04, 1.42], [-L / 2 + 0.24, 1.44]]);
      roof(-L / 2 + 0.26, -L * 0.05, 1.44);
      lights(0.66, 0.74);
      mirrors(L * 0.1, 0.92);
      break;
    case 'sports':
      g.prism([[-L / 2, 0.26], [L / 2, 0.26], [L / 2, 0.5], [L / 2 - 0.5, 0.7], [-L / 2 + 0.2, 0.78], [-L / 2, 0.66]], -hw, hw, pc);
      cabin([[-L * 0.28, 0.74], [L * 0.12, 0.72], [-L * 0.06, 1.1], [-L * 0.22, 1.12]], 0.4);
      roof(-L * 0.215, -L * 0.065, 1.12, 0.41);
      g.box(0, 1.0, -L / 2 + 0.22, W * 0.92, 0.07, 0.36, pc);
      for (const s of [-1, 1]) { g.box(s * 0.55, 0.88, -L / 2 + 0.22, 0.08, 0.2, 0.08, DARK); g.box(s * (hw + 0.004), 0.48, -L * 0.08, 0.02, 0.16, 0.8, DARK); }
      lights(0.52, 0.64);
      mirrors(L * 0.06, 0.8);
      break;
    case 'muscle':
      g.prism([[-L / 2, 0.32], [L / 2, 0.32], [L / 2, 0.7], [L / 2 - 0.2, 0.88], [-L / 2 + 0.1, 0.92], [-L / 2, 0.78]], -hw, hw, pc);
      cabin([[-L * 0.3, 0.9], [L * 0.05, 0.9], [-L * 0.08, 1.32], [-L * 0.26, 1.34]]);
      roof(-L * 0.255, -L * 0.085, 1.34);
      g.box(0, 0.95, L * 0.24, 0.6, 0.12, 0.9, DARK);
      if (!wreck) for (const s of [-1, 1]) g.box(s * 0.24, 0.915, L * 0.22, 0.16, 0.02, L * 0.5, 0xf4f1ea);
      lights(0.7, 0.72);
      mirrors(L * 0.02, 0.98);
      break;
    case 'pickup':
      g.prism([[-L / 2, 0.42], [L / 2, 0.42], [L / 2, 0.82], [L / 2 - 0.3, 1.02], [-L / 2, 1.02]], -hw, hw, pc);
      cabin([[-L * 0.06, 1.0], [L * 0.22, 1.0], [L * 0.1, 1.62], [-L * 0.05, 1.64]]);
      roof(-L * 0.045, L * 0.095, 1.64);
      for (const s of [-1, 1]) g.box(s * (hw - 0.06), 1.22, -L * 0.27, 0.1, 0.42, L * 0.44, pc);
      g.box(0, 1.22, -L / 2 + 0.06, W - 0.1, 0.42, 0.1, pc);
      g.box(0, 1.03, -L * 0.27, W - 0.24, 0.03, L * 0.42, 0x3a3029);
      lights(0.84, 0.92);
      mirrors(L * 0.2, 1.2);
      break;
    case 'van':
      g.prism([[-L / 2, 0.36], [L / 2, 0.36], [L / 2, 1.1], [L / 2 - 0.7, 2.1], [-L / 2, 2.15]], -hw, hw, pc);
      g.box(0, 1.62, L / 2 - 0.33, W * 0.84, 1.02, 0.05, gl, 0, 0, -0.61, 0);
      for (const s of [-1, 1]) {
        g.box(s * (hw + 0.005), 1.62, L / 2 - 1.0, 0.02, 0.5, 0.8, gl);
        if (!wreck) g.box(s * (hw + 0.006), 1.0, -0.5, 0.02, 0.32, L * 0.62, 0xff6a4d);
      }
      g.box(0, 1.25, -L / 2 - 0.006, 0.03, 1.5, 0.02, DARK);
      lights(0.82, 0.9);
      mirrors(L / 2 - 1.2, 1.5);
      break;
    default: // sedan
      g.prism([[-L / 2, 0.32], [L / 2, 0.32], [L / 2, 0.64], [L / 2 - 0.3, 0.84], [L * 0.16, 0.9], [-L / 2 + 0.15, 0.95], [-L / 2, 0.8]], -hw, hw, pc);
      cabin([[-L * 0.31, 0.92], [L * 0.15, 0.89], [-L * 0.02, 1.38], [-L * 0.24, 1.4]]);
      roof(-L * 0.235, -L * 0.025, 1.4);
      lights(0.68, 0.78);
      mirrors(L * 0.12, 0.98);
  }
  if (!wreck && t.taxi) {
    g.box(0, 1.52, -L * 0.13, 0.7, 0.2, 0.32, 0xfff6d0, 0.9);
    for (const s of [-1, 1]) g.box(s * (hw + 0.004), 0.78, 0, 0.02, 0.1, L * 0.6, 0x202020);
  }
  if (t.police) {
    for (const s of [-1, 1]) g.box(s * (hw + 0.004), 0.6, 0, 0.02, 0.3, L * 0.52, wreck ? DARK : 0x1d3f7a);
    g.box(0, 1.45, -L * 0.12, W * 0.62, 0.08, 0.32, DARK);
    g.box(0, 0.55, L / 2 + 0.14, W * 0.6, 0.36, 0.08, DARK);
  }
  const geo = g.build();
  geoCache.set(key, geo);
  return geo;
}

export const CAR_MAT = vcMat('car');
const POL_R = new T.MeshBasicMaterial({ color: 0xff2020 });
const POL_B = new T.MeshBasicMaterial({ color: 0x2050ff });
const POL_GEO = new T.BoxGeometry(0.52, 0.12, 0.26);
export function flashPolice(t, active) {
  const on = Math.floor(t * 6) % 2 === 0;
  POL_R.color.setRGB(active && on ? 1 : 0.35, 0.06, 0.06);
  POL_B.color.setRGB(0.06, 0.12, active && !on ? 1 : 0.35);
}

const BRAKE = 26, COAST = 2.2, REV_MAX = 11, DRAG = 0.0009, GRAV = 19;
const tmpP = { x: 0, z: 0 };
let carId = 0;

export class Car {
  constructor(scene, type, paint) {
    this.id = ++carId;
    this.type = type;
    this.t = VT[type];
    this.paint = paint ?? randomPaint(type);
    this.mesh = new T.Mesh(carGeometry(type, this.paint), CAR_MAT);
    this.mesh.castShadow = true;
    this.mesh.rotation.order = 'YXZ';
    scene.add(this.mesh);
    if (this.t.police) {
      const L = this.t.len;
      const r = new T.Mesh(POL_GEO, POL_R); r.position.set(0.3, 1.55, -L * 0.12);
      const b = new T.Mesh(POL_GEO, POL_B); b.position.set(-0.3, 1.55, -L * 0.12);
      this.mesh.add(r, b);
    }
    this.ctl = { thr: 0, steer: 0, hb: false };
    this.kind = 'parked';
    this.driver = null;
    this.ai = null;
    this.reset(0, 0, 0);
  }
  reset(x, z, h) {
    this.x = x; this.z = z; this.h = h; this.y = groundAt(x, z, false);
    this.vx = 0; this.vz = 0; this.vy = 0; this.av = 0;
    this.steer = 0; this.vf = 0; this.slip = 0; this.spin = 0;
    this.roll = 0; this.pitch = 0; this.tpitch = 0; this.accP = 0;
    this.grounded = true; this.air = 0; this.lastImpact = 0;
    this.hp = this.t.hp; this.dead = false; this.fire = 0; this.exploded = false;
    this.sleep = true; this.active = true; this.siren = false;
    this.ctl.thr = 0; this.ctl.steer = 0; this.ctl.hb = false;
    if (this.wreckGeo) { this.mesh.geometry = carGeometry(this.type, this.paint); this.wreckGeo = false; }
    this.sync();
  }
  get speed() { return Math.hypot(this.vx, this.vz); }
  setPaint(p) { this.paint = p; this.mesh.geometry = carGeometry(this.type, p, this.wreckGeo); }
  makeWreck() { this.wreckGeo = true; this.mesh.geometry = carGeometry(this.type, this.paint, true); }
  wake() { this.sleep = false; }

  // 街机式驾驶物理：前向/侧向速度分解，侧向按抓地力衰减，转向角速度随车速变化
  update(dt, G) {
    if (this.sleep || !this.active) return;
    const t = this.t, c = this.ctl;
    const s = Math.sin(this.h), co = Math.cos(this.h);
    let vf = this.vx * s + this.vz * co;
    let vr = -this.vx * co + this.vz * s;
    const thr = this.dead ? 0 : c.thr, hb = this.dead || c.hb;
    this.steer = damp(this.steer, this.dead ? 0 : c.steer, 8, dt);
    const vf0 = vf;
    if (this.grounded) {
      if (thr > 0.01) {
        if (vf < -0.5) vf += BRAKE * thr * dt;
        else { const sr = vf / t.max; vf += t.acc * thr * Math.max(0, 1 - sr * sr) * dt; }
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
      const grip = (hb ? t.grip * 0.16 : t.grip * (Math.abs(vr) > 5 ? 0.55 : 1)) * ((G && G.wetGrip) || 1);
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

    // 高度：跳台、栈桥；台阶太高视为墙
    let g = groundAt(this.x, this.z, false);
    if (g - this.y > 0.6) {
      this.x = ox; this.z = oz;
      this.impact(Math.hypot(this.vx, this.vz), G);
      this.vx *= -0.3; this.vz *= -0.3;
      g = groundAt(this.x, this.z, false);
    }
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
        const tx = -hit.nz, tz = hit.nx, vt = this.vx * tx + this.vz * tz;
        this.vx -= vt * 0.1 * tx; this.vz -= vt * 0.1 * tz;
        this.av += ((co * off) * ix - (s * off) * iz) * 0.07 / t.mass;
        this.impact(-vn, G, tmpP.x - hit.nx * rad, tmpP.z - hit.nz * rad);
      }
    }
    // 着火后爆炸倒计时
    if (this.dead && !this.exploded) {
      this.fire -= dt;
      if (this.fire <= 0) { this.exploded = true; if (G && G.onExplode) G.onExplode(this); }
    }
    if (!this.driver && this.speed < 0.05 && Math.abs(this.av) < 0.02 && this.grounded) { this.vx = this.vz = 0; this.sleep = true; }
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
    if (G && this === G.playerCar && G.dmgMul) d *= G.dmgMul;
    this.hp -= d;
    if (this.hp <= 0) {
      this.hp = 0; this.dead = true; this.fire = 4.5;
      if (G && G.onWrecked) G.onWrecked(this);
    }
  }
  sync() {
    const m = this.mesh;
    const t = this.t;
    // 车身俯仰：按前后轮下方地面高度
    const s = Math.sin(this.h), co = Math.cos(this.h), hl = t.len * 0.4;
    if (this.grounded) {
      const gF = groundAt(this.x + s * hl, this.z + co * hl, false), gB = groundAt(this.x - s * hl, this.z - co * hl, false);
      this.tpitch = -Math.atan2(gF - gB, hl * 2);
    } else {
      this.tpitch = damp(this.tpitch, clamp(-this.vy * 0.025, -0.35, 0.35), 3, 1 / 60);
    }
    const rollT = clamp(-this.steer * Math.abs(this.vf) * 0.0045 + this.slip * 0.006, -0.08, 0.08);
    this.roll = damp(this.roll, rollT, 8, 1 / 60);
    m.position.set(this.x, this.y, this.z);
    m.rotation.set(this.tpitch + this.accP, this.h, this.roll);
  }
}

// 四个车轮共享一个 InstancedMesh
export class Wheels {
  constructor(scene, max = 520) {
    const g = new T.CylinderGeometry(1, 1, 1, 14).rotateZ(Math.PI / 2).toNonIndexed();
    const pos = g.attributes.position, nrm = g.attributes.normal, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const cap = Math.abs(nrm.getX(i)) > 0.9;
      const rr = Math.hypot(pos.getY(i), pos.getZ(i));
      const v = cap ? (rr < 0.2 ? 0.8 : rr < 0.75 ? 0.55 : 0.1) : 0.09;
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = v;
    }
    g.setAttribute('color', new T.BufferAttribute(col, 3));
    this.mesh = new T.InstancedMesh(g, new T.MeshLambertMaterial({ vertexColors: true }), max);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.count = 0;
    scene.add(this.mesh);
    this.max = max;
    this.base = new T.Matrix4(); this.m = new T.Matrix4(); this.r = new T.Matrix4(); this.e = new T.Euler(0, 0, 0, 'YXZ');
  }
  update(cars, dt) {
    let k = 0;
    const B = this.base, M = this.m, R = this.r;
    for (const c of cars) {
      if (!c.active || !c.mesh.visible) continue;
      if (k + 4 > this.max) break;
      const t = c.t, wr = t.wr;
      c.spin += (c.vf / wr) * dt;
      this.e.set(c.tpitch, c.h, 0, 'YXZ');
      B.makeRotationFromEuler(this.e);
      B.setPosition(c.x, c.y, c.z);
      const ax = t.wid / 2 - 0.12, az = t.len / 2 - 0.78 * (t.len / 4.6);
      for (let w = 0; w < 4; w++) {
        const sx = w & 1 ? -1 : 1, front = w < 2;
        M.makeTranslation(sx * ax, wr, front ? az : -az);
        if (front) { R.makeRotationY(-c.steer * 0.45); M.multiply(R); }
        R.makeRotationX(c.spin); M.multiply(R);
        R.makeScale(0.26, wr, wr); M.multiply(R);
        M.premultiply(B);
        this.mesh.setMatrixAt(k++, M);
      }
    }
    this.mesh.count = k;
    this.mesh.instanceMatrix.needsUpdate = true;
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
