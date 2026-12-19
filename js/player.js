// 玩家：步行、跳跃、上下车与抢车、驾驶输入；第三人称相机
import { Char, PLAYER_LOOK, knockDown, flee, updatePed, gaitStep } from './people.js';
import { collideCircle, groundAt, rayHit } from './world.js';
import { onTerrain, terrainSlope, terrainH } from './terrain.js';
import { inChannel } from './channel.js';
import { clamp, damp, dampAngle, lerp, d2, rand } from './util.js';
import { ZL } from './city.js';
const T = window.THREE;

const WALK = 3.9, RUN = 7.4, JUMP = 6.2, GRAV = 20;
const tmp = { x: 0, z: 0 };

// 把车里的人弄出来（被抢车、车着火）
export function ejectChar(ch, car, knock) {
  const s = Math.sin(car.h), c = Math.cos(car.h), side = ch.seatSide || 1, off = car.t.wid / 2 + 0.55;
  ch.car = null;
  ch.place(car.x + c * off * side, car.z - s * off * side, car.h + side * Math.PI / 2);
  ch.visible = true;
  if (ch.kind === 'driver' || ch.kind === 'passenger') ch.kind = 'ped';
  if (knock) knockDown(ch, c * side * 2.6, -s * side * 2.6, 2.4, 1.7);
  else { ch.state = 'flee'; ch.timer = rand(4, 7); ch.fx = car.x; ch.fz = car.z; }
  if (car.driver === ch) car.driver = null;
}

// 车门旁某个位置是否站得下人
function freeSpot(x, z, y) {
  tmp.x = x; tmp.z = z;
  collideCircle(tmp, 0.4, y + 0.2);
  const moved = Math.hypot(tmp.x - x, tmp.z - z);
  const g = groundAt(tmp.x, tmp.z, true, y);
  return moved < 0.25 && g - y < 0.7 ? { x: tmp.x, z: tmp.z } : null;
}

export class Player {
  constructor(G) {
    this.G = G;
    const ch = (this.ch = new Char(PLAYER_LOOK, 'player'));
    ch.state = 'player';
    ch.walkSpd = WALK;
    G.people.alloc(ch);
    G.chars.push(ch);
    this.entering = null;
    this.stepPh = 0;
  }
  spawn(x, z, h = 0) {
    const ch = this.ch;
    ch.place(x, z, h);
    ch.state = 'player'; ch.car = null; ch.visible = true; ch.fall = 0; ch.grounded = true; ch.speed = 0;
    this.entering = null;
  }
  update(dt, st) {
    const G = this.G, ch = this.ch;
    if (G.playerCar) { this.drive(dt, st); return; }
    if (ch.state === 'down') {
      updatePed(ch, dt, G);
      if (ch.timer <= 0 && ch.grounded) { ch.state = 'getup'; ch.timer = 0.55; }
      return;
    }
    if (ch.state === 'getup') {
      ch.timer -= dt;
      ch.fall = damp(ch.fall, 0, 9, dt);
      if (ch.timer <= 0) { ch.fall = 0; ch.state = 'player'; }
      return;
    }
    this.foot(dt, st);
  }

  // ---------- 步行 ----------
  foot(dt, st) {
    const G = this.G, ch = this.ch;
    const yaw = G.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    let dx = fx * st.my - fz * st.mx, dz = fz * st.my + fx * st.mx;
    let L = Math.hypot(dx, dz);
    if (L > 1) { dx /= L; dz /= L; L = 1; }
    let spd = st.sprint ? RUN : WALK;

    // 正在走向车门
    const en = this.entering;
    if (en) {
      en.t += dt;
      const door = this.doorPoint(en.car);
      const ex = door.x - ch.x, ez = door.z - ch.z, ed = Math.hypot(ex, ez);
      const bad = !en.car.active || en.car.exploded || en.car.speed > 6 || ed > 9;
      if (bad || (L > 0.5 && en.t > 0.2)) this.entering = null;
      else if (ed < 0.9 || (en.t > 1.6 && ed < 3.6)) { this.enterCar(en.car); return; }
      else if (en.t > 2.2) this.entering = null;
      else { dx = ex / ed; dz = ez / ed; L = 1; spd = RUN; }
    }

    const k = ch.grounded ? 11 : 2.2;
    ch.vx = damp(ch.vx, dx * spd * L, k, dt);
    ch.vz = damp(ch.vz, dz * spd * L, k, dt);
    ch.speed = Math.hypot(ch.vx, ch.vz);
    if (ch.speed > 0.3) ch.h = dampAngle(ch.h, Math.atan2(ch.vx, ch.vz), 12, dt);

    const ox = ch.x, oz = ch.z;
    ch.x += ch.vx * dt; ch.z += ch.vz * dt;
    tmp.x = ch.x; tmp.z = ch.z;
    collideCircle(tmp, 0.36, ch.y);
    ch.x = tmp.x; ch.z = tmp.z;
    const g = groundAt(ch.x, ch.z, true, ch.y);
    if (g - ch.y > 0.55) { ch.x = ox; ch.z = oz; ch.vx *= 0.3; ch.vz *= 0.3; }
    // 山上太陡的坡（超过约 45°）爬不上去（站在高架桥上的时候不管桥下的山坡）
    else if (ch.grounded && onTerrain(ch.x, ch.z) && ch.y - terrainH(ch.x, ch.z) < 0.5) {
      const sl = terrainSlope(ch.x, ch.z), sp = Math.hypot(ch.vx, ch.vz);
      if (sl && sp > 0.2 && (sl[0] * ch.vx + sl[1] * ch.vz) / sp > 1.0) { ch.x = ox; ch.z = oz; ch.vx *= 0.3; ch.vz *= 0.3; }
    }

    const g2 = groundAt(ch.x, ch.z, true, ch.y);
    if (ch.grounded) {
      if (st.jumpEdge) { ch.vy = JUMP; ch.grounded = false; G.sfx.step(); }
      else if (g2 < ch.y - 0.35) { ch.grounded = false; ch.vy = 0; }
      else ch.y = damp(ch.y, g2, 28, dt);
    }
    if (!ch.grounded) {
      ch.vy -= GRAV * dt;
      ch.y += ch.vy * dt;
      if (ch.y <= g2) { ch.y = g2; ch.vy = 0; ch.grounded = true; G.sfx.step(); }
    }
    gaitStep(ch, dt);
    if (ch.grounded && ch.speed > 1) {
      const n = Math.floor(ch.phase / Math.PI);
      if (n !== this.stepPh) { this.stepPh = n; G.sfx.step(); }
    }

    // 附近的车：提示 / 上车
    if (!this.entering) {
      const car = this.nearCar();
      if (car) {
        G.prompt = `${G.touchHint('F')}${car.driver ? '抢车' : '上车'}：${car.t.cn}`;
        if (st.enter) {
          const door = this.doorPoint(car);
          if (d2(door.x, door.z, ch.x, ch.z) < 2.6) this.enterCar(car);
          else this.entering = { car, t: 0 };
        }
      }
    }
  }
  nearCar() {
    const ch = this.ch;
    let best = null, bd = 5.2 * 5.2;
    for (const c of this.G.cars) {
      if (!c.active || c.dead || Math.abs(c.y - ch.y) > 2.2) continue;
      const d = d2(c.x, c.z, ch.x, ch.z);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  }
  // 驾驶座车门（车身左侧，即局部 +X）
  doorPoint(car) {
    const s = Math.sin(car.h), c = Math.cos(car.h), o = car.t.wid / 2 + 0.45;
    return { x: car.x + c * o + s * 0.3, z: car.z - s * o + c * 0.3 };
  }

  enterCar(car) {
    const G = this.G, ch = this.ch;
    this.entering = null;
    const drv = car.driver;
    let crime = null;
    if (drv && drv !== ch) {
      crime = drv.kind === 'cop' ? 'jackcop' : 'carjack';
      ejectChar(drv, car, true);
    } else if (car.t.police && car.kind !== 'stolen') crime = 'stealcop';
    if (car.ai) car.ai = null;
    car.siren = false;
    if (car.kind === 'traffic' || car.kind === 'police') car.kind = 'stolen';
    // 抢来的车发动机本来就在转；停着的车要先打火
    car.engineWarm = !!(drv && drv !== ch) || car.speed > 1;
    car.driver = ch;
    car.wake();
    car.ctl.thr = 0; car.ctl.steer = 0; car.ctl.hb = false;
    ch.state = 'seated'; ch.car = car; ch.seatSide = 1;
    ch.vx = ch.vz = ch.vy = 0; ch.fall = 0; ch.grounded = true; ch.speed = 0;
    G.playerCar = car;
    G.sfx.door();
    if (crime) G.crime(crime, car);
  }

  // 下车；force：任何速度都直接站到车旁（任务结束、被捕等）
  exit(force = false) {
    const G = this.G, ch = this.ch, car = G.playerCar;
    if (!car) return;
    const sp = car.speed;
    const s = Math.sin(car.h), c = Math.cos(car.h), hw = car.t.wid / 2 + 0.6, hl = car.t.len / 2 + 0.8;
    const cands = [[c * hw, -s * hw], [-c * hw, s * hw], [-s * hl, -c * hl], [s * hl, c * hl]];
    let spot = null;
    for (const [ox, oz] of cands) { spot = freeSpot(car.x + ox, car.z + oz, car.y); if (spot) break; }
    if (!spot) spot = { x: car.x + cands[0][0], z: car.z + cands[0][1] };
    car.driver = null;
    car.ctl.steer = 0;
    G.playerCar = null;
    G.lastCar = car;
    ch.car = null;
    ch.place(spot.x, spot.z, car.h);
    ch.y = Math.max(ch.y, car.y);
    ch.grounded = ch.y <= groundAt(ch.x, ch.z, true, ch.y) + 0.05;
    ch.state = 'player';
    if (sp > 7 && !force) {
      // 跳车：车继续往前滑，人摔在地上滚
      car.ctl.thr = 0; car.ctl.hb = false;
      knockDown(ch, car.vx * 0.55 + c * 2.5, car.vz * 0.55 - s * 2.5, 2.2, 1.0);
      G.hurt(Math.min(30, 4 + sp * 0.45));
      G.sfx.thud();
    } else {
      car.ctl.thr = 0; car.ctl.hb = true;
      G.sfx.door();
    }
  }

  // ---------- 驾驶 ----------
  drive(dt, st) {
    const G = this.G, ch = this.ch, car = G.playerCar;
    let thr = st.thr, hb = st.hb;
    if (G.raceHold) { thr = 0; hb = true; }
    car.ctl.thr = thr; car.ctl.steer = st.steer; car.ctl.hb = hb;
    car.wake();
    ch.x = car.x; ch.y = car.y; ch.z = car.z; ch.h = car.h;
    if (car.dead && !car.exploded) G.prompt = `车着火了！${G.touchHint('F')}下车`;
    if (st.horn) {
      G.sfx.horn(1, 0, car.t.style === 'van' || car.t.style === 'pickup' ? 'truck' : car.t.sporty ? 'sport' : 'car');
      for (const p of G.chars) if (p.kind === 'ped' && d2(p.x, p.z, car.x, car.z) < 144) flee(p, car.x, car.z, 3);
    }
    if (st.enter) this.exit(false);
  }
}

// ---------- 第三人称相机 ----------
export class CamRig {
  constructor(G, camera) {
    this.G = G; this.cam = camera;
    this.yaw = 0; this.pitch = 0.3; this.zoom = 1; this.idle = 9;
    this.sens = 1;   // 视角灵敏度（设置里调）
    this.cur = 6; this.fov = 62; this.blend = 1; this.from = new T.Vector3();
    this.look = new T.Vector3(); this.orbitA = 0;
  }
  // 标题画面：沿着起点所在的东西向大街来回慢慢移动，一直朝西看海上的晚霞（街道里不会被高楼挡住）
  orbit(dt, cx, cz) {
    this.orbitA += dt;
    const t = this.orbitA, cam = this.cam;
    const rz = ZL.reduce((b, l) => (Math.abs(l.z - cz) < Math.abs(b - cz) ? l.z : b), ZL[0].z);
    const x = cx + 130 + 115 * Math.cos(t * 0.055);
    cam.position.set(x, 21 + 3 * Math.sin(t * 0.09), rz + 2.5 * Math.sin(t * 0.07));
    cam.lookAt(x - 80, 7, rz - 4 * Math.sin(t * 0.05));
    this.yaw = -Math.PI / 2;
    this.pitch = 0.3;
    this.setFov(58 + this.port() * 30, 1);
  }
  // 竖屏时画面很窄：0（横屏）到约 0.5（手机竖屏）
  port() { const a = this.cam.aspect; return a < 1 ? 1 - a : 0; }
  // 从当前画面平滑过渡到跟随视角
  startBlend() { this.from.copy(this.cam.position); this.blend = 0; }
  setFov(f, k) {
    this.fov = k >= 1 ? f : lerp(this.fov, f, k);
    if (Math.abs(this.cam.fov - this.fov) > 0.01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); }
  }
  update(dt, st, dead) {
    const G = this.G, cam = this.cam;
    if (st.lookX || st.lookY) {
      this.yaw -= st.lookX * 0.0026 * this.sens;
      this.pitch = clamp(this.pitch + st.lookY * 0.0022 * this.sens, -0.32, 1.25);
      this.idle = 0;
    } else this.idle += dt;
    if (st.cam) this.zoom = this.zoom === 1 ? 1.45 : this.zoom === 1.45 ? 0.72 : 1;
    if (st.zoom) this.zoom = clamp(this.zoom * Math.pow(1.12, st.zoom), 0.6, 2.2);
    const car = G.playerCar;
    let tx, ty, tz, want, fov = 62;
    if (car) {
      tx = car.x; tz = car.z; ty = car.y + 1.45 + (car.t.style === 'van' ? 0.6 : 0);
      want = (4.4 + car.t.len * 0.55 + Math.min(car.speed, 45) * 0.04) * this.zoom;
      if (this.idle > 1.0 && car.speed > 3) {
        const target = car.vf > -1 ? Math.atan2(car.vx, car.vz) : car.h;
        this.yaw = dampAngle(this.yaw, target, 2.3, dt);
        this.pitch = damp(this.pitch, 0.22, 1.4, dt);
      }
      fov = 62 + clamp((Math.abs(car.vf) - 12) * 0.36, 0, 17);
    } else {
      const p = G.player;
      tx = p.x; ty = p.y + 1.5; tz = p.z;
      want = 4.4 * this.zoom;
    }
    const pk = this.port();
    want *= 1 + pk * 0.7;
    fov += pk * 26;
    if (dead) { want *= 1.7; this.pitch = damp(this.pitch, 0.85, 1.2, dt); this.yaw += dt * 0.25; }
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dx = -Math.sin(this.yaw) * cp, dy = sp, dz = -Math.cos(this.yaw) * cp;
    const hit = rayHit(tx, ty, tz, dx, dy, dz, want + 0.35);
    const d = hit < want + 0.35 ? Math.max(0.9, hit - 0.35) : want;
    this.cur = d < this.cur ? d : damp(this.cur, d, 3.5, dt);
    let cx = tx + dx * this.cur, cy = ty + dy * this.cur, cz = tz + dz * this.cur;
    const g = groundAt(cx, cz, false, cy) + 0.4;
    if (cy < g) cy = g;
    // 山里、河道里：人和相机之间隔着山包、岸坡，就把相机抬高到能看见人为止（沿视线取几个点看地面高度）
    if (onTerrain(tx, tz) || onTerrain(cx, cz) || inChannel(tx, tz) || inChannel(cx, cz)) {
      let lift = 0;
      for (let k = 1; k <= 6; k++) {
        const f = k / 7, ry = ty + (cy - ty) * f, gy = groundAt(tx + (cx - tx) * f, tz + (cz - tz) * f, false, ry) + 0.35;
        if (gy > ry) lift = Math.max(lift, (gy - ry) / f);
      }
      this.lift = damp(this.lift || 0, Math.min(lift, 8), lift > (this.lift || 0) ? 12 : 3, dt);
    } else this.lift = damp(this.lift || 0, 0, 3, dt);
    cy += this.lift;
    const sh = G.shake;
    if (sh > 0.01) { cx += (Math.random() - 0.5) * sh * 0.5; cy += (Math.random() - 0.5) * sh * 0.5; cz += (Math.random() - 0.5) * sh * 0.5; }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 1.3);
      const e = this.blend * this.blend * (3 - 2 * this.blend);
      cam.position.set(lerp(this.from.x, cx, e), lerp(this.from.y, cy, e), lerp(this.from.z, cz, e));
    } else cam.position.set(cx, cy, cz);
    cam.lookAt(tx, ty + 0.4, tz);
    this.setFov(fov, 1 - Math.exp(-4 * dt));
  }
}
