// 主线第二幕（第七到十二章）：大飞进去了，他背后的走私老板潮爷找上门来。
// 莺姐的酒馆、七号仓、海上捞货、海景别墅、名车馆、外海的大游艇——把枪、船、房子、车馆都用进故事里。
import { rand, clamp, d2, dist } from './util.js';
import { CAST, tideLook, thugLook } from './people/looks.js';
import { Act, Pile, Float, near, GOLD, RED } from './act.js';
import { toWorld, FLOOR } from './indoor.js';
import { curbSpot } from './homesite.js';
import { NET } from './roads.js';
import { DOCK_POS, roadSpot, spawnRunner, hpPct } from './missions.js';
import { waterAt } from './sea.js';
import { Sheet, loadDuo } from './papers.js';
import { HALL } from './dealersite.js';
import { Barge } from './barge.js';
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

// ---------- 开车时的追兵：从身后追上来，或者从前面的路口插进来 ----------
// 顺着导航线往前一百来米，那附近的路口（没有导航线就在身边随便找）
function cutIn(G, minD) {
  const p = G.playerPos, P = G.nav.path; let x = p.x, z = p.z, L = 105;
  if (P) for (let i = 0; i + 1 < P.length && L > 0; i++) { const dx = P[i + 1][0] - x, dz = P[i + 1][1] - z, l = Math.hypot(dx, dz) || 1, k = Math.min(1, L / l); x += dx * k; z += dz * k; L -= l; }
  return roadSpot(G, x, z, 20, 85, p, (a, b) => dist(a, b, p.x, p.z) > minD) || roadSpot(G, p.x, p.z, minD, 160);
}
class Tail {
  // max 一共来几辆；two 同时最多几辆；first、gap 第一辆和后面每辆隔几秒；cut 第几辆从路口插进来；make(n) 给出 { type, paint, look, gun, keep }
  constructor(A, o) { this.A = A; this.G = A.G; this.o = o; this.list = []; this.n = 0; this.t = o.first; this.path = []; this.off = false; }
  get live() { return this.list.filter(c => c.active && !c.dead && c.ai && c.ai.mode === 'hunt'); }
  near(r) { const p = this.G.playerPos; return this.live.filter(c => dist(c.x, c.z, p.x, p.z) < r).length; }
  marks() { return this.live.map(c => ({ x: c.x, z: c.z, r: 1, small: true, foe: true, color: RED })); }
  // 你刚开过的路上、大约 d 米以前的地方（开得还不够远、那儿有车挡着就先不来）
  behind(d) {
    let q = null, L = 0; const T = this.path; for (let i = T.length - 1; i > 0; i--) { L += dist(T[i].x, T[i].z, T[i - 1].x, T[i - 1].z); if (L > d) { q = T[i - 1]; break; } }
    return q && !this.G.cars.some(c => dist(c.x, c.z, q.x, q.z) < 7) ? { x: q.x, z: q.z, y: q.y, h: q.h } : null;
  }
  // 每帧：v 是你开的车，left 是离目的地多远
  step(dt, v, left) {
    const G = this.G, o = this.o, p = G.playerPos, T = this.path, q = T[T.length - 1];
    if (!q || dist(q.x, q.z, p.x, p.z) > 4) { T.push({ x: p.x, z: p.z, y: v.y, h: atan2(v.vx, v.vz) }); if (T.length > 40) T.shift(); }
    if (!this.off && (this.t -= dt) <= 0 && this.n < o.max && this.live.length < o.two && left > 170) {
      const cut = this.n === o.cut, s = cut ? cutIn(G, 75) : this.behind(52); this.t = s ? o.gap : 0.5;
      if (s) {
        const n = this.n++, k = o.make(n), c = spawnRunner(G, s, k.type, k.paint, k.look, k.keep ? { mode: 'hunt', fast: 23, gap: k.keep } : { mode: 'hunt', fast: 23 });
        if (!cut) { const u = Math.min(20, v.speed + 2); c.vx = sin(s.h) * u; c.vz = cos(s.h) * u; } this.list.push(c); this.A.cars.push(c);
        if (k.gun) { G.gang.add(-0.38, -0.1, 0, { car: c, gun: k.gun, look: k.look, hp: 80, view: 60 }); G.gang.rouse(); } if (o.came) o.came(n);
      }
    }
    // 甩远了就不追了
    for (const c of this.live) if (dist(c.x, c.z, p.x, p.z) > (o.lose || 260)) { c.lostT = (c.lostT || 0) + dt; if (c.lostT > 4) this.drop(c); } else c.lostT = 0;
  }
  drop(c) { for (const o of this.G.chars) if (o.car === c && o.gm) o.gm.out = true; this.G.removeCar(c); }
  // 快到地方了：掉头走人。真有人在追才返回 true
  quit() { const L = this.live, p = this.G.playerPos; this.off = true; for (const c of L) { c.ai.mode = 'flee'; c.ai.gap = 0; c.ai.flee = p; } if (L.length) for (const o of this.G.gang.list) if (o.car) o.gm.mode = 'wait'; return L.length > 0; }
}

// ---------- 第十章 · 看房：装成买家进潮爷的别墅，找三样东西；下山的时候有人追 ----------
// 三样东西放在屋里哪（房间坐标，米）：哪张纸、多高、多宽、转多少、看的时候说什么
const CLUES = [
  { k: 'chart', at: [8.2, 4.92], top: 0.77, w: 0.92, rot: 1.5, n: '餐桌上的海图', say: [['你', '一张近岸海图。金沙海滩外面五百多米，用红笔画了个圈。'], ['你', '「夜潮号」……这是他的船。停在海上，从来不靠岸。']] },
  { k: 'photo', at: [4.25, 2.77], top: 0.36, w: 0.27, rot: 0.35, n: '茶几上的照片', say: [['你', '潮爷，旁边那个是大飞。原来大飞真是给他跑腿的。'], ['你', '背后就是「夜潮号」。好大的船。']] },
  { k: 'slip', at: [13.83, 8.97], top: 0.52, w: 0.21, rot: -0.2, n: '床头柜上的单据', say: [['你', '霞光名车馆的提车单。流星 GT，全款，明天上午提。'], ['你', '送到东湾码头，有船来接……车是送到「夜潮号」上去的。']] },
];
class Ch10 extends Act {
  constructor(M, S) {
    super(M, S);
    const G = this.G; this.quiet = true; this.got = 0; this.away = 0; this.tail = null; this.h = G.estate.by.cliff; this.own = G.estate.owns('cliff'); this.dest = G.W.places.paper; loadDuo();
    const g = (this.g = M.givers.find(o => o.id === 'takedown')); g.char.visible = false; this.mei = this.person(CAST.mei, g.x, g.z, g.h); this.mei.kind = 'passenger';
    const redo = this.from === 'out';      // 上次已经把东西拿到了：直接从别墅门口开始
    this.talk(redo ? [
      ['阿梅', '东西拿到了，人没跑掉。再来一次，这回开快点。'],
    ] : this.again ? [
      ['阿梅', '再去一次。东西肯定还在那栋房子里。'],
    ] : [
      ['阿梅', '五箱账本、公章、合同……够我写三天头版。'],
      ['阿梅', '二十几家公司，登记的地址全是同一个：望海路 1 号。'],
      ...(this.own ? [
        ['你', '……那是我家。'],
        ['阿梅', '你买下来以前，它是潮爷的。他走得急，东西说不定还在。走，看看去。'],
      ] : [
        ['阿梅', '那栋别墅正挂着卖。你扮买家，我扮你的秘书。'],
        ['你', '为什么不是你扮买家，我扮秘书？'],
        ['阿梅', '因为你不会打字。'],
      ]),
    ], () => { if (redo) this.fade(() => this.restart()); else { this.stage = 1; this.text = '和阿梅一起上车'; } }, '阿梅在说话');
    const c = curbSpot(NET, g.x, g.z, 60) || { x: g.x + 4, z: g.z, h: 0 }, tx = sin(c.h), tz = cos(c.h), s = this.free([0, 6, -6, 12, -12].map(k => ({ x: c.x + tx * k, z: c.z + tz * k, h: c.h })));
    this.v = this.hers = this.car('pebble', 0xe0a030, s.x, s.z, s.h);
  }
  get seat() { const c = this.G.playerCar; return this.mei.state === 'seated' && this.mei.car === c && c ? c : null; }
  targets() {
    const s = this.stage, h = this.h, v = this.v, PINK = 0xff5fa2;
    if (s === 1) return this.G.playerCar && !this.G.playerCar.isBoat ? [{ x: this.mei.x, z: this.mei.z, y: this.mei.y, r: 3, color: PINK, label: '阿梅' }] : [{ x: v.x, z: v.z, y: v.y, r: 2.6, color: PINK, label: '阿梅的车' }];
    if (s === 2) return this.seat ? [{ x: h.park.x, z: h.park.z, y: h.park.y, r: 4, color: GOLD, label: '望海路 1 号' }] : this.back();
    if (s === 3 || s === 4) return [{ x: h.out.x, z: h.out.z, y: h.out.y, r: 1.3, color: GOLD, label: '大门' }];
    if (s === 5) return this.props.filter(q => !q.out).map(q => ({ x: q.sx, z: q.sz, y: h.base + FLOOR, r: 0.8, low: 0.5, color: GOLD, label: q.n, small: false }));
    if (s === 6) { const q = this.door(); return [{ x: q.x, z: q.z, y: h.base + FLOOR, r: 1.1, low: 0.6, color: GOLD, label: '出门' }]; }
    if (s === 7) return this.back();
    if (s === 8) return this.seat ? [{ x: this.dest.x, z: this.dest.z, r: 6, color: PINK, label: '晚霞日报社' }, ...this.chasers()] : [...this.back(), ...this.chasers()];
    return [];
  }
  back() { const v = this.v; return [{ x: v.x, z: v.z, y: v.y, r: 2.6, color: 0xff5fa2, label: '车' }]; }
  chasers() { return this.tail ? this.tail.marks() : []; }
  door() { const [x, z] = toWorld(this.h, this.h.spot.in[0], this.h.spot.in[1]); return { x, z, y: this.h.base + FLOOR }; }
  step(dt) {
    const G = this.G, s = this.stage, h = this.h, p = G.playerPos, me = this.mei; if (near(p, h.out, 3.4)) G.claimed = true;      // 办正事的时候，门口不弹「看房」
    if (s >= 1 && s !== 5 && s !== 6 && s < 9 && (!this.v.active || this.v.dead) && !this.seat) { if (me.state === 'seated' || s >= 7) return this.M.fail('车毁了，阿梅受了伤'); this.v = this.hers; if (!this.v.active || this.v.dead) return this.M.fail('没有车，去不成了'); }
    if (s === 1) {
      if (this.pickup(me, dt)) { this.stage = 2; this.v = G.playerCar; this.text = '去望海路 1 号'; this.away = 0; this.later(5, () => this.chat()); }
      else this.text = G.playerCar ? '把车停到阿梅旁边，让她上车' : '和阿梅一起上车';
    } else if (s === 2) {
      if (!this.stay(dt, '去望海路 1 号')) return;
      if (near(this.v, h.park, 7) && this.v.speed < 2.2 && abs(this.v.y - h.park.y) < 3) this.arrive();
    } else if (s === 3) {
      if (!G.hud.talking) { this.stage = 4; this.text = this.own ? '进屋看看' : '用门卡开门进屋'; }
    } else if (s === 4) {
      if (G.estate.at === h && !G.estate.trip) this.inside(); else if (this.ask({ x: h.out.x, z: h.out.z, y: h.out.y }, 1.9, this.own ? '回家' : '刷门卡进屋')) G.estate.enter(h);
    } else if (s === 5 || s === 6) {
      if (G.estate.trip) return;
      if (G.estate.at !== h) { if (s === 5) { this.stage = 4; for (const q of this.props) q.remove(); this.text = '东西还没找齐，再进去看看'; } else { this.stage = 7; this.rush(); } return; }
      if (s === 5) {
        this.text = `找找潮爷留下的东西 ${this.got} / 3`; let q = null, bd = 9; for (const c of this.props) { if (c.out) continue; const d = dist(p.x, p.z, c.x, c.z); if (d < bd) { bd = d; q = c; } }
        if (q && this.ask({ x: q.x, z: q.z, y: h.base + FLOOR }, q.reach, `看看${q.n}`)) { q.out = true; this.got++; this.read(q.kind, q.say, () => { if (this.got >= 3) this.alarm(); }); return; }
      }
      const D = this.door(); if (this.ask(D, 1.15, s === 5 ? '先出去' : '出门')) G.estate.leave();
      G.claimed = true;      // 正在找东西：床、衣柜先不管
    } else if (s === 7) {
      if (this.pickup(me, dt)) { this.stage = 8; this.v = G.playerCar; this.away = 0; this.tail = new Tail(this, { max: 4, two: 2, first: 2.5, gap: 9, cut: 1, came: n => this.warn(n),
        make: n => ({ type: n % 2 ? 'thunder' : 'shanmao', paint: 0x0d0e11, look: tideLook(), gun: n % 2 ? null : n ? 'smg' : 'pistol', keep: n % 2 ? 0 : 9 }) }); }      // 有枪手的咬在后面打，没枪手的往上撞
    } else if (s === 8) this.flight(dt);
  }
  // 人在车上才算数；下了车给一会儿时间回来
  stay(dt, text) {
    if (this.seat) { this.away = 0; this.v = this.G.playerCar; this.text = text; return true; }
    if (this.pickup(this.mei, dt)) return true;
    this.text = '回到车上！阿梅还在车里'; if ((this.away += dt) > 40) this.M.fail('阿梅等不到你，自己走了'); return false;
  }
  chat() {
    if (this.stage !== 2 || !this.seat) return;
    this.talk(this.own ? [
      ['阿梅', '你买那栋房子花了多少钱？'], ['你', '别问。'], ['阿梅', '那家具是他留下的，还是你买的？'], ['你', '……都叫你别问了。'],
    ] : [
      ['阿梅', '待会儿少说话。买得起那种房子的人，都不爱说话。'], ['你', '要是中介问我做什么生意呢？'], ['阿梅', '你就看着窗外，叹口气。'], ['阿梅', '……不是现在。看路。'],
    ]);
  }
  arrive() {
    const h = this.h, o = h.out, me = this.mei; this.stage = 3; this.v.ctl.thr = 0;
    const c = this.v, s = sin(c.h), q = cos(c.h), w = c.t.wid / 2 + 1.1; this.hop(me, c.x - q * w + s * 1.6, c.z + s * w + q * 1.6, atan2(c.x - o.x, c.z - o.z));      // 站在车头边上望风
    this.talk(this.own ? [
      ['阿梅', '你家我就不进去了，我在外面望风。'], ['阿梅', '只要是跟船有关的，都看看。'],
    ] : [
      ['阿梅', '中介堵在路上了。正好，用箱子里那张门卡。'], ['阿梅', '我在外面望风。只要是跟船有关的，都看看。'],
    ], null, '阿梅在说话');
  }
  // 进了屋：三样东西摆好（已经看过的不再摆）
  inside() {
    const G = this.G, h = this.h, seen = new Set(this.props.filter(q => q.out).map(q => q.kind)); this.stage = 5; this.props = [];
    const base = h.base + FLOOR, turn = atan2(h.nx, h.nz);
    for (const c of CLUES) {
      const [x, z] = toWorld(h, c.at[0], c.at[1]), q = new Sheet(G, c.k, x, base + c.top + 0.008, z, c.w, turn + c.rot); q.out = seen.has(c.k); q.n = c.n; q.say = c.say; q.reach = c.k === 'chart' ? 1.75 : 1.6;
      const [sx, sz] = toWorld(h, ...{ chart: [8.2, 3.8], photo: [4.2, 3.4], slip: [13.4, 7.6] }[c.k]); q.sx = sx; q.sz = sz; if (q.out) q.mesh.visible = false; this.props.push(q);
    }
    if (!this.got) this.later(0.5, () => G.hud.sub(this.own ? '……这桌上的东西，我一直以为是装饰。' : '家具都没搬。走得真急。', '你'));
  }
  alarm() {
    this.stage = 6; this.text = '快出去！';
    this.later(0.7, () => this.phone('阿梅', this.own ? ['有两辆车上山了，开得很急。不像是来做客的。', '东西拿上，快出来！'] : ['有两辆车上山了，开得很急。不像是来看房的。', '东西拿上，快出来！']));
  }
  restart() {
    const G = this.G, h = this.h, c = this.v, p = h.park; c.reset(p.x, p.z, p.h, p.y); this.got = 3; this.stage = 7; this.ride(this.mei, c); G.pc.spawn(p.x + cos(p.h) * 2, p.z - sin(p.h) * 2, p.h); G.pc.enterCar(c); this.text = '上车！';
  }
  // 出门：阿梅已经坐在车里了
  rush() {
    this.mark('out');
    const G = this.G; for (const q of this.props) q.remove(); this.props = [];
    if (!this.v.active || this.v.dead) { const h = this.h; this.v = this.hers = this.car('pebble', 0xe0a030, h.park.x, h.park.z, h.park.h, h.park.y); }
    if (this.mei.state !== 'seated') this.ride(this.mei, this.v); this.text = '上车！';
    this.later(0.4, () => G.hud.sub('这边！快上车！', '阿梅'));
  }
  // 下山：追上来的车从车窗里开枪
  warn(n) {
    if (n) return; this.talk([['阿梅', '他们追上来了！开快点！'], ['阿梅', '你开你的，我抄车牌。']]);
    this.later(5.5, () => { if (this.stage === 8) this.G.hud.toast('开着车也能还手：按住右键或者按 V 瞄准，左键开火'); });
  }
  flight(dt) {
    const G = this.G, p = G.playerPos, T = this.tail; if (!this.stay(dt, '')) return; const left = dist(p.x, p.z, this.dest.x, this.dest.z); T.step(dt, this.v, left);
    // 报社门口全是记者和摄像头：快到了他们就掉头走
    if (left < 75 && !T.off && T.quit()) this.later(0.6, () => G.hud.sub('他们掉头了！报社门口全是摄像头，他们不敢来。', '阿梅'));
    this.text = T.near(85) ? '甩开后面的车，把阿梅送到晚霞日报社' : '把阿梅送到晚霞日报社';
    if (near(this.v, this.dest, 13) && this.v.speed < 3) this.finish();
  }
  finish() {
    const G = this.G, k = this.dest.kiosk; this.stage = 9; this.hop(this.mei, k.x - 1.5, k.z, -PI / 2);
    this.talk([
      ['阿梅', '海图、照片、提车单，全对上了。那些公司赚的钱，都在「夜潮号」上。'],
      ['你', '红圈就在金沙海滩外面。现在就去？'],
      ['阿梅', '船会走的，画在图上的圈可不会动。得先确定他真的在那儿。'],
      ['阿梅', '提车单上那辆车，明天要送到船上去。小雷有个哥们，正好管那家车馆的单子。'],
      ['阿梅', '我让他把提车人的名字，改成你的了。'],
      ['你', '……你刚才还说你只负责打字。'],
    ], () => this.M.win(8000, '三样证据都拿到了'), '阿梅在说话');
  }
  end() { this.g.char.visible = true; this.g.char.x = this.g.x; }
}

// ---------- 第十一章 · 展厅里的车：替潮爷提车，车里藏了定位器；一路上不能刮花 ----------
const QUAY = { x: 1201, z: 982.5 };      // 东湾码头：把车停在跳板前面
class Ch11 extends Act {
  constructor(M, S) {
    super(M, S); const redo = this.from === 'car'; this.quiet = true; this.away = 0; this.tail = null; this.said = 0; HALL.deadT = HALL.robT = 0;
    this.talk(redo ? [
      ['小雷', '我又求哥们开了一张单子，就说上一辆……被海鸥砸了。'], ['小雷', '这回慢点开。我求你。'],
    ] : this.again ? [
      ['小雷', '车还在展厅里等着呢。去吧。'],
    ] : [
      ['小雷', '单子改好了，提车人写的是你。车就在霞光名车馆。'],
      ['小雷', '我哥们在后备箱里塞了个定位器。车开到哪儿，我电脑上都看得见。'],
      ['你', '所以我提了车，直接给他们送去？'],
      ['小雷', '对。东湾码头，有人接。你只管装成送车的。'],
      ['小雷', '千万别刮花！刮花了他们会蹲下来仔细看，一看就露馅了。'],
    ], () => { if (redo) this.fade(() => this.keys()); else { this.stage = 1; this.text = '去霞光名车馆提车'; } }, '小雷在说话');
  }
  get v() { return this.gt; }
  targets() {
    const s = this.stage, v = this.gt;
    if (s === 1) { if (this.G.rooms.cur !== HALL) return [{ x: HALL.x, z: HALL.z, y: 0, r: 1.4, color: GOLD, label: '霞光名车馆' }]; const [x, z] = toWorld(HALL, ...HALL.serve); return [{ x, z, y: HALL.base + FLOOR, r: 0.9, low: 0.6, color: GOLD, label: '提车' }]; }
    if (s === 3) return this.G.playerCar === v ? [{ x: QUAY.x, z: QUAY.z, r: 4.5, color: GOLD, label: '东湾码头' }, ...this.tail.marks()] : [{ x: v.x, z: v.z, y: v.y, r: 2.6, color: 0xff5fa2, label: '流星 GT' }, ...this.tail.marks()];
    return [];
  }
  step(dt) {
    const G = this.G, s = this.stage; if (this.barge && s < 5) this.barge.update(dt);
    if (s === 1) {
      if (G.rooms.cur !== HALL || !HALL.serve) return; const [x, z] = toWorld(HALL, ...HALL.serve);
      if (this.ask({ x, z, y: HALL.base + FLOOR }, 1.9, '把提车单递过去')) {
        this.stage = 2; this.talk([
          ['销售', '流星 GT，曜石黑，全款付清……名字也对。'],
          ['销售', '单子上写着「别留手印」，我们擦了一上午。'],
          ['你', '我开的时候，尽量不碰方向盘。'],
          ['销售', '……先生，您开慢点。真的，求您了。'],
        ], () => this.fade(() => this.keys()), '销售在说话');
      }
    } else if (s === 3) this.haul(dt);
    else if (s >= 5 && this.barge) { this.barge.v = Math.max(-3.4, this.barge.v - dt * 0.7); this.barge.lift = Math.min(1, this.barge.lift + dt * 0.45); this.barge.update(dt); this.barge.carry(this.gt, 0.3, 2.2, 0); for (const [c, a, b] of this.crew) { const p = this.barge.at(a, b); c.x = p.x; c.z = p.z; c.y = p.y; } }
  }
  // 车已经停在门口，人坐进去
  keys() {
    const G = this.G; this.mark('car'); this.stage = 3; if (G.playerCar) G.pc.exit(true);
    const c = (this.gt = this.car('liuxing', 0x08080a, 9.1, 233.5, PI)); G.pc.spawn(11.4, 233.5, PI); G.pc.enterCar(c); this.text = '把车送到东湾码头';
    this.barge = new Barge(G, QUAY.x, 1001.3, PI); this.props.push(this.barge);
    this.men = [[-3.1, 5.2, 0.35], [3.3, 5.6, -0.5]].map(([x, z, h]) => this.person(tideLook(), QUAY.x + x, QUAY.z + z, PI + h)); for (const m of this.men) m.still = true;
    this.tail = new Tail(this, { max: 3, two: 1, first: 13, gap: 13, cut: 1, lose: 190, came: n => this.warn(n), make: n => ({ type: ['lumen', 'thunder', 'lumen'][n], paint: [0x7a2a12, 0x4a1f5c, 0x20462e][n], look: thugLook() }) });
    this.later(1.2, () => this.phone('小雷', ['定位器亮了！我这儿看得一清二楚。', '东湾码头在城东，沿着导航走。……你刚才是不是压线了？']));
  }
  warn(n) {
    const G = this.G; if (n === 0) this.phone('小雷', ['后面那辆车跟了你三个路口了……是偷车的！', '别让他们碰到车！开快点！']);
    else this.later(1, () => G.hud.sub(n === 1 ? '又来一辆！这车怎么这么招人？' : '还有？！他们是开了个群吗？', '小雷'));
  }
  haul(dt) {
    const G = this.G, v = this.gt, p = G.playerPos, T = this.tail, k = hpPct(v), left = dist(v.x, v.z, QUAY.x, QUAY.z);
    if (!v.active || v.dead || v.drowned) return this.M.fail('车毁了');
    if (k < 50) return this.M.fail('车撞成这样，他们不会收了');
    if (G.playerCar !== v) { this.text = '回到车上！'; if ((this.away += dt) > 40) this.M.fail('车被人开走了'); return; }
    this.away = 0; T.step(dt, v, left); this.text = `把车送到东湾码头　车况 ${k}%`;
    if (k < 85 && this.said < 1) { this.said = 1; G.hud.sub('我听见「咣」的一声！你撞哪儿了？', '小雷'); } else if (k < 65 && this.said < 2) { this.said = 2; G.hud.sub('别撞了别撞了！再撞他们就不收了！', '小雷'); }
    if (left < 120 && !T.off && T.quit()) this.later(0.5, () => G.hud.sub('他们看见码头上那几个人，掉头就跑。', '小雷'));
    if (near(v, QUAY, 5.5) && v.speed < 2) { if (G.wanted >= 1) { G.prompt = '有警察跟着，先把他们甩掉再来'; return; } this.hand(k); }
  }
  hand(k) {
    this.stage = 4; this.gt.ctl.thr = 0; this.talk([
      ['潮爷的人', '怎么是你？老周呢？'], ['你', '拉肚子。'], ['潮爷的人', '又拉肚子？'], ['你', '他爱吃生蚝。'],
      ['潮爷的人', k >= 97 ? '……车不错，跟新的一样。钥匙给我。' : k >= 80 ? '这儿怎么蹭了一道？……算了，海上看不出来。钥匙给我。' : '你是开来的，还是滚来的？……算了，要赶潮水。钥匙给我。'],
    ], () => this.fade(() => this.sail_()), '潮爷的人在说话');
  }
  // 车上了驳船，慢慢开走
  sail_() {
    const G = this.G, B = this.barge, me = G.player; if (G.playerCar) G.pc.exit(true); this.stage = 5; this.text = ''; this.gt.sleep = true; this.gt.driver = null; this.gt.kind = 'mission'; G.pc.spawn(QUAY.x + 2.2, QUAY.z + 2.5, 0); me.h = 0;
    this.crew = [[this.men[0], -2.3, 4.6], [this.men[1], 2.6, -2.6]]; for (const [c] of this.crew) { c.h = c.h0 = PI; }
    this.shoot(t => { const c = this.gt; return [QUAY.x - 19 + t * 0.25, 3.7 + t * 0.12, QUAY.z + 11 + t * 0.7, c.x + 0.5, 1.1, c.z - Math.max(0.6, 5.5 - t * 1.2), 44]; });      // 从水面上看过去：岸上的你、甲板上的车
    this.later(1.5, () => G.hud.sub('十六万五，就这么开走了。', '你')); this.later(4.4, () => G.hud.sub('方向盘上的手印，我可没擦。', '你'));
    this.later(7.6, () => this.fade(() => { this.cut(); G.busy = true; this.stage = 6; this.watch(); }));
  }
  watch() {
    this.read('track', [
      ['小雷', '信号出海了……往西，贴着南边绕过去……'],
      ['小雷', '停了。金沙海滩外面，五百来米，一动不动。'],
      ['你', '跟海图上那个红圈，一模一样。'],
      ['小雷', '「夜潮号」就在那儿。潮爷也在。'],
    ], () => this.talk([
      ['小雷', '老张说，明天傍晚退潮，是上船最好的时候。'], ['小雷', '大家都去码头。我也去……我在岸上给你们加油。'],
    ], () => this.M.win(10000, '找到「夜潮号」了'), '小雷在说话'));
  }
  end() { if (this.gt) { const i = this.cars.indexOf(this.gt); if (i >= 0) this.cars.splice(i, 1); if (this.G.playerCar === this.gt) this.gt.kind = 'stolen'; else if (this.gt.active) this.G.removeCar(this.gt); } }
}

export const ACT2 = [
  { title: '夜莺酒馆', at: 'haibo', K: Ch7 },
  { title: '七号仓的夜班', at: 'bar', K: Ch8 },
  { title: '黑水', at: 'pier', K: Ch9 },
  { title: '看房', at: 'takedown', K: Ch10 },
  { title: '展厅里的车', at: 'race', K: Ch11 },
];
