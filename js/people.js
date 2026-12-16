// 人物：实例化渲染（所有人只占 5 个 draw call）、行人 AI、车撞人
import { N, P } from './const.js';
import { clamp, damp, dampAngle, rand, pick, chance, d2 } from './util.js';
import { collideCircle, groundAt, onRoad } from './world.js';
const T = window.THREE;

const SKIN = [0xf1c9a5, 0xe0ac86, 0xc68a62, 0x8d5a3b, 0xf6d7bd, 0xb57a52];
const SHIRT = [0xe8e4dc, 0x2f6fd0, 0xd94a3d, 0x3c8f6a, 0xf2b51f, 0x7b4bb5, 0x1aa6b7, 0xf08ab0, 0x5a5f66, 0xff8a5c, 0x9fcbe6, 0xffffff];
const PANTS = [0x2f3b52, 0x3b3b3b, 0x5a4632, 0x6b7f99, 0x8a8a7a, 0x1f2a44, 0xb3a58a, 0x4a5a3a];
const HAIR = [0x1b1410, 0x3a2416, 0x6b4a2a, 0xc9a46b, 0x9a9a9a, 0x1b1410, 0x7a2f1f];
export const randomLook = () => ({ skin: pick(SKIN), shirt: pick(SHIRT), pants: pick(PANTS), hair: pick(HAIR) });
export const PLAYER_LOOK = { skin: 0xe0ac86, shirt: 0xff6a4d, pants: 0x24364a, hair: 0x1b1410 };
export const COP_LOOK = { skin: 0xe0ac86, shirt: 0x1e3a6b, pants: 0x14203a, hair: 0x0f1a30 };

export class Char {
  constructor(look, kind = 'ped') {
    this.look = look; this.kind = kind;
    this.x = 0; this.y = 0; this.z = 0; this.h = 0;
    this.vx = 0; this.vz = 0; this.vy = 0; this.speed = 0;
    this.state = 'walk'; this.phase = Math.random() * 6; this.fall = 0; this.timer = 0;
    this.slot = -1; this.visible = true; this.car = null; this.hp = 100; this.grounded = true;
    this.blk = null; this.corner = 0; this.dir = 1; this.tx = 0; this.tz = 0; this.cross = false;
    this.walkSpd = rand(1.1, 1.6); this.think = Math.random() * 0.3; this.stuck = 0; this.wave = 0;
    this.fx = 0; this.fz = 0; this.seatSide = 1;
  }
  place(x, z, h = 0) { this.x = x; this.z = z; this.h = h; this.y = groundAt(x, z, true); this.vx = this.vz = this.vy = 0; this.fall = 0; }
}

// ---------- 渲染 ----------
const mB = new T.Matrix4(), mT = new T.Matrix4(), mP = new T.Matrix4(), ZERO = new T.Matrix4().makeScale(0, 0, 0);
const OFF = {
  torso: new T.Matrix4().makeTranslation(0, 1.12, 0),
  head: new T.Matrix4().makeTranslation(0, 1.63, 0),
  hair: new T.Matrix4().makeTranslation(0, 1.8, -0.02),
  armL: new T.Matrix4().makeTranslation(0.31, 1.38, 0), armR: new T.Matrix4().makeTranslation(-0.31, 1.38, 0),
  legL: new T.Matrix4().makeTranslation(0.12, 0.84, 0), legR: new T.Matrix4().makeTranslation(-0.12, 0.84, 0),
};
export class People {
  constructor(scene, max = 150) {
    const mat = new T.MeshLambertMaterial();
    const mk = (geo, n) => {
      const m = new T.InstancedMesh(geo, mat, n);
      m.frustumCulled = false; m.castShadow = true;
      for (let i = 0; i < n; i++) m.setMatrixAt(i, ZERO);
      m.setColorAt(0, new T.Color(1, 1, 1));
      scene.add(m);
      return m;
    };
    this.torso = mk(new T.BoxGeometry(0.46, 0.6, 0.26), max);
    this.head = mk(new T.BoxGeometry(0.28, 0.3, 0.28), max);
    this.hair = mk(new T.BoxGeometry(0.31, 0.1, 0.32), max);
    this.arm = mk(new T.BoxGeometry(0.13, 0.58, 0.15).translate(0, -0.27, 0), max * 2);
    this.leg = mk(new T.BoxGeometry(0.17, 0.84, 0.2).translate(0, -0.42, 0), max * 2);
    this.max = max;
    this.free = [];
    for (let i = max - 1; i >= 0; i--) this.free.push(i);
    this.c = new T.Color();
  }
  alloc(ch) {
    if (ch.slot >= 0) return true;
    if (!this.free.length) return false;
    const s = this.free.pop();
    ch.slot = s;
    this.paint(ch);
    return true;
  }
  paint(ch) {
    const s = ch.slot, c = this.c, L = ch.look;
    this.torso.setColorAt(s, c.setHex(L.shirt));
    this.head.setColorAt(s, c.setHex(L.skin));
    this.hair.setColorAt(s, c.setHex(L.hair));
    this.arm.setColorAt(s * 2, c.setHex(L.shirt)); this.arm.setColorAt(s * 2 + 1, c);
    this.leg.setColorAt(s * 2, c.setHex(L.pants)); this.leg.setColorAt(s * 2 + 1, c);
    for (const m of [this.torso, this.head, this.hair, this.arm, this.leg]) m.instanceColor.needsUpdate = true;
  }
  release(ch) {
    if (ch.slot < 0) return;
    const s = ch.slot;
    this.torso.setMatrixAt(s, ZERO); this.head.setMatrixAt(s, ZERO); this.hair.setMatrixAt(s, ZERO);
    this.arm.setMatrixAt(s * 2, ZERO); this.arm.setMatrixAt(s * 2 + 1, ZERO);
    this.leg.setMatrixAt(s * 2, ZERO); this.leg.setMatrixAt(s * 2 + 1, ZERO);
    this.free.push(s);
    ch.slot = -1;
  }
  render(chars) {
    for (const ch of chars) {
      if (ch.slot < 0) continue;
      const s = ch.slot;
      if (!ch.visible) {
        this.torso.setMatrixAt(s, ZERO); this.head.setMatrixAt(s, ZERO); this.hair.setMatrixAt(s, ZERO);
        this.arm.setMatrixAt(s * 2, ZERO); this.arm.setMatrixAt(s * 2 + 1, ZERO);
        this.leg.setMatrixAt(s * 2, ZERO); this.leg.setMatrixAt(s * 2 + 1, ZERO);
        continue;
      }
      const seated = ch.state === 'seated' && ch.car;
      if (seated) {
        const cm = ch.car.mesh;
        cm.updateMatrix();
        mB.copy(cm.matrix);
        mT.makeTranslation(0.4 * ch.seatSide, ch.car.t.style === 'van' ? 0.15 : ch.car.t.style === 'pickup' ? -0.05 : -0.38, ch.car.t.style === 'van' ? 1.2 : ch.car.t.style === 'pickup' ? 0.6 : -0.12);
        mB.multiply(mT);
      } else {
        mB.makeRotationY(ch.h);
        if (ch.fall) { mT.makeRotationX(ch.fall); mB.multiply(mT); }
        mB.setPosition(ch.x, ch.y + Math.abs(Math.sin(ch.fall)) * 0.14, ch.z);
      }
      const run = ch.speed > 3.2;
      const sw = seated ? 0 : Math.sin(ch.phase) * Math.min(0.95, ch.speed * 0.22);
      mP.copy(mB).multiply(OFF.torso);
      if (run) { mT.makeRotationX(0.18); mP.multiply(mT); }
      this.torso.setMatrixAt(s, mP);
      mP.copy(mB).multiply(OFF.head); this.head.setMatrixAt(s, mP);
      mP.copy(mB).multiply(OFF.hair); this.hair.setMatrixAt(s, mP);
      // 手臂
      let aL = -sw, aR = sw, zL = 0, zR = 0;
      if (seated) { aL = aR = -1.2; }
      else if (ch.state === 'wave') { aR = -2.6 + Math.sin(ch.wave * 9) * 0.3; zR = -0.3; }
      else if (ch.state === 'down') { aL = aR = -2.8; }
      else if (!ch.grounded) { aL = aR = -2.4; zL = 0.3; zR = -0.3; }
      else if (ch.state === 'chase' && ch.speed < 1) { aL = aR = -1.4; }
      mP.copy(mB).multiply(OFF.armL); mT.makeRotationX(aL); mP.multiply(mT); if (zL) { mT.makeRotationZ(zL); mP.multiply(mT); } this.arm.setMatrixAt(s * 2, mP);
      mP.copy(mB).multiply(OFF.armR); mT.makeRotationX(aR); mP.multiply(mT); if (zR) { mT.makeRotationZ(zR); mP.multiply(mT); } this.arm.setMatrixAt(s * 2 + 1, mP);
      if (seated) {
        this.leg.setMatrixAt(s * 2, ZERO); this.leg.setMatrixAt(s * 2 + 1, ZERO);
      } else {
        const lg = !ch.grounded && ch.state !== 'down' ? 0.5 : sw;
        mP.copy(mB).multiply(OFF.legL); mT.makeRotationX(lg); mP.multiply(mT); this.leg.setMatrixAt(s * 2, mP);
        mP.copy(mB).multiply(OFF.legR); mT.makeRotationX(!ch.grounded && ch.state !== 'down' ? -0.3 : -sw); mP.multiply(mT); this.leg.setMatrixAt(s * 2 + 1, mP);
      }
    }
    for (const m of [this.torso, this.head, this.hair, this.arm, this.leg]) m.instanceMatrix.needsUpdate = true;
  }
}

// ---------- 人行道导航 ----------
function corner(b, k) {
  const o = 2;
  return k === 0 ? [b.bx0 + o, b.bz0 + o] : k === 1 ? [b.bx1 - o, b.bz0 + o] : k === 2 ? [b.bx1 - o, b.bz1 - o] : [b.bx0 + o, b.bz1 - o];
}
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
  const bi = clamp(Math.floor(ch.x / P), 0, N - 1), bj = clamp(Math.floor(ch.z / P), 0, N - 1);
  const b = blocks[bi * N + bj];
  let best = 0, bd = 1e9;
  for (let k = 0; k < 4; k++) { const c = corner(b, k); const d = d2(c[0], c[1], ch.x, ch.z); if (d < bd) { bd = d; best = k; } }
  setWalk(ch, blocks, b, best, chance(0.5) ? 1 : -1);
}
function nextTarget(ch, blocks) {
  const b = ch.blk;
  if (!ch.cross && chance(0.22)) {
    const opts = CROSS[ch.corner].filter(([di, dj]) => b.bi + di >= 0 && b.bi + di < N && b.bj + dj >= 0 && b.bj + dj < N);
    if (opts.length) {
      const [di, dj, k2] = pick(opts);
      const nb = blocks[(b.bi + di) * N + (b.bj + dj)];
      ch.blk = nb; ch.corner = k2; ch.cross = true;
      const c = corner(nb, k2);
      ch.tx = c[0]; ch.tz = c[1];
      return;
    }
  }
  ch.cross = false;
  ch.corner = (ch.corner + ch.dir + 4) % 4;
  const c = corner(ch.blk, ch.corner);
  ch.tx = c[0]; ch.tz = c[1];
}

const tmp = { x: 0, z: 0 };
function moveChar(ch, dx, dz, spd, dt, turn = 10) {
  const L = Math.hypot(dx, dz);
  const tv = L > 1e-4 ? spd : 0;
  const ux = L > 1e-4 ? dx / L : 0, uz = L > 1e-4 ? dz / L : 0;
  ch.vx = damp(ch.vx, ux * tv, 8, dt);
  ch.vz = damp(ch.vz, uz * tv, 8, dt);
  ch.speed = Math.hypot(ch.vx, ch.vz);
  if (ch.speed > 0.2) ch.h = dampAngle(ch.h, Math.atan2(ch.vx, ch.vz), turn, dt);
  ch.x += ch.vx * dt; ch.z += ch.vz * dt;
  tmp.x = ch.x; tmp.z = ch.z;
  const hit = collideCircle(tmp, 0.32, ch.y);
  ch.x = tmp.x; ch.z = tmp.z;
  const g = groundAt(ch.x, ch.z, true);
  if (g - ch.y > 0.5) { ch.x -= ch.vx * dt; ch.z -= ch.vz * dt; }
  else ch.y = damp(ch.y, g, 20, dt);
  ch.phase += ch.speed * dt * 2.3;
  return hit;
}

// 行人 AI
export function updatePed(ch, dt, G) {
  const blocks = G.W.blocks;
  switch (ch.state) {
    case 'walk': {
      const dx = ch.tx - ch.x, dz = ch.tz - ch.z;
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
        else { ch.state = 'flee'; ch.timer = rand(4, 7); }
      }
      break;
    }
    case 'chase': {
      const p = G.playerPos;
      const dx = p.x - ch.x, dz = p.z - ch.z;
      const dd = Math.hypot(dx, dz);
      moveChar(ch, dx, dz, dd < 1.1 ? 0 : 6.0, dt, 10);
      if (G.wanted < 1) { ch.kind = 'ped'; resumeWalk(ch, blocks); }
      break;
    }
    case 'goto': {
      const dx = ch.tx - ch.x, dz = ch.tz - ch.z;
      const dd = dx * dx + dz * dz;
      moveChar(ch, dx, dz, dd < 0.1 ? 0 : ch.gotoSpd || 1.6, dt, 10);
      if (dd < 0.36 && ch.onArrive) { const f = ch.onArrive; ch.onArrive = null; f(ch); }
      break;
    }
    case 'wave':
      ch.wave += dt; ch.speed = 0;
      break;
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
  const hit = collideCircle(tmp, 0.35, ch.y);
  if (hit) { const vn = ch.vx * hit.nx + ch.vz * hit.nz; if (vn < 0) { ch.vx -= 1.6 * vn * hit.nx; ch.vz -= 1.6 * vn * hit.nz; } }
  ch.x = tmp.x; ch.z = tmp.z;
  const g = groundAt(ch.x, ch.z, true);
  if (ch.y <= g) { ch.y = g; ch.vy = 0; ch.grounded = true; ch.vx *= Math.exp(-5 * dt); ch.vz *= Math.exp(-5 * dt); }
  else ch.grounded = false;
  ch.fall = damp(ch.fall, -Math.PI / 2, 9, dt);
  ch.speed = 0;
  if (ch.timer <= 0 && ch.grounded) {
    if (ch.kind === 'player') return;
    ch.state = 'getup'; ch.timer = 0.7;
    ch.fx = ch.x - ch.vx; ch.fz = ch.z - ch.vz;
  }
}
export function knockDown(ch, vx, vz, up, time = 2.6) {
  ch.state = 'down'; ch.timer = time;
  ch.vx = vx; ch.vz = vz; ch.vy = up; ch.grounded = false;
  ch.h = Math.atan2(-vx, -vz);
}
export function flee(ch, fx, fz, time = 5) {
  if (ch.state === 'down' || ch.state === 'getup' || ch.state === 'seated' || ch.kind === 'player' || ch.kind === 'giver' || ch.kind === 'cop' || ch.state === 'goto') return;
  ch.state = 'flee'; ch.timer = time; ch.fx = fx; ch.fz = fz;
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
      if (d2(p.x, p.z, f.x, f.z) > 175 * 175 || p.dead) {
        this.remove(p);
      }
    }
    let n = 0;
    while (this.peds.filter(p => p.state !== 'seated').length < target && n++ < 4) this.spawn();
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
  spawn(force = false) {
    const G = this.G, f = G.focus, blocks = G.W.blocks;
    for (let t = 0; t < 10; t++) {
      const a = Math.random() * Math.PI * 2, r = rand(40, 150);
      const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
      const bi = Math.floor(x / P), bj = Math.floor(z / P);
      if (bi < 0 || bj < 0 || bi >= N || bj >= N) continue;
      const b = blocks[bi * N + bj];
      if (!force && r < 80 && G.inView(x, z)) continue;
      const ch = new Char(randomLook());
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
export { moveChar, corner };
