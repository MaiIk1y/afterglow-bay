// 交通与警察 AI：沿车道行驶、路口转弯、避让、超车；警察追捕
import { N, P, RH, LANE, SIZE, DIRS, rightOf, nodeOk } from './const.js';
import { clamp, damp, rand, pick, chance, wrapAngle, d2 } from './util.js';
import { losBlocked, pointBlocked } from './world.js';
import { Car, TRAFFIC_MIX } from './vehicles.js';
import { Char, randomLook, COP_LOOK } from './people.js';

const E = RH + 4; // 路口进出点到路口中心的距离

function weighted(opts) {
  let s = 0;
  for (const o of opts) s += o[1];
  let r = Math.random() * s;
  for (const o of opts) { r -= o[1]; if (r <= 0) return o[0]; }
  return opts[opts.length - 1][0];
}

function pushTurn(ai, Bx, Bz, d, nd) {
  const lo = ai.lane;
  const [dx, dz] = DIRS[d], [rx, rz] = rightOf(dx, dz);
  const [ex, ez] = DIRS[nd], [sx, sz] = rightOf(ex, ez);
  const inX = Bx - dx * E + rx * lo, inZ = Bz - dz * E + rz * lo;
  const outX = Bx + ex * E + sx * lo, outZ = Bz + ez * E + sz * lo;
  const cs = ai.cruise;
  if (nd === d) {
    ai.path.push({ x: inX, z: inZ, s: cs }, { x: outX, z: outZ, s: cs });
    return;
  }
  const ts = (nd === (d + 1) % 4 ? 6.5 : 8.5) * ai.turnMul;
  const cx = Bx + (rx + sx) * lo, cz = Bz + (rz + sz) * lo;
  ai.path.push({ x: inX, z: inZ, s: ts });
  for (const t of [0.25, 0.5, 0.75]) {
    const u = 1 - t;
    ai.path.push({ x: u * u * inX + 2 * u * t * cx + t * t * outX, z: u * u * inZ + 2 * u * t * cz + t * t * outZ, s: ts });
  }
  ai.path.push({ x: outX, z: outZ, s: ts + 3 });
}

function planNext(car) {
  const ai = car.ai, d = ai.d;
  const opts = [];
  for (const [nd, w] of [[d, 0.56], [(d + 1) % 4, 0.24], [(d + 3) % 4, 0.2]]) {
    const [ex, ez] = DIRS[nd];
    if (nodeOk(ai.ni + ex, ai.nj + ez)) opts.push([nd, w]);
  }
  let nd;
  if (!opts.length) nd = (d + 2) % 4;
  else if (ai.route) {
    // 按给定路线走（一串相邻路口，比赛对手用）
    while (ai.ri < ai.route.length && ai.route[ai.ri].i === ai.ni && ai.route[ai.ri].j === ai.nj) ai.ri++;
    const r = ai.route[ai.ri];
    nd = -1;
    if (r) for (const [o] of opts) if (ai.ni + DIRS[o][0] === r.i && ai.nj + DIRS[o][1] === r.j) nd = o;
    if (nd < 0) nd = weighted(opts);
  } else if (ai.flee) {
    // 逃跑：挑离追兵最远的方向，带点随机；有终点（goal）时同时往终点跑
    const fi = ai.flee.x / P, fj = ai.flee.z / P, g = ai.goal;
    let best = -1e9;
    nd = opts[0][0];
    for (const [o] of opts) {
      const ni = ai.ni + DIRS[o][0], nj = ai.nj + DIRS[o][1];
      let sc = Math.hypot(ni - fi, nj - fj) * (g ? 0.35 : 1) + Math.random() * 1.5 + (o === d ? 0.4 : 0);
      if (g) sc -= Math.abs(ni - g.i) + Math.abs(nj - g.j);
      else sc += Math.min(ni, nj, N - ni, N - nj, 2) * 0.6;
      if (sc > best) { best = sc; nd = o; }
    }
  } else if (ai.target) {
    const ti = Math.round(ai.target.x / P), tj = Math.round(ai.target.z / P);
    let best = 1e9;
    nd = opts[0][0];
    for (const [o] of opts) {
      const ni = ai.ni + DIRS[o][0], nj = ai.nj + DIRS[o][1];
      const dd = Math.abs(ni - ti) + Math.abs(nj - tj) + (o === d ? -0.1 : 0);
      if (dd < best) { best = dd; nd = o; }
    }
  } else nd = weighted(opts);
  pushTurn(ai, ai.ni * P, ai.nj * P, d, nd);
  ai.d = nd;
  ai.ni += DIRS[nd][0];
  ai.nj += DIRS[nd][1];
}

function nextNodeFor(x, z, d) {
  const [dx, dz] = DIRS[d];
  if (dx !== 0) return [dx > 0 ? Math.floor(x / P + 0.15) + 1 : Math.ceil(x / P - 0.15) - 1, Math.round(z / P)];
  return [Math.round(x / P), dz > 0 ? Math.floor(z / P + 0.15) + 1 : Math.ceil(z / P - 0.15) - 1];
}

export function resetRoute(car) {
  const ai = car.ai;
  const s = Math.sin(car.h), c = Math.cos(car.h);
  let d = 0, bd = -2;
  for (let k = 0; k < 4; k++) { const v = DIRS[k][0] * s + DIRS[k][1] * c; if (v > bd) { bd = v; d = k; } }
  let [ni, nj] = nextNodeFor(car.x, car.z, d);
  if (!nodeOk(ni, nj)) { d = (d + 2) % 4; [ni, nj] = nextNodeFor(car.x, car.z, d); }
  ai.d = d; ai.ni = clamp(ni, 0, N); ai.nj = clamp(nj, 0, N);
  ai.path.length = 0;
  ai.prev = { x: car.x, z: car.z };
  planNext(car);
  planNext(car);
}

// opts.mode：null 普通车流；'flee' 逃跑（opts.flee 是追兵位置）；'race' 按路线比赛；'hunt' 追着玩家撞
export function makeAI(car, opts = {}) {
  car.ai = {
    d: 0, ni: 0, nj: 0, path: [], prev: { x: car.x, z: car.z }, target: null,
    lane: LANE + rand(-0.25, 0.25), cruise: opts.cruise ?? rand(10, 13.5), turnMul: 1,
    off: 0, offT: 0, blocked: 0, stuck: 0, push: 0, rev: 0, honk: 0, police: !!opts.police, direct: false,
    mode: opts.mode || null, fast: opts.fast || 20, rubber: 1, hold: !!opts.hold,
    flee: opts.flee || null, goal: opts.goal || null, route: opts.route || null, ri: 0,
  };
  resetRoute(car);
  return car.ai;
}
// 任务结束后把车交还给普通车流
export function calmAI(ai) {
  Object.assign(ai, { mode: null, flee: null, goal: null, route: null, hold: false, target: null, direct: false, cruise: rand(10, 13.5), turnMul: 1, lane: LANE, rubber: 1 });
}

// 前方障碍检测
const OB = { dist: 0, who: null, ld: 0, slow: false };
function obstacle(car, G, range, width) {
  const s = Math.sin(car.h), c = Math.cos(car.h);
  OB.dist = range; OB.who = null; OB.ld = 0; OB.slow = false;
  const test = (x, z, w, obj, sp) => {
    const dx = x - car.x, dz = z - car.z;
    if (dx > range || dx < -range || dz > range || dz < -range) return;
    const fd = dx * s + dz * c;
    if (fd <= 0.5 || fd >= OB.dist) return;
    const ld = -dx * c + dz * s;
    if (Math.abs(ld) < w) { OB.dist = fd; OB.who = obj; OB.ld = ld; OB.slow = sp < 0.6; }
  };
  for (const o of G.cars) if (o !== car && o.active) test(o.x, o.z, width, o, o.speed);
  for (const ch of G.chars) if (ch.visible && ch.state !== 'seated') test(ch.x, ch.z, width - 0.6, ch, ch.speed);
  return OB;
}

// 纯追踪：沿路径找前视点
function pursue(car, dt, G) {
  const ai = car.ai, path = ai.path;
  while (path.length > 1) {
    const p = path[0];
    const dx = p.x - car.x, dz = p.z - car.z;
    if (dx * dx + dz * dz < 9) { ai.prev = path.shift(); continue; }
    const n = path[1];
    if ((car.x - p.x) * (n.x - p.x) + (car.z - p.z) * (n.z - p.z) > 0) { ai.prev = path.shift(); continue; }
    break;
  }
  let guard = 0;
  while (path.length < 7 && guard++ < 4) planNext(car);
  const spd = Math.max(car.vf, 0);
  const look = 4.5 + spd * 0.42;
  let ax = ai.prev.x, az = ai.prev.z, bx = path[0].x, bz = path[0].z;
  let sx = bx - ax, sz = bz - az, len = Math.hypot(sx, sz) || 1e-3;
  const t = ((car.x - ax) * sx + (car.z - az) * sz) / len;
  let rem = Math.max(t, 0) + look, i = 0;
  while (rem > len && i < path.length - 1) {
    rem -= len; ax = bx; az = bz; i++;
    bx = path[i].x; bz = path[i].z; sx = bx - ax; sz = bz - az; len = Math.hypot(sx, sz) || 1e-3;
  }
  rem = Math.min(rem, len);
  const ux = sx / len, uz = sz / len;
  let tx = ax + ux * rem, tz = az + uz * rem;
  if (ai.off) { tx += uz * ai.off; tz += -ux * ai.off; }
  let ts = ai.cruise;
  for (let k = 0; k < path.length; k++) {
    const p = path[k];
    const dd = Math.hypot(p.x - car.x, p.z - car.z);
    if (dd > 30) break;
    ts = Math.min(ts, p.s + dd * 0.32);
  }
  return [tx, tz, ts];
}

function steerTo(car, tx, tz) {
  const diff = wrapAngle(Math.atan2(tx - car.x, tz - car.z) - car.h);
  return clamp(-diff * 2.4, -1, 1);
}

function applySpeed(car, ts, dt) {
  const err = ts - car.vf;
  if (ts < 0.4 && car.vf < 1.2) { car.ctl.thr = 0; car.ctl.hb = true; return; }
  car.ctl.hb = false;
  car.ctl.thr = clamp(err * 0.4, -1, 1);
}

function driveTraffic(car, dt, G) {
  const ai = car.ai;
  if (ai.rev > 0) {
    ai.rev -= dt;
    car.ctl.thr = -0.7; car.ctl.hb = false; car.ctl.steer = -ai.revSteer;
    if (ai.rev <= 0) resetRoute(car);
    return;
  }
  let [tx, tz, ts] = pursue(car, dt, G);
  car.ctl.steer = steerTo(car, tx, tz);
  const brakeD = 5.5 + Math.max(car.vf, 0) * 1.25;
  const ob = obstacle(car, G, Math.max(brakeD + 6, 14), 2.3);
  if (ob.who) {
    const allow = Math.max(0, (ob.dist - 6.2) * 0.85);
    if (ob.dist < brakeD + 2) ts = Math.min(ts, allow);
    const isPlayer = ob.who === G.playerCar || ob.who === G.player;
    if (ob.slow && ob.dist < 14) {
      ai.blocked += dt;
      if (isPlayer && ai.blocked > 1.6 && ai.honk <= 0 && G.onHonk) { ai.honk = rand(2.5, 4); G.onHonk(car); }
      if (ai.blocked > 2.6 && ob.who instanceof Car && ob.ld > -0.5) { ai.off = 3.6; ai.offT = 4; ai.blocked = 0; }
    } else ai.blocked = Math.max(0, ai.blocked - dt);
  } else ai.blocked = Math.max(0, ai.blocked - dt * 2);
  ai.honk -= dt;
  if (ai.offT > 0) { ai.offT -= dt; ts = Math.min(ts, 7); }
  else ai.off = damp(ai.off, 0, 1.5, dt);
  applySpeed(car, ts, dt);
  // 卡住了就倒车
  if (car.ctl.thr > 0.3 && Math.abs(car.vf) < 0.5) {
    ai.stuck += dt;
    if (ai.stuck > 2.2) { ai.stuck = 0; ai.rev = 1.3; ai.revSteer = car.ctl.steer || 1; }
  } else ai.stuck = Math.max(0, ai.stuck - dt);
}

// 追车：看得见目标就直接冲过去（带提前量），看不见就沿路网往目标方向开
// hot：开得更猛；ram：目标停下时也不减速（撞上去）
function pursuitDrive(car, dt, G, tgt, seen, hot, ram) {
  const ai = car.ai;
  const dx = tgt.x - car.x, dz = tgt.z - car.z, dist = Math.hypot(dx, dz);
  ai.target = tgt;
  if (ai.rev > 0) { ai.rev -= dt; car.ctl.thr = -0.8; car.ctl.steer = -ai.revSteer; car.ctl.hb = false; if (ai.rev <= 0) { ai.direct = false; resetRoute(car); } return; }
  const los = dist < 70 && seen && !losBlocked(car.x, car.z, tgt.x, tgt.z);
  if (dist < 48 && los) {
    ai.direct = true;
    const pv = G.playerVel, lead = Math.min(dist / 22, 1.1);
    let tx = tgt.x + pv.x * lead, tz = tgt.z + pv.z * lead;
    // 前方探针绕开建筑
    const s = Math.sin(car.h), c = Math.cos(car.h), pr = 6 + Math.max(car.vf, 0) * 0.35;
    if (pointBlocked(car.x + s * pr, car.z + c * pr, 1)) {
      const l = !pointBlocked(car.x + Math.sin(car.h + 0.7) * pr, car.z + Math.cos(car.h + 0.7) * pr, 1);
      tx = car.x + Math.sin(car.h + (l ? 1.2 : -1.2)) * 10; tz = car.z + Math.cos(car.h + (l ? 1.2 : -1.2)) * 10;
    }
    car.ctl.steer = steerTo(car, tx, tz);
    const psp = Math.hypot(pv.x, pv.z);
    let ts = clamp(dist * 0.7 + psp * 0.98, 4, car.t.max * (hot ? 0.95 : 0.85));
    const ang = Math.abs(wrapAngle(Math.atan2(dx, dz) - car.h));
    if (ram) {
      // 打手：对准了就加速冲；贴着推不动时先倒出一段，再冲上去撞
      if (dist < 22 && ang < 0.5) ts = Math.max(ts, Math.min(psp + (psp < 6 ? 16 : 10), car.t.max * 0.9));
      if (dist < 7.5 && car.speed < 4.5) ai.push += dt;
      else ai.push = Math.max(0, ai.push - dt);
      if (ai.push > 0.6) { ai.push = 0; ai.stuck = 0; ai.rev = rand(1.1, 1.6); ai.revSteer = rand(-0.4, 0.4); return; }
    } else if (dist < 9 && psp < 2.5) ts = Math.max(0, (dist - 5.5) * 1.5);
    if (ang > 1.6 && dist < 25) ts = Math.min(ts, 8);
    applySpeed(car, ts, dt);
  } else {
    if (ai.direct) { ai.direct = false; resetRoute(car); }
    ai.cruise = hot ? 26 : 21; ai.turnMul = 1.45; ai.lane = 1.6;
    let [tx, tz, ts] = pursue(car, dt, G);
    car.ctl.steer = steerTo(car, tx, tz);
    const ob = obstacle(car, G, 18, 2.2);
    if (ob.who && ob.dist < 16) {
      if (ob.who !== G.playerCar && ob.who !== G.player) { ai.off = ob.ld > 0 ? 3.2 : -3.2; ai.offT = 1.2; }
      if (ob.dist < 7) ts = Math.min(ts, ob.slow ? 2 : ts);
    }
    if (ai.offT > 0) ai.offT -= dt; else ai.off = damp(ai.off, 0, 2, dt);
    if (!seen && dist < 20) ts = Math.min(ts, 9);
    // 目标在路网外面（码头、沙滩）又看不见：在附近路上守着，不在城里乱转
    if (ram && dist < 60 && (tgt.x < -6 || tgt.x > SIZE + 6 || tgt.z < -6 || tgt.z > SIZE + 6)) ts = 0;
    applySpeed(car, ts, dt);
  }
  unstick(car, dt, 1.6, 1.1);
}
// 油门踩着却不动：倒一下车再走
function unstick(car, dt, after, back) {
  const ai = car.ai;
  if (car.ctl.thr > 0.3 && Math.abs(car.vf) < 0.6) {
    ai.stuck += dt;
    if (ai.stuck > after) { ai.stuck = 0; ai.rev = back; ai.revSteer = car.ctl.steer || 1; }
  } else ai.stuck = Math.max(0, ai.stuck - dt);
}

function drivePolice(car, dt, G) {
  const ai = car.ai;
  if (G.wanted < 1 || car.dead) { ai.target = null; ai.cruise = 11; ai.turnMul = 1; ai.lane = LANE; car.siren = false; driveTraffic(car, dt, G); return; }
  car.siren = true;
  const seen = G.policeSeen;
  pursuitDrive(car, dt, G, seen ? G.playerPos : G.lastKnown, seen, G.wanted >= 3, false);
}

// 打手的车：一直追着玩家撞
function driveHunter(car, dt, G) {
  if (G.state !== 'play' || car.ai.hold) { car.ctl.thr = 0; car.ctl.hb = true; return; }
  pursuitDrive(car, dt, G, G.playerPos, true, true, true);
}

// 逃跑的车、比赛对手：开得快，遇到车就绕过去，不停下来等
function driveRun(car, dt, G) {
  const ai = car.ai;
  if (ai.hold) { car.ctl.thr = 0; car.ctl.hb = true; car.ctl.steer = 0; return; }
  if (ai.rev > 0) {
    ai.rev -= dt;
    car.ctl.thr = -0.8; car.ctl.hb = false; car.ctl.steer = -ai.revSteer;
    if (ai.rev <= 0) resetRoute(car);
    return;
  }
  const race = ai.mode === 'race';
  if (!race) ai.flee = G.playerPos;
  ai.turnMul = race ? 1.75 : 1.4; ai.lane = 1.7;
  let near = 1;
  if (!race) {
    const dp = Math.hypot(G.playerPos.x - car.x, G.playerPos.z - car.z);
    if (dp < 40) near = 1.1;
  }
  ai.cruise = ai.fast * ai.rubber * near;
  let [tx, tz, ts] = pursue(car, dt, G);
  car.ctl.steer = steerTo(car, tx, tz);
  const ob = obstacle(car, G, 22, 2.2);
  if (ob.who && ob.dist < 20 && ob.who !== G.playerCar && ob.who !== G.player) {
    ai.off = ob.ld > 0 ? 3.2 : -3.2; ai.offT = 1.0;
    if (ob.dist < 6 && ob.slow) ts = Math.min(ts, 5);
  }
  if (ai.offT > 0) ai.offT -= dt; else ai.off = damp(ai.off, 0, 2, dt);
  applySpeed(car, ts, dt);
  unstick(car, dt, 1.4, 1.1);
}

// ---------- 交通管理 ----------
export class Traffic {
  constructor(G) { this.G = G; this.timer = 0; this.pcool = 0; this.officers = []; }
  drive(dt) {
    const G = this.G;
    for (const car of G.cars) {
      if (!car.ai || !car.active || car === G.playerCar) continue;
      if (car.dead) { car.ctl.thr = 0; car.ctl.hb = true; continue; }
      const m = car.ai.mode;
      if (car.ai.police) drivePolice(car, dt, G);
      else if (m === 'hunt') driveHunter(car, dt, G);
      else if (m === 'flee' || m === 'race') driveRun(car, dt, G);
      else driveTraffic(car, dt, G);
      car.wake();
    }
  }
  update(dt, target) {
    const G = this.G;
    this.pcool -= dt;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.5;
    const f = G.focus;
    let traffic = 0, police = 0, patrol = 0;
    for (let i = G.cars.length - 1; i >= 0; i--) {
      const c = G.cars[i];
      if (c === G.playerCar || c.mission) continue;
      const far = d2(c.x, c.z, f.x, f.z);
      if (c.kind === 'traffic' || c.kind === 'police') {
        const lim = c.kind === 'police' && G.wanted >= 1 ? 300 : 230;
        if (far > lim * lim && !G.inView(c.x, c.z, 6)) { G.removeCar(c); continue; }
        if (c.kind === 'police') { police++; if (!c.ai || !c.ai.police) continue; if (G.wanted < 1) patrol++; }
        else if (!c.dead && c.ai) traffic++;
      } else if (c.kind === 'wreck' || (c.dead && c.kind !== 'parked')) {
        if (far > 200 * 200 && !G.inView(c.x, c.z, 6)) G.removeCar(c);
      } else if (c.kind === 'stolen' && c !== G.lastCar) {
        if (far > 260 * 260 && !G.inView(c.x, c.z, 6)) G.removeCar(c);
      }
    }
    for (let i = 0; i < 2 && traffic < target; i++) if (this.spawn(false)) traffic++;
    // 通缉时警车上限：1–2 星 2 辆，之后每星加 1；被甩掉或撞毁后隔几秒才补一辆
    const want = G.wanted >= 1 ? [0, 2, 2, 3, 4, 5][Math.min(5, Math.floor(G.wanted))] : 2;
    if (police < want && this.pcool <= 0 && this.spawn(true)) { police++; this.pcool = G.wanted >= 1 ? 4 : 0; }
    // 步行警察
    for (let i = this.officers.length - 1; i >= 0; i--) {
      const o = this.officers[i];
      if (G.wanted < 1 || d2(o.x, o.z, f.x, f.z) > 150 * 150) {
        if (!G.inView(o.x, o.z, 2) || G.wanted < 1) { G.peds.remove(o); this.officers.splice(i, 1); }
      }
    }
  }
  // 警车停在步行的玩家附近，放下一名警员追捕
  dropOfficer(car) {
    const G = this.G;
    if (this.officers.length >= 4 || car.ai.dropped > 0) return;
    car.ai.dropped = 6;
    const ch = new Char(COP_LOOK, 'cop');
    const s = Math.sin(car.h), c = Math.cos(car.h);
    ch.place(car.x + c * 1.6, car.z - s * 1.6, car.h);
    ch.state = 'chase';
    if (G.peds.add(ch)) this.officers.push(ch);
  }
  spawn(police, force = false) {
    const G = this.G, f = G.focus;
    for (let t = 0; t < 14; t++) {
      const a = Math.random() * Math.PI * 2, r = police ? rand(95, 150) : rand(55, 185);
      const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
      const vert = chance(0.5);
      let px, pz, d;
      if (vert) {
        px = clamp(Math.round(x / P), 0, N) * P; pz = clamp(z, 4, SIZE - 4);
        const l = pz - Math.floor(pz / P) * P;
        if (l < 16 || l > P - 16) continue;
        d = chance(0.5) ? 1 : 3;
      } else {
        pz = clamp(Math.round(z / P), 0, N) * P; px = clamp(x, 4, SIZE - 4);
        const l = px - Math.floor(px / P) * P;
        if (l < 16 || l > P - 16) continue;
        d = chance(0.5) ? 0 : 2;
      }
      let [ni, nj] = nextNodeFor(px, pz, d);
      if (!nodeOk(ni, nj)) d = (d + 2) % 4;
      const [dx, dz] = DIRS[d], [rx, rz] = rightOf(dx, dz);
      px += rx * LANE; pz += rz * LANE;
      if (d2(px, pz, f.x, f.z) < 45 * 45) continue;
      if (!force && G.inView(px, pz, 8) && d2(px, pz, G.camera.position.x, G.camera.position.z) < 160 * 160) continue;
      let clear = true;
      for (const c of G.cars) if (d2(c.x, c.z, px, pz) < 144) { clear = false; break; }
      if (!clear) continue;
      const type = police ? 'police' : pick(TRAFFIC_MIX);
      const car = new Car(G.scene, type);
      car.reset(px, pz, Math.atan2(dx, dz));
      car.kind = police ? 'police' : 'traffic';
      car.sleep = false;
      const ai = makeAI(car, { police, cruise: police ? 11 : undefined });
      const sp = Math.min(ai.cruise, 9);
      car.vx = dx * sp; car.vz = dz * sp;
      const drv = new Char(police ? COP_LOOK : randomLook(), police ? 'cop' : 'driver');
      drv.state = 'seated'; drv.car = car;
      if (G.peds.add(drv)) car.driver = drv;
      G.cars.push(car);
      return true;
    }
    return false;
  }
}
export { driveTraffic };
