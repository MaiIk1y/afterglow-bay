// 玩家：步行、跳跃、上下车与抢车、驾驶输入；第三人称相机
import { Char, FLOAT, PLAYER_LOOK, knockDown, flee, updatePed, gaitStep, hopOver, hopStep } from './people.js';
import { collideCircle, groundAt, rayHit } from './world.js';
import { onTerrain } from './terrain.js';
import { hillH, hillSlope } from './hillroad.js';
import { inChannel } from './channel.js';
import { SEA_Y, waterAt } from './sea.js';
import { clamp, damp, dampAngle, lerp, d2, rand } from './util.js';
import { runnerOn } from './goods.js';
import { ZL } from './city.js';
import { PIER, PLAT } from './const.js';
import { AFLOAT, BF, boatCircle, boatFloor, boatRay, fromBoat, toBoat } from './deck.js';
import { kitOf } from './vehicles.js';
const T = window.THREE;

const WALK = 3.9, RUN = 7.4, JUMP = 6.2, GRAV = 20, SWIM = 2.3, SPRINT_SWIM = 3.9;
const tmp = { x: 0, z: 0 };
const wrapA = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

// 把车里的人弄出来（被抢车、车着火）
export function ejectChar(ch, car, knock) {
  const s = Math.sin(car.h), c = Math.cos(car.h), side = ch.seatSide || 1, off = car.t.wid / 2 + 0.55;
  ch.car = null;
  ch.place(car.x + c * off * side, car.z - s * off * side, car.h + side * Math.PI / 2);
  if (ch.y < car.y) ch.y = car.y;
  ch.visible = true;
  if (waterAt(ch.x, ch.z) - groundAt(ch.x, ch.z, true, ch.y) > 0.9 && !ch.slain) { ch.swim = true; knock = false; }
  if (ch.kind === 'driver' || ch.kind === 'passenger') ch.kind = 'ped';
  if (ch.slain) knockDown(ch, c * side * 1.4, -s * side * 1.4, 0.6, 28);      // 死了的司机：拖出来躺在路边
  else if (knock) knockDown(ch, c * side * 2.6, -s * side * 2.6, 2.4, 1.7);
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
    this.climb = null;       // 正在往上爬：从水里上岸、上船
    this.on = null; this.bx = this.bz = this.bh = 0;      // 站在哪条船上、在船上的什么位置
  }
  spawn(x, z, h = 0) {
    const ch = this.ch;
    ch.place(x, z, h);
    ch.state = 'player'; ch.car = null; ch.visible = true; ch.fall = 0; ch.grounded = true; ch.speed = 0;
    this.entering = null; this.climb = null; this.on = null;
  }
  // 站在船上：船走、船转、船晃，人和镜头都跟着（船的物理算完以后叫）
  carry() {
    const b = this.on, ch = this.ch; if (!b || this.G.playerCar) return;
    if (b.gone || !AFLOAT.includes(b)) { this.on = null; return; }
    const w = fromBoat(b, this.bx, this.bz), dh = wrapA(b.h - this.bh);
    ch.x = w.x; ch.z = w.z; ch.h += dh; ch.aimH += dh; this.G.cam.yaw += dh; this.bh = b.h;
    if (ch.grounded) { const f = boatFloor(ch.x, ch.z, ch.y + 0.25); if (BF.b === b) ch.y = f; }
  }
  update(dt, st) {
    const G = this.G, ch = this.ch;
    if (G.playerCar) { this.drive(dt, st); return; }
    if (ch.state === 'down') {
      this.climb = null; updatePed(ch, dt, G);
      if (ch.timer <= 0 && ch.grounded) { ch.state = 'getup'; ch.timer = 0.55; }
      return;
    }
    if (ch.state === 'getup') {
      ch.timer -= dt;
      ch.fall = damp(ch.fall, 0, 9, dt);
      if (ch.timer <= 0) { ch.fall = 0; ch.state = 'player'; }
      return;
    }
    if (this.climb) this.climbStep(dt);
    else if (ch.swim) this.swim(dt, st);
    else this.foot(dt, st);
  }

  // ---------- 游泳 ----------
  // 浮在水面上，跟着海浪起伏；按住 Shift 游得快。游到岸壁、码头、船边，继续往前就爬上去
  swim(dt, st) {
    const G = this.G, ch = this.ch, w = waterAt(ch.x, ch.z);
    if (w < -90) { ch.swim = false; return; }
    this.entering = null; this.on = null;
    const yaw = G.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    let dx = fx * st.my - fz * st.mx, dz = fz * st.my + fx * st.mx, L = Math.hypot(dx, dz);
    if (L > 1) { dx /= L; dz /= L; L = 1; }
    const spd = (st.sprint ? SPRINT_SWIM : SWIM) * (G.save.bag.sk.swim ? 1.3 : 1) * (G.save.perk.fins ? 1.7 : 1);      // fins：专业脚蹼（海岸救生队的奖励）
    ch.vx = damp(ch.vx, dx * spd, 2.4, dt); ch.vz = damp(ch.vz, dz * spd, 2.4, dt);
    ch.speed = Math.hypot(ch.vx, ch.vz);
    if (ch.speed > 0.25) ch.h = dampAngle(ch.h, Math.atan2(ch.vx, ch.vz), 4.5, dt);
    const ph0 = ch.swimPh;
    ch.swimPh += Math.PI * 2 * (0.38 + 0.27 * ch.speed) * dt;
    // 上下：浮力
    ch.vy += ((w - FLOAT - ch.y) * 26 - ch.vy * 6) * dt;
    ch.y += ch.vy * dt;
    const ox = ch.x, oz = ch.z;
    ch.x += ch.vx * dt; ch.z += ch.vz * dt;
    tmp.x = ch.x; tmp.z = ch.z;
    collideCircle(tmp, 0.36, ch.y);
    if (AFLOAT.length) boatCircle(tmp, 0.36, ch.y);
    ch.x = tmp.x; ch.z = tmp.z;
    const g = groundAt(ch.x, ch.z, true, ch.y);
    if (g > ch.y + 0.5) { ch.x = ox; ch.z = oz; ch.vx *= 0.4; ch.vz *= 0.4; }
    else if (w - g < 1.2) {
      // 水浅了：站起来走
      ch.swim = false; ch.grounded = true; ch.vy = 0; ch.y = Math.max(ch.y, g);
      return;
    }
    // 划水的声音和水花
    if (ch.speed > 0.8 && Math.floor(ph0 / Math.PI) !== Math.floor(ch.swimPh / Math.PI)) {
      const sd = Math.floor(ch.swimPh / Math.PI) & 1 ? 1 : -1, c = Math.cos(ch.h), s = Math.sin(ch.h);
      if (G.sfx.stroke) G.sfx.stroke(0.4 + 0.15 * ch.speed);
      if (G.wake) { G.wake.emit(ch.x + c * 0.45 * sd + s * 0.6, ch.z - s * 0.45 * sd + c * 0.6, 0.35, 1.1, 1.6, 0.5); G.wake.emit(ch.x - s * 0.9, ch.z - c * 0.9, 0.5, 1.7, 2.4, 0.4); }
    }
    this.nearBoat(st); if (G.playerCar || !ch.swim) return;
    // 往前够得着能站的地方：爬上去
    if (L > 0.3) {
      const e = this.ledge(dx / L, dz / L, w);
      if (e) { this.climb = { t: 0, x0: ch.x, y0: ch.y, z0: ch.z, ...e }; ch.h = Math.atan2(dx, dz); G.sfx.stroke && G.sfx.stroke(1); }
    }
  }
  // 前面有没有够得着、站得下的岸边（比水面高不到 1.9 米）
  ledge(ux, uz, w) {
    const ch = this.ch;
    for (const d of [0.75, 1.15, 1.6]) {
      const x = ch.x + ux * d, z = ch.z + uz * d, g = groundAt(x, z, true, w + 1.4);
      if (g < w - 0.9 || g > w + 1.9 || g - ch.y < 0.55) continue;
      const x1 = x + ux * 0.35, z1 = z + uz * 0.35, g1 = groundAt(x1, z1, true, w + 1.4);
      if (Math.abs(g1 - g) > 0.6) continue;
      tmp.x = x1; tmp.z = z1;
      collideCircle(tmp, 0.3, g1 + 0.1); if (AFLOAT.length) boatCircle(tmp, 0.3, g1 + 0.1);
      if (Math.hypot(tmp.x - x1, tmp.z - z1) > 0.3) continue;
      return { x1: tmp.x, y1: g1, z1: tmp.z };
    }
    return null;
  }
  climbStep(dt) {
    const ch = this.ch, c = this.climb;
    if (c.T) { if (hopStep(ch, c, dt)) { this.climb = null; this.G.sfx.step(); if (ch.y - c.g > 0.3) { ch.grounded = false; ch.vy = -0.5; } else ch.y = c.g; } return; }      // 翻栏杆
    c.t = ch.climbT = Math.min(1, c.t + dt / 0.95);
    const up = clamp(c.t / 0.62, 0, 1), fw = clamp((c.t - 0.45) / 0.55, 0, 1), e = fw * fw * (3 - 2 * fw);
    ch.y = lerp(c.y0, c.y1, 1 - (1 - up) * (1 - up));
    ch.x = lerp(c.x0, c.x1, e); ch.z = lerp(c.z0, c.z1, e);
    ch.speed = 0; ch.vx = ch.vz = ch.vy = 0; ch.grounded = true;
    if (c.t > 0.3) ch.swim = false;
    if (c.t >= 1) { this.climb = null; ch.y = Math.max(ch.y, groundAt(ch.x, ch.z, true, ch.y)); }
  }

  // ---------- 步行 ----------
  foot(dt, st) {
    const G = this.G, ch = this.ch;
    const yaw = G.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw);
    let dx = fx * st.my - fz * st.mx, dz = fz * st.my + fx * st.mx;
    let L = Math.hypot(dx, dz);
    if (L > 1) { dx /= L; dz /= L; L = 1; }
    // 举着枪、挥着棍子的时候：走得慢，身子朝着目标，脚可以横着、倒着走
    const A = G.arms, armed = ch.aiming || ch.atk > 0;
    let spd = armed ? (A.cam.scope ? 1.5 : ch.atk > 0 && !ch.aiming ? 1.7 : 2.6) : st.sprint ? RUN * (G.buff.fast > 0 ? 1.16 : 1) * (runnerOn(G) ? 1.07 : 1) : WALK;
    if (st.sprint && !armed) ch.fightT = 0;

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

    // 蹚水：水越深走得越慢
    const wl = waterAt(ch.x, ch.z), wade = clamp((wl - ch.y - 0.25) / 1.1, 0, 1);
    spd *= 1 - 0.58 * wade;
    const k = ch.grounded ? 11 : 2.2;
    ch.vx = damp(ch.vx, dx * spd * L, k, dt);
    ch.vz = damp(ch.vz, dz * spd * L, k, dt);
    ch.speed = Math.hypot(ch.vx, ch.vz);
    let gait = 1;
    if (armed) {
      const lg = ch.aiming && ch.wp && ch.wp.hold.cls === 'long';
      let off = lg ? -0.35 : ch.aiming ? -0.12 : 0;
      if (ch.speed > 0.35) {
        const r = wrapA(Math.atan2(ch.vx, ch.vz) - ch.aimH), a = Math.abs(r);
        this.back = a > (this.back ? 1.45 : 1.85);
        off = clamp(this.back ? r - Math.sign(r) * Math.PI : r, -1.05, 1.05); gait = this.back ? -1 : 1;
      }
      ch.h = dampAngle(ch.h, ch.aimH + off, 10, dt);
      // 出拳、挥棍时往前跨一步
      const tg = ch.atk > 0 && ch.atk < 0.45 && ch.atkK !== 'throw' && A.tgt;
      if (tg) { const gx = tg.x - ch.x, gz = tg.z - ch.z, gd = Math.hypot(gx, gz); if (gd > 1.05 && gd < 3.4) { ch.vx = damp(ch.vx, gx / gd * 4.2, 14, dt); ch.vz = damp(ch.vz, gz / gd * 4.2, 14, dt); } }
    } else if (ch.speed > 0.3) ch.h = dampAngle(ch.h, Math.atan2(ch.vx, ch.vz), 12, dt);
    if (!armed && ch.fightT > 0) ch.aimH = dampAngle(ch.aimH, ch.h, 6, dt);

    const ox = ch.x, oz = ch.z;
    ch.x += ch.vx * dt; ch.z += ch.vz * dt;
    tmp.x = ch.x; tmp.z = ch.z;
    collideCircle(tmp, 0.36, ch.y);
    if (AFLOAT.length) { boatCircle(tmp, 0.36, ch.y); BF.b = null; }
    ch.x = tmp.x; ch.z = tmp.z;
    const g = groundAt(ch.x, ch.z, true, ch.y);
    if (g - ch.y > (AFLOAT.length && BF.b ? 0.8 : 0.55)) { ch.x = ox; ch.z = oz; ch.vx *= 0.3; ch.vz *= 0.3; }
    // 山上太陡的坡（超过约 45°）爬不上去（站在高架桥上的时候不管桥下的山坡）
    else if (ch.grounded && onTerrain(ch.x, ch.z) && ch.y - hillH(ch.x, ch.z) < 0.5) {
      const sl = hillSlope(ch.x, ch.z), sp = Math.hypot(ch.vx, ch.vz);
      if (sl && sp > 0.2 && (sl[0] * ch.vx + sl[1] * ch.vz) / sp > 1.0) { ch.x = ox; ch.z = oz; ch.vx *= 0.3; ch.vz *= 0.3; }
    }

    const g2 = groundAt(ch.x, ch.z, true, ch.y);
    // 水没过胸口、或者从高处掉进深水里：开始游
    if (wl - g2 > 1.3 && ch.y < wl - (ch.grounded ? 1.25 : 0.7)) {
      ch.swim = true; ch.grounded = true;
      if (ch.vy < -2.5 && G.onSplash) G.onSplash(ch.x, wl, ch.z, Math.min(1.5, -ch.vy * 0.11));
      ch.vy *= 0.45;
      return;
    }
    if (ch.grounded) {
      if (st.jumpEdge) {
        // 面前是栏杆、矮墙、半人高的台子：翻过去；没东西挡着就是普通的跳
        const c = !this.on && !this.entering && (L > 0.3 ? hopOver(ch, dx / L, dz / L) : hopOver(ch, Math.sin(ch.h), Math.cos(ch.h)));
        G.sfx.step(); if (c) { this.climb = c; ch.aiming = false; return; }
        ch.vy = JUMP; ch.grounded = false;
      }
      else if (g2 < ch.y - 0.35) { ch.grounded = false; ch.vy = 0; }
      else ch.y = damp(ch.y, g2, 28, dt);
    }
    if (!ch.grounded) {
      ch.vy -= GRAV * dt;
      ch.y += ch.vy * dt;
      if (ch.y <= g2) {
        const v = -ch.vy; ch.y = g2; ch.vy = 0; ch.grounded = true; G.sfx.step();
        // 从 4 米半以上跳下来会摔伤：8 米大约掉三成血，20 米以上就没命了
        if (v > 13.4) { const d = (v - 13.4) * 6.5; G.shake = Math.min(1, (G.shake || 0) + 0.3 + d * 0.01); if (d > 18) { G.sfx.thud && G.sfx.thud(1); knockDown(ch, ch.vx * 0.6, ch.vz * 0.6, 1.4, 0.9); } G.hurt(d); return; }
      }
    }
    if (AFLOAT.length) { boatFloor(ch.x, ch.z, ch.y + 0.3); const b = BF.b; if (b && (!ch.grounded || ch.y - boatFloor(ch.x, ch.z, ch.y + 0.3) < 0.35)) { const q = toBoat(b, ch.x, ch.z); this.on = b; this.bx = q.x; this.bz = q.z; this.bh = b.h; } else this.on = null; } else this.on = null;
    gaitStep(ch, dt, gait);
    if (ch.grounded && ch.speed > 1) {
      const n = Math.floor(ch.phase / Math.PI);
      if (n !== this.stepPh) {
        this.stepPh = n;
        if (wl > ch.y + 0.06) { if (G.sfx.stroke) G.sfx.stroke(0.25); if (G.wake) G.wake.emit(ch.x, ch.z, 0.3, 1.2, 1.4, 0.45); } else G.sfx.step();
      }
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
      } else this.nearBoat(st);
    }
  }
  // 旁边的船：小船直接开走；大船先上甲板，站在甲板上再按一次去驾驶台
  nearBoat(st) {
    const G = this.G, ch = this.ch, b = AFLOAT.length ? G.fleet.reach(ch) : null; if (!b || G.prompt) return;
    const up = b.t.len > 12.7 && this.on !== b; if (b.locked && !up) return;      // 剧情里的大船：能上，不能开走
    G.prompt = `${G.touchHint('F')}${b.driver ? '抢船' : up ? '上船' : '开船'}：${b.cn || b.t.cn}`;
    if (!st.enter) return;
    if (!up) return this.enterCar(b);
    const s = G.fleet.board(ch, b); if (!s) return;
    ch.x = s.x; ch.y = s.y; ch.z = s.z; ch.vx = ch.vz = ch.vy = 0; ch.swim = false; ch.grounded = true; ch.h = Math.atan2(b.x - s.x, b.z - s.z);
    const q = toBoat(b, s.x, s.z); this.on = b; this.bx = q.x; this.bz = q.z; this.bh = b.h; G.cam.startBlend(); G.sfx.step();
  }
  nearCar() {
    const ch = this.ch;
    let best = null, bd = 5.2 * 5.2;
    for (const c of this.G.cars) {
      if (!c.active || c.dead || c.drowned || c.show || Math.abs(c.y - ch.y) > 2.2) continue;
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
    this.entering = null; this.on = null; ch.swim = false; this.climb = null;
    const drv = car.driver;
    let crime = null;
    if (drv && drv !== ch) {
      crime = drv.slain ? null : drv.kind === 'cop' ? 'jackcop' : 'carjack';
      ejectChar(drv, car, true);
    } else if (car.t.police && car.kind !== 'stolen') crime = 'stealcop';
    if (car.ai) car.ai = null;
    car.siren = false;
    if (car.kind === 'traffic' || car.kind === 'police' || car.kind === 'moored') car.kind = 'stolen';
    // 抢来的车发动机本来就在转；停着的车要先打火
    car.engineWarm = !!(drv && drv !== ch) || car.speed > 1;
    car.driver = ch;
    car.wake();
    car.ctl.thr = 0; car.ctl.steer = 0; car.ctl.hb = false;
    ch.state = 'seated'; ch.car = car; ch.seatSide = 1;
    ch.vx = ch.vz = ch.vy = 0; ch.fall = 0; ch.grounded = true; ch.speed = 0;
    G.playerCar = car; ch.visible = !car.t.inside;
    if (car.isBoat && !car.lent && G.save.perk.prop) car.tune = 1.13;      // 竞赛螺旋桨（水上赛会的奖励）
    if (!car.isBoat && !car.kit && G.save.perk.kit) car.kit = kitOf(car);      // 漂移套件（云顶车会的奖励）
    if (car.isBoat) { G.cam.startBlend(); G.sfx.stroke && G.sfx.stroke(1); } else G.sfx.door();
    if (crime) G.crime(crime, car);
  }

  // 下车；force：任何速度都直接站到车旁（任务结束、被捕等）
  exit(force = false) {
    const G = this.G, ch = this.ch, car = G.playerCar;
    if (!car) return;
    ch.visible = true;
    if (car.isBoat) return this.leave(car);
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
    // 车掉进海里：人从车里浮上来
    const w = waterAt(ch.x, ch.z);
    if (w - groundAt(ch.x, ch.z, true, ch.y) > 1.3) { ch.swim = true; ch.grounded = true; ch.y = Math.min(w - 1.2, Math.max(ch.y, w - 2.6)); car.ctl.thr = 0; car.ctl.hb = false; return; }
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

  // 下船：旁边有码头就站到码头上，大船留在驾驶台边上，都没有就下水
  leave(car) {
    const G = this.G, ch = this.ch, v = car.speed, s = G.fleet.spot(car);
    car.driver = null; car.ctl.thr = 0; car.ctl.steer = 0; car.ctl.hb = false; G.playerCar = null; G.lastCar = car; ch.car = null; ch.state = 'player';
    ch.place(s.x, s.z, car.h); ch.y = s.y; ch.grounded = true; ch.vy = 0; this.on = null;
    if (s.on) { const q = toBoat(car, s.x, s.z); this.on = car; this.bx = q.x; this.bz = q.z; this.bh = car.h; }
    else if (s.swim) {
      const w = waterAt(s.x, s.z), g = groundAt(s.x, s.z, true, w - 1.4);
      if (w - g > 1.2) { ch.swim = true; ch.y = w - 1.1; ch.vx = car.vx * 0.5; ch.vz = car.vz * 0.5; if (G.onSplash) G.onSplash(ch.x, w, ch.z, 0.6 + Math.min(0.9, v * 0.05)); } else ch.y = g;
    } else G.sfx.step();
    G.cam.startBlend();
  }

  // ---------- 驾驶 ----------
  drive(dt, st) {
    const G = this.G, ch = this.ch, car = G.playerCar;
    let thr = st.thr, hb = st.hb;
    if (G.raceHold) { thr = 0; hb = true; }
    car.ctl.thr = thr; car.ctl.steer = st.steer; car.ctl.hb = hb;
    car.wake();
    ch.x = car.x; ch.y = car.y; ch.z = car.z; ch.h = car.h;
    if (car.isBoat) {
      if (car.dead && !car.exploded) G.prompt = `船着火了！${G.touchHint('F')}跳船`;
      else if (car.aground > 0 && car.speed < 1.2) G.prompt = '搁浅了，换个方向给油，退回深水里';
      if (st.horn) { const big = car.t.len > 14; G.sfx.horn(1, 0, big ? 'ship' : 'boat'); }
      if (st.enter || car.sunk) this.exit(false);
      return;
    }
    if (car.dead && !car.exploded) G.prompt = `车着火了！${G.touchHint('F')}下车`;
    if (car.wet > 0.3) {
      G.prompt = `车在往下沉！${G.touchHint('F')}游出来`;
      if (car.wet > 4.2) { this.exit(true); return; }
    }
    if (st.horn) {
      G.sfx.horn(1, 0, car.t.style === 'van' || car.t.style === 'pickup' ? 'truck' : car.t.sporty ? 'sport' : 'car');
      for (const p of G.chars) if (p.kind === 'ped' && d2(p.x, p.z, car.x, car.z) < 144) flee(p, car.x, car.z, 3);
    }
    if (st.enter) this.exit(false);
  }
}

// ---------- 第三人称相机 ----------
// 船、镜头、船马上要到的地方，离栈桥的桥面最近还有多远（在桥下是 0）
const offRect = (x, z, r, z0, z1) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(z0 - z, 0, z - z1));
const offPier = (x, z) => (x > -45 || z < 480 || z > 620 ? 99 : Math.min(offRect(x, z, PIER, PIER.z0, PIER.z1), offRect(x, z, PLAT, PLAT.z0, PLAT.z1)));
const lidGap = (x, z, cx, cz, ax, az) => Math.min(offPier(x, z), offPier(cx, cz), offPier((x + cx) / 2, (z + cz) / 2), offPier(x + ax, z + az));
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
    this.follow(dt, st, dead);
    // 买东西、看车时自己摆的镜头：平滑地过去，关上再平滑地回来
    const V = this.view || this.vw, k = (this.vk = damp(this.vk || 0, this.view ? 1 : 0, this.view ? 7 : 9, dt)), cam = this.cam;
    if (this.view) this.vw = this.view;
    if (V && k > 0.003) {
      const e = k * k * (3 - 2 * k), p = cam.position, d = cam.getWorldDirection(this.look), L = Math.max(1, Math.hypot(V.lx - p.x, V.ly - p.y, V.lz - p.z)), tx = p.x + d.x * L, ty = p.y + d.y * L, tz = p.z + d.z * L;
      p.set(lerp(p.x, V.x, e), lerp(p.y, V.y, e), lerp(p.z, V.z, e)); cam.lookAt(lerp(tx, V.lx, e), lerp(ty, V.ly, e), lerp(tz, V.lz, e));
      const f = lerp(this.fov, V.fov, e); if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    }
    // 喝多了：画面晃
    const dr = Math.min(1, this.G.buff.drunk / 12);
    if (dr > 0.01) { const t = this.G.clock; this.yaw += Math.sin(t * 0.83) * 0.16 * dr * dt; cam.rotateZ(Math.sin(t * 0.71) * 0.055 * dr); cam.rotateX(Math.sin(t * 1.13) * 0.018 * dr); }
  }
  follow(dt, st, dead) {
    const G = this.G, cam = this.cam, ac = G.arms && !G.playerCar ? G.arms.cam : null;
    // 瞄准：镜头滑到右肩后面、拉近；开镜时直接用眼睛看
    const ak = (this.ak = damp(this.ak || 0, ac ? ac.aim : 0, ac && ac.aim > (this.ak || 0) ? 12 : 7, dt)), slow = ak > 0.02 || (ac && ac.scope) ? Math.min(1, cam.fov / 62) : 1;
    if (st.lookX || st.lookY) {
      this.yaw -= st.lookX * 0.0026 * this.sens * slow;
      this.pitch = clamp(this.pitch + st.lookY * 0.0022 * this.sens * slow, lerp(-0.32, -1.15, ac && ac.scope ? 1 : ak), 1.25);
      this.idle = 0;
    } else this.idle += dt;
    if (st.cam) this.zoom = this.zoom === 1 ? 1.45 : this.zoom === 1.45 ? 0.72 : 1;
    if (st.zoom && !(ac && ac.scope)) this.zoom = clamp(this.zoom * Math.pow(1.12, st.zoom), 0.6, 2.2);
    // 后坐力：枪口往上跳，一半自己落回来
    if (ac && (ac.kick || ac.kickY)) { const q = 1 - Math.exp(-22 * dt), a = ac.kick * q, b = ac.kickY * q; ac.kick = ac.kick - a < 1e-5 ? 0 : ac.kick - a; ac.kickY = Math.abs(ac.kickY - b) < 1e-5 ? 0 : ac.kickY - b; this.pitch = Math.max(-1.15, this.pitch - a); this.back = (this.back || 0) + a * 0.55; this.yaw += b; }
    if (this.back > 0) { const r = this.back * (1 - Math.exp(-5 * dt)); this.back -= r; this.pitch += r; }
    if (ac && ac.scope) return this.scope(dt, ac, dead);
    const car = G.playerCar, da = (this.da = damp(this.da || 0, car && G.arms ? G.arms.cam.aim : 0, 8, dt)); if (da > 0.05 && car) this.idle = 0;
    let tx, ty, tz, want, fov = 62;
    if (car) {
      tx = car.x; tz = car.z; ty = car.y + 1.45 + (car.t.style === 'van' ? 0.6 : 0);
      want = (4.4 + car.t.len * 0.55 + Math.min(car.speed, 45) * 0.04) * this.zoom;
      // 船：越大离得越远；高度不跟着每一个浪头抖
      if (car.isBoat) { const L = car.t.len, y0 = SEA_Y + 1.25 + L * 0.09; this.by = damp(Math.abs((this.by ?? 99) - car.y) > 5 ? car.y : this.by, car.y, 3.2, dt); ty = y0 + (this.by - SEA_Y) * 0.8; want = (4.0 + L * (car.t.sail ? 1.05 : 0.82) + Math.min(car.speed, 40) * 0.06) * this.zoom; }
      // focus { x, z, k }：任务里要看清的地方（落水的人……），镜头凑近、抬高一些，朝着那边；玩家自己转镜头时不抢
      const F = this.focus, fk = (this.fk = damp(this.fk || 0, F ? F.k : 0, 2.4, dt)); if (F) { this.fx = F.x; this.fz = F.z; }
      if (this.idle > 1.0 && car.speed > 3) {
        const target = car.vf > -1 ? Math.atan2(car.vx, car.vz) : car.h;
        this.yaw = dampAngle(this.yaw, target, 2.3 * (1 - fk), dt);
        this.pitch = damp(this.pitch, 0.22, 1.4 * (1 - fk), dt);
      }
      if (fk > 0.003) {
        if (this.idle > 0.6) { this.yaw = dampAngle(this.yaw, Math.atan2(this.fx - car.x, this.fz - car.z), 1.9 * fk, dt); this.pitch = damp(this.pitch, 0.5, 1.6 * fk, dt); }
        tx += (this.fx - tx) * 0.42 * fk; tz += (this.fz - tz) * 0.42 * fk; want *= 1 - 0.3 * fk;
      }
      fov = 62 + clamp((Math.abs(car.vf) - 12) * 0.36, 0, 17);
      if (da > 0.001) { want *= 1 - 0.2 * da; ty += (0.55 + (car.isBoat ? car.t.len * 0.03 : 0)) * da; fov = lerp(fov, 54, da * 0.8); }
    } else {
      const p = G.player;
      this.sw = damp(this.sw || 0, p.swim ? 1 : 0, 4, dt);
      tx = p.x; ty = p.y + 1.5 + 0.25 * this.sw; tz = p.z;
      want = lerp(4.4 * this.zoom, ac ? ac.dist : 2, ak);
      const ik = G.rooms ? G.rooms.in : 0;      // 在店里：镜头凑近一些，不然总贴着墙
      if (ik > 0.001) {
        want = lerp(want, Math.min(want, 2.7), ik); ty += 0.12 * ik;
        // 背后就是墙：镜头挪到右肩外面，人不挡着屋里
        const q = (this.sq = damp(this.sq || 0, ak > 0.05 ? 0 : ik * clamp((2.1 - this.cur) / 1.1, 0, 1), 4, dt));
        if (q > 0.01) { const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw), rh = rayHit(tx, ty, tz, rx, 0, rz, 0.75), s = Math.max(0, Math.min(0.42 * q, rh - 0.3)); tx += rx * s; tz += rz * s; ty += 0.1 * q; }
      }
      if (ak > 0.001) {
        // 往右让开一点，人不挡准星；右边是墙就少让一些
        const rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw), sd = ac.side * ak, rh = rayHit(tx, ty, tz, rx, 0, rz, sd + 0.3), s = Math.max(0, Math.min(sd, rh - 0.3));
        tx += rx * s; tz += rz * s; ty += 0.23 * ak;
        fov = lerp(62, ac.fov, ak);
      }
    }
    const pk = this.port();
    want *= 1 + pk * 0.7;
    fov += pk * 26;
    if (dead) { want *= 1.7; this.pitch = damp(this.pitch, 0.85, 1.2, dt); this.yaw += dt * 0.25; }
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const dx = -Math.sin(this.yaw) * cp, dy = sp, dz = -Math.cos(this.yaw) * cp;
    // 抬头瞄天上：镜头会低到地面，往前凑近一些，准星的方向不变
    if (ak > 0.3 && dy < -0.05) want = Math.min(want, Math.max(0.8, (ty - groundAt(tx + dx * want, tz + dz * want, false, ty) - 0.35) / -dy));
    let hit = rayHit(tx, ty, tz, dx, dy, dz, want + 0.35);
    if (AFLOAT.length && (!car || car.isBoat)) hit = Math.min(hit, boatRay(tx, ty, tz, dx, dy, dz, want + 0.35, car));
    const d = hit < want + 0.35 ? Math.max(0.9, hit - 0.35) : want;
    this.cur = d < this.cur ? (ak > 0.05 ? damp(this.cur, d, 16, dt) : d) : damp(this.cur, d, 3.5 + 6 * ak, dt);
    if (this.cur > d && hit < want + 0.35) this.cur = d;
    let cx = tx + dx * this.cur, cy = ty + dy * this.cur, cz = tz + dz * this.cur;
    const g = Math.max(groundAt(cx, cz, false, cy) + 0.4, waterAt(cx, cz) + 0.5);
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
    // 开船、游泳从栈桥底下过：镜头压到桥板下面
    const wet = (car && car.isBoat) || G.player.swim, lx = wet ? lidGap(tx, tz, cx, cz, car ? car.vx * 0.4 : 0, car ? car.vz * 0.4 : 0) : 99;
    this.lid = damp(this.lid || 0, ty < 2.4 ? clamp((5 - lx) / 4, 0, 1) : 0, 9, dt); if (this.lid > 0.004) cy = lerp(cy, Math.max(Math.min(cy, PIER.h - 0.74), waterAt(cx, cz) + 0.5), this.lid);
    const sh = G.shake;
    if (sh > 0.01) { cx += (Math.random() - 0.5) * sh * 0.5; cy += (Math.random() - 0.5) * sh * 0.5; cz += (Math.random() - 0.5) * sh * 0.5; }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt / 1.3);
      const e = this.blend * this.blend * (3 - 2 * this.blend);
      cam.position.set(lerp(this.from.x, cx, e), lerp(this.from.y, cy, e), lerp(this.from.z, cz, e));
    } else cam.position.set(cx, cy, cz);
    cam.lookAt(tx, ty + 0.4 * (1 - ak) * Math.min(1, this.cur / 2.6) * (1 - this.lid), tz);      // 贴着墙、镜头凑得很近时不往上看
    this.setFov(fov, 1 - Math.exp(-(4 + 9 * ak) * dt));
  }
  // 狙击镜：从眼睛的位置看出去，倍率由滚轮调；呼吸时准星轻轻晃，站稳了晃得小
  scope(dt, ac, dead) {
    const p = this.G.player, cam = this.cam, t = this.G.clock, m = 0.0009 + 0.0022 * Math.min(1, p.speed / 2), y = this.yaw + Math.sin(t * 0.9) * m, k = this.pitch + Math.sin(t * 1.37 + 1) * m;
    const cp = Math.cos(k), fx = Math.sin(y) * cp, fy = -Math.sin(k), fz = Math.cos(y) * cp;
    cam.position.set(p.x + fx * 0.15, p.y + 1.60 * (p.hs || 1), p.z + fz * 0.15);
    const sh = Math.min(0.12, this.G.shake * 0.12); if (sh > 0.002) { cam.position.x += (Math.random() - 0.5) * sh; cam.position.y += (Math.random() - 0.5) * sh; }
    cam.lookAt(cam.position.x + fx * 10, cam.position.y + fy * 10, cam.position.z + fz * 10);
    this.cur = 1.2; this.ak = 1; this.blend = 1; this.setFov(ac.fov, 1 - Math.exp(-18 * dt));
  }
}
