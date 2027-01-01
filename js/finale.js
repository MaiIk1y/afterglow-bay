// 主线第十二章「退潮」：傍晚上「夜潮号」，一层层打到顶层；潮爷坐快艇往外海跑，你追上去；最后是海里那条大家伙收的场。
import { clamp, dist } from './util.js';
import { CAST, tideLook } from './people/looks.js';
import { Act, Plate, Float, near, GOLD, RED } from './act.js';
import { fromBoat, toBoat } from './deck.js';
import { waterAt } from './sea.js';
import { YACHT } from './papers.js';
const { sin, cos, atan2, min, max, PI, hypot } = Math;

const HY = atan2(YACHT.x + 81, YACHT.z - 868);      // 大船的船尾正对着渔码头
const ME = { x: -59.4, z: 877.4 };                  // 大家在码头上说话时你站的地方
const CAR = { x: -55.6, z: 884.6, h: -2.35 };        // 那辆 GT 拖回来以后停在哪
const SUN = [-0.987, 0.16], ALONG = [0.16, 0.987];  // 傍晚太阳的方向；和它垂直、朝南的方向
const BLACK = 0x08080a, HOLD = 18.1;                // 这一章一直停在傍晚六点多
// 船上的人：第几组（a 主甲板，b 二层和船头，c 顶层）、船上的坐标、哪层甲板、朝哪、用什么枪、多少血、走到哪儿再走回来
const CREW = [
  ['a', -2.8, -17.3, 3, PI, 'pistol', 75], ['a', 3.1, -12.4, 3, PI, 'smg', 75], ['a', 4.0, 3.5, 3, PI, 'pistol', 75, [4.0, -8.5]], ['a', -4.0, 7.5, 3, PI, 'pistol', 75, [-4.0, -8.5]],
  ['b', 2.7, -15.9, 5.9, PI, 'smg', 80], ['b', 3.2, -10.6, 5.9, PI, 'shotgun', 85], ['b', -1.6, 21.5, 4.62, PI, 'revolver', 80],
  ['c', 2.5, -11.4, 8.6, PI, 'smg', 90], ['c', -2.6, -3.0, 8.6, PI, 'pistol', 90],
];
const RUN = [[-745, 575], [-865, 735], [-765, 850], [-905, 895], [-990, 745], [-895, 605], [-1005, 520], [-1070, 690]];      // 潮爷逃跑的路线：绕着弯往外海去
const ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;

export class Ch12 extends Act {
  constructor(M, S) {
    super(M, S); const G = this.G, from = this.from; this.quiet = true; this.wet = 0; this.away = 0; this.q0 = { x: 0, z: 0 }; this.bar = G.save.prop.biz.includes('bar'); G.weather.force('clear'); G.weather.left = 900;
    if (from) { this.talk([['老张', from === 'chase' ? '他还没跑远。上船，接着追！' : '潮水还在退，来得及。再来一次！']], () => this.fade(() => { G.time = HOLD; this.gift({ armor: 100, med: 2 }); if (from === 'chase') this.pursuit(); else this.sea(from === 'deck'); }), '老张在说话'); return; }
    this.fade(() => {
      G.time = HOLD; this.gather(); this.ship(); this.shoot(this.faces(this.who, t => [-51.5, 2.3, 872.6 + t * 0.35, -64, 1.5, 877.8, 48], { hold: 3.4 }));
      this.talk([
        ['老张', '六点退潮。水一退，他那条大船就挪不动窝，要跑只能坐快艇。'],
        ['阿梅', '账本我抄了三份。明天的头版，给他留着呢。'],
        ['小雷', '定位器一动没动。那辆车还在他船头上晒太阳。'],
        ['老K', '甲板有三层，人不少。一层一层来，别急。'],
        ['莺姐', '这把「浪涌」你带上。'],
        ['你', '……也是你前夫留下的？'],
        ['莺姐', '烟花铺嘛，什么都有。'],
        ['海伯', '早去早回。面给你留着。'],
      ], () => { this.cut(); this.gift({ gun: 'shotgun', n: 36, armor: 100, med: 2 }); this.mark('sea'); this.stage = 1; this.text = '上船：栈桥边上的「黑旗 36」'; }, '');
    });
  }

  // ---------- 摆人、摆船 ----------
  gather() {
    const G = this.G, put = (look, x, z) => { const h = atan2(ME.x - x, ME.z - z), c = this.person(look, x, z, h); c.still = true; return c; };
    if (G.playerCar) G.pc.exit(true); G.pc.spawn(ME.x, ME.z, -PI / 2); G.player.h = -PI / 2;
    this.who = { 老张: this.S.zhang, 海伯: put(CAST.haibo, -63.5, 878.4), 阿梅: put(CAST.mei, -62.2, 881.2), 小雷: put(CAST.lei, -60.6, 882.6), 老K: put(CAST.heist, -62.8, 873.9), 莺姐: put(CAST.ying, -61.4, 872.0), 你: G.player };
  }
  // 「夜潮号」：船名、船头上那辆车、三层甲板的人、顶层的潮爷。men 为 false 就只放船
  ship(men = true) {
    const G = this.G; if (this.y) return; for (const q of G.fleet.list.slice()) if (q.temp && q.kind !== 'mission' && q !== G.playerCar && near(q, YACHT, 120)) G.fleet.remove(q);      // 上次没打完留下的
    const y = (this.y = this.boat('superyacht', YACHT.x, YACHT.z, HY, { paint: 1 })); y.locked = true; y.cn = YACHT.cn; this.props.push(new Plate(G, y, YACHT.cn));
    const c = (this.gt = this.car('liuxing', BLACK, y.x, y.z, HY)); c.show = c.sleep = true; if (!men) return;
    for (const [k, x, z, d, h, gun, hp, w] of CREW) {
      const a = fromBoat(y, x, z, { x: 0, z: 0 }), b = w && fromBoat(y, w[0], w[1], { x: 0, z: 0 }), m = G.gang.add(x, z, h, { boat: y, y: y.y + d + 0.1, ly: d + 0.08, gun, hp, view: 24, look: tideLook(), leash: 13, idle: k !== 'a', post: [a.x, a.z], walk: b ? [b.x, b.z] : null });
      if (m) m.grp = k;
    }
    const q = fromBoat(y, 0.3, 1.0, { x: 0, z: 0 }), m = (this.chao = this.person(CAST.chao, q.x, q.z, HY + PI, y.y + 8.7)); m.still = true; m.at = [0.3, 1.0, 8.6, PI];
  }
  men(k) { return this.G.gang.alive.filter(c => c.grp === k); }
  wake(k) { const p = this.G.playerPos; for (const c of this.men(k)) if (c.gm.mode === 'wait') this.G.gang.rouse(p.x, p.z, 1, c); }
  // 大船停着不动；船头的车、顶层的人跟着船晃
  moor() {
    const y = this.y, q = this.q0; if (!y) return; y.x = YACHT.x; y.z = YACHT.z; y.h = HY; y.vx = y.vz = y.av = 0; y.hp = y.t.hp;
    const L = (o, x, z, d) => { fromBoat(y, x, z, q); o.x = q.x; o.z = q.z; o.y = y.y + d - z * sin(y.pitch || 0) + x * sin(y.roll || 0); };
    if (this.gt && this.gt.active && this.stage < 8) { L(this.gt, 0.7, 18.4, 4.8); this.gt.h = y.h; this.gt.sync(); }
    const m = this.chao; if (m && m.at) { L(m, m.at[0], m.at[1], m.at[2]); m.h = y.h + m.at[3]; m.vx = m.vz = 0; m.speed = 0; m.grounded = true; }
  }
  // 从海上开始：离大船一段路；deck 为 true 就直接站在船尾上
  sea(deck) {
    const G = this.G, y0 = 180; this.ship(); this.stage = 2; const x = YACHT.x - sin(HY) * y0, z = YACHT.z - cos(HY) * y0, b = (this.b = this.boat('console', x, z, HY, { paint: 0 })); if (G.playerCar) G.pc.exit(true);
    if (deck) { const q = fromBoat(this.y, 7.5, -27, { x: 0, z: 0 }); b.x = q.x; b.z = q.z; this.board(); } else { G.pc.spawn(x, z, HY); G.pc.enterCar(b); G.cam.yaw = HY; G.cam.blend = 1; G.cam.vk = 0; b.vx = sin(HY) * 9; b.vz = cos(HY) * 9; this.text = '开船去「夜潮号」'; }
  }
  board() {
    const G = this.G, y = this.y, p = G.player; if (G.playerCar) { this.b = G.playerCar; G.pc.exit(true); } const q = fromBoat(y, 0.2, -22.6, { x: 0, z: 0 });
    G.pc.spawn(q.x, q.z, HY); p.y = y.y + 0.8; p.swim = false; p.vx = p.vz = p.vy = 0; p.grounded = true; Object.assign(G.pc, { on: y, bx: 0.2, bz: -22.6, bh: y.h }); G.cam.yaw = HY; G.cam.pitch = 0.12; this.stage = 3; this.mark('deck'); this.text = '上到顶层，找到潮爷'; G.sfx.step();
    if (!this.told) { this.told = 1; G.hud.toast('顶层在最上面：沿着楼梯一层一层上', 'warn'); }
  }

  targets() {
    const s = this.stage, y = this.y, G = this.G;
    if (s === 1) return [{ x: this.b.x, z: this.b.z, y: -1, r: 3, color: GOLD, label: '黑旗 36' }];
    if (s === 2) { const q = fromBoat(y, 0, -26.5, { x: 0, z: 0 }); const c = near(G.playerPos, q, 170); return [{ x: q.x, z: q.z, y: c ? y.y + 0.8 : -1, r: c ? 2.6 : 5, low: c ? 2.2 : 0, color: GOLD, label: '夜潮号' }]; }
    if (s === 3) { const [x, z, d, label] = this.way(), q = fromBoat(y, x, z, { x: 0, z: 0 }); return [{ x: q.x, z: q.z, y: y.y + d + 0.05, r: 0.7, low: 0.5, color: GOLD, label }, ...this.foes()]; }
    if (s === 5 || s === 6) return [{ x: this.q.x, z: this.q.z, y: -1.2, r: 3.4, color: RED, label: '潮爷' }];
    return [];
  }
  // 往上走的路：按你现在站在第几层，指下一段楼梯
  way() {
    const y = this.y, p = this.G.playerPos, h = p.y - y.y; if (this.G.player.swim || h < -0.4) return [0, -24, 0.73, '船尾'];
    if (h < 2.4) return [3.5, -19, 3, '上主甲板']; if (h < 5.2) return [-3.5, -15.3, 3, '上二层']; if (h < 8) return [-2.65, -13.3, 5.9, '上顶层']; return [this.chao.at[0], this.chao.at[1], 8.6, '潮爷'];
  }

  step(dt) {
    const G = this.G, s = this.stage, p = G.playerPos, y = this.y; if (s < 8 && y && (G.time > HOLD + 0.12 || G.time < HOLD - 0.5)) G.time = HOLD; G.shark.scare = Math.max(G.shark.scare, 3); this.moor();
    const boat = G.playerCar && G.playerCar.isBoat ? G.playerCar : null;
    if (s === 1) {
      if (!this.b) this.b = this.skiff(); if (boat) { this.b = boat; this.stage = 2; this.text = '开船去「夜潮号」'; return; } if (this.b.dead || this.b.gone) return this.M.fail('船没了');
    } else if (s === 2) {
      if (G.pc.on === y) { this.board(); return; }
      const q = fromBoat(y, 0, -25.5, { x: 0, z: 0 }), d = dist(p.x, p.z, q.x, q.z), far = dist(p.x, p.z, y.x, y.z);
      if (far < 410 && !this.saw) { this.saw = 1; this.phone('老K', ['看见了吧？那就是「夜潮号」。', '从船尾上，那儿有楼梯。']); }
      if ((boat || G.player.swim) && d < 13 && !(boat && boat.speed > 9) && !G.hud.talking) { G.prompt = `${G.touchHint('E')}跳上「夜潮号」`; G.claimed = true; if (G.inp.action) { this.board(); return; } }
      if (!boat && G.player.swim) { if ((this.wet += dt) > (far < 170 ? 90 : 25)) return this.M.fail('没有船，过不去了'); } else this.wet = 0;
    } else if (s === 3) this.fight(dt);
    else if (s === 5) this.chase(dt);
    else if (s === 6) { const q = this.q, d = dist(p.x, p.z, q.x, q.z); q.ctl.thr = 0; this.keep(q); if (Math.random() < dt * 14) G.fx.fire(q.x - sin(q.h) * 4.5, q.y + 0.9, q.z - cos(q.h) * 4.5); if (d < 32 || ((this.away += dt) > 22 && d < 160)) this.last(); }
    if (this.reel) this.reel(dt);
  }

  // ---------- 一层一层往上打 ----------
  fight(dt) {
    const G = this.G, y = this.y, p = G.playerPos, h = p.y - y.y, a = this.men('a').length, b = this.men('b').length, c = this.men('c').length, q = fromBoat(y, 0, -25.5, { x: 0, z: 0 });
    if ((G.player.swim || (G.playerCar && G.playerCar.isBoat)) && dist(p.x, p.z, q.x, q.z) < 13) { G.prompt = `${G.touchHint('E')}跳上「夜潮号」`; G.claimed = true; if (G.inp.action) this.board(); return; }
    if (dist(p.x, p.z, y.x, y.z) > 90) { this.text = '回到「夜潮号」'; if ((this.away += dt) > 45) return this.M.fail('潮爷坐快艇跑了'); return; } this.away = 0; this.text = '上到顶层，找到潮爷';
    if (G.gang.hot && !this.s1) { this.s1 = 1; G.hud.sub('有人上船！把他扔下去喂鱼！', '潮爷'); }
    if ((a <= 1 || h > 4.4) && !this.s2) { this.s2 = 1; this.wake('b'); this.later(1.2, () => { if (this.stage === 3) G.hud.sub('一群废物！楼上的，都给我下去！', '潮爷'); }); }
    if (((b <= 1 && h > 5) || h > 7.2) && this.s2 && !this.s3) { this.s3 = 1; this.wake('c'); }
    const m = toBoat(y, p.x, p.z); if (h > 8 && !c && hypot(m.x - 0.3, m.z - 1) < 9.5 && G.player.state === 'player') this.top();
  }
  // ---------- 顶层：总算见到潮爷 ----------
  top() {
    const G = this.G, y = this.y, P = G.player, m = this.chao, put = () => { const q = fromBoat(y, -1.5, -2.6, { x: 0, z: 0 }); P.x = q.x; P.z = q.z; P.y = y.y + 8.62; P.vx = P.vz = 0; P.h = atan2(m.x - P.x, m.z - P.z); }; this.stage = 4; this.text = ''; G.gang.clear(); put(); m.at[3] = atan2(-1.8, -3.6);
    const at = (x, z, d) => { const q = fromBoat(y, x, z, { x: 0, z: 0 }); return [q.x, y.y + d, q.z]; };
    this.shoot(t => { put(); const me = G.hud.line && G.hud.line[0] === '你'; return me ? [...at(0.9, 0.6, 10.35), ...at(-1.5, -2.6, 10.05), 38] : t < 2.8 ? [...at(-0.3, -7.6 + t * 0.12, 10.8), ...at(-0.4, 1.0, 9.75), 42] : [...at(-1.5, -1.5, 10.25), ...at(0.3, 1.0, 10.08), 34]; });
    this.talk([
      ['潮爷', '大飞说，你就是个跑腿的。'],
      ['你', '巧了，莺姐说他也是。'],
      ['潮爷', '年轻人，岸上的事归他们管。海上的事，三十年来，归我管。'],
      ['你', '账本、公章、海图，都在阿梅桌上。明天的事，归她管。'],
      ['潮爷', '……船不要了，账也不要了。人还在，潮水早晚会涨回来。'],
      ['潮爷', '再见，年轻人。'],
    ], () => this.fade(() => this.escape()), '');
  }
  // 他从船头下去，快艇冲出去
  escape() {
    const G = this.G, y = this.y, q = this.launch(), P = G.player; this.chao.at = null; this.chao.visible = false; this.chao.x = 0; this.chao.z = 0;
    const e = fromBoat(y, -3.1, 2.0, { x: 0, z: 0 }), r = fromBoat(y, -2.4, 0.4, { x: 0, z: 0 }); P.x = r.x; P.z = r.z; P.y = y.y + 8.62;
    this.cut(); this.shoot(t => [mix(e.x, r.x, 0.2) - sin(HY) * 2.6, y.y + 11.1, mix(e.z, r.z, 0.2) - cos(HY) * 2.6, q.x, 1.2, q.z, 46 - t * 2.4]); this.reel = dt => { P.vx = P.vz = 0; P.h = atan2(q.x - P.x, q.z - P.z); this.sail(q, dt, RUN[0][0], RUN[0][1], 25); };
    this.later(0.9, () => G.hud.sub('他从船头下去了！别让他跑了！', '老张（电话）')); this.later(3.6, () => this.fade(() => { this.cut(); this.reel = null; this.pursuit(); }));
  }
  launch() {
    const G = this.G, s = fromBoat(this.y, -10, 24, { x: 0, z: 0 }), h = atan2(RUN[0][0] - s.x, RUN[0][1] - s.z), q = (this.q = this.boat('gofast', s.x, s.z, h, { paint: 1 })); q.vx = sin(h) * 9; q.vz = cos(h) * 9; q.takeMul = 0.42; this.pilot(q, CAST.chao).safe = true; this.leg = 0; return q;
  }
  // ---------- 追快艇 ----------
  pursuit() {
    const G = this.G; this.mark('chase'); this.ship(false); if (!this.q) this.launch(); const q = this.q, y = this.y; this.stage = 5; this.away = 0; G.gang.clear(); if (this.chao) this.chao.visible = false;
    G.gang.add(0, -2.6, PI, { gun: 'smg', boat: q, fixed: true, view: 90, look: tideLook(), hp: 130 }); G.gang.rouse();
    this.gift({ gun: 'smg', n: G.arms.has('smg') ? 60 : 120 }); let b = this.b; if (!b || b.dead || b.gone || b.sunk || b.t.len > 13) b = this.b = this.boat('console', y.x, y.z, HY, { paint: 0 }); if (G.playerCar) G.pc.exit(true);
    // 你从大船旁边起步，他在前面七十来米
    const o = fromBoat(y, -15, 12, { x: 0, z: 0 }), h = atan2(RUN[0][0] - o.x, RUN[0][1] - o.z), s = sin(h), c = cos(h), put = (k, d, v) => { Object.assign(k, { x: o.x + s * d, z: o.z + c * d, h, av: 0, vx: s * v, vz: c * v }); k.wake(); k.sync(); };
    put(q, 74, 23); put(b, 0, 18); b.hp = max(b.hp, b.t.hp * 0.8); this.leg = 0;
    G.pc.spawn(b.x, b.z, h); G.pc.enterCar(b); G.cam.yaw = h; G.cam.pitch = 0.2; G.cam.blend = 1; G.cam.vk = 0; this.text = '追上潮爷'; this.later(3.4, () => { if (this.stage === 5) G.hud.toast('开着船也能开枪：按住右键或者按 V 瞄准，左键开火'); });
  }
  keep(q) { q.hp = max(q.hp, q.t.hp * 0.22); q.dead = false; q.fire = 0; }
  chase(dt) {
    const G = this.G, q = this.q, p = G.playerPos, d = dist(p.x, p.z, q.x, q.z), k = clamp((q.hp / q.t.hp - 0.3) / 0.7, 0, 1); this.keep(q);
    const [x, z] = RUN[min(this.leg, RUN.length - 1)]; this.sail(q, dt, x, z, clamp(26.4 - (d - 50) * 0.085, 13, 30)); if (near(q, { x, z }, 30)) this.leg++;
    this.text = `别让潮爷跑了　他的船 ${Math.round(k * 100)}%`;
    if (k <= 0 || this.leg >= RUN.length) { this.stage = 6; this.away = 0; this.text = '他的船熄火了，靠过去'; for (const c of G.gang.list) if (c.gm) c.gm.mode = 'wait'; G.hud.sub(k <= 0 ? '怎么没动力了？！' : '油表……谁没给我加油？！', '潮爷'); return; }
    if (!(G.playerCar && G.playerCar.isBoat)) { if ((this.wet += dt) > 14) return this.M.fail('潮爷跑了'); } else this.wet = 0;
    if (d > 330 && this.tm > 1) { this.text = '快跟丢了，加速！'; if ((this.away += dt) > 9) this.M.fail('潮爷跑了'); } else this.away = 0;
  }

  // ---------- 结局 ----------
  last() { this.stage = 7; this.text = ''; this.fade(() => this.stop_()); }
  stop_() {
    const G = this.G, q = this.q, [ux, uz] = SUN, [vx, vz] = ALONG, h = atan2(vx, vz), B = (this.B = { x: clamp(q.x, -1080, -640), z: q.z }), w = waterAt(B.x, B.z); G.gang.clear(); if (q.driver) { G.peds.remove(q.driver); q.driver = null; } q.ai = null;
    const hold = (b, x, z) => { b.x = x; b.z = z; b.h = h; b.vx = b.vz = b.av = 0; b.ctl.thr = 0; b.ctl.steer = 0; }, my = G.playerCar && G.playerCar.isBoat ? G.playerCar : null, M = { x: B.x - ux * 13.5, z: B.z - uz * 13.5 }, m = this.chao || (this.chao = this.person(CAST.chao, B.x, B.z, 0)), P = G.player; m.visible = true; m.still = true; m.at = null;
    this.reel = () => {
      if (!this.hit) hold(q, B.x, B.z); if (my) hold(my, M.x, M.z); if (!this.hit) { const s = fromBoat(q, 0.1, -2.7, { x: 0, z: 0 }); m.x = s.x; m.z = s.z; m.y = q.y + 0.62; m.h = this.look ?? atan2(-ux, -uz); m.vx = m.vz = m.speed = 0; m.grounded = true; m.swim = false; }
    }; this.reel(0);
    const A = (f, r, y) => [m.x + ux * f + vx * r, y, m.z + uz * f + vz * r], hy = () => m.y + 1.5;
    this.shoot(this.faces({}, t => { const me = G.hud.line && G.hud.line[0] === '你'; return me ? [M.x + ux * 4.4 + vx * 3.4, 1.5, M.z + uz * 4.4 + vz * 3.4, P.x, P.y + 1.62, P.z, 25] : t < 2.6 ? [M.x - ux * 5 - vx * 7, 2.6, M.z - uz * 5 - vz * 7, B.x, 0.8, B.z, 44] : [...A(-2.5, -1.3, hy() + 0.12), m.x, hy() - 0.02, m.z, 36]; }));
    this.talk([
      ['潮爷', '……开个价吧。你要多少？'],
      ['你', '旧港的铺子，一家都不搬。'],
      ['潮爷', '行，不搬！我走，走得远远的！这总行了吧？！'],
      ['你', '潮爷。'],
      ['潮爷', '又怎么了？！'],
      ['你', '……你回头看一眼。'],
    ], () => this.fin(), '');
  }
  // 背鳍顺着落日的光过来
  fin() {
    const G = this.G, B = this.B, m = this.chao, [ux, uz] = SUN, [vx, vz] = ALONG, S = G.shark; this.look = atan2(ux, uz); let r = 68, e0 = 6;
    S.play((dt, s) => { r -= dt * 14.5; const w = waterAt(s.x, s.z), k = ease((r - 13) / 9), e = -3.6 + 9.5 * clamp(r / 68, 0, 1) * cos(s.t * 1.75), ve = dt ? clamp((e - e0) / dt, -14, 14) : 0; e0 = e; s.v = 9; s.h = atan2(vx * ve - ux * 14.5, vz * ve - uz * 14.5); s.x = B.x + ux * r + vx * e; s.z = B.z + uz * r + vz * e; s.y = w - s.k * mix(2.6, 0.57, k); s.pitch = mix(0.3, 0, k); s.jaw = 0; s.bank = 0; if (k > 0.1 && Math.random() < dt * 26) G.wake.emit(s.x, s.z, 0.6, 2.6, 2.4, 0.6); if ((s.beat -= dt) < 0) { s.beat = 0.55; G.sfx.tone(54, 0.18, 0.4, 'sine', 0, 0.7); G.sfx.tone(48, 0.2, 0.32, 'sine', 0.16, 0.7); } }, 3);
    this.film.t = 0; this.film.fn = t => [m.x - ux * 2.5 - vx * 1.05, m.y + 2.05, m.z - uz * 2.5 - vz * 1.05, B.x + ux * 40 - vx * 2.2, 0.5, B.z + uz * 40 - vz * 2.2, 38 - t * 2.2];
    this.later(3.7, () => this.strike());
  }
  // 从船底冲上来
  strike() {
    const G = this.G, B = this.B, q = this.q, m = this.chao, [ux, uz] = SUN, [vx, vz] = ALONG, h = atan2(vx, vz), w = waterAt(B.x, B.z), S = G.shark, f = 2.14, X0 = m.x, Z0 = m.z, y0 = q.y; let T = 0, n = 0; const wet = (x, z, k) => G.onSplash(x, w, z, k);
    S.play((dt, s) => {
      T += dt * (T > 0.95 && T < 1.75 ? 0.5 : 0.86); const a = T - 0.7, k = s.k, up = 1 - (1 - clamp(a / 0.62, 0, 1)) ** 3, over = ease((a - 0.75) / 1.25), fall = clamp((a - 1.0) / 1.5, 0, 1); s.v = 12; s.h = h; s.bank = 0.12 * sin(T * 9) * (1 - over);
      s.pitch = mix(-1.36, 0.95, over); s.y = a < 0 ? w - k * 5.2 + a * 1.5 : w + mix(-k * 4.4, k * 0.55, up) - fall * fall * k * 4.6; const g = max(0, a - 0.55) * 3.4; s.x = X0 - vx * f * k * cos(1.36) + vx * g; s.z = Z0 - vz * f * k * cos(1.36) + vz * g; s.jaw = a < 0.1 ? 1 : 0.3 + 0.08 * sin(T * 22);
      if (a > 0.08 && !this.hit) { this.hit = true; G.shake = 1.8; G.sfx.splash(2.2); G.sfx.tone(46, 0.7, 0.7, 'sine', 0, 0.5); }
      if (a > 0.04 && a < 0.7 && (n += dt) > 0.05) { n = 0; const r = Math.random() * 7, t = Math.random() * 6; wet(X0 + sin(r) * 2.4, Z0 + cos(r) * 2.4, 1.6 + t * 0.25); } if (a > 1.55 && a < 2.5 && (n += dt) > 0.07) { n = 0; wet(s.x + vx * 5 + (Math.random() - 0.5) * 5, s.z + vz * 5 + (Math.random() - 0.5) * 5, 2.6); if (!this.back) { this.back = 1; G.sfx.splash(2.4); G.shake = 1.2; } }
      // 叼着人
      if (this.hit) { const c = cos(s.pitch), z = sin(s.pitch), y = s.y - z * f * k; m.h = h; m.fall = s.pitch + PI / 2; m.stiff = true; m.state = 'handsup'; m.x = s.x + vx * f * k * c; m.z = s.z + vz * f * k * c; m.y = a < 0.5 ? max(y, y0 + 0.62) : y; m.vx = m.vz = m.vy = 0; if (a > 1.2 && m.y < w - 2) m.visible = false; }
      // 快艇被顶翻，慢慢沉下去
      if (this.hit) { const b = max(0, a - 0.08), r = ease(b / 1.5); q.x = B.x + ux * 3.4 * r - vx * 2.2 * r; q.z = B.z + uz * 3.4 * r - vz * 2.2 * r; q.y = y0 + 2.7 * sin(clamp(b / 1.25, 0, 1) * PI) - max(0, b - 1.2) * 0.8; q.roll = 2.55 * r; q.pitch = -0.35 * sin(clamp(b / 1.4, 0, 1) * PI); q.vx = q.vz = q.av = 0; q.sync(); }
    }, 3);
    this.film.t = 0; this.film.fn = t => { const a = T - 0.7; return [X0 - ux * 18.5 - vx * 8, 1.7 + t * 0.2, Z0 - uz * 18.5 - vz * 8, X0 + vx * (0.6 + T * 0.7), mix(1.2, 4.3, ease(a / 0.45)) - ease((a - 1.15) / 1.1) * 3.1, Z0 + vz * (0.6 + T * 0.7), 44]; };
    this.later(5.1, () => this.calm(X0, Z0));
  }
  calm(x, z) {
    const G = this.G, [ux, uz] = SUN, [vx, vz] = ALONG; G.shark.reset(); this.chao.visible = false; this.sunk = 1; this.q.keep = false; G.fleet.remove(this.q); this.props.push(new Float(this, x + ux * 2, z + uz * 2));
    this.film.t = 0; this.film.fn = t => [x - ux * (11 + t * 0.8), 1.4 + t * 0.55, z - uz * (11 + t * 0.8) - 2, x + ux * 40, 2.2 + t * 0.35, z + uz * 40, 42];
    this.later(1.3, () => G.hud.sub('涨潮进货，退潮走人。', '你')); this.later(5.4, () => this.fade(() => this.home()));
  }
  // 回到码头：大家都在，车也在
  home() {
    const G = this.G; this.cut(); this.reel = null; this.stage = 8; G.time = 18.62; if (G.playerCar) G.pc.exit(true); for (const c of this.folk.slice()) if (c !== this.chao) { G.peds.remove(c); this.folk.splice(this.folk.indexOf(c), 1); } this.gather();
    const c = this.gt; if (c && c.active) { c.reset(CAR.x, CAR.z, CAR.h, 0); c.show = c.sleep = true; c.y = 0; c.sync(); }
    const f = this.faces(this.who, t => [-51.2 + t * 0.12, 2.0, 872.4 + t * 0.4, -62.4, 1.35, 879, 50], { hold: 3.4 }); let t0 = 0;
    this.shoot(t => { const l = G.hud.line; if (!l || !l[1].includes('GT')) { t0 = t; return f(t); } const k = (t - t0) * 0.16, s = sin(CAR.h), q = cos(CAR.h); return [CAR.x - s * 5.2 + q * (2.9 - k), 1.3, CAR.z - q * 5.2 - s * (2.9 - k), CAR.x + s * 1.2, 0.72, CAR.z + q * 1.2, 40]; });      // 说到车就拍车
    this.talk([
      ['老张', '潮水退干净了。海上清静了。'],
      ['阿梅', '头版排好了：「夜潮号人去船空，旧港保住了」。至于潮爷，我写的是「下落不明」。'],
      ['你', '……下落倒是挺明的。'],
      ['小雷', '船头那辆 GT，我找拖船给你拖回来了。一道没刮，比你开的时候强。'],
      ['小雷', '不用还了。车主嘛……估计不会来要了。'],
      ...(this.bar ? [['莺姐', '酒馆如今是你的了，这笔酒钱你收着。我站了二十年柜台，想出海看看。']] : [['莺姐', '酒馆归你了。我站了二十年柜台，想出海看看。']]),
      ['你', '出海？干什么去？'],
      ['莺姐', '开烟花铺。'],
      ['海伯', '别聊了，面要坨了。走，吃面去。'],
    ], () => this.fade(() => this.prize()), '');
  }
  prize() {
    const G = this.G, B = G.save.prop.biz, c = this.gt, a = atan2(CAR.x - ME.x, CAR.z - ME.z); G.pc.spawn(ME.x, ME.z, a); G.cam.yaw = a - 0.2; G.cam.pitch = 0.16; if (c) { const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1); G.removeCar(c); this.gt = null; }
    G.garage.put({ type: 'liuxing', paint: BLACK, hp: 110 }, CAR); if (!B.includes('bar')) { B.push('bar'); G.achieve('boss'); } this.won = 1;
    this.M.win(this.bar ? 50000 : 30000, '旧港保住了'); G.hud.toast(this.bar ? '流星 GT 是你的了' : '流星 GT 和夜莺酒馆，都是你的了', 'ach');
  }
  end() { const G = this.G; this.reel = null; if (this.y) this.y.locked = false; if (G.shark.st === 'film') G.shark.reset(); G.shark.scare = 8; if (this.gt) { const i = this.cars.indexOf(this.gt); if (i >= 0) this.cars.splice(i, 1); if (this.gt.active) G.removeCar(this.gt); } }
}
