// 交通与警察 AI：沿道路网的车道行驶、路口转弯、断头路掉头、避让、超车；警察追捕
import { CITY } from './city.js';
import { NET } from './roads.js';
import { clamp, damp, rand, pick, chance, wrapAngle, d2 } from './util.js';
import { losBlocked, pointBlocked, wallBetween, groundAt } from './world.js';
import { waterAt } from './sea.js';
import { ejectChar } from './player.js';
import { Car, TRAFFIC_MIX } from './vehicles.js';
import { Char, randomLook, COP_LOOK } from './people.js';

function weighted(opts, ws) {
  let s = 0;
  for (const w of ws) s += w;
  let r = Math.random() * s;
  for (let i = 0; i < opts.length; i++) { r -= ws[i]; if (r <= 0) return opts[i]; }
  return opts[opts.length - 1];
}

// 这辆车在这条路上开哪条车道（到路中线的距离，行驶方向右侧为正）
function laneOf(ai, e) {
  const L = e.lanes;
  if (ai.fastLane) return L.length > 1 ? L[0] : e.oneway ? 0 : Math.min(L[0], 1.7);
  return L[Math.min(ai.li, L.length - 1)] + (e.oneway ? 0 : ai.lj);
}
// 路径点：s 是到这一点时的限速（转弯、弯道；直路上没有限制），vk 是开往这一点那段路的速度等级（city.js 的 v），
// e、lo、hw 是这一点所在的路、车道、路的半宽（超车往旁边让的时候不让开出路面）
const FREE = 1e4;
const pt = (x, z, s, vk, e, lo, hw) => ({ x, z, s, vk, e, lo, hw });

// 沿车道从行程 t0 开到 t1：路中间的折点、最后到 t1
function pushAlong(ai, e, dir, t0, t1) {
  const net = NET, lo = laneOf(ai, e), n = e.pts.length;
  for (let q = 1; q < n - 1; q++) {
    const k = dir > 0 ? q : n - 1 - q;
    const t = dir > 0 ? e.cum[k] : e.len - e.cum[k];
    if (t <= t0 + 0.5 || t >= t1 - 0.5) continue;
    const v = net.vertexLane(e, k, dir, lo);
    ai.path.push(pt(v.x, v.z, e.vmax[k] < 90 ? e.vmax[k] * ai.turnMul : FREE, e.v, e, lo, e.hw));
  }
  const P = net.lanePt(e, dir, t1, lo);
  ai.path.push(pt(P.x, P.z, FREE, e.v, e, lo, e.hw));
}

// 过路口：从进路口那一点到出路口那一点；转弯走一段二次贝塞尔曲线，控制点是两条车道线的交点
function pushTurn(ai, e1, d1, e2, d2_, turn) {
  const net = NET, lo1 = laneOf(ai, e1), lo2 = laneOf(ai, e2);
  const A = net.lanePt(e1, d1, e1.len - net.clear(e1, d1 < 0), lo1);
  const B = net.lanePt(e2, d2_, net.clear(e2, d2_ > 0), lo2);
  if (Math.abs(turn) < 0.5) { ai.path.push(pt(B.x, B.z, FREE, e2.v, e2, lo2, e2.hw)); return; }
  const dx = B.x - A.x, dz = B.z - A.z, chord = Math.hypot(dx, dz);
  const det = A.tx * B.tz - A.tz * B.tx;
  let cx = (A.x + B.x) / 2, cz = (A.z + B.z) / 2;
  if (Math.abs(det) > 0.05) {
    const a = (dx * B.tz - dz * B.tx) / det;
    if (a > 0 && a < chord * 1.5) { cx = A.x + A.tx * a; cz = A.z + A.tz * a; }
  }
  const ts = (turn < 0 ? 6.5 : 8.5) * ai.turnMul * clamp(chord / 18, 0.75, 1.5);
  const last = ai.path[ai.path.length - 1];
  if (last) last.s = Math.min(last.s, ts);
  for (const t of [0.25, 0.5, 0.75]) {
    const u = 1 - t;
    ai.path.push(pt(u * u * A.x + 2 * u * t * cx + t * t * B.x, u * u * A.z + 2 * u * t * cz + t * t * B.z, ts, e2.v, e2, lo2, 99));
  }
  ai.path.push(pt(B.x, B.z, ts + 3, e2.v, e2, lo2, e2.hw));
}

// 断头路：绕回车圆左转一圈，从另一边开回来
function pushBulb(ai, e, dir) {
  const net = NET, nd = net.nodes[net.far(e, dir)], b = nd.bulb, lo = laneOf(ai, e);
  const B = net.lanePt(e, -dir, 0, lo);
  const last = ai.path[ai.path.length - 1], s = 5 * ai.turnMul;
  if (last) last.s = Math.min(last.s, s);
  if (b && last) {
    const R = Math.hypot(last.x - b.x, last.z - b.z);
    const pA = Math.atan2(last.x - b.x, last.z - b.z), pB = Math.atan2(B.x - b.x, B.z - b.z);
    let sw = pB - pA;
    while (sw <= 0.3) sw += Math.PI * 2;
    const n = Math.ceil(sw / 0.5);
    for (let k = 1; k < n; k++) {
      const f = pA + (sw * k) / n;
      ai.path.push(pt(b.x + Math.sin(f) * R, b.z + Math.cos(f) * R, s, e.v, e, lo, 99));
    }
  }
  ai.path.push(pt(B.x, B.z, s + 2, e.v, e, lo, e.hw));
}

// 在路口挑下一条路
function choose(ai, nid, opts) {
  const net = NET;
  if (opts.length === 1) return opts[0];
  const farN = o => net.nodes[net.far(o.e, o.dir)];
  if (ai.route) {
    // 按给定路线走（一串相邻的路口，比赛对手用）
    while (ai.ri < ai.route.length && ai.route[ai.ri] === nid) ai.ri++;
    const r = ai.route[ai.ri];
    if (r !== undefined) {
      const o = opts.find(o => net.far(o.e, o.dir) === r);
      if (o) return o;
      const F = net.field(r);
      let best = opts[0], bd = Infinity;
      for (const o of opts) { const d = F[net.dirId(o.e, o.dir)]; if (d < bd) { bd = d; best = o; } }
      return best;
    }
  }
  if (ai.flee) {
    // 逃跑：挑离追兵最远的方向，带点随机；有终点（goal）时同时往终点跑
    const f = ai.flee, F = ai.goal != null ? net.field(ai.goal) : null;
    let best = opts[0], bs = -Infinity;
    for (const o of opts) {
      const n = farN(o);
      let sc = (Math.hypot(n.x - f.x, n.z - f.z) / 64) * (F ? 0.35 : 1) + Math.random() * 1.5 + (Math.abs(o.turn) < 0.5 ? 0.4 : 0);
      if (F) sc -= Math.min(F[net.dirId(o.e, o.dir)], 6400) / 64;
      else {
        sc += Math.min((n.x - CITY.x0) / 64, (CITY.x1 - n.x) / 64, (n.z - CITY.z0) / 64, (CITY.z1 - n.z) / 64, 2) * 0.6;
        if (n.deg === 1) sc -= 3;
      }
      if (sc > bs) { bs = sc; best = o; }
    }
    return best;
  }
  if (ai.target) {
    // 追目标：目标附近的路口算一张"到这里还有多远"的表，挑最近的那条路
    const tq = ai.target;
    if (!ai.tc || d2(ai.tc.x, ai.tc.z, tq.x, tq.z) > 400) {
      ai.tc = { x: tq.x, z: tq.z };
      // 目标在高架上还是桥下：按高度找它所在的那条路；在快速路上只能从它那半边（同一行驶方向）追上去
      const q = (tq.y !== undefined && net.nearest(tq.x, tq.z, 60, { y: tq.y, dy: 4 })) || net.nearest(tq.x, tq.z, 60, { ok: e => !e.deck }) || net.nearest(tq.x, tq.z, 60);
      ai.tq = q ? { e: q.e, u: q.u, dirs: q.e.oneway ? [1] : q.e.median ? [q.lat >= 0 ? 1 : -1] : [1, -1] } : null;
    }
    let best = opts[0], bd = Infinity;
    const F = ai.tq ? net.field(ai.tq) : null;
    for (const o of opts) {
      const n = farN(o);
      const d = (F ? F[net.dirId(o.e, o.dir)] : Math.hypot(n.x - tq.x, n.z - tq.z)) - (Math.abs(o.turn) < 0.5 ? 6 : 0);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  // 普通车流：多半直走，有时右转、左转；尽头是断头路的少去；快速路上大多数车不下匝道；不开进河道（已经在河道里的照常开出来）
  const merge = net.nodes[nid].merge;
  return weighted(opts, opts.map(o => (Math.abs(o.turn) < 0.5 ? 0.56 : o.turn < 0 ? 0.24 : 0.2) * (farN(o).deg === 1 ? 0.3 : 1) * (merge && o.e.kind === 'ramp' ? 0.35 : 1) * (o.e.kind === 'channel' ? 0 : 1)));
}

// 临时封掉的路（漂移赛）：车不往里开，也不在里面刷出来
export const CLOSED = new Set();
function planNext(car) {
  const ai = car.ai, net = NET, e = ai.e, dir = ai.dir;
  const nid = net.far(e, dir);
  let opts = net.exits(nid, e, dir); if (CLOSED.size) { const q = opts.filter(o => !CLOSED.has(o.e.id)); if (q.length) opts = q; }
  if (!opts.length) {
    pushBulb(ai, e, dir);
    ai.dir = -dir;
    pushAlong(ai, e, -dir, 0, e.len - net.clear(e, -dir < 0));
    return;
  }
  const o = choose(ai, nid, opts);
  pushTurn(ai, e, dir, o.e, o.dir, o.turn);
  ai.e = o.e; ai.dir = o.dir;
  pushAlong(ai, o.e, o.dir, net.clear(o.e, o.dir > 0), o.e.len - net.clear(o.e, o.dir < 0));
}

// 从车现在的位置重新规划：找最近的路，按车头朝向定行驶方向，先并进车道
export function resetRoute(car) {
  const ai = car.ai, net = NET;
  const q = net.nearest(car.x, car.z, 60, { y: car.y, dy: 4 }) || net.nearest(car.x, car.z, 2000);
  ai.path.length = 0;
  ai.prev = { x: car.x, z: car.z };
  if (!q) return;
  const e = q.e, P = net.pointAt(e, q.u);
  let dir = P.tx * Math.sin(car.h) + P.tz * Math.cos(car.h) >= 0 ? 1 : -1;
  if (e.oneway) dir = 1;
  ai.e = e; ai.dir = dir;
  const t = dir > 0 ? q.u : e.len - q.u, tIn = e.len - net.clear(e, dir < 0);
  if (t + 9 < tIn - 2) {
    const lo = laneOf(ai, e), M = net.lanePt(e, dir, t + 9, lo);
    ai.path.push(pt(M.x, M.z, FREE, e.v, e, lo, e.hw));
  }
  pushAlong(ai, e, dir, t + 9, tIn);
  planNext(car);
  planNext(car);
}

// opts.mode：null 普通车流；'flee' 逃跑（opts.flee 是追兵位置）；'race' 按路线比赛；'hunt' 追着玩家撞（opts.gap：不撞，咬在后面这么远）
// opts.route：一串路口编号；opts.goal：逃跑的终点路口；opts.li：车道（0 里侧，1 外侧）
export function makeAI(car, opts = {}) {
  car.ai = {
    e: null, dir: 1, path: [], prev: { x: car.x, z: car.z }, target: null, tc: null, tq: null,
    li: opts.li ?? (chance(0.6) ? 1 : 0), lj: rand(-0.25, 0.25), fastLane: false,
    cruise: opts.cruise ?? rand(10, 13.5), turnMul: 1,
    off: 0, offT: 0, blocked: 0, stuck: 0, push: 0, rev: 0, honk: 0, police: !!opts.police, direct: false,
    mode: opts.mode || null, fast: opts.fast || 20, rubber: 1, hold: !!opts.hold,
    flee: opts.flee || null, goal: opts.goal ?? null, route: opts.route || null, ri: 0, gap: opts.gap || 0,
  };
  resetRoute(car);
  return car.ai;
}
// 任务结束后把车交还给普通车流
export function calmAI(ai) {
  Object.assign(ai, { mode: null, gap: 0, flee: null, goal: null, route: null, hold: false, target: null, direct: false, cruise: rand(10, 13.5), turnMul: 1, fastLane: false, rubber: 1 });
}
// 超车往哪边让：两车道的路换到另一条车道；一条车道的双向路借对面车道；单行路不超
function passOff(ai, e) {
  if (!e) return 3.6;
  const L = e.lanes;
  if (L.length > 1) return ai.li >= 1 ? L[1] - L[0] : -(L[1] - L[0]);
  return e.oneway ? 0 : 3.6;
}

// 前方障碍检测
const OB = { dist: 0, who: null, ld: 0, slow: false };
function obstacle(car, G, range, width) {
  const s = Math.sin(car.h), c = Math.cos(car.h);
  OB.dist = range; OB.who = null; OB.ld = 0; OB.slow = false;
  const test = (x, z, w, obj, sp) => {
    const dx = x - car.x, dz = z - car.z;
    if (dx > range || dx < -range || dz > range || dz < -range) return;
    if (Math.abs(obj.y - car.y) > 3) return;   // 高架桥上下的车、人互不相干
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
  while (path.length < 7 && guard++ < 4 && ai.e) planNext(car);
  if (!path.length) return [car.x + Math.sin(car.h) * 10, car.z + Math.cos(car.h) * 10, 0];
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
  if (ai.off) {
    // 往左偏 off 米（超车、避让），但不出路面；快速路不越过中间
    const pe = path[i];
    let o = ai.off;
    if (pe.hw < 50) o = clamp(o, pe.lo - pe.hw + 1.2, pe.lo + pe.hw - 1.2);
    if (pe.e && pe.e.median) o = Math.min(o, pe.lo - 1.2);
    tx += uz * o; tz += -ux * o;
  }
  // 巡航车速按这段路的等级（普通车在大道上快一些，郊外公路更快；追车的本来就开得快，等级差别小一些）；
  // 前面要转弯、掉头：按刹车距离（减速度 4 m/s²）提前减速
  const vk = path[0].vk || 1;
  let ts = Math.min(ai.cruise * (ai.cruise > 16 ? Math.sqrt(vk) : vk), car.t.max * 0.95);
  const scan = 30 + spd * 2.5;
  for (let k = 0; k < path.length; k++) {
    const p = path[k];
    const dd = Math.hypot(p.x - car.x, p.z - car.z);
    if (dd > scan) break;
    if (p.s < FREE) ts = Math.min(ts, Math.sqrt(p.s * p.s + 8 * dd));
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
  if (ai.scared > 0) { ai.scared -= dt; ts = Math.min(ts * 1.45, ai.fast); }     // 附近有人开枪：踩油门离开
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
      if (ai.blocked > 2.6 && ob.who instanceof Car && ob.ld > -0.5) { ai.off = passOff(ai, ai.path[0] && ai.path[0].e); ai.offT = 4; ai.blocked = 0; }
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

// 前面多远就是深水（沿着车头方向探；没有水返回很大的数）。只有离开马路去追人的车才会开到水边
function waterAhead(car) {
  const s = Math.sin(car.h), c = Math.cos(car.h), v = Math.max(0, car.vf), far = 9 + (v * v) / 11;
  for (let d = 2.5; d <= far; d += 2.5) {
    const x = car.x + s * d, z = car.z + c * d, w = waterAt(x, z);
    if (w > -90 && w - groundAt(x, z, false, car.y) > 0.45) return d;
  }
  return 1e4;
}
// 追车：看得见目标就直接冲过去（带提前量），看不见就沿路网往目标方向开
// hot：开得更猛；ram：目标停下时也不减速（撞上去）
function pursuitDrive(car, dt, G, tgt, seen, hot, ram) {
  const ai = car.ai;
  const dx = tgt.x - car.x, dz = tgt.z - car.z, dist = Math.hypot(dx, dz);
  ai.target = tgt;
  if (ai.rev > 0) { ai.rev -= dt; car.ctl.thr = -0.8; car.ctl.steer = -ai.revSteer; car.ctl.hb = false; if (ai.rev <= 0) { ai.direct = false; resetRoute(car); } return; }
  const los = dist < 70 && seen && Math.abs((tgt.y || 0) - car.y) < 3 && !losBlocked(car.x, car.z, tgt.x, tgt.z) && !wallBetween(car.x, car.z, tgt.x, tgt.z, car.y);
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
    if (ai.gap) ts = clamp(psp + (dist - ai.gap) * 0.9, 0, car.t.max * 0.9);      // 车上有枪手：咬在后面打，不往上撞
    else if (ram) {
      // 打手：对准了就加速冲；贴着推不动时先倒出一段，再冲上去撞
      if (dist < 22 && ang < 0.5) ts = Math.max(ts, Math.min(psp + (psp < 6 ? 16 : 10), car.t.max * 0.9));
      if (dist < 7.5 && car.speed < 4.5) ai.push += dt;
      else ai.push = Math.max(0, ai.push - dt);
      if (ai.push > 0.6) { ai.push = 0; ai.stuck = 0; ai.rev = rand(1.1, 1.6); ai.revSteer = rand(-0.4, 0.4); return; }
    } else {
      // 对付有枪的人（两颗星以上、你在步行）：远一点就停下，警员下车
      const keep = !G.playerCar && G.wanted >= 2 && G.arms.w.kind === 'gun' ? 15 : 5.5;
      if (dist < keep + 3.5 && psp < (keep > 6 ? 9 : 2.5)) ts = Math.min(ts, Math.max(0, (dist - keep) * 1.5));
    }
    if (ang > 1.6 && dist < 25) ts = Math.min(ts, 8);
    // 前面是海：刹在水边等着；人要是在别的方向，倒一把掉头再追
    const w = waterAhead(car);
    if (w < 1e3) {
      ts = Math.min(ts, Math.sqrt(11 * Math.max(0, w - 5)));
      if (w < 7.5 && car.speed < 1 && ang > 0.6) { ai.rev = 1.3; ai.revSteer = car.ctl.steer || 1; return; }
    }
    applySpeed(car, ts, dt);
  } else {
    if (ai.direct) { ai.direct = false; resetRoute(car); }
    ai.cruise = hot ? 26 : 21; ai.turnMul = 1.45; ai.fastLane = true;
    let [tx, tz, ts] = pursue(car, dt, G);
    car.ctl.steer = steerTo(car, tx, tz);
    const ob = obstacle(car, G, 18, 2.2);
    if (ob.who && ob.dist < 16) {
      if (ob.who !== G.playerCar && ob.who !== G.player) { ai.off = ob.ld > 0 ? 3.2 : -3.2; ai.offT = 1.2; }
      if (ob.dist < 7) ts = Math.min(ts, ob.slow ? 2 : ts);
    }
    if (ai.offT > 0) ai.offT -= dt; else ai.off = damp(ai.off, 0, 2, dt);
    if (!seen && dist < 20) ts = Math.min(ts, 9);
    // 目标在路网外面（沙滩、公园里、栈桥上）又看不见：在附近路上守着，不在城里乱转
    if (ram && dist < 60 && !NET.nearest(tgt.x, tgt.z, 14)) ts = 0;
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
  if (G.wanted < 1 || car.dead) { ai.target = null; ai.cruise = 11; ai.turnMul = 1; ai.fastLane = false; car.siren = false; driveTraffic(car, dt, G); return; }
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
  ai.turnMul = race ? 1.75 : 1.4; ai.fastLane = true;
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
      if (car.drowned) { this.sinking(car); continue; }
      const m = car.ai.mode;
      if (car.ai.police) drivePolice(car, dt, G);
      else if (m === 'hunt') driveHunter(car, dt, G);
      else if (m === 'flee' || m === 'race') driveRun(car, dt, G);
      else driveTraffic(car, dt, G);
      car.wake();
    }
  }
  // 车掉进海里了：熄火，过一会儿车里的人都游出来，车不再归 AI 管
  sinking(car) {
    car.ctl.thr = 0; car.ctl.hb = true; car.siren = false;
    if (car.wet < 2) return;
    for (const ch of this.G.chars.slice()) if (ch.car === car && ch !== this.G.player) ejectChar(ch, car, false);
    car.driver = null;
    if (!car.mission) car.ai = null;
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
      if (c.drowned && c.kind !== 'owned') { if (c.wet > 5.9 && far > 40 * 40 && !G.inView(c.x, c.z, 6)) G.removeCar(c); continue; }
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
    // 每辆车下来一名警员；三颗星以上两名。同时在场的最多 4 名
    const n = car.ai.dropped || 0;
    if (this.officers.length >= 4 || n >= (G.wanted >= 3 ? 2 : 1)) return;
    car.ai.dropped = n + 1;
    const ch = new Char(COP_LOOK, 'cop');
    const s = Math.sin(car.h), c = Math.cos(car.h), sd = n ? -1.6 : 1.6;
    ch.place(car.x + c * sd, car.z - s * sd, car.h);
    if (ch.y < car.y) ch.y = car.y;
    ch.state = 'chase';
    if (G.peds.add(ch)) this.officers.push(ch);
  }
  spawn(police, force = false) {
    const G = this.G, f = G.focus, net = NET;
    for (let t = 0; t < 14; t++) {
      const a = Math.random() * Math.PI * 2, r = police ? rand(95, 150) : rand(55, 185);
      const q = net.nearest(f.x + Math.cos(a) * r, f.z + Math.sin(a) * r, 40, { ok: e => e.kind !== 'ramp' && e.kind !== 'channel' && !CLOSED.has(e.id) });
      if (!q) continue;
      const e = q.e;
      if (q.u < e.ra + 6 || q.u > e.len - e.rb - 6) continue;
      const dir = e.oneway || chance(0.5) ? 1 : -1;
      const li = police ? 0 : e.lanes.length > 1 && chance(0.6) ? 1 : 0;
      const p = net.lanePt(e, dir, dir > 0 ? q.u : e.len - q.u, e.lanes[Math.min(li, e.lanes.length - 1)]);
      if (d2(p.x, p.z, f.x, f.z) < 45 * 45) continue;
      if (!force && G.inView(p.x, p.z, 8) && d2(p.x, p.z, G.camera.position.x, G.camera.position.z) < 160 * 160) continue;
      let clear = true;
      for (const c of G.cars) if (d2(c.x, c.z, p.x, p.z) < 144) { clear = false; break; }
      if (!clear) continue;
      const type = police ? 'police' : pick(TRAFFIC_MIX);
      const car = new Car(G.scene, type);
      car.reset(p.x, p.z, p.h, p.y);
      car.kind = police ? 'police' : 'traffic';
      car.sleep = false;
      const ai = makeAI(car, { police, cruise: police ? 11 : undefined, li });
      const sp = Math.min(ai.cruise, 9);
      car.vx = p.tx * sp; car.vz = p.tz * sp;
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
