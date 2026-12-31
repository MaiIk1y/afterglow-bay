// 主线第二幕（第七到十二章）：大飞进去了，他背后的走私老板潮爷找上门来。
// 莺姐的酒馆、七号仓、海上捞货、海景别墅、名车馆、外海的大游艇——把枪、船、房子、车馆都用进故事里。
import { rand, clamp, d2, dist } from './util.js';
import { CAST, tideLook } from './people/looks.js';
import { Act, Pile, Float, near, GOLD, RED } from './act.js';
import { toWorld } from './indoor.js';
import { curbSpot } from './homesite.js';
import { NET } from './roads.js';
import { DOCK_POS } from './missions.js';
import { waterAt } from './sea.js';
const { sin, cos, atan2, hypot, abs, min, max, PI } = Math;

// ---------- 第七章 · 夜莺酒馆：潮爷是谁；门口来了一车人 ----------
class Ch7 extends Act {
  constructor(M, S) {
    super(M, S);
    this.o = S.bar; this.quiet = true;
    this.talk(this.again ? [
      ['海伯', '人没事就好。莺姐还在酒馆等你，这回当心点。'],
    ] : [
      ['海伯', '昨天夜里，有人朝我的卷帘门开了三枪。'],
      ['你', '大飞不是还在里头蹲着吗？'],
      ['海伯', '不是他的人。门缝里塞了张纸条：「七天之内搬走」，落款就一个字——「潮」。'],
      ['海伯', '码头上的事，莺姐最清楚。她的夜莺酒馆就在前面街口，你去问问她。'],
    ], () => { this.stage = 1; this.text = '去街口的夜莺酒馆，跟莺姐聊聊'; });
  }
  targets() {
    const s = this.stage;
    if (s === 1 || s === 6) return [this.S.counter('莺姐')];
    if (s === 3) return this.foes();
    if (s === 4 && this.van) return [{ x: this.van.x, z: this.van.z, r: 2.6, color: GOLD, label: '黑车' }];
    return [];
  }
  step(dt) {
    const G = this.G, o = this.o;
    if (this.stage === 1) { if (this.ask(this.S.counter(), 1.9, '跟莺姐说话')) this.meet(); }
    else if (this.stage === 3) {
      const n = G.gang.alive.length, inside = G.rooms.cur === o; this.text = `打退门口的人 · 还剩 ${n} 个`; this.wt += dt;
      if (!this.go && (!inside || this.wt > 14)) { this.go = true; for (const c of G.gang.list) if (c.gm.mode === 'wait') c.gm.mode = 'guard'; G.gang.rouse(); }
      if (!n) { this.stage = 4; this.text = '搜一搜他们的车'; this.later(1.2, () => G.hud.toast('枪声停了。看看他们车里有什么')); }
    } else if (this.stage === 4) {
      const v = this.van; if (!v || v.dead || !v.active) { this.found(); return; }
      if (G.playerCar === v || this.ask({ x: v.x, z: v.z }, 3.4, '搜车')) this.found();
    } else if (this.stage === 6) { if (this.ask(this.S.counter(), 1.9, '跟莺姐说话')) this.close(); }
  }
  // 吧台边：莺姐讲潮爷的来历，说到一半外面来了一车人
  meet() {
    const G = this.G; this.stage = 2;
    this.talk(this.again ? [
      ['莺姐', '又是你。坐，长话短说——'],
    ] : [
      ['莺姐', '海伯让你来的？坐。喝点什么？'],
      ['你', '先不喝。他门上那张纸条，落款一个「潮」字。'],
      ['莺姐', '……小点声。那是潮爷。海湾里的私货，十船有九船是他的。'],
      ['莺姐', '涨潮进货，退潮走人，所以都叫他潮爷。大飞？给他跑腿的。'],
      ['莺姐', '度假村也是他的主意。旧港一拆，海边就没人盯着，他的船想几点靠岸就几点靠岸。'],
    ], () => {
      this.arrive();
      const [vx, vz] = [this.van.x, this.van.z], o = this.o, sx = o.nx, sz = o.nz;      // (sx, sz) 往店里
      this.shoot(t => { const k = Math.min(1, t / 5); return [vx + o.ax * (9 - 2.4 * k) - sx * 7.5, 1.55 + 0.25 * k, vz + o.az * (9 - 2.4 * k) - sz * 7.5, vx + sx * 1.5, 1.05, vz + sz * 1.5, 42]; });
      this.talk([
        ['莺姐', '你说话的工夫，门口停了辆黑车。下来四个人，冲你来的。'],
      ], () => {
        this.cut();
        this.talk([
          ['莺姐', '柜台底下有把「海鸥」，我前夫留下的。防弹衣也穿上。'],
          ['莺姐', '受了伤就退回店里喘口气。去吧，别弄脏我的门。'],
        ], () => {
          this.gift({ gun: 'pistol', n: 60, armor: 50 }); this.stage = 3; this.wt = 0; this.go = false;
          this.later(0.6, () => G.hud.toast('按住鼠标右键瞄准，左键开火，R 换弹，Q 换武器'));
          this.later(5, () => { if (this.stage === 3) G.hud.toast('躲到墙或者车后面，几秒没挨枪就会慢慢回血'); });
        });
      });
    }, '莺姐在说话');
  }
  arrive() {
    const G = this.G, o = this.o, dx = o.x - o.nx * 6, dz = o.z - o.nz * 6, c = curbSpot(NET, dx, dz) || { x: dx, z: dz, h: 0 }, tx = sin(c.h), tz = cos(c.h);
    const s = this.free([0, 6.5, -6.5, 12, -12].map(k => ({ x: c.x + tx * k, z: c.z + tz * k, h: c.h })));
    const v = (this.van = this.car('shanmao', 0x0d0e11, s.x, s.z, s.h)), ix = o.nx, iz = o.nz, face = (x, z) => atan2(o.x - x, o.z - z), put = (a, b, gun) => { const x = v.x + tx * a + ix * b, z = v.z + tz * a + iz * b; return G.gang.add(x, z, face(x, z), { gun, idle: true, look: tideLook(), leash: 16 }); };
    put(-1.7, -1.75, 'pistol'); put(1.8, -1.8, 'pistol'); put(3.9, 1.9, 'pistol'); put(-3.6, 1.7, 'bat');
  }
  found() {
    this.stage = 5; this.G.sfx.door();
    this.talk([
      ['你', '副驾上有张装船单：「七号仓，今晚到货，三十箱」。盖的章，也是个「潮」字。'],
    ], () => { this.stage = 6; this.text = '回酒馆，把装船单拿给莺姐看'; }, '你在翻那张单子');
  }
  close() {
    this.stage = 7;
    this.talk([
      ['莺姐', '七号仓……又是七号仓。大飞倒了，仓库换个名字照样用。'],
      ['莺姐', '枪你留着。这城里能管潮爷的人不多，敢管的，今天我见着一个。'],
      ['莺姐', '歇口气。想好了，就来柜台找我。'],
    ], () => this.M.win(1500, '「海鸥」归你了'), '莺姐在说话');
  }
}

// ---------- 第八章 · 七号仓的夜班：摸进去，烧掉三堆货 ----------
class Ch8 extends Act {
  constructor(M, S) {
    super(M, S);
    const G = this.G; this.quiet = true; this.night = G.time > 5 && G.time < 20.5;
    this.talk(this.again ? [
      ['莺姐', '货还在七号仓。东西再给你备一份，这回别硬冲。'],
    ] : [
      ['莺姐', '单子上写的是今晚。船半夜靠岸，三堆货先放在七号仓的院子里，天一亮就散到全城。'],
      ['莺姐', '报警？有人替他压着，来了也是走个过场。货没了，他才会疼。'],
      ['莺姐', '这把「蜂鸟」，还有四颗手雷，也是我前夫留下的。'],
      ['你', '你前夫到底是干什么的？'],
      ['莺姐', '开烟花铺的。'],
    ], () => {
      const ready = () => { this.gift({ gun: 'smg', n: 128, nade: 4, armor: 100 }); this.place(); this.stage = 1; this.text = '去旧港码头的七号仓'; };
      if (this.night) this.fade(() => { G.time = 21.6; }, () => { ready(); G.hud.toast('你在酒馆里等到天黑'); }); else ready();
    }, '莺姐在说话');
  }
  // 院子：三堆货、两辆厢车、七个守卫
  place() {
    const G = this.G, D = DOCK_POS, X = D.x, Z = D.z;
    this.props = [new Pile(this, X - 15, Z - 5), new Pile(this, X + 13, Z - 8, true), new Pile(this, X + 3, Z + 15)];
    this.car('hauler', 0x33424d, X - 3, Z - 6.5, PI / 2); this.car('hauler', 0x5a5f55, X + 17, Z + 5, 0.15); this.car('shanmao', 0x0d0e11, X - 13, Z + 7, 1.2);
    const g = (x, z, h, gun, o = {}) => G.gang.add(X + x, Z + z, h, Object.assign({ gun, view: 24, leash: 26, look: tideLook() }, o));
    g(-17, -1.5, 0.3, 'pistol', { walk: [X - 17, Z + 12] }); g(-9, 11, 2.6, 'pistol', { walk: [X + 9, Z + 11.5] }); g(1.5, -3, 0, 'smg');
    g(15.5, -3.5, 0.5, 'pistol', { walk: [X + 21, Z + 9] }); g(9, -11, -0.6, 'shotgun'); g(6, 17, 0.2, 'pistol'); g(-4, -11.5, 0, 'smg', { nade: true });
  }
  get left() { return this.props.filter(q => !q.out); }
  targets() {
    const D = DOCK_POS;
    if (this.stage === 1) return [{ x: D.x, z: D.z, r: 6, color: GOLD, label: '七号仓' }];
    if (this.stage === 2) { const L = this.left; return [...L.map((q, i) => ({ x: q.x, z: q.z, y: q.y + 1.9, r: 1.3, color: 0xffa23a, label: '货堆', small: i > 0 })), ...this.foes()]; }
    if (this.stage === 5) return [this.S.counter('莺姐')];
    return [];
  }
  step(dt) {
    const G = this.G, D = DOCK_POS, p = G.playerPos;
    if (this.stage === 1 && (near(p, D, 62) || G.gang.hot)) { this.stage = 2; if (!G.gang.hot) G.hud.toast('可以绕到集装箱后面慢慢摸，也可以直接打进去'); this.later(5, () => { if (this.stage === 2) G.hud.toast('货堆打几枪就会烧起来，走到跟前也能按 E 点火'); }); }
    if (this.stage === 1 || this.stage === 2) {
      const L = this.left, n = G.gang.alive.length;
      if (this.stage === 2) this.text = `烧掉潮爷的货 ${3 - L.length} / 3` + (n ? ` · 守卫还剩 ${n} 个` : '');
      for (const q of L) if (!q.fuse && this.ask(q, 2.5, '泼上汽油点着，然后快跑')) { q.light(); G.hud.sub('点着了，快跑！', '你'); }
      if (!L.length) { this.stage = 3; this.text = '警察听见动静了'; this.later(2.2, () => this.alarm()); }
    } else if (this.stage === 4 && !G.hud.talking && G.wanted < 1) { this.stage = 5; this.text = '回夜莺酒馆找莺姐'; G.hud.toast('甩掉警察了'); }
    else if (this.stage === 5 && this.ask(this.S.counter(), 1.9, '跟莺姐说话')) {
      this.stage = 6;
      this.talk([
        ['莺姐', '三堆货，一堆没剩。码头上的人说，那火光隔着海湾都看得见。'],
        ['莺姐', '潮爷今天摔了两个杯子。他不会再把货放在岸上了。'],
        ['莺姐', '海上的事我不懂，老张懂。他在旧港渔码头，打了四十年鱼，你报我的名字。'],
      ], () => this.M.win(4000, '潮爷疼了一下'), '莺姐在说话');
    }
  }
  alarm() {
    const G = this.G; this.quiet = false; this.stage = 4; this.text = '甩掉警察';
    G.setWanted(Math.max(G.wanted, 2)); G.shake = Math.min(1, G.shake + 0.3);
    this.phone('莺姐', ['半个旧港都看见火光了，干得漂亮。', '警察也看见了。先甩掉他们，再回来喝一杯。']);
  }
}

// ---------- 第九章 · 黑水：跟着快艇，他扔一箱你捞一箱 ----------
// 快艇的路线（海面坐标），每个 1 是扔箱子的地方
const RUN = [[-250, 800, 0], [-400, 690, 1], [-520, 520, 0], [-560, 360, 1], [-470, 190, 1], [-400, 40, 0], [-480, -130, 1], [-560, -300, 0], [-470, -430, 1], [-620, -560, 0], [-900, -700, 0]];
class Ch9 extends Act {
  constructor(M, S) {
    super(M, S);
    const G = this.G; this.quiet = true; this.got = 0; this.need = 5; this.crates = []; this.hunt = [];
    this.talk(this.again ? [
      ['老张', '海上的事，一回生二回熟。船还停在老地方。'],
    ] : [
      ['老张', '莺姐让你来的？我是老张，在这片海上打了四十年鱼。'],
      ['老张', '潮爷的货改在海上交了：快艇从外海进来，把箱子往水里一扔，天黑再叫人捞。'],
      ['老张', '刚才又出去一条。那条「黑旗 36」加满油了，就靠在第一条栈桥边上。'],
      ['老张', '跟着他，他扔一箱，你捞一箱。小心，他们船上有枪。'],
    ], () => { this.stage = 1; this.text = '上船：栈桥边上的「黑旗 36」'; }, '老张在说话');
    // 船：优先用泊在栈桥边的那条，被开走了就放一条新的在栈桥头上
    const F = G.fleet, Z = S.pier; let b = F.list.find(q => q.type === 'console' && q.kind === 'moored' && !q.dead && !q.gone && near(q, Z, 60));
    if (b) { b.repair(); this.own = b; } else b = this.boat('console', -131.5, 872, -PI / 2, { paint: 0 });
    this.b = b;
    // 快艇：在外面等着，看见你出港才动身
    const q = (this.lead = this.boat('gofast', RUN[0][0], RUN[0][1], atan2(RUN[1][0] - RUN[0][0], RUN[1][1] - RUN[0][1]), { paint: 1 })); this.pilot(q); q.t2 = 0; this.leg = 1; q.live = true;
    G.gang.add(0, -2.6, PI, { gun: 'smg', boat: q, fixed: true, view: 70, look: tideLook(), hp: 120, idle: true });
  }
  targets() {
    const G = this.G, L = [], s = this.stage, b = this.b;
    if (s === 1) return [{ x: b.x, z: b.z, y: -1, r: 3, color: GOLD, label: '黑旗 36' }];
    if (s === 2 || s === 3) {
      const me = G.playerPos, C = this.crates.slice().sort((a, c) => d2(a.x, a.z, me.x, me.z) - d2(c.x, c.z, me.x, me.z));
      C.forEach((c, i) => L.push({ x: c.x, z: c.z, y: -1.2, r: 2.6, color: 0xff9a3a, label: '货箱', small: i > 0 }));
      if (!C.length && s === 2) L.push({ x: this.lead.x, z: this.lead.z, y: -1.2, r: 3.4, color: RED, label: '快艇' }); else if (s === 2) L.push({ x: this.lead.x, z: this.lead.z, r: 1, small: true, foe: true });
      for (const h of this.hunt) if (!h.gone && !h.dead) L.push({ x: h.x, z: h.z, r: 1, small: true, foe: true });
      return L;
    }
    if (s === 4) { for (const h of this.hunt) if (!h.gone && !h.dead) L.push({ x: h.x, z: h.z, r: 1, small: true, foe: true }); return [{ x: this.S.pier.x - 7, z: this.S.pier.z - 4, r: 5, color: GOLD, label: '老张' }, ...L]; }
    if (s === 5) return [{ x: this.S.pier.x, z: this.S.pier.z, r: 1.6, color: GOLD, label: '老张' }];
    return L;
  }
  get afloat() { const c = this.G.playerCar; return !!(c && c.isBoat); }
  step(dt) {
    const G = this.G, p = G.playerPos, q = this.lead, s = this.stage;
    for (const c of this.crates) c.update(dt);
    if (s === 1) {
      if (this.b.dead || this.b.gone) return this.M.fail('船没了');
      if (this.afloat) { this.stage = 2; this.text = '跟上那条快艇'; this.rest = 0; G.hud.toast('快艇在西边海上，跟上它', 'warn'); }
      this.idle(q, dt); return;
    }
    if (s === 2 || s === 3 || s === 4) {
      if (!this.afloat && !G.pc.on && !(s === 4 && near(p, this.S.pier, 70))) { this.wet = (this.wet || 0) + dt; if (this.wet > 25) return this.M.fail('没有船，追不上了'); } else this.wet = 0;
    }
    if (s === 2) this.lead_(dt);
    // 捞箱子：船身擦着边就能钩上来
    if (s === 2 || s === 3) {
      const me = G.playerCar && G.playerCar.isBoat ? G.playerCar : null, R = me ? me.t.len * 0.5 + 2.4 : 2.2;
      for (let i = this.crates.length - 1; i >= 0; i--) { const c = this.crates[i]; if (!near(p, c, R)) continue; c.remove(); this.crates.splice(i, 1); this.got++; G.sfx.splash(0.5); G.sfx.blip(); G.hud.toast(`捞起一箱 · ${this.got} / ${this.need}`); if (this.got === 3) this.ambush(); }
      this.text = this.got < this.need ? `跟着快艇捞箱子 · ${this.got} / ${this.need}` : '';
      if (this.got >= this.need) { this.stage = 4; this.text = '把箱子带回渔码头'; if (!this.hunt.length) this.ambush(); G.hud.toast('够了，回码头！甩开后面的船', 'warn'); }
    }
    this.chase(dt);
    if (this.stage === 4) {
      const Z = this.S.pier, d = dist(p.x, p.z, Z.x, Z.z);
      if (d < 210 && !this.safeT) { this.safeT = 1; if (this.hunt.some(h => !h.dead && !h.gone)) G.hud.toast('靠近码头，他们掉头走了'); }
      if (!G.playerCar && near(p, Z, 60)) { this.stage = 5; this.text = '把箱子交给老张'; }
      else if (d < 90) this.text = '靠上栈桥，下船找老张';
    } else if (this.stage === 5) {
      if (this.ask(this.S.pier, 3.4, '跟老张说话')) this.open();
    }
  }
  idle(q, dt) { this.sail(q, dt, RUN[0][0] + 40 * sin(this.tm * 0.12), RUN[0][1] + 30 * cos(this.tm * 0.12), 4, 6); }
  // 快艇：沿着路线跑，跟你保持一段距离；到了地方就扔一箱
  lead_(dt) {
    const G = this.G, p = G.playerPos, q = this.lead, d = dist(p.x, p.z, q.x, q.z), gun = G.gang.list.find(c => c.gm && c.gm.boat === q);
    // 船沉了、开船的没了：剩下的箱子全漂出来
    if (q.dead || q.gone || !q.driver || q.driver.slain) { let k = 0; while (this.dropped() < this.need) { const a = k++ * 1.7; this.crates.push(new Float(this, q.x + sin(a) * (7 + k * 2), q.z + cos(a) * (7 + k * 2))); } this.stage = 3; return; }
    if (gun && gun.gm.mode === 'wait' && d < 95 && this.leg > 2) G.gang.rouse(p.x, p.z, 1, gun);
    if (this.leg >= RUN.length) { if (d > 260) { this.boatGone(q); this.stage = 3; } else this.sail(q, dt, -1300, -800, q.t.max); return; }
    const [x, z, drop] = RUN[this.leg], v = !this.dropped() && d > 250 ? 5 : clamp(27 - (d - 90) * 0.09, 15, 36);      // 还没扔第一箱：不知道有人跟着，慢悠悠地晃
    this.sail(q, dt, x, z, v);
    if (near(q, { x, z }, 26)) { if (drop) { const c = new Float(this, q.x - sin(q.h) * 7, q.z - cos(q.h) * 7); this.crates.push(c); G.sfx.splash(0.6); if (this.dropped() === 1) G.hud.toast('他扔了一箱！开过去就能捞起来'); } this.leg++; }
    if (d > (this.dropped() ? 450 : 620)) { this.lost = (this.lost || 0) + dt; this.text = '快跟丢了，加速！'; if (this.lost > 12) this.M.fail('快艇跑得没影了'); } else this.lost = 0;
  }
  dropped() { return this.got + this.crates.length; }
  boatGone(q) { const F = this.G.fleet; if (!q.gone && q !== this.G.playerCar) { for (const c of this.G.gang.list) if (c.gm && c.gm.boat === q) c.gm.out = true; q.keep = false; F.remove(q); } }
  // 捞到第三箱：两条船从前面包过来
  ambush() {
    const G = this.G, p = G.playerPos; if (this.hunt.length) return;
    for (const e of [-1, 1]) {
      let x = 0, z = 0; const h0 = G.playerCar ? G.playerCar.h : -PI / 2; for (let k = 0; k < 40; k++) { const a = h0 + e * rand(0.3, 0.7 + k * 0.06); x = p.x + sin(a) * 185; z = p.z + cos(a) * 185; if (waterAt(x, z) > -90 && x < -150) break; }
      const b = this.boat('runabout', x, z, atan2(p.x - x, p.z - z), { paint: e > 0 ? 2 : 0 }); this.pilot(b); b.vx = sin(b.h) * 14; b.vz = cos(b.h) * 14; b.side = e; b.tune = 1.36; this.hunt.push(b);
      G.gang.add(0, -1.5, 0, { gun: e > 0 ? 'smg' : 'pistol', boat: b, fixed: true, view: 90, look: tideLook(), hp: 90 });
    }
    G.gang.rouse(); this.phone('老张', ['有两条船朝你冲过去了！捞完赶紧往回跑！']);
  }
  chase(dt) {
    const G = this.G, p = G.playerPos, me = G.playerCar, home = this.stage === 5 || (this.stage === 4 && dist(p.x, p.z, this.S.pier.x, this.S.pier.z) < 210);
    for (const b of this.hunt) {
      if (b.gone || b.dead) continue;
      if (home) { this.sail(b, dt, b.x - 300, b.z + b.side * 60, 22); if (d2(b.x, b.z, p.x, p.z) > 230 * 230) this.boatGone(b); continue; }
      // 不撞：轮流靠到旁边 15 米左右并排开火，另一条在后面跟着；追得急的时候比你快一点点，直着跑能慢慢甩开
      const up = this.hunt.filter(o => !o.dead && !o.gone).length < 2 || (this.tm % 20 < 10) === (b.side > 0), h = me ? me.h : 0, d = dist(b.x, b.z, p.x, p.z), lead = me ? clamp(d / 30, 0, 1.6) : 0;
      const bx = up ? cos(h) * b.side * 15 : cos(h) * b.side * 26 - sin(h) * 44, bz = up ? -sin(h) * b.side * 15 : -sin(h) * b.side * 26 - cos(h) * 44, x = p.x + (me ? me.vx * lead : 0) + bx, z = p.z + (me ? me.vz * lead : 0) + bz, e = dist(b.x, b.z, p.x + bx, p.z + bz);
      this.sail(b, dt, x, z, d > 95 ? 33.5 : clamp((me ? me.speed : 0) + (e - 8) * 0.4, 3, 31.4), 5);
    }
  }
  open() {
    this.stage = 6;
    this.talk([
      ['老张', '五箱，一箱不少。撬开看看……嗯？不是烟，也不是酒。'],
      ['你', '全是公章、合同，还有账本。防水袋包得严严实实。'],
      ['老张', '夹层里还有张门卡。「望海路 1 号」……那是北边悬崖上的大别墅。'],
      ['你', '合同上的公司，我一家都没听说过。得找个懂行的看看。'],
      ['老张', '前阵子帮你查大飞的那个姑娘，阿梅，找她准没错。'],
    ], () => this.M.win(6000, '五箱「货」全捞上来了'), '老张在撬箱子');
  }
  end() { for (const c of this.crates) c.remove(); this.crates.length = 0; if (this.own && this.own.kind === 'mission') this.own.kind = 'moored'; }
}

export const ACT2 = [
  { title: '夜莺酒馆', at: 'haibo', K: Ch7 },
  { title: '七号仓的夜班', at: 'bar', K: Ch8 },
  { title: '黑水', at: 'pier', K: Ch9 },
];
