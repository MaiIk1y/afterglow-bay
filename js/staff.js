// 店里的人：每家店一个店员，白天再有一两个挑东西的顾客。房间打开时出现，关上时收走。
// 拿枪指着店员，他会举手、把收银机里的钱掏出来，然后警铃就响了。
import { Char, resumeWalk, flee } from './people.js';
import { randomLook, fullLook } from './people/looks.js';
import { toWorld, toLocal, roomOf, roomCircle, FLOOR } from './indoor.js';
import { hello } from './goods.js';
import { rand, pick, clamp, dampAngle, d2, chance } from './util.js';

const { sin, cos, atan2, hypot, PI } = Math;
const wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
const OLIVE = 0x4c5640, BLACK = 0x1a1a1c, WHITE = 0xf2f2ee, DARK = 0x26272b;
// 店员穿什么：男装、女装；c 省略就用招牌的颜色
const UNIFORM = {
  store: { m: 'm_tee', f: 'f_tee' }, cafe: { m: 'm_tee', f: 'f_tee' }, noodle: { m: 'm_tee', f: 'f_tee' }, bakery: { m: 'm_tee', f: 'f_blouse', c: WHITE }, laundry: { m: 'm_tee', f: 'f_tee' }, gadgets: { m: 'm_hoodie', f: 'f_tee' },
  boutique: { m: 'm_suit', f: 'f_blouse', c: BLACK }, books: { m: 'm_shirt', f: 'f_skirt', free: 1 }, salon: { m: 'm_tee', f: 'f_tee', c: BLACK }, pharmacy: { m: 'm_shirt', f: 'f_blouse', c: WHITE }, florist: { m: 'm_shirt', f: 'f_dress', free: 1 },
  agency: { m: 'm_suit', f: 'f_blouse', free: 1 }, bar: { m: 'm_shirt', f: 'f_blouse', c: BLACK }, dealer: { m: 'm_suit', f: 'f_blouse', c: BLACK }, gunshop: { m: 'm_shirt', m2: 'm_jacket', c: OLIVE, pat: 'plaid', accent: BLACK },
};
const TILL = { store: [120, 320], cafe: [80, 220], noodle: [90, 260], boutique: [260, 640], books: [60, 180], salon: [90, 240], laundry: [40, 130], pharmacy: [160, 380], gadgets: [220, 520], bakery: [70, 200], florist: [70, 190], agency: [60, 160], gunshop: [520, 1200], bar: [180, 460], dealer: [900, 2600] };
const SCARED = ['别、别开枪！', '好好好，你别激动！', '我只是个看店的！', '有话好好说！'], GIVE = ['都给你，都给你！', '就这么多了，真的！', '拿了就走吧……'], EMPTY = ['已经被你拿空了……', '一分钱都没了，真的！'];
const o_ = c => c.shop && c.shop.who;      // 有名有姓的老板：不会吓得举手
const lum = c => (c >> 16 & 255) * 0.3 + (c >> 8 & 255) * 0.59 + (c & 255) * 0.11;

function clerkLook(o) {
  const U = UNIFORM[o.key] || UNIFORM.store, h = Math.imul(o.i + 7, 0x9E3779B1) >>> 0, r = k => ((h >>> k) & 255) / 256;
  const fem = !!U.f && r(3) < 0.52, L = { female: fem, outfit: fem ? U.f : U.m2 && r(9) < 0.5 ? U.m2 : U.m, head: (fem ? ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'] : ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'])[Math.floor(r(14) * 6)] };
  if (!U.free) {
    // 制服：用招牌的底色；底色太浅就用字的颜色
    L.shirt = U.c ?? (lum(o.s.panel) > 190 || lum(o.s.panel) < 14 ? (lum(o.s.text) > 200 ? DARK : o.s.text) : o.s.panel);
    L.pat = U.pat || 'plain'; if (U.accent) L.accent = U.accent;
    L.pants = L.outfit === 'm_suit' ? L.shirt : DARK; L.pat2 = 'plain';
  }
  return fullLook(L);
}

export class Staff {
  constructor(G) { this.G = G; this.alarms = []; }
  // 这家店的店员（没有、倒下了就返回 null）
  of(o) { return (o.slot && o.slot.staff.find(q => q.kind === 'clerk' && !q.slain)) || null; }

  enter(S) {
    const G = this.G, o = S.shop;
    S.staff = [];
    if (!(o.deadT > G.clock)) {
      const ch = new Char(o.look || (o.look = clerkLook(o)), 'clerk'), [x, z] = toWorld(o, o.clerk[0], o.clerk[1]);
      ch.h0 = this.head(o, o.clerk[2], o.clerk[3]); ch.place(x, z, ch.h0); ch.y = o.base + FLOOR;
      ch.state = 'idle'; ch.shop = o; ch.fear = 0; ch.give = 0; ch.waveT = 0; if (o.who) ch.safe = true;
      if (G.people.alloc(ch)) { G.chars.push(ch); S.staff.push(ch); }
    }
    // 顾客：晚上只有便利店、吃饭喝酒的地方有人；酒馆天黑以后才热闹
    const t = G.time % 24, late = t < 8 || t > 21, n = o.guests && o.guests.until > G.clock ? o.guests.n : o.key === 'bar' ? pick(t < 4 || t > 17.5 ? [1, 2, 3, 3] : [0, 0, 1]) : late && !['store', 'noodle', 'cafe'].includes(o.key) ? 0 : pick([0, 1, 1, 2]);
    o.guests = { n, until: G.clock + 90 };
    for (const q of o.stand.slice(0, n)) {
      const p = { x: 0, z: 0 }; [p.x, p.z] = toWorld(o, q[0], q[1]);
      const x0 = p.x, z0 = p.z; roomCircle(o.b, p, 0.3, o.base + FLOOR);
      if (hypot(p.x - x0, p.z - z0) > 0.35) continue;
      const ch = new Char(randomLook()); ch.place(p.x, p.z, this.head(o, q[2], q[3])); ch.y = o.base + FLOOR; ch.h0 = ch.h;
      ch.state = 'browse'; ch.timer = rand(18, 70); ch.shop = o; ch.out = true;
      if (G.peds.add(ch)) S.staff.push(ch);
    }
  }
  head(o, dx, dy) { return atan2(o.ax * dx + o.nx * dy, o.az * dx + o.nz * dy); }
  leave(S) {
    const G = this.G;
    for (const ch of S.staff) {
      if (ch.kind === 'clerk') { G.people.release(ch); const i = G.chars.indexOf(ch); if (i >= 0) G.chars.splice(i, 1); }
      else if (ch.state === 'browse' || roomOf(ch.x, ch.z) === S.shop) G.peds.remove(ch);
    }
    S.staff = [];
  }
  // 里面还有警察、还有事没完：房间先别关
  busy(S) { return this.G.chars.some(c => c.kind === 'cop' && c.state !== 'seated' && roomOf(c.x, c.z) === S.shop); }

  // 店员每帧（updatePed 里转过来）
  tick(ch, dt) {
    const G = this.G, o = ch.shop, p = G.player, inside = G.rooms.cur === o;
    ch.speed = ch.vx = ch.vz = 0;
    if (ch.fear > 0) { ch.fear -= dt; ch.waveT = 0; ch.state = 'handsup'; }
    else if (ch.waveT > 0) { ch.waveT -= dt; ch.wave += dt; ch.state = 'wave'; }
    else ch.state = 'idle';
    if (!(ch.aimed > 0)) ch.give = Math.max(0, ch.give - dt * 0.5); else ch.aimed -= dt;
    // 有客人就转过来看着他
    let h = ch.h0;
    if (inside) { const dx = p.x - ch.x, dz = p.z - ch.z, a = atan2(dx, dz); if (hypot(dx, dz) < 6 && Math.abs(wrap(a - ch.h0)) < 1.7) h = a; }
    ch.h = dampAngle(ch.h, h, 5, dt);
  }
  // 顾客挑东西：左看看右看看，差不多了就出门
  browse(ch, dt) {
    ch.timer -= dt; ch.speed = 0; ch.vx = ch.vz = 0;
    ch.h = dampAngle(ch.h, ch.h0 + 0.35 * sin(ch.timer * 0.35 + ch.phase), 2, dt);
    if (ch.timer <= 0) { resumeWalk(ch, this.G.W.blocks); }
  }
  update(dt) {
    const G = this.G, o = G.rooms.cur;
    if (o !== this.was) {
      this.was = o;
      const c = o && this.of(o);
      if (c && !(c.fear > 0) && G.state === 'play') { c.waveT = 1.5; c.wave = 0; if (!(o.hiT > G.clock)) { G.hud.sub(hello(o), o.who || '店员'); G.sfx.talk(); } o.hiT = G.clock + 25; }
    }
    // 警铃
    for (let i = this.alarms.length - 1; i >= 0; i--) {
      const a = this.alarms[i], t0 = a.t; a.t += dt;
      const d = Math.sqrt(d2(G.playerPos.x, G.playerPos.z, a.o.x, a.o.z));
      if (Math.floor(t0 * 5) !== Math.floor(a.t * 5) && d < 60 && a.t > 1) G.sfx.tone(Math.floor(a.t * 5) % 2 ? 1180 : 940, 0.17, 0.09 * (1 - d / 62), 'square');
      if (!a.told && a.t > a.wait) { a.told = true; G.crime(a.o.key === 'gunshop' ? 'robgun' : 'robbery'); }
      if (a.t > 22) this.alarms.splice(i, 1);
    }
  }
  // 被枪指着
  threat(ch, dt) {
    const G = this.G, o = ch.shop;
    if (ch.slain || ch.state === 'down') return;
    if (o.who) { if (!(o.hiT > G.clock)) { G.hud.sub(pick(['把枪放下，孩子，这儿不兴这个。', '我见过的枪比你见过的酒瓶还多。']), o.who); G.sfx.talk(); } o.hiT = G.clock + 6; return; }
    if (!(ch.fear > 0)) {
      G.hud.sub(pick(o.robT > G.clock ? EMPTY : SCARED), '店员'); G.sfx.talk();
      for (const c of G.peds.peds) if (c.shop === o && c.state === 'browse') { c.state = 'flee'; c.timer = rand(7, 11); c.fx = G.player.x; c.fz = G.player.z; }
    }
    ch.fear = 5; ch.aimed = 0.4;
    if (o.robT > G.clock) return;
    ch.give += dt;
    if (ch.give < 2.4) return;
    ch.give = 0; o.robT = G.clock + 900;
    const [a, b] = TILL[o.key] || TILL.store, n = Math.round(rand(a, b) / 5) * 5, [x, z] = toWorld(o, o.serve[0], o.serve[1]);
    for (const k of [0.5, 0.3, 0.2]) G.arms.drop('cash', x, o.base + FLOOR + 0.05, z, { n: Math.max(5, Math.round(n * k)) });
    G.hud.sub(pick(GIVE), '店员'); G.sfx.cash();
    this.alarms.push({ o, t: 0, wait: o.key === 'gunshop' ? 1.5 : 6 });
    G.achieve('robber');
  }
  // 附近开枪、有人倒下：店员吓得举着手不敢动
  panic(x, z, R) { const D = this.G.dealer; for (const S of D ? [...this.G.rooms.slots, D.slot] : this.G.rooms.slots) for (const c of S.staff) { if (d2(c.x, c.z, x, z) > R * R) continue; if (c.kind === 'clerk') { if (!c.slain && !o_(c)) c.fear = Math.max(c.fear, 7); } else if (c.state === 'browse') { c.state = 'walk'; flee(c, x, z, rand(7, 12)); } } }
  hurt(ch) { ch.fear = 14; }
  killed(ch) { ch.shop.deadT = this.G.clock + 420; }
}
