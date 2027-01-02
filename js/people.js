// 人物：行人 AI、走路、车撞人。模型和渲染在 people/render.js，动作在 people/pose.js，外观搭配在 people/looks.js
import { CASES, PHONE } from './guns.js';
import { ROOMS, roomOf, roomRoute } from './indoor.js';
import { NX, NZ, colAt, rowAt } from './city.js';
import { clamp, damp, dampAngle, lerp, rand, pick, chance, d2 } from './util.js';
import { collideCircle, groundAt, cellBlock } from './world.js';
import { waterAt } from './sea.js';
import { AFLOAT, boatCircle } from './deck.js';
import { fullLook, randomLook, copLook, PLAYER_LOOK, COP_LOOK } from './people/looks.js';
import { People } from './people/render.js';

// 浮在水里时，脚底比水面低多少（头和肩膀露在外面）
export const FLOAT = 1.42;
export class Char {
  constructor(look, kind = 'ped') {
    this.look = look === COP_LOOK ? copLook() : fullLook(look); this.kind = kind;
    this.x = 0; this.y = 0; this.z = 0; this.h = 0;
    this.vx = 0; this.vz = 0; this.vy = 0; this.speed = 0;
    this.state = 'walk'; this.phase = Math.random() * 6; this.fall = 0; this.timer = 0;
    this.slot = -1; this.visible = true; this.car = null; this.hp = 100; this.grounded = true;
    this.blk = null; this.corner = 0; this.dir = 1; this.tx = 0; this.tz = 0; this.cross = false;
    this.walkSpd = rand(1.1, 1.6); this.think = Math.random() * 0.3; this.stuck = 0; this.wave = 0;
    this.fx = 0; this.fz = 0; this.seatSide = 1; this.swim = false; this.swimPh = 0;
  }
  place(x, z, h = 0) { this.x = x; this.z = z; this.h = h; this.y = groundAt(x, z, true); this.vx = this.vz = this.vy = 0; this.fall = 0; this.swim = false; }
}

// 走路/跑步的步频：慢走每秒约 1.8 步，快跑约 3 步（相位每走一步加 π）
export function gaitStep(ch, dt, back = 1) {
  ch.phase += Math.PI * (1.55 + 0.21 * ch.speed) * dt * Math.min(1, ch.speed / 0.5) * back;
}

// ---------- 人行道导航 ----------
function corner(b, k) {
  const o = 2;
  return k === 0 ? [b.bx0 + o, b.bz0 + o] : k === 1 ? [b.bx1 - o, b.bz0 + o] : k === 2 ? [b.bx1 - o, b.bz1 - o] : [b.bx0 + o, b.bz1 - o];
}
// 街区某个角所在的格子（几个格子并成的大街区，角在边上那几个格子里）
const cornerCell = (b, k) => (k === 0 ? [b.i0, b.j0] : k === 1 ? [b.i1, b.j0] : k === 2 ? [b.i1, b.j1] : [b.i0, b.j1]);
// 从某个角过马路到相邻街区：[di, dj, 对面角编号]
const CROSS = [
  [[-1, 0, 1], [0, -1, 3]],
  [[1, 0, 0], [0, -1, 2]],
  [[1, 0, 3], [0, 1, 1]],
  [[-1, 0, 2], [0, 1, 0]],
];
export function setWalk(ch, blocks, blk, k, dir) {
  ch.blk = blk; ch.corner = k; ch.dir = dir; ch.state = 'walk'; ch.cross = false;
  const c = corner(blk, k);
  ch.tx = c[0]; ch.tz = c[1];
}
// 让人物回到最近街区的人行道上继续散步
export function resumeWalk(ch, blocks) {
  const b = cellBlock(clamp(colAt(ch.x), 0, NX - 1), clamp(rowAt(ch.z), 0, NZ - 1));
  if (!b) { ch.state = 'idle'; return; }
  let best = 0, bd = 1e9;
  for (let k = 0; k < 4; k++) { const c = corner(b, k); const d = d2(c[0], c[1], ch.x, ch.z); if (d < bd) { bd = d; best = k; } }
  setWalk(ch, blocks, b, best, chance(0.5) ? 1 : -1);
}
function nextTarget(ch, blocks) {
  const b = ch.blk;
  if (!ch.cross && chance(0.22)) {
    // 过马路：只去正对面那个街角（并起来的大街区，那个角可能离得很远，就不过去）
    const [ci, cj] = cornerCell(b, ch.corner), here = corner(b, ch.corner), opts = [];
    for (const [di, dj, k2] of CROSS[ch.corner]) {
      const nb = cellBlock(ci + di, cj + dj);
      if (!nb || nb === b) continue;
      const c = corner(nb, k2);
      if (d2(c[0], c[1], here[0], here[1]) < 30 * 30) opts.push([nb, k2, c]);
    }
    if (opts.length) {
      const [nb, k2, c] = pick(opts);
      ch.blk = nb; ch.corner = k2; ch.cross = true;
      ch.tx = c[0]; ch.tz = c[1];
      return;
    }
  }
  ch.cross = false;
  ch.corner = (ch.corner + ch.dir + 4) % 4;
  const c = corner(ch.blk, ch.corner);
  ch.tx = c[0]; ch.tz = c[1];
}

const tmp = { x: 0, z: 0 }, EDGE = { nx: 0, nz: 0, pen: 0 };
// 掉进海里的人：浮着往前游；游到岸边、岸壁下面就自己爬上来
function swimChar(ch, dx, dz, spd, dt, w) {
  const L = Math.hypot(dx, dz) || 1, v = Math.min(spd, 2);
  ch.swim = true; ch.fall = 0;
  ch.vx = damp(ch.vx, (dx / L) * v, 2.5, dt); ch.vz = damp(ch.vz, (dz / L) * v, 2.5, dt);
  ch.speed = Math.hypot(ch.vx, ch.vz);
  if (ch.speed > 0.2) ch.h = dampAngle(ch.h, Math.atan2(ch.vx, ch.vz), 5, dt);
  ch.swimPh += Math.PI * 2 * (0.4 + 0.3 * ch.speed) * dt;
  const x = ch.x + ch.vx * dt, z = ch.z + ch.vz * dt;
  tmp.x = x; tmp.z = z;
  collideCircle(tmp, 0.35, ch.y);
  const g = groundAt(tmp.x, tmp.z, true, w + 1.6);
  if (g > w - 1.1) {
    // 前面就是岸：浅水直接站起来，岸壁慢慢爬上去
    if (g > ch.y + 0.4) { ch.y += 1.7 * dt; ch.vx *= 0.8; ch.vz *= 0.8; if (ch.y < g - 0.4) return null; }
    ch.x = tmp.x; ch.z = tmp.z; ch.y = Math.max(ch.y, g); ch.swim = false;
    return null;
  }
  ch.x = tmp.x; ch.z = tmp.z;
  ch.y = damp(ch.y, w - FLOAT, 4, dt);
  return null;
}
// 要去的地方在店里（或者自己在店里）：先奔着店门走
export function toward(ch, x, z) { const r = roomRoute(ch.x, ch.z, x, z); return r ? [r[0] - ch.x, r[1] - ch.z] : [x - ch.x, z - ch.z]; }
// ---------- 翻栏杆、矮墙 ----------
// 从站的地方朝 (ux, uz) 看：前面有没有东西挡着、顶有多高、那边 2 米之内有没有落脚的地方。翻不过去返回 null
export function hopOver(ch, ux, uz, most = 2.3) {
  const y0 = ch.y, free = (d, y, ht, r) => { tmp.x = ch.x + ux * d; tmp.z = ch.z + uz * d; const h = collideCircle(tmp, r, y, ht); return !h || h.pen < 0.03; };
  const ground = (d, y) => groundAt(ch.x + ux * d, ch.z + uz * d, true, y);
  if (free(0.35, y0 + 0.06, 1.5, 0.3) && free(0.7, y0 + 0.06, 1.5, 0.3) && ground(0.6, y0 + 1.1) - y0 < 0.5) return null;
  for (let u = 0.4; u <= most + 0.01; u += 0.1) {
    const y = y0 + u; let far = 0;
    while (far < 2.15 && free(far, y, 1.1, 0.26)) far += 0.15;      // 在这个高度上能往前伸多远
    for (let d = 0.75; d < far - 0.01; d += 0.15) {
      const g = ground(d, y); if (g > y + 0.12) break;
      if (!free(d, g + 0.06, 1.6, 0.34) || (y - g > 1.6 && !free(d, (y + g) / 2, 1.6, 0.34))) continue;
      if (free(d * 0.5, y0 + 0.06, 1.5, 0.3) && free(d * 0.75, y0 + 0.06, 1.5, 0.3) && g < y0 + 0.5) continue;      // 还没到那一边
      return { t: 0, T: u < 1.35 ? 0.58 : 0.95, x0: ch.x, y0, z0: ch.z, x1: ch.x + ux * d, y1: y, z1: ch.z + uz * d, g, ux, uz };
    }
  }
  return null;
}
// 翻到一半：先撑起来，再过去，剩下的自己落地。翻完返回 true
export function hopStep(ch, c, dt) {
  c.t = ch.climbT = Math.min(1, c.t + dt / c.T); ch.climbH = 1;
  const up = clamp(c.t / 0.5, 0, 1), fw = clamp((c.t - 0.26) / 0.74, 0, 1), e = fw * fw * (3 - 2 * fw);
  ch.y = lerp(c.y0, Math.max(c.y1 - 0.4, c.g), 1 - (1 - up) * (1 - up)); ch.x = lerp(c.x0, c.x1, e); ch.z = lerp(c.z0, c.z1, e);
  ch.h = dampAngle(ch.h, Math.atan2(c.ux, c.uz), 16, dt); ch.speed = 0; ch.vx = ch.vz = ch.vy = 0; ch.grounded = true;
  if (c.t < 1) return false;
  ch.climbH = 0; ch.vx = c.ux * 2.4; ch.vz = c.uz * 2.4;
  return true;
}
function moveChar(ch, dx, dz, spd, dt, turn = 10) {
  if (ch.hop) { if (hopStep(ch, ch.hop, dt)) ch.hop = null; return null; }
  if (ch.swim) { const w = waterAt(ch.x, ch.z); if (w > -90) return swimChar(ch, dx, dz, spd, dt, w); ch.swim = false; }
  const L = Math.hypot(dx, dz);
  const tv = L > 1e-4 ? spd : 0;
  let ux = L > 1e-4 ? dx / L : 0, uz = L > 1e-4 ? dz / L : 0;
  if (ch.dodge > 0) { ch.dodge -= dt; const c = Math.cos(1.2), s = Math.sin(1.2) * ch.dodgeS, x = ux; ux = x * c + uz * s; uz = uz * c - x * s; }      // 刚才被挡住了：斜着绕一会儿
  const x0 = ch.x, z0 = ch.z;
  ch.vx = damp(ch.vx, ux * tv, 8, dt);
  ch.vz = damp(ch.vz, uz * tv, 8, dt);
  ch.speed = Math.hypot(ch.vx, ch.vz);
  if (ch.speed > 0.2) ch.h = dampAngle(ch.h, Math.atan2(ch.vx, ch.vz), turn, dt);
  ch.x += ch.vx * dt; ch.z += ch.vz * dt;
  tmp.x = ch.x; tmp.z = ch.z;
  const hit = collideCircle(tmp, 0.32, ch.y); if (AFLOAT.length) boatCircle(tmp, 0.32, ch.y);
  ch.x = tmp.x; ch.z = tmp.z;
  // 跑着的人顶在车、柜台、墙上走不动：换个方向绕，左右轮着试
  if (tv > 2) { ch.stuck = Math.hypot(ch.x - x0, ch.z - z0) < tv * dt * 0.3 && ch.speed > tv * 0.6 ? (ch.stuck || 0) + dt : 0; if (ch.stuck > 0.25 && (ch.kind === 'cop' || ch.kind === 'thug') && (ch.hop = hopOver(ch, ux, uz, 1.7))) { ch.stuck = 0; return hit; } if (ch.stuck > 0.3) { ch.stuck = 0; ch.dodgeS = -(ch.dodgeS || (Math.random() < 0.5 ? 1 : -1)); ch.dodge = 0.45 + Math.random() * 0.6; } }
  const g = groundAt(ch.x, ch.z, true, ch.y);
  if (g - ch.y > 0.5) { ch.x -= ch.vx * dt; ch.z -= ch.vz * dt; }
  else {
    const w = waterAt(ch.x, ch.z);
    if (w - g > 0.75) {
      // 前面是深水：走到水边就不往前了；已经在水里（被撞下去、从桥上掉下去）就浮起来
      if (ch.y > w - 0.75) { ch.x -= ch.vx * dt * 1.5; ch.z -= ch.vz * dt * 1.5; ch.vx = ch.vz = 0; ch.speed = 0; EDGE.nx = -ux; EDGE.nz = -uz; EDGE.pen = 0.1; return EDGE; }
      ch.swim = true;
      return null;
    }
    ch.y = damp(ch.y, g, 20, dt);
  }
  gaitStep(ch, dt);
  return hit;
}

// 行人 AI
export function updatePed(ch, dt, G) {
  const blocks = G.W.blocks;
  if (ch.phc !== undefined && ch.wp && ch.state !== 'walk' && ch.state !== 'browse') ch.wp = null;      // 出事了，手机收起来
  if (ch.kind === 'clerk' && ch.state !== 'down' && ch.state !== 'getup') { G.rooms.staff.tick(ch, dt); return; }
  switch (ch.state) {
    case 'fight': G.arms.brawl(ch, dt); break;
    case 'gun': G.gang.tick(ch, dt); break;
    case 'walk': {
      const [dx, dz] = toward(ch, ch.tx, ch.tz);
      if (dx * dx + dz * dz < 0.5) nextTarget(ch, blocks);
      const hit = moveChar(ch, dx, dz, ch.cross ? ch.walkSpd * 1.25 : ch.walkSpd, dt, 6);
      if (hit) { ch.stuck += dt; if (ch.stuck > 1.2) { ch.dir = -ch.dir; ch.corner = (ch.corner + ch.dir + 4) % 4; const c = corner(ch.blk, ch.corner); ch.tx = c[0]; ch.tz = c[1]; ch.stuck = 0; } }
      else ch.stuck = Math.max(0, ch.stuck - dt);
      ch.think -= dt;
      if (ch.think <= 0) { ch.think = 0.25 + Math.random() * 0.15; senseDanger(ch, G); }
      break;
    }
    case 'flee': {
      ch.timer -= dt;
      let dx = ch.x - ch.fx, dz = ch.z - ch.fz;
      const L = Math.hypot(dx, dz) || 1;
      dx = dx / L + Math.sin(ch.phase * 0.3) * 0.25; dz = dz / L + Math.cos(ch.phase * 0.27) * 0.25;
      const rm = ROOMS.length ? roomOf(ch.x, ch.z) : null;
      if (rm) [dx, dz] = toward(ch, rm.x - rm.nx * 6, rm.z - rm.nz * 6);      // 在店里：先跑出门
      const hit = moveChar(ch, dx, dz, 4.6, dt, 8);
      if (hit) { ch.fx = ch.x - hit.nz * 5 - dx; ch.fz = ch.z + hit.nx * 5 - dz; }
      if (ch.timer <= 0) resumeWalk(ch, blocks);
      break;
    }
    case 'dodge': {
      ch.timer -= dt;
      moveChar(ch, ch.fx, ch.fz, 5.2, dt, 14);
      if (ch.timer <= 0) { ch.state = 'flee'; ch.timer = rand(2, 4); ch.fx = ch.x - ch.fx * 3; ch.fz = ch.z - ch.fz * 3; }
      break;
    }
    case 'down': updateDown(ch, dt, G); break;
    case 'getup': {
      ch.timer -= dt;
      ch.fall = damp(ch.fall, 0, 7, dt);
      if (ch.timer <= 0) {
        ch.fall = 0;
        if (ch.kind === 'cop') ch.state = 'chase';
        else if (ch.gm) { ch.state = 'gun'; ch.gm.ph = 'react'; ch.gm.t = 0.2; }
        else { ch.state = 'flee'; ch.timer = rand(4, 7); }
      }
      break;
    }
    case 'chase': {
      if (G.arms.cop(ch, dt)) break;
      const p = G.playerPos;
      const dx = p.x - ch.x, dz = p.z - ch.z;
      const dd = Math.hypot(dx, dz);
      // 你在海里：警察站在岸边等着，不下水
      const [gx, gz] = toward(ch, p.x, p.z);
      moveChar(ch, gx, gz, dd < 1.1 ? 0 : 6.0, dt, 10);
      if (G.wanted < 1) { ch.kind = 'ped'; resumeWalk(ch, blocks); }
      break;
    }
    case 'goto': {
      const dx = ch.tx - ch.x, dz = ch.tz - ch.z;
      const dd = dx * dx + dz * dz;
      const [gx, gz] = toward(ch, ch.tx, ch.tz);
      moveChar(ch, gx, gz, dd < 0.1 ? 0 : ch.gotoSpd || 1.6, dt, 10);
      if (dd < 0.36 && ch.onArrive) { const f = ch.onArrive; ch.onArrive = null; f(ch); }
      break;
    }
    case 'bolt': {
      const [dx, dz] = toward(ch, ch.tx, ch.tz); if (dx * dx + dz * dz < 1.6) boltNext(ch);
      const hit = moveChar(ch, dx, dz, ch.boltSpd || 6.4, dt, 9);
      ch.jam = hit || ch.speed < 1.5 ? (ch.jam || 0) + dt : 0; if (ch.jam > 1.1) { ch.jam = 0; boltNext(ch); }
      break;
    }
    case 'wave':
      ch.wave += dt; ch.speed = 0;
      if (ch.thank > 0 && (ch.thank -= dt) <= 0) resumeWalk(ch, blocks);      // 收了花：谢完接着走
      break;
    case 'browse': G.rooms.staff.browse(ch, dt); break;
    case 'idle':
      ch.speed = damp(ch.speed, 0, 8, dt);
      break;
  }
}

function updateDown(ch, dt, G) {
  ch.timer -= dt;
  ch.vy -= 20 * dt;
  ch.x += ch.vx * dt; ch.z += ch.vz * dt; ch.y += ch.vy * dt;
  tmp.x = ch.x; tmp.z = ch.z;
  const hit = collideCircle(tmp, 0.35, ch.y); if (AFLOAT.length) boatCircle(tmp, 0.35, ch.y);
  if (hit) { const vn = ch.vx * hit.nx + ch.vz * hit.nz; if (vn < 0) { ch.vx -= 1.6 * vn * hit.nx; ch.vz -= 1.6 * vn * hit.nz; } }
  ch.x = tmp.x; ch.z = tmp.z;
  const g = groundAt(ch.x, ch.z, true, ch.y), w = waterAt(ch.x, ch.z);
  if (w - g > 0.9 && ch.y < w - 0.1) {
    // 掉进水里：扑通一声，仰面浮着
    if (ch.vy < -3 && G.onSplash) G.onSplash(ch.x, w, ch.z, Math.min(1.6, -ch.vy * 0.12));
    ch.vy = damp(ch.vy, (w - 0.32 - ch.y) * 3, 6, dt) + 20 * dt;
    ch.vx *= Math.exp(-1.6 * dt); ch.vz *= Math.exp(-1.6 * dt); ch.grounded = true;
    if (ch.timer <= 0) { ch.swim = true; ch.y = Math.max(g, w - FLOAT); ch.vy = 0; ch.fall = 0; }
  } else if (ch.y <= g) { ch.y = g; ch.vy = 0; ch.grounded = true; ch.vx *= Math.exp(-5 * dt); ch.vz *= Math.exp(-5 * dt); }
  else ch.grounded = false;
  ch.fall = damp(ch.fall, -Math.PI / 2, 9, dt);
  ch.speed = 0;
  if (ch.slain && ch.timer <= 0) { ch.dead = true; return; }     // 死了的人躺一会儿就清掉
  if (ch.timer <= 0 && ch.grounded) {
    if (ch.kind === 'player') return;
    ch.state = 'getup'; ch.timer = 0.7;
    ch.fx = ch.x - ch.vx; ch.fz = ch.z - ch.vz;
  }
}
export function knockDown(ch, vx, vz, up, time = 2.6) {
  ch.state = 'down'; ch.timer = time;
  ch.vx = vx; ch.vz = vz; ch.vy = up; ch.grounded = false;
  if (Math.hypot(vx, vz) > 0.3) ch.h = Math.atan2(-vx, -vz);
  ch.atk = 0; ch.aiming = false; ch.hop = null; ch.climbT = 1; ch.climbH = 0;
}
export function flee(ch, fx, fz, time = 5) {
  if (ch.slain || ch.state === 'down' || ch.state === 'getup' || ch.state === 'seated' || ch.kind === 'player' || ch.kind === 'giver' || ch.kind === 'clerk' || ch.kind === 'cop' || ch.state === 'goto') return;
  ch.state = 'flee'; ch.timer = time; ch.fx = fx; ch.fz = fz;
}

// 拼命跑（悬赏里的逃犯）：沿人行道、过马路，每到一个路口挑离追的人远的那边拐，少走回头路
export function bolt(ch, by) {
  const b = cellBlock(clamp(colAt(ch.x), 0, NX - 1), clamp(rowAt(ch.z), 0, NZ - 1)); Object.assign(ch, { state: 'bolt', by, cross: false, still: false, last: null, jam: 0, duck: false, onArrive: null });
  if (!b) { const dx = ch.x - by.x, dz = ch.z - by.z, l = Math.hypot(dx, dz) || 1; ch.blk = null; ch.tx = ch.x + dx / l * 40; ch.tz = ch.z + dz / l * 40; return; }
  // 脚边是哪条边，就往那条边的两头跑
  const C = [0, 1, 2, 3].map(k => corner(b, k)); let e = 0, ed = 1e9;
  for (let k = 0; k < 4; k++) { const p = C[k], q = C[(k + 1) % 4], dx = q[0] - p[0], dz = q[1] - p[1], u = clamp(((ch.x - p[0]) * dx + (ch.z - p[1]) * dz) / (dx * dx + dz * dz), 0, 1), d = d2(ch.x, ch.z, p[0] + dx * u, p[1] + dz * u); if (d < ed) { ed = d; e = k; } }
  const s = k => ((C[k][0] - ch.x) * (ch.x - by.x) + (C[k][1] - ch.z) * (ch.z - by.z)) / (Math.hypot(C[k][0] - ch.x, C[k][1] - ch.z) || 1), k = s(e) > s((e + 1) % 4) ? e : (e + 1) % 4;
  ch.blk = b; ch.corner = k; ch.tx = C[k][0]; ch.tz = C[k][1];
}
function boltNext(ch) {
  const by = ch.by; if (!ch.blk) { bolt(ch, by); return; } const b = ch.blk, k = ch.corner, here = corner(b, k), L = [[b, (k + 1) % 4], [b, (k + 3) % 4]], [ci, cj] = cornerCell(b, k);
  for (const [di, dj, k2] of CROSS[k]) { const nb = cellBlock(ci + di, cj + dj); if (!nb || nb === b) continue; const c = corner(nb, k2); if (d2(c[0], c[1], here[0], here[1]) < 900) L.push([nb, k2]); }
  let best = null, bs = -1e9; const ax = here[0] - by.x, az = here[1] - by.z, al = Math.hypot(ax, az) || 1;
  for (const [nb, q] of L) { const c = corner(nb, q), dx = c[0] - here[0], dz = c[1] - here[1], l = Math.hypot(dx, dz) || 1; let s = (dx * ax + dz * az) / (l * al) + Math.random() * 0.7; if (ch.last && d2(c[0], c[1], ch.last[0], ch.last[1]) < 9) s -= 1.3; if (s > bs) { bs = s; best = [nb, q, c]; } }
  ch.last = here; ch.blk = best[0]; ch.corner = best[1]; ch.tx = best[2][0]; ch.tz = best[2][1];
}

// 看见冲过来的车就跳开
function senseDanger(ch, G) {
  for (const c of G.cars) {
    if (!c.active || c.sleep) continue;
    const dx = ch.x - c.x, dz = ch.z - c.z;
    const dd = dx * dx + dz * dz;
    if (dd > 196) continue;
    const sp = c.speed;
    if (sp < 6) continue;
    const ux = c.vx / sp, uz = c.vz / sp;
    const fwd = dx * ux + dz * uz;
    if (fwd < 0) continue;
    const lat = -dx * uz + dz * ux;
    if (Math.abs(lat) < 2.6 && fwd < sp * 1.1) {
      const side = lat >= 0 ? 1 : -1;
      ch.state = 'dodge'; ch.timer = 0.55;
      ch.fx = -uz * side; ch.fz = ux * side;
      if (G.onScream) G.onScream(ch);
      return;
    }
  }
}

// 车撞人 / 人被车推开
export function carCharCollisions(cars, chars, G) {
  for (const c of cars) {
    if (!c.active) continue;
    const sp = c.speed;
    const s = Math.sin(c.h), co = Math.cos(c.h);
    const hl = c.t.len / 2 + 0.3, hw = c.t.wid / 2 + 0.3;
    for (const ch of chars) {
      if (!ch.visible || ch.state === 'seated' || ch.slot < 0 && ch.kind !== 'player') continue;
      const dx = ch.x - c.x, dz = ch.z - c.z;
      if (dx * dx + dz * dz > 16) continue;
      if (Math.abs(ch.y - c.y) > 1.6) continue;
      const lx = dx * co - dz * s, lz = dx * s + dz * co;
      if (Math.abs(lx) > hw || Math.abs(lz) > hl) continue;
      if (ch.state === 'down') {
        if (sp > 3) { ch.vx = c.vx * 0.6; ch.vz = c.vz * 0.6; }
        continue;
      }
      if (sp > 4.2 && !(ch.kind === 'player' && G.playerCar === c)) {
        const nx = dx / (Math.hypot(dx, dz) || 1), nz = dz / (Math.hypot(dx, dz) || 1);
        knockDown(ch, c.vx * 0.9 + nx * 2, c.vz * 0.9 + nz * 2, 3 + sp * 0.12, ch.kind === 'player' ? 1.6 : rand(2.2, 3.2));
        c.vx *= 0.93; c.vz *= 0.93;
        c.wake();
        if (G.onCharHit) G.onCharHit(ch, c, sp);
      } else {
        // 推出车身外
        const px = hw - Math.abs(lx), pz = hl - Math.abs(lz);
        if (px < pz) { const sg = Math.sign(lx) || 1; ch.x += co * px * sg; ch.z += -s * px * sg; }
        else { const sg = Math.sign(lz) || 1; ch.x += s * pz * sg; ch.z += co * pz * sg; }
      }
    }
  }
}

// 行人数量管理：在玩家附近生成、远处回收
export class PedManager {
  constructor(G) { this.G = G; this.peds = []; this.timer = 0; }
  update(dt, target) {
    const G = this.G;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.4;
    const f = G.focus;
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      if (p.state === 'seated') continue;
      if (d2(p.x, p.z, f.x, f.z) > 175 * 175 || (p.dead && (!G.inView(p.x, p.z, 1) || (p.gone = (p.gone || 0) + 1) > 40))) {
        this.remove(p);
      }
    }
    let n = 0;
    while (this.peds.filter(p => p.state !== 'seated' && p.state !== 'browse').length < target && n++ < 4) this.spawn();
  }
  remove(p) {
    const G = this.G;
    G.people.release(p);
    const k = this.peds.indexOf(p);
    if (k >= 0) this.peds.splice(k, 1);
    const i = G.chars.indexOf(p);
    if (i >= 0) G.chars.splice(i, 1);
  }
  add(p) {
    const G = this.G;
    if (!G.people.alloc(p)) return false;
    this.peds.push(p);
    G.chars.push(p);
    return true;
  }
  // 给自己开来开去的船（boats.js）安排一个开船的人
  driver(b, cop) {
    const d = new Char(cop ? COP_LOOK : randomLook(), cop ? 'cop' : 'driver');
    d.state = 'seated'; d.car = b; d.seatSide = 1; d.visible = !b.t.inside;
    if (this.add(d)) b.driver = d;
  }
  spawn(force = false) {
    const G = this.G, f = G.focus, blocks = G.W.blocks;
    for (let t = 0; t < 10; t++) {
      const a = Math.random() * Math.PI * 2, r = rand(40, 150);
      const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
      const b = cellBlock(colAt(x), rowAt(z));
      if (!b) continue;
      if (!force && r < 80 && G.inView(x, z)) continue;
      const ch = new Char(randomLook());
      if (chance(0.10)) { ch.wp = PHONE; ch.phc = Math.floor(Math.random() * CASES.length); }      // 边走边看手机的人
      const k = Math.floor(Math.random() * 4);
      const c0 = corner(b, k), c1 = corner(b, (k + 1) % 4), u = Math.random();
      ch.place(c0[0] + (c1[0] - c0[0]) * u, c0[1] + (c1[1] - c0[1]) * u);
      setWalk(ch, blocks, b, (k + 1) % 4, 1);
      if (chance(0.5)) { ch.dir = -1; ch.corner = k; ch.tx = c0[0]; ch.tz = c0[1]; }
      return this.add(ch);
    }
    return false;
  }
}
export { moveChar, corner, People, fullLook, randomLook, PLAYER_LOOK, COP_LOOK };
