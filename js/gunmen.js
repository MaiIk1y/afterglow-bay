// 会开枪的打手（主线第二幕用）：放哨、发现你、找掩体、探头点射、换弹、扔手雷；同一时间只有两三个人在开火。
// 每个打手是一个 kind 为 'thug'、state 为 'gun' 的人，脑子放在 ch.gm 里；people.js 的 updatePed 每帧叫 tick。
import { WEAPONS } from './weapons.js';
import { Char, moveChar, toward, knockDown, resumeWalk } from './people.js';
import { thugLook } from './people/looks.js';
import { rayWorld, groundAt, collideCircle, boxesNear } from './world.js';
import { waterAt } from './sea.js';
import { AFLOAT, boatCircle, boatFloor, boatRay, fromBoat, toBoat } from './deck.js';
import { ejectChar } from './player.js';
import { clamp, damp, dampAngle, rand, chance, pick, d2 } from './util.js';
const { sin, cos, hypot, atan2, abs, min, max, PI } = Math;

// 每种枪在打手手里：一次点射几发、隔多久、点射之间歇多久、最远打多远、喜欢离多远、基础准头、打中掉多少血
const HAND = {
  pistol: { n: [2, 4], gap: [0.22, 0.38], rest: [0.7, 1.4], far: 38, want: 13, acc: 0.42, dmg: [6, 9], mag: 12, rel: 1.8 },
  revolver: { n: [1, 2], gap: [0.60, 0.85], rest: [1.0, 1.7], far: 42, want: 15, acc: 0.44, dmg: [12, 16], mag: 6, rel: 2.6 },
  smg: { n: [5, 9], gap: [0.085, 0.10], rest: [0.8, 1.5], far: 34, want: 11, acc: 0.27, dmg: [4, 6], mag: 28, rel: 2.1 },
  shotgun: { n: [1, 2], gap: [0.9, 1.1], rest: [1.0, 1.7], far: 24, want: 8, acc: 0.55, dmg: [12, 18], mag: 6, rel: 2.6 },
  rifle: { n: [3, 5], gap: [0.11, 0.14], rest: [0.9, 1.6], far: 60, want: 19, acc: 0.30, dmg: [6, 8], mag: 27, rel: 2.2 },
  bat: { melee: true, want: 1.2 },
};
const SAY = {
  spot: ['在那儿！开火！', '有人！', '是他，别让他跑了！', '抄家伙！'], down: ['他把阿强撂倒了！', '有人倒了！', '小心，他枪法不赖！'], rel: ['换弹，掩护我！', '没子弹了，等一下！'],
  nade: ['手雷！', '接着这个！'], last: ['就剩我一个了……', '增援呢？增援！'], lost: ['人呢？', '过去看看！', '他躲哪儿去了？'],
};
const WR = { t: 0 }, tmp = { x: 0, z: 0 }, q_ = { x: 0, z: 0 };

export class Gunmen {
  constructor(G) { this.G = G; this.list = []; this.seen = -99; this.first = -99; this.last = { x: 0, y: 0, z: 0 }; this.sayT = 0; this.nadeT = 8; this.still = { x: 0, z: 0, t: 0 }; }

  // o：gun 用什么枪；hp；view 看多远；post 守的地方 [x, z]、leash 离开多远；walk 巡逻的另一头 [x, z]；boat 站在哪条船上（x、z 是船上的坐标）；
  // car 坐在哪辆车的副驾上（从车窗开枪，车停下来就下车接着打）；idle 不会自己发现人（等剧情叫醒）；nade 会扔手雷；drop 倒下以后掉的东西；boss 打不死
  add(x, z, h, o = {}) {
    const G = this.G, ch = new Char(o.look || thugLook(), 'thug'), gun = o.gun || 'pistol', H = HAND[gun], b = o.boat || o.car || null;
    let y = o.y;
    if (b) { const w = fromBoat(b, x, z, { x: 0, z: 0 }); x = w.x; z = w.z; h += b.h; }
    ch.place(x, z, h); if (y !== undefined) ch.y = y; else if (!b) ch.y = groundAt(x, z, true, 3);
    if (!G.people.alloc(ch)) return null;
    ch.state = 'gun'; ch.hp = o.hp || 100; ch.wp = WEAPONS[gun]; ch.aimH = h; ch.aimP = 0;
    const L = b ? toBoat(b, x, z, { x: 0, z: 0 }) : null;
    ch.gm = { gun, H, mag: H.mag || 0, mode: o.idle ? 'wait' : 'guard', ph: 'stand', t: rand(0, 1.5), seeT: rand(0, 0.3), see: false, aware: 0, tok: false, cyc: 0, sp: null, stag: 0,
      view: o.view || 30, post: o.post || [x, z], leash: o.leash || 0, walk: o.walk || null, leg: 0, h0: b ? h - b.h : h, boat: b, lx: L && L.x, lz: L && L.z, ly: o.ly, fixed: !!o.fixed, nade: !!o.nade, drop: o.drop || null, boss: !!o.boss, name: o.name || '打手', wet: 0, out: false, kit: o.kit, ride: !!o.car, stop: 0 };
    if (o.car) { ch.state = 'seated'; ch.car = o.car; ch.seatSide = -1; ch.gm.fixed = true; ch.gm.ly = -0.3; }
    G.chars.push(ch); this.list.push(ch);
    return ch;
  }
  // 下车接着打（也可能是车炸了、司机弃车，已经被带下来了）
  getOut(ch, dmg = 0) {
    const g = ch.gm; if (ch.state === 'seated') { ejectChar(ch, g.boat, false); this.G.sfx.door(); }
    ch.kind = 'thug'; ch.car = null; if (ch.state !== 'down') ch.state = 'gun'; ch.hp = max(12, ch.hp - dmg); ch.wp = WEAPONS[g.gun];
    Object.assign(g, { boat: null, ride: false, fixed: false, post: [ch.x, ch.z], h0: ch.h, sp: null, ph: 'react', t: rand(0.3, 0.8), mode: 'fight' });
  }
  get alive() { return this.list.filter(c => !c.slain && !c.gm.out && !c.gm.boss); }
  get hot() { return this.list.some(c => !c.slain && c.gm.mode === 'fight'); }
  // 全体警觉（听到枪声、看见同伴倒下、剧情叫醒）
  rouse(x, z, R = 1e9, who = null) {
    const p = this.G.playerPos, now = this.G.clock; if (now - this.seen > 12) this.first = now;
    this.last.x = x ?? p.x; this.last.z = z ?? p.z; this.last.y = p.y; this.seen = now;
    for (const c of this.list) if (!c.slain && c.gm.mode !== 'fight' && (!who || c === who || d2(c.x, c.z, who.x, who.z) < R * R)) { c.gm.mode = 'fight'; c.gm.ph = 'react'; c.gm.t = c === who ? rand(0.35, 0.6) : rand(0.5, 1.4); c.gm.aware = 1; }
  }
  // 枪声、爆炸：附近的打手都警觉
  noise(x, z, R) { if (this.list.some(c => !c.slain && c.gm.mode === 'guard' && d2(c.x, c.z, x, z) < R * R)) { for (const c of this.list) if (!c.slain && c.gm.mode === 'guard' && d2(c.x, c.z, x, z) < R * R) this.rouse(x, z, 26, c); } }

  // 剧情结束：活着的收起枪跑掉，变回普通路人；倒下的交给行人管理去清
  clear() {
    const G = this.G;
    for (const c of this.list) {
      if (c.slain) continue;
      const b = c.gm.boat, ride = c.gm.ride && c.state === 'seated'; c.gm = null; c.wp = null; c.aiming = false; c.duck = false; c.rel = 0; c.fightT = 0; c.atk = 0;
      if (ride) { c.kind = 'passenger'; if (!G.peds.peds.includes(c)) G.peds.peds.push(c); continue; }      // 坐在车里的：跟着车走
      if (b || c.swim) { this.gone(c); continue; }
      c.kind = 'ped'; if (c.state === 'gun') { resumeWalk(c, G.W.blocks); c.state = 'flee'; c.timer = rand(8, 14); c.fx = G.playerPos.x; c.fz = G.playerPos.z; }
      if (!G.peds.peds.includes(c)) G.peds.peds.push(c);
    }
    this.list.length = 0;
  }
  gone(c) { this.G.people.release(c); const i = this.G.chars.indexOf(c); if (i >= 0) this.G.chars.splice(i, 1); }
  // 倒下的人留在原地，随行人一起清理
  killed(ch, mine) {
    const G = this.G, g = ch.gm, A = G.arms; ch.duck = false; ch.rel = 0; g.tok = false;
    if (!G.peds.peds.includes(ch)) G.peds.peds.push(ch);
    if (mine && !g.boat) {
      const w = WEAPONS[g.gun];
      if (g.drop) for (const d of g.drop) A.drop(d.kind, ch.x, ch.y, ch.z, d);
      else if (w.kind === 'gun' && (!A.has(g.gun) || chance(0.7))) A.drop('ammo', ch.x, ch.y, ch.z, { id: g.gun, n: Math.round(w.box[0] * rand(0.35, 0.6)), gun: !A.has(g.gun) });
      if (chance(0.5)) A.drop('cash', ch.x, ch.y, ch.z, { n: Math.round(rand(30, 120)) });
    } else if (mine) { const w = WEAPONS[g.gun]; if (w.kind === 'gun') { A.give(g.gun, Math.round(w.box[0] * 0.3), A.has(g.gun)); } }
    const left = this.alive.length; if (left) { this.bark(left === 1 ? 'last' : 'down', ch); this.rouse(G.playerPos.x, G.playerPos.z, 30, null); }
  }
  // 挨了一枪：晃一下，打断瞄准；重的会倒
  hurt(ch, o, dmg) {
    const g = ch.gm; if (g.mode !== 'fight') this.rouse(this.G.playerPos.x, this.G.playerPos.z, 40, ch);
    g.stag = rand(0.2, 0.38); if (g.ride) return; ch.vx += (o.dx || 0) * 1.2; ch.vz += (o.dz || 0) * 1.2;
    if (o.down || (o.kind === 'shot' && chance(dmg > 40 ? 0.4 : 0.12))) { this.free(ch); knockDown(ch, (o.dx || 0) * 2.4, (o.dz || 0) * 2.4, o.down ? 2 : 1.2, rand(1.4, 2.2)); }
    else if ((g.ph === 'peek' || g.ph === 'fire') && g.sp && g.sp.cover && chance(0.35)) this.hide(ch, rand(0.6, 1.3));
  }
  bark(k, ch) { const G = this.G; if (this.sayT > 0 || G.hud.talking || !ch || d2(ch.x, ch.z, G.playerPos.x, G.playerPos.z) > 1600) return; this.sayT = rand(3.5, 6); G.hud.sub(pick(SAY[k]), '打手'); }

  // ---------- 每帧一次：谁能开火 ----------
  update(dt) {
    this.busy = 0; if (!this.list.length) return;      // busy：一帧里只让一个人去找掩体，省得卡
    const G = this.G, p = G.playerPos; this.sayT -= dt; this.nadeT -= dt;
    const L = this.list; let up = 0, tok = 0;
    for (let i = L.length - 1; i >= 0; i--) { const c = L[i]; if (c.slot < 0) { L.splice(i, 1); continue; } if (c.slain) continue; if (c.gm.ride) { if (c.state === 'seated') this.tick(c, dt); else this.getOut(c, 20); } if (c.gm.mode === 'fight') up++; if (c.gm.tok) tok++; }
    this.cap = up > 6 ? 4 : up > 3 ? 3 : up > 1 ? 2 : 1; this.tok = tok;
    // 你蹲在一个地方多久了（有人会朝你扔手雷）
    const s = this.still; if (d2(s.x, s.z, p.x, p.z) > 12) { s.x = p.x; s.z = p.z; s.t = 0; } else s.t += dt;
  }
  free(ch) { const g = ch.gm; if (g.tok) { g.tok = false; this.tok--; } ch.aiming = false; ch.duck = false; }
  // 有没有东西挡着：从 (x, y, z) 到你身上
  open(x, y, z, tx, ty, tz, own) {
    const dx = tx - x, dy = ty - y, dz = tz - z, l = hypot(dx, dy, dz) || 1; if (l > 90) return false;
    rayWorld(x, y, z, dx / l, dy / l, dz / l, l, WR); if (WR.kind !== '' && WR.t < l - 0.8) return false;
    return !AFLOAT.length || boatRay(x, y, z, dx / l, dy / l, dz / l, l, own) > l - 1.2;
  }
  aimAt() { const G = this.G, p = G.playerPos, c = G.playerCar; return p.y + (c ? (c.isBoat ? 0.9 + c.t.len * 0.03 : 0.95) : G.player.state === 'down' ? 0.25 : G.player.swim ? 1.35 : 1.15); }

  // 站得住、能直着走过去的地方
  stands(ch, x, z) {
    const y = ch.y; tmp.x = x; tmp.z = z; const h = collideCircle(tmp, 0.34, y); if (h && h.pen > 0.05) return false;
    if (AFLOAT.length) { tmp.x = x; tmp.z = z; if (boatCircle(tmp, 0.34, y)) return false; }
    const n = Math.ceil(hypot(x - ch.x, z - ch.z) / 0.9); for (let i = 1; i <= n; i++) { const X = ch.x + (x - ch.x) * i / n, Z = ch.z + (z - ch.z) * i / n; if (abs(groundAt(X, Z, true, y) - y) > 0.75) return false; if (i < n) { tmp.x = X; tmp.z = Z; const k = collideCircle(tmp, 0.3, y); if (k && k.pen > 0.12) return false; if (AFLOAT.length) { tmp.x = X; tmp.z = Z; if (boatCircle(tmp, 0.28, y)) return false; } } }
    return true;
  }
  // 挑一个地方：箱子、车、墙角后面最好；没有掩体就找个距离合适的空地
  find(ch) {
    const G = this.G, g = ch.gm, p = this.eyes(), ty = p.y + 1.1, C = [], add = (x, z) => C.push([x, z]), R = g.leash || 16;
    // 掩体：绕到东西背着你的那一边
    const back = (x0, x1, z0, z1, r = 0.55) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dx = cx - p.x, dz = cz - p.z, l = hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, hx = (x1 - x0) / 2 + r, hz = (z1 - z0) / 2 + r, k = min(abs(ux) > 1e-3 ? hx / abs(ux) : 1e9, abs(uz) > 1e-3 ? hz / abs(uz) : 1e9);
      add(cx + ux * k, cz + uz * k); for (const s of [-1, 1]) { const ex = clamp(cx + ux * k - uz * s * 9, x0 - r, x1 + r), ez = clamp(cz + uz * k + ux * s * 9, z0 - r, z1 + r); add(ex, ez); } };
    if (!g.boat) {
      for (const b of boxesNear(ch.x, ch.z, 13)) if (b.h - ch.y > 0.7 && b.y0 < ch.y + 0.6 && !b.rooms && !(b.soft && b.off) && (b.x1 - b.x0 > 0.45 || b.z1 - b.z0 > 0.45)) back(b.x0, b.x1, b.z0, b.z1);
      for (const c of G.cars) if (c.active && c.speed < 1 && d2(c.x, c.z, ch.x, ch.z) < 170 && abs(c.y - ch.y) < 1) { const s = abs(sin(c.h)), k = abs(cos(c.h)), a = c.t.wid / 2, b = c.t.len / 2, hx = k * a + s * b, hz = s * a + k * b; back(c.x - hx, c.x + hx, c.z - hz, c.z + hz, 0.45); }
    }
    for (let i = 0; i < 9; i++) { const a = rand(0, 2 * PI), r = g.boat ? rand(1.2, 5) : rand(2.5, 9); add(ch.x + sin(a) * r, ch.z + cos(a) * r); }
    add(ch.x, ch.z);
    // 先按远近粗排，再挑前十个细看（每个要打两三条射线）
    const now = hypot(p.x - ch.x, p.z - ch.z), want = clamp(now * 0.5 + g.H.want * 0.5, 6, 30), S = [];
    for (const [x, z] of C) {
      const d = hypot(x - p.x, z - p.z), m = hypot(x - ch.x, z - ch.z); if (d < 4 || m > 16) continue;
      if (hypot(x - g.post[0], z - g.post[1]) > R + 4) continue;
      let s = -abs(d - want) * 0.35 - m * 0.22 + rand(0, 1.5); for (const o of this.list) if (o !== ch && !o.slain) { const q = o.gm.sp; if (d2(o.x, o.z, x, z) < 5 || (q && d2(q.x, q.z, x, z) < 5)) s -= 5; }
      if (g.sp && d2(g.sp.x, g.sp.z, x, z) < 2) s -= 2.5;
      S.push([s, x, z]);
    }
    S.sort((a, b) => b[0] - a[0]); let best = null, bs = -1e9;
    for (let i = 0, n = 0; i < S.length && n < 10; i++) {
      let [s, x, z] = S[i]; if (!this.stands(ch, x, z)) continue; n++;
      const y = ch.y, hi = this.open(x, y + 1.45, z, p.x, ty, p.z), lo = this.open(x, y + 0.7, z, p.x, ty, p.z); let duck = false, px = x, pz = z;
      if (hi && !lo) { duck = true; s += 6; }
      else if (!hi) {
        // 墙角：往旁边迈一步能不能看见
        const dx = p.x - x, dz = p.z - z, l = hypot(dx, dz) || 1; let ok = false;
        for (const k of [0.9, 1.5]) { for (const e of [-1, 1]) { const X = x - dz / l * k * e, Z = z + dx / l * k * e; if (this.open(X, y + 1.45, Z, p.x, ty, p.z) && this.stands({ x, z, y }, X, Z)) { px = X; pz = Z; ok = true; break; } } if (ok) break; }
        s += ok ? 5 : -7;
      }
      if (s > bs) { bs = s; best = { x, z, px, pz, duck, cover: duck || px !== x || pz !== z }; }
      if (bs > 5.2) break;
    }
    return best || { x: ch.x, z: ch.z, px: ch.x, pz: ch.z, duck: false, cover: false };
  }
  // 他们以为你在哪：看得见就是真位置，看不见就是最后看到的地方
  eyes() { const p = this.G.playerPos; return this.G.clock - this.seen < 1.2 ? p : this.last; }
  hide(ch, t) { const g = ch.gm; this.free(ch); g.ph = 'hide'; g.t = t; }
  // 在不在画面里：姿势只给画面里的人算，画面外的人举枪要多久在这里自己算
  shown(ch) { const c = this.G.camera.position, a = this.G.cam.yaw, x = ch.x - c.x, z = ch.z - c.z; return x * sin(a) + z * cos(a) > 0.5 * hypot(x, z); }
  ready(ch) { return ch.gm.up > 0.8 && (!ch.anim || ch.anim.aimk > 0.8 || !this.shown(ch)); }

  // ---------- 一个打手的一帧 ----------
  tick(ch, dt) {
    const G = this.G, g = ch.gm, p = G.playerPos, A = G.arms, b = g.boat; g.t -= dt; if (g.stag > 0) g.stag -= dt;
    if (ch.fightT > 0) ch.fightT -= dt;
    g.up = damp(g.up || 0, ch.aiming ? 1 : 0, ch.aiming ? 14 : 8, dt);
    // 站在船上：船不在跟前的时候跟着船走（船在跟前时，脚下的甲板是真的）
    const pin = b && (g.fixed || !AFLOAT.includes(b));
    if (b && b.gone) { g.out = true; return; }
    if (g.ride) {
      // 车没了、司机没了、停在你旁边：下车
      if (!b.active) { g.out = true; return; }
      g.stop = (!b.driver || b.driver.slain || !b.ai || b.speed < 1.4) && hypot(G.playerVel.x, G.playerVel.z) < 6 && d2(b.x, b.z, p.x, p.z) < 34 * 34 ? g.stop + dt : max(0, g.stop - dt * 0.5);
      if (b.dead || g.stop > 1.2) { this.getOut(ch, b.dead ? 35 : 0); return; }
    }
    if (pin) { const w = fromBoat(b, g.lx, g.lz, q_); ch.x = w.x; ch.z = w.z; ch.vx = b.vx; ch.vz = b.vz; ch.speed = 0; ch.grounded = true; ch.swim = false; ch.fall = 0; const f = AFLOAT.includes(b) ? boatFloor(ch.x, ch.z, ch.y + 1.2, 1.4) : -99; ch.y = f > -90 ? f : b.y + (g.ly ?? 0.5) - g.lz * sin(b.pitch || 0) + g.lx * sin(b.roll || 0); if (b.dead && b.fire < 2) { A.kill(ch, { by: '', kind: 'blast', dx: 0, dz: 0 }); return; } }
    if (ch.swim) { ch.aiming = false; ch.wp = null; this.free(ch); g.wet += dt; if (g.wet > 5) g.out = true; moveChar(ch, ch.x - p.x, ch.z - p.z, 1.6, dt); return; }
    if (!ch.wp) { ch.wp = WEAPONS[g.gun]; g.wet = 0; }
    const dx = p.x - ch.x, dz = p.z - ch.z, dy = p.y - ch.y, d = hypot(dx, dz), live = G.state === 'play';
    // 看得见你吗
    g.seeT -= dt;
    if (g.seeT <= 0) {
      g.seeT = rand(0.22, 0.36); const R = g.mode === 'fight' ? 75 : g.view; let ok = live && d < R && abs(dy) < 14;
      if (ok && g.mode === 'guard') { const a = abs(((atan2(dx, dz) - ch.h) % (2 * PI) + 3 * PI) % (2 * PI) - PI); ok = d < 5 || a < 1.25; }
      g.see = ok && this.open(ch.x, ch.y + 1.5, ch.z, p.x, this.aimAt(), p.z, b);
      if (g.see) { if (g.mode === 'fight') { if (G.clock - this.seen > 9) this.first = G.clock; this.seen = G.clock; this.last.x = p.x; this.last.y = p.y; this.last.z = p.z; } else if (g.mode === 'guard') { g.aware += (d < 10 ? 0.5 : d < 18 ? 0.3 : 0.17) * (G.playerCar && !G.playerCar.isBoat ? 0.5 : 1); if (g.aware >= 1) { this.rouse(p.x, p.z, 26, ch); this.bark('spot', ch); } } }
      else if (g.mode === 'guard') g.aware = max(0, g.aware - 0.06);
    }
    if (g.mode !== 'fight') return this.guard(ch, dt, pin);
    if (!live) { ch.aiming = false; moveChar(ch, dx, dz, 0, dt); return; }
    if (g.H.melee) return this.charge(ch, dt, dx, dz, d);
    this.combat(ch, dt, dx, dz, dy, d, pin);
  }
  // 放哨：站着，或者在两头之间慢慢走
  guard(ch, dt, pin) {
    const g = ch.gm; ch.aiming = false; ch.duck = false;
    const h0 = g.h0 + (g.boat ? g.boat.h : 0);      // 船上的人：朝向跟着船转
    if (pin) { ch.h = dampAngle(ch.h, h0, 4, dt); return; }
    if (g.mode === 'wait' || !g.walk) { ch.speed = damp(ch.speed, 0, 8, dt); ch.vx = ch.vz = 0; if (!g.boat) ch.y = damp(ch.y, groundAt(ch.x, ch.z, true, ch.y), 20, dt); else { const f = boatFloor(ch.x, ch.z, ch.y + 0.4); if (f > -90) ch.y = f; } if (g.t <= 0) { g.t = rand(3, 7); g.look = rand(-0.7, 0.7); } ch.h = dampAngle(ch.h, h0 + (g.look || 0), 1.6, dt); return; }
    const [tx, tz] = g.leg ? g.walk : g.post, dx = tx - ch.x, dz = tz - ch.z, d = hypot(dx, dz);
    if (g.ph === 'turn') { moveChar(ch, dx, dz, 0, dt); if (g.t <= 0) g.ph = 'stand'; return; }
    if (d < 0.6) { g.leg = 1 - g.leg; g.ph = 'turn'; g.t = rand(1.5, 4.5); return; }
    moveChar(ch, dx, dz, 1.25, dt, 5);
  }
  // 拿棍子的：冲上来就打
  charge(ch, dt, dx, dz, d) {
    const G = this.G, g = ch.gm, pl = G.player; ch.fightT = 0.5; ch.aimH = atan2(dx, dz); ch.aimP = 0; if (g.ph === 'react') { moveChar(ch, dx, dz, 0, dt); if (g.t <= 0) g.ph = 'go'; return; }
    if (ch.atk > 0) {
      const a0 = ch.atk; ch.atk += dt / 0.78; moveChar(ch, dx, dz, 0, dt); ch.h = dampAngle(ch.h, ch.aimH, 8, dt);
      if (a0 < 0.5 && ch.atk >= 0.5 && d < 2 && abs(G.playerPos.y - ch.y) < 1.4 && pl.state === 'player' && !G.playerCar) { G.arms.snd.punch(G.playerPos.x, G.playerPos.y + 1.3, G.playerPos.z, 1.2); G.hurt(rand(9, 14), { x: ch.x, z: ch.z, armor: true }); G.shake = min(1, G.shake + 0.35); }
      if (ch.atk >= 1) { ch.atk = 0; g.t = rand(0.3, 0.8); } return;
    }
    if (d < 1.55 && !G.playerCar) { moveChar(ch, dx, dz, 0, dt); ch.h = dampAngle(ch.h, ch.aimH, 9, dt); if (g.t <= 0 && !(g.stag > 0)) { ch.atk = 0.001; ch.atkK = 'bat'; ch.atkHand = 0; } return; }
    const [gx, gz] = toward(ch, G.playerPos.x, G.playerPos.z); moveChar(ch, gx, gz, g.stag > 0 ? 1.5 : 4.8, dt, 9);
  }
  combat(ch, dt, dx, dz, dy, d, pin) {
    const G = this.G, g = ch.gm, H = g.H, A = G.arms, e = this.eyes(), ex = e.x - ch.x, ez = e.z - ch.z, face = atan2(ex, ez), quiet = G.clock - this.seen;
    if (ch.atk > 0) { const a0 = ch.atk; ch.atk += dt / 0.85; if (a0 < 0.52 && ch.atk >= 0.52) this.toss(ch); if (ch.atk >= 1) ch.atk = 0; }      // 正在扔手雷
    // 换弹：躲着的时候换
    if (ch.rel > 0) { ch.rel += dt / H.rel; if (ch.rel >= 1) { ch.rel = 0; g.mag = H.mag; } }
    else if (g.mag <= 0 && g.ph !== 'fire') { ch.rel = 0.001; ch.relN = 0; if (chance(0.4)) this.bark('rel', ch); }
    ch.aimH = dampAngle(ch.aimH ?? ch.h, face, 10, dt); ch.aimP = damp(ch.aimP || 0, atan2(this.aimAt() - ch.y - 1.45, max(1, hypot(ex, ez))), 10, dt);
    const stand = (spd = 0, x = 0, z = 0) => { if (pin) { ch.h = dampAngle(ch.h, face, 6, dt); return; } moveChar(ch, x, z, spd, dt, spd > 3 ? 9 : 7); if (spd < 3) ch.h = dampAngle(ch.h, face, 7, dt); };
    switch (g.ph) {
      case 'react': stand(); ch.duck = false; ch.aiming = g.see; if (g.t > 0) break; if (g.see && d < H.far && this.tok < this.cap && chance(0.6)) { g.tok = true; this.tok++; g.sp = { x: ch.x, z: ch.z, px: ch.x, pz: ch.z }; g.ph = 'peek'; g.t = 1.4; } else this.move(ch); break;
      case 'go': {
        const s = g.sp, x = s.x - ch.x, z = s.z - ch.z, r = hypot(x, z), hot = g.tok && g.see && d < H.far && !(g.stag > 0) && g.mag > 0 && ch.rel <= 0; ch.duck = false; ch.aiming = hot;
        // 边走边打：准头差一半
        if (hot && this.ready(ch) && (g.sT = (g.sT || 0) - dt) <= 0) { this.shoot(ch, d, 0.5); g.mag--; g.sT = g.left-- > 1 ? rand(H.gap[0], H.gap[1]) : (g.left = Math.round(rand(H.n[0], H.n[1])), rand(H.rest[0], H.rest[1]) * 0.8); }
        if (r < 0.45 || g.t <= 0) { this.hide(ch, s.cover ? rand(0.4, 1.4) : rand(0.1, 0.5)); if (r > 1.2) { s.x = s.px = ch.x; s.z = s.pz = ch.z; s.duck = false; s.cover = false; } break; }
        if (hot) { moveChar(ch, x, z, 2.5, dt, 4); break; }
        stand(g.stag > 0 ? 1.8 : r < 1.2 ? 2.6 : 4.7, x, z); break;
      }
      case 'hide': {
        const s = g.sp || (g.sp = this.find(ch)), x = s.x - ch.x, z = s.z - ch.z, r = hypot(x, z); ch.aiming = false; ch.duck = s.duck && r < 0.7;
        stand(r > 0.3 && !pin ? 2.2 : 0, x, z);
        if (g.t > 0 || ch.rel > 0 || g.stag > 0) break;
        // 太久没看见你：过去找
        if (quiet > 4.5) { this.search(ch); break; }
        if (d < 5 && g.see) { g.ph = 'peek'; g.t = 1.6; if (!g.tok) { g.tok = true; this.tok++; } break; }
        if (g.cyc >= 3 || (d > H.far && !pin) || (g.cyc > 0 && !g.see && !s.cover)) { g.cyc = 0; this.move(ch); break; }
        if (this.tok < this.cap) { g.tok = true; this.tok++; g.ph = 'peek'; g.t = rand(1.5, 2.2); g.cyc++; } else g.t = rand(0.2, 0.6);
        break;
      }
      case 'peek': {
        const s = g.sp || {}, x = (s.px ?? ch.x) - ch.x, z = (s.pz ?? ch.z) - ch.z, r = hypot(x, z); ch.duck = false; stand(r > 0.25 && !pin ? 2.6 : 0, x, z);
        ch.aiming = g.see || r < 0.4;
        const off = abs(((ch.aimH - atan2(dx, dz)) % (2 * PI) + 3 * PI) % (2 * PI) - PI);
        if (g.see && this.ready(ch) && off < 0.2 && !(g.stag > 0) && d < H.far * 1.25) { g.ph = 'fire'; g.left = min(g.mag, Math.round(rand(H.n[0], H.n[1]))); g.more = chance(s.cover ? 0.35 : 0.6) ? 1 : 0; g.t = rand(0.12, 0.4); break; }
        if (g.t <= 0) { const t = s.cover ? rand(0.5, 1.2) : 0.1; this.hide(ch, t); if (!g.see) g.cyc = 9; }
        break;
      }
      case 'fire': {
        ch.duck = false; ch.aiming = true; stand();
        if (g.t > 0 || g.stag > 0) break;
        if (g.left > 0 && g.mag > 0) { this.shoot(ch, d); g.left--; g.mag--; g.t = rand(H.gap[0], H.gap[1]); break; }
        // 一梭子打完：再来一梭子，或者有掩体就缩回去、没有就挪个地方
        const s = g.sp || {}; if (this.throwAt(ch, d)) break;
        if (g.mag > 0 && g.see && g.more-- > 0) { g.left = min(g.mag, Math.round(rand(H.n[0], H.n[1]))); g.t = rand(H.rest[0], H.rest[1]) * 0.6; break; }
        if (!s.cover && !pin) { this.free(ch); this.move(ch); } else this.hide(ch, rand(H.rest[0], H.rest[1]));
        break;
      }
      default: this.move(ch);
    }
    // 贴身了：一拳推开
    if (d < 1.3 && !G.playerCar && G.player.state === 'player' && abs(dy) < 1.2 && !(g.stag > 0) && (g.shove = (g.shove || 0.4) - dt) <= 0) { g.shove = rand(1.1, 1.8); A.snd.punch(G.playerPos.x, G.playerPos.y + 1.4, G.playerPos.z, 0.9); G.hurt(rand(5, 9), { x: ch.x, z: ch.z, armor: true }); G.shake = min(1, G.shake + 0.25); ch.atk = 0; }
  }
  move(ch) { const g = ch.gm; this.free(ch); if (!g.fixed && this.busy++ > 0) { g.ph = 'react'; g.t = 0.02; return; } if (g.fixed) { g.sp = { x: ch.x, z: ch.z, px: ch.x, pz: ch.z }; this.hide(ch, rand(0.2, 0.9)); return; } g.sp = this.find(ch); g.ph = 'go'; g.cyc = 0; const r = hypot(g.sp.x - ch.x, g.sp.z - ch.z), on = r > 2.5 && this.tok < this.cap && chance(0.6); if (on) { g.tok = true; this.tok++; g.left = Math.round(rand(g.H.n[0], g.H.n[1])); g.sT = 0.3; } g.t = 0.6 + r / (on ? 1.9 : 3.2); }
  // 看不见你了：一两个人往最后看见你的地方摸过去，其余的守着
  search(ch) {
    const g = ch.gm, e = this.last, d = hypot(e.x - ch.x, e.z - ch.z), far = hypot(e.x - g.post[0], e.z - g.post[1]) > (g.leash || 34) + 4; g.cyc = 0;
    if (this.G.clock - this.seen > 6 && chance(0.25)) this.bark('lost', ch);
    if (g.fixed || far || d < 2 || this.list.filter(o => !o.slain && o !== ch && o.gm.hunt).length >= 2) { g.hunt = false; this.free(ch); g.sp = this.find(ch); g.ph = 'go'; g.t = 3; return; }
    g.hunt = true; const k = min(1, 7 / (d || 1)), [gx, gz] = toward(ch, e.x, e.z), l = hypot(gx, gz) || 1, q = min(l, max(3, d * k)); g.sp = { x: ch.x + gx / l * q, z: ch.z + gz / l * q, px: ch.x + gx / l * q, pz: ch.z + gz / l * q, duck: false, cover: false }; g.ph = 'go'; g.t = 2.4;
  }
  shoot(ch, d, k = 1) {
    const G = this.G, g = ch.gm, H = g.H, b = g.boat, v = b ? hypot(G.playerVel.x - b.vx, G.playerVel.z - b.vz) * 0.7 : hypot(G.playerVel.x, G.playerVel.z), c = G.playerCar;
    // 准头：越远越差，你跑起来更难打中；刚照面的头两秒全打偏
    const early = G.clock - this.first < 1.6 ? 0 : 1, acc = early * clamp(H.acc * (1.28 - d / (H.far * 1.15)) - v * 0.018 - (c ? 0.05 : 0), 0.035, 0.6) * k * (g.boat && g.fixed ? 0.7 : 1) * (this.shown(ch) ? 1 : 0.5);      // 画面外打过来的：准头减半
    G.arms.npcShot(ch, WEAPONS[g.gun], { acc, dmg: rand(H.dmg[0], H.dmg[1]) * (g.gun === 'shotgun' ? clamp(1.5 - d / 16, 0.35, 1.25) : 1), by: 'thug', ty: this.aimAt(), hull: c && !c.isBoat ? clamp((H.dmg[0] + H.dmg[1]) * 0.3, 2.5, 7) : 7, wide: c && !c.isBoat ? 2.6 : 1 });      // hull：打在车身上掉多少（车比人经打）
    G.arms.scare(ch.x, ch.z, 45, 0.8);
  }
  // 你老蹲着不动：扔一颗手雷把你逼出来
  throwAt(ch, d) {
    const g = ch.gm, G = this.G, p = G.playerPos; if (!g.nade || this.nadeT > 0 || this.still.t < 6 || d < 9 || d > 26 || G.playerCar || g.boat) return false;
    this.nadeT = rand(13, 20); ch.atk = 0.001; ch.atkK = 'throw'; ch.atkHand = -1; g.ph = 'hide'; g.t = 1.6; this.free(ch); this.bark('nade', ch);
    return true;
  }
  toss(ch) {
    const G = this.G, p = this.eyes(), a = 0.75, x = ch.x, y = ch.y + 1.75, z = ch.z, L = hypot(p.x - x, p.z - z), v = Math.sqrt(12.5 * L * L / (2 * cos(a) ** 2 * (L * Math.tan(a) + y - p.y))), ux = (p.x - x) / L, uz = (p.z - z) / L, k = 0.86;      // 落地还要滚一截，少用点力
    G.arms.nades.push({ x: x + ux * 0.5, y, z: z + uz * 0.5, vx: ux * cos(a) * v * k, vy: sin(a) * v * k, vz: uz * cos(a) * v * k, t: 3.1, rx: 0, ry: 0, w: 9, by: 'thug', from: ch });
  }
}
