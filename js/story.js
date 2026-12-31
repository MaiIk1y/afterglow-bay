// 主线剧情。第一幕六章：地产商大飞想把旧港的老街坊赶走，你帮快喷车行的海伯一步步把他扳倒。
// 第二幕（第七到十二章）在 story2.js：大飞背后的走私老板潮爷。
// 每章从白金色光柱开始（海伯、小雷、老K、阿梅、莺姐、老张那里），对话放字幕，说完就开始任务。
// 章节借用任务系统（Missions）显示目标、光柱、导航和计时
import { NET } from './roads.js';
import { rand, d2, dist, clamp } from './util.js';
import { Car } from './vehicles.js';
import { Char, flee, resumeWalk } from './people.js';
import { CAST, thugLook } from './people/looks.js';
import { roadSpot, raceWalk, spawnRunner, addRider, bail, releaseCar, chaseCheck, hpPct, DOCK_POS } from './missions.js';
import { ACT2 } from './story2.js';
import { toWorld } from './indoor.js';

// 固定人物的长相在 people/looks.js；手下每次随机换一张脸
const LOOK = { haibo: CAST.haibo, lei: CAST.lei, mei: CAST.mei, boss: CAST.boss, keeper: CAST.keeper, get thug() { return thugLook(); }, get thug2() { return thugLook(); } };
const GOLD = 0xfff1c0;
const CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const WHO = { haibo: '海伯', race: '小雷', heist: '老K', takedown: '阿梅', bar: '莺姐', pier: '老张' }, WHERE = { bar: '（街口的夜莺酒馆）', pier: '（旧港渔码头）' };
const ACT1 = 6;      // 第一幕有几章
const near = (p, t, r) => d2(p.x, p.z, t.x, t.z) < r * r;

// 第一章 · 初到晚霞湾：帮海伯去旧港的五金铺取零件
class Ch1 {
  constructor(M) {
    this.M = M; this.G = M.G;
    const G = this.G;
    const sp = G.W.places.hardware;
    this.hw = { x: sp.x - 0.8, z: sp.z };
    this.shop = G.W.places.garage;
    // 五金铺老板站在人行道里侧
    const k = (this.keeper = new Char(LOOK.keeper, 'giver'));
    k.place(sp.x + 0.8, sp.z, -Math.PI / 2);
    k.state = 'idle';
    if (G.people.alloc(k)) G.chars.push(k);
    this.stage = 0; this.timer = null; this.text = '听海伯说';
    G.hud.say([
      ['海伯', '你就是老陈托我照应的那个年轻人？来得正好。'],
      ['海伯', '我这快喷车行缺一箱零件，在旧港码头那边的五金铺，你帮我跑一趟。'],
      ['海伯', '路边的车随便开，这城里的人都这么干——就是别招惹警察。'],
      ['你', '包在我身上。'],
    ], () => { this.stage = 1; this.text = '去旧港码头的五金铺取零件'; });
  }
  targets() {
    if (this.stage === 1) return [{ x: this.hw.x, z: this.hw.z, r: 3.5, color: GOLD, label: '五金铺' }];
    if (this.stage === 3) return [{ x: this.shop.x, z: this.shop.z, r: 4.5, color: GOLD, label: '快喷车行' }];
    return [];
  }
  update(dt) {
    const G = this.G, p = G.playerPos, inCar = !!G.playerCar, k = this.keeper;
    if (k.state === 'idle') k.h = near(p, k, 20) ? Math.atan2(p.x - k.x, p.z - k.z) : -Math.PI / 2;
    if (this.stage === 1 && near(p, this.hw, inCar ? 8 : 3.8)) {
      this.stage = 2; this.text = '五金铺老板在说话';
      G.sfx.blip();
      G.hud.say([
        ['五金铺老板', '海伯要的零件？早给他备好了，拿去。'],
        ['五金铺老板', '跟他说一声：大飞的人这几天老在码头转悠，让他当心点。'],
      ], () => { this.stage = 3; this.timer = 100; this.text = '把零件送回快喷车行'; G.hud.toast('拿到零件了，送回去！'); });
    } else if (this.stage === 3) {
      this.timer -= dt;
      if (this.timer <= 0) return this.M.fail('太慢了，海伯等不及了');
      if (near(p, this.shop, inCar ? 8.5 : 4.5)) {
        this.stage = 4; this.timer = null; this.text = '海伯在说话';
        G.hud.say([
          ['海伯', '手脚挺麻利嘛。'],
          ['海伯', '大飞？哼，那家伙想把旧港的老铺子全赶走，好盖他的度假村。'],
          ['海伯', '你先四处转转熟悉一下，回头还有事找你。'],
        ], () => this.M.win(500, '海伯塞给你一点辛苦费'));
      }
    }
  }
  cleanup() { this.G.peds.remove(this.keeper); }
}

// 第二章 · 被砸的车行：追上抢走工具箱的打手，把工具箱拿回来
class Ch2 {
  constructor(M) {
    this.M = M; this.G = M.G;
    const G = this.G;
    this.shop = G.W.places.garage;
    this.stage = 0; this.timer = null; this.text = '听海伯说'; this.st = {};
    G.hud.say([
      ['海伯', '糟了！大飞的人刚才来过，把店里砸得乱七八糟，还抢走了我的工具箱！'],
      ['海伯', '那箱工具跟了我三十年……他们开着一辆黑色的雷蹄刚跑！'],
      ['你', '我去追。'],
    ], () => this.begin());
  }
  begin() {
    const G = this.G, p = G.playerPos;
    const spot = roadSpot(G, p.x, p.z, 55, 100, p) || roadSpot(G, p.x, p.z, 40, 170);
    if (!spot) return this.M.fail('附近找不到那辆车');
    this.car = spawnRunner(G, spot, 'thunder', 0x2b2b30, LOOK.thug, { mode: 'flee', fast: 18.5, flee: G.playerPos });
    this.car.takeMul = 2;
    addRider(G, this.car, LOOK.thug2);
    this.stage = 1; this.timer = 150;
    G.hud.toast('追上那辆黑色雷蹄，把它撞停！', 'warn');
  }
  targets() {
    if (this.stage === 1) { const c = this.car; return [{ x: c.x, z: c.z, y: c.y, r: 3, color: 0xff6a4d, label: '黑色雷蹄' }]; }
    if (this.stage === 2) return [{ x: this.box.x, z: this.box.z, r: 2.5, color: GOLD, label: '工具箱' }];
    if (this.stage === 3) return [{ x: this.shop.x, z: this.shop.z, r: 4.5, color: GOLD, label: '快喷车行' }];
    return [];
  }
  update(dt) {
    const G = this.G, p = G.playerPos;
    if (this.stage === 1) {
      const car = this.car;
      this.timer -= dt;
      this.text = G.playerCar ? `撞停黑色雷蹄（车况 ${hpPct(car)}%）` : '上车，追那辆黑色雷蹄！';
      const r = chaseCheck(G, car, this.st, dt, 340);
      if (r === 'stopped') {
        bail(G, car);
        const s = Math.sin(car.h), c = Math.cos(car.h), o = car.t.wid / 2 + 1.8;
        this.box = { x: car.x - c * o, z: car.z + s * o };
        this.stage = 2; this.timer = null; this.text = '捡回海伯的工具箱';
        G.sfx.blip();
        G.hud.say([['打手', '别撞了别撞了！工具箱还你！']]);
        return;
      }
      if (r === 'lost') return this.M.fail('跟丢了，工具箱被他们带走了');
      if (this.timer <= 0) return this.M.fail('让他们跑掉了');
    } else if (this.stage === 2) {
      if (near(p, this.box, G.playerCar ? 6.5 : 2.8)) {
        this.stage = 3; this.timer = 120; this.text = '把工具箱送回快喷车行';
        G.sfx.cash();
        G.hud.toast('拿回了工具箱');
      }
    } else if (this.stage === 3) {
      this.timer -= dt;
      if (this.timer <= 0) return this.M.fail('海伯等急了');
      if (near(p, this.shop, G.playerCar ? 8.5 : 4.5)) {
        this.stage = 4; this.timer = null; this.text = '海伯在说话';
        G.hud.say([
          ['海伯', '好样的！工具一件不少。'],
          ['海伯', '隔壁那间车库一直空着，钥匙给你，以后车就停那儿。'],
          ['海伯', '不过大飞不会就这么算了……你去街上打听打听，他到底在搞什么鬼。'],
        ], () => { G.garage.grant(); this.M.win(800, '拿到了车库钥匙'); });
      }
    }
  }
  cleanup() { releaseCar(this.car); }
}

// 第三章 · 街头的消息：和小雷赛一圈，赢了他才肯说
class Ch3 {
  constructor(M) {
    this.M = M; this.G = M.G;
    const G = this.G;
    this.g = M.givers.find(o => o.id === 'race');
    this.stage = 0; this.timer = null; this.text = '听小雷说';
    G.hud.say([
      ['小雷', '想打听大飞的事？街上的消息可不白给。'],
      ['小雷', '跟我跑一圈。赢了，我知道的全告诉你；输了嘛……你请我喝一个月汽水。'],
      ['你', '来吧。'],
    ], () => this.begin());
  }
  begin() {
    const G = this.G, car = (this.car = G.playerCar);
    if (!car) return this.M.fail('得开着车才能跟小雷比');
    const R = raceWalk(car.x, car.z, 9);
    if (!R || R.cps.length < 9) return this.M.fail('这里没法比赛，换个地方再来');
    this.cps = R.cps;
    // 起跑线：起点路口出来第一段路上、过了斑马线 6 米，两辆车并排（小雷在外侧）
    const net = NET, e0 = R.first.e, d0 = R.first.dir;
    const t0 = net.clear(e0, d0 > 0) + 6, S = net.lanePt(e0, d0, t0, 0), h = S.h;
    const dx = S.tx, dz = S.tz, rx = -dz, rz = dx, bx = S.x, bz = S.z;
    for (const c of G.cars.slice()) {
      if (c === car || c.mission || c.kind === 'owned') continue;
      if (d2(c.x, c.z, bx + dx * 15, bz + dz * 15) < 34 * 34) G.removeCar(c);
    }
    Object.assign(car, { x: bx + rx * 0.9, z: bz + rz * 0.9, y: S.y, h, vx: 0, vz: 0, vy: 0, av: 0, grounded: true });
    car.sync();
    G.flash();
    G.cam.yaw = h;
    this.rival = spawnRunner(G, { x: bx + rx * 4.6, z: bz + rz * 4.6, h, y: S.y }, 'kestrel', 0xff6a4d, LOOK.lei, {
      mode: 'race', fast: 23.5, hold: true, route: this.cps.map(c => c.n),
    });
    this.g.char.visible = false;
    let total = e0.len - t0;
    for (let k = 1; k < this.cps.length; k++) total += dist(this.cps[k - 1].x, this.cps[k - 1].z, this.cps[k].x, this.cps[k].z);
    this.timer = Math.round(total / 14 + 16);
    this.k = 0; this.rk = 0; this.count = 3.2;
    G.raceHold = true;
    this.stage = 1; this.text = '准备…';
  }
  targets() {
    if (this.stage !== 1 && this.stage !== 2) return [];
    const out = [], c = this.cps[this.k], n = this.cps[this.k + 1];
    if (c) out.push({ x: c.x, z: c.z, r: 8, color: 0xff6a4d, label: this.k === this.cps.length - 1 ? '终点' : '检查点' });
    if (n) out.push({ x: n.x, z: n.z, r: 8, small: true });
    return out;
  }
  update(dt) {
    const G = this.G;
    if (this.stage === 1) {
      const before = Math.ceil(this.count);
      this.count -= dt;
      const now = Math.ceil(this.count);
      if (now !== before && now > 0) { G.hud.banner(String(now), '', '#ff6a4d', 0.8); G.sfx.blip(); }
      if (this.count <= 0) {
        G.raceHold = false; if (this.rival.ai) this.rival.ai.hold = false;
        G.hud.banner('冲！', '', '#ffcf4a', 0.9); G.sfx.star();
        this.stage = 2;
      }
      return;
    }
    if (this.stage !== 2) return;
    const car = this.car, rv = this.rival, cps = this.cps;
    if (G.playerCar !== car) return this.M.fail('你离开了赛车');
    this.timer -= dt;
    if (this.timer <= 0) return this.M.fail('没在时限内跑完');
    if (this.rk < cps.length && near(rv, cps[this.rk], 13)) this.rk++;
    if (near(car, cps[this.k], 10)) {
      this.k++;
      G.sfx.blip();
      if (this.k >= cps.length) {
        this.stage = 3; this.timer = null; this.text = '小雷在说话';
        G.hud.say([
          ['小雷', '行啊你！说话算话。'],
          ['小雷', '大飞今晚要从旧港七号仓运走一车东西，老K一直盯着那批货。'],
          ['小雷', '去找老K吧，没人比他更想给大飞捣乱。'],
        ], () => this.M.win(1000, '赢下了和小雷的比赛'));
        return;
      }
    }
    if (this.rk >= cps.length) return this.M.fail('小雷先冲过了终点');
    // 跟车：小雷领先太多就稍微收着点，落后就拼一把
    const lead = this.rk - this.k + (dist(car.x, car.z, cps[this.k].x, cps[this.k].z) - dist(rv.x, rv.z, cps[Math.min(this.rk, cps.length - 1)].x, cps[Math.min(this.rk, cps.length - 1)].z)) / 64;
    if (rv.ai) rv.ai.rubber = clamp(1 - lead * 0.07, 0.8, 1.15);
    this.text = `赢过小雷：检查点 ${this.k + 1}/${cps.length}` + (lead > 0.3 ? '（小雷领先）' : lead < -0.3 ? '（你领先）' : '');
  }
  cleanup() {
    this.G.raceHold = false;
    if (this.rival) releaseCar(this.rival);
    this.g.char.visible = true;
  }
}

// 第四章 · 七号仓：从旧港偷出大飞的厢车，开给老K
class Ch4 {
  constructor(M) {
    this.M = M; this.G = M.G;
    const G = this.G, D = DOCK_POS;
    this.k = M.givers.find(o => o.id === 'heist');
    this.dest = { x: this.k.x - 4.5, z: this.k.z };
    this.truck = new Car(G.scene, 'hauler', 0x2b2b30);
    // 厢车停在仓库门口，车头朝着堆场中间那条出去的路
    this.truck.reset(D.x + 1.5, D.z - 7, Math.PI / 2);
    this.truck.kind = 'mission'; this.truck.mission = true;
    G.cars.push(this.truck);
    this.thugs = [];
    for (const [ox, oz] of [[3, 2.5], [-6, -10]]) {
      const ch = new Char(LOOK.thug, 'thug');
      ch.place(D.x + ox, D.z + oz, 0);
      ch.state = 'idle';
      if (G.people.alloc(ch)) { G.chars.push(ch); this.thugs.push(ch); }
    }
    this.hunters = [];
    this.stage = 0; this.timer = null; this.text = '听老K说';
    G.hud.say([
      ['老K', '小雷都跟我说了。大飞那辆厢车里，装着他骗保的账本，还有一堆赃车零件。'],
      ['老K', '车就停在旧港七号仓门口，两个打手看着。把车给我开回来。'],
      ['老K', '一动那辆车警报就会响，警察和大飞的人都会追你——撑住。'],
    ], () => { this.stage = 1; this.text = '去旧港七号仓，偷走大飞的厢车'; });
  }
  targets() {
    const t = this.truck;
    if (this.stage === 1 || (this.stage === 2 && this.G.playerCar !== t)) return [{ x: t.x, z: t.z, y: t.y, r: 3.2, color: 0xb97cff, label: '大飞的厢车' }];
    if (this.stage === 2) return [{ x: this.dest.x, z: this.dest.z, r: 6, color: 0xb97cff, label: '老K' }];
    return [];
  }
  spawnHunter() {
    const G = this.G, p = G.playerPos;
    const spot = roadSpot(G, p.x, p.z, 70, 140);
    if (!spot) return;
    const h = spawnRunner(G, spot, 'thunder', 0x2b2b30, LOOK.thug, { mode: 'hunt', fast: 24 });
    addRider(G, h, LOOK.thug2);
    this.hunters.push(h);
  }
  update(dt) {
    const G = this.G, p = G.playerPos, t = this.truck;
    // 打手盯着走近的人
    for (const ch of this.thugs) if (ch.state === 'idle' && d2(ch.x, ch.z, p.x, p.z) < 900) ch.h = Math.atan2(p.x - ch.x, p.z - ch.z);
    if (this.stage === 0) return;
    if (t.dead || !t.active) return this.M.fail('厢车毁了，账本也烧没了');
    if (this.stage === 1) {
      if (G.playerCar !== t) return;
      this.stage = 2; this.timer = 180; this.hunterT = 4; this.waves = 0;
      G.setWanted(Math.max(G.wanted, 2));
      for (const ch of this.thugs) { ch.kind = 'ped'; flee(ch, p.x, p.z, rand(5, 8)); }
      G.hud.say([['打手', '有人偷车！快叫兄弟们！']]);
      G.hud.toast('警报响了！把厢车开到老K那里', 'warn');
      return;
    }
    if (this.stage !== 2) return;
    this.timer -= dt;
    if (this.timer <= 0) return this.M.fail('老K等不及走了');
    this.hunterT -= dt;
    const alive = this.hunters.filter(h => h.active && !h.dead && h.ai);
    if (this.hunterT <= 0 && alive.length < 1 && this.waves < 3) { this.spawnHunter(); this.waves++; this.hunterT = rand(25, 40); }
    this.text = G.playerCar === t ? '把厢车开到老K那里' : '回到厢车上';
    if (G.playerCar === t && near(t, this.dest, 10) && t.speed < 4) {
      this.stage = 3; this.timer = null; this.text = '老K在说话';
      G.pc.exit(true);
      G.hud.say([
        ['老K', '哈！账本果然在里面，这下大飞麻烦大了。'],
        ['老K', '不过光有账本还不够，得有人站出来作证。听说有个保险调查员，一直在查他。'],
      ], () => this.M.win(1500, '老K拿到了大飞的账本'));
    }
  }
  cleanup() {
    const G = this.G;
    releaseCar(this.truck);
    for (const h of this.hunters) releaseCar(h);
    for (const ch of this.thugs) {
      if (!G.chars.includes(ch)) continue;
      ch.kind = 'ped';
      if (ch.state === 'idle') resumeWalk(ch, G.W.blocks);
      G.peds.peds.push(ch);
    }
  }
}

// 第五章 · 证人：载着保险调查员阿梅去报社，路上大飞的人会来撞车
class Ch5 {
  constructor(M) {
    this.M = M; this.G = M.G;
    const G = this.G;
    this.g = M.givers.find(o => o.id === 'takedown');
    this.dest = G.W.places.paper;
    this.car = G.playerCar;
    const ch = (this.pass = new Char(LOOK.mei, 'passenger'));
    ch.state = 'seated'; ch.car = this.car; ch.seatSide = -1;
    if (G.people.alloc(ch)) G.chars.push(ch);
    this.g.char.visible = false;
    G.sfx.door();
    this.hunters = []; this.away = 0; this.waves = 0; this.spawnT = 6;
    this.stage = 1; this.timer = null; this.text = '把阿梅送到晚霞日报社';
    G.hud.say([
      ['阿梅', '你就是老K说的那个人？我查了大飞三年，证据全在这个本子里。'],
      ['阿梅', '他的人一直盯着我。送我去天际中心的晚霞日报社，记者在那儿等。'],
      ['阿梅', '路上肯定有人来撞车，别停下来。'],
    ]);
  }
  targets() {
    if (this.stage !== 1) return [];
    if (this.G.playerCar !== this.car) return [{ x: this.car.x, z: this.car.z, y: this.car.y, r: 3, color: 0xff5fa2, label: '你的车' }];
    return [{ x: this.dest.x, z: this.dest.z, r: 6, color: 0xff5fa2, label: '晚霞日报社' }];
  }
  update(dt) {
    const G = this.G, car = this.car;
    if (this.stage !== 1) return;
    if (!car || car.dead || !car.active) return this.M.fail('车毁了，阿梅受了伤');
    if (G.playerCar !== car) {
      this.away += dt;
      this.text = '快回到车上！阿梅还在车里';
      if (this.away > 25) return this.M.fail('阿梅等不到你，自己走了');
    } else { this.away = 0; this.text = '把阿梅送到晚霞日报社'; }
    // 大飞的人：最多同时两辆，一共四波
    this.spawnT -= dt;
    const alive = this.hunters.filter(h => h.active && !h.dead && h.ai);
    if (this.spawnT <= 0 && alive.length < 2 && this.waves < 4) {
      const p = G.playerPos, spot = roadSpot(G, p.x, p.z, 80, 150);
      if (spot) { this.hunters.push(spawnRunner(G, spot, pick2(), 0x2b2b30, LOOK.thug, { mode: 'hunt', fast: 23 })); this.waves++; }
      this.spawnT = rand(12, 20);
    }
    if (G.playerCar === car && near(car, this.dest, 10) && car.speed < 3) {
      if (alive.some(h => dist(h.x, h.z, car.x, car.z) < 80)) { G.prompt = '后面还有人跟着，先把他们甩开！'; return; }
      this.stage = 2; this.text = '阿梅在说话';
      const ch = this.pass, s = Math.sin(car.h), c = Math.cos(car.h), o = car.t.wid / 2 + 0.6, k = this.dest.kiosk;
      ch.car = null;
      ch.place(car.x - c * o, car.z + s * o, car.h);
      Object.assign(ch, { visible: true, state: 'goto', gotoSpd: 1.7, tx: k.x - 1.5, tz: k.z });
      ch.onArrive = () => { ch.state = 'idle'; ch.speed = 0; };
      G.sfx.door();
      G.hud.say([
        ['阿梅', '谢谢你。明天的头版，就是大飞。'],
        ['阿梅', '不过他要是先听到风声，肯定会跑……你最好回去跟海伯商量一下。'],
      ], () => this.M.win(2000, '证据送到了报社'));
    }
  }
  cleanup() {
    const G = this.G, ch = this.pass;
    if (G.chars.includes(ch)) {
      if (ch.state === 'seated' && ch.car) {
        const c0 = ch.car, s = Math.sin(c0.h), c = Math.cos(c0.h), o = c0.t.wid / 2 + 0.6;
        ch.car = null; ch.place(c0.x - c * o, c0.z + s * o, c0.h); ch.visible = true;
        resumeWalk(ch, G.W.blocks);
      }
      ch.kind = 'ped';
      G.peds.peds.push(ch);
    }
    for (const h of this.hunters) releaseCar(h);
    this.g.char.visible = true;
  }
}
const pick2 = () => (Math.random() < 0.6 ? 'thunder' : 'lumen');

// 第六章 · 晚霞之后：大飞开着红色雷蹄往东郊逃，在他出城之前拦下他
class Ch6 {
  constructor(M) {
    this.M = M; this.G = M.G;
    const G = this.G;
    this.stage = 0; this.timer = null; this.text = '听海伯说'; this.st = {};
    G.hud.say([
      ['海伯', '报纸登出来了！警察满城在找大飞。'],
      ['海伯', '可他开着那辆红色雷蹄往东郊跑了——出了城，就再也抓不到他了。'],
      ['海伯', '年轻人，旧港的老街坊就靠你了。'],
      ['你', '他跑不掉。'],
    ], () => this.begin());
  }
  begin() {
    const G = this.G, p = G.playerPos;
    const spot = roadSpot(G, p.x, p.z, 70, 120, p, x => x < 700) || roadSpot(G, p.x, p.z, 50, 200);
    if (!spot) return this.M.fail('附近找不到大飞');
    this.boss = spawnRunner(G, spot, 'thunder', 0xd8322a, LOOK.boss, {
      mode: 'flee', fast: 19, flee: G.playerPos, goal: NET.exit,
    });
    this.boss.takeMul = 2.5;
    addRider(G, this.boss, LOOK.thug);
    this.escortT = 8;
    this.stage = 1;
    G.hud.toast('大飞往东边跑了，追！', 'warn');
  }
  targets() {
    if (this.stage !== 1) return [];
    const c = this.boss;
    return [{ x: c.x, z: c.z, y: c.y, r: 3, color: 0xff6a4d, label: '大飞' }];
  }
  update(dt) {
    const G = this.G;
    if (this.stage !== 1) return;
    const car = this.boss;
    this.text = G.playerCar ? `拦下大飞的红色雷蹄（车况 ${hpPct(car)}%）` : '上车，追上大飞！';
    this.escortT -= dt;
    if (this.escortT <= 0 && !this.escort) {
      const p = G.playerPos, spot = roadSpot(G, p.x, p.z, 70, 130);
      if (spot) this.escort = spawnRunner(G, spot, 'lumen', 0x2b2b30, LOOK.thug, { mode: 'hunt', fast: 23 });
      this.escortT = 99;
    }
    const r = chaseCheck(G, car, this.st, dt, 420);
    if (r === 'stopped') {
      bail(G, car);
      this.stage = 2; this.text = '…';
      G.sfx.star();
      G.hud.say([
        ['大飞', '你……你到底是什么人？！'],
        ['你', '晚霞湾的街坊。'],
        ['广播', '本台消息：地产商大飞涉嫌巨额骗保，今晚在东郊落网。旧港改建计划宣布取消。'],
      ], () => this.M.win(5000, '大飞落网，旧港保住了'));
      return;
    }
    if (r === 'lost') return this.M.fail('跟丢了，大飞跑了');
    // 东郊公路开到快尽头（路障外面有条土路能绕出去）就算他跑掉了
    if (car.x > 1240) return this.M.fail('大飞逃出了城');
  }
  cleanup() {
    releaseCar(this.boss);
    releaseCar(this.escort);
  }
}

export const CHAPTERS = [
  { title: '初到晚霞湾', at: 'haibo', K: Ch1 },
  { title: '被砸的车行', at: 'haibo', K: Ch2, car: true },
  { title: '街头的消息', at: 'race', K: Ch3, car: true },
  { title: '七号仓', at: 'heist', K: Ch4 },
  { title: '证人', at: 'takedown', K: Ch5, car: true },
  { title: '晚霞之后', at: 'haibo', K: Ch6, car: true },
  ...ACT2,
];

export class Story {
  constructor(G) {
    this.G = G;
    this.cool = 0; this.endT = 0; this.hintT = 0; this.tries = 0; this.lastN = 0; this.ringT = 14;
    const H = G.W.places.haibo;
    const ch = (this.haibo = new Char(LOOK.haibo, 'giver'));
    ch.place(H.x, H.z, H.h);
    ch.state = 'idle';
    if (G.people.alloc(ch)) G.chars.push(ch);
    // 老张在旧港渔码头的栈桥边上
    this.bar = null;
    this.pier = { x: -63.3, z: 876.6, h: Math.PI / 2 };
    const zh = (this.zhang = new Char(CAST.zhang, 'giver')); zh.place(this.pier.x, this.pier.z, this.pier.h); zh.state = 'idle'; if (G.people.alloc(zh)) G.chars.push(zh);
  }
  // 莺姐的酒馆：离海伯最近的那家夜莺酒馆，柜台后面站的是她（店铺建好以后由 main.js 叫一次）
  settle() {
    const H = this.G.W.places.haibo, G = this.G;
    this.bar = G.rooms.shops.filter(o => o.key === 'bar').reduce((a, o) => (d2(o.x, o.z, H.x, H.z) < d2(a.x, a.z, H.x, H.z) ? o : a));
    this.bar.look = CAST.ying; this.bar.who = '莺姐';
  }
  // 莺姐柜台前面站人的地方；店还没打开（离得远）就先指着门口
  counter(label) {
    const o = this.bar; if (!o.serve) return { x: o.x - o.nx * 1.2, z: o.z - o.nz * 1.2, r: 1.5, color: GOLD, label };
    const [x, z] = toWorld(o, o.serve[0], o.serve[1]); return { x, z, y: o.base + 0.04, r: 0.62, low: 0.6, color: GOLD, label };
  }
  get save() { return this.G.save.story; }
  get done() { return this.save.ch > CHAPTERS.length; }
  // 当前章节的开始地点（没有可开始的章节时返回 null）
  marker() {
    if (this.done || this.cool > 0) return null;
    const n = this.save.ch, C = CHAPTERS[n - 1];
    if (C.at === 'haibo') { const H = this.G.W.places.haibo; return { n, title: C.title, x: H.x, z: H.z, giver: null }; }
    if (C.at === 'bar') { const q = this.counter(); return { n, title: C.title, x: q.x, y: q.y, z: q.z, low: q.low, giver: null, foot: 1.9 }; }
    if (C.at === 'pier') return { n, title: C.title, x: this.pier.x, z: this.pier.z, giver: null, foot: 3.4 };
    const g = this.G.missions.givers.find(o => o.id === C.at);
    return { n, title: C.title, x: g.x, z: g.z, giver: g.id };
  }
  update(dt) {
    const G = this.G, H = G.W.places.haibo, ch = this.haibo, p = G.playerPos;
    this.cool -= dt;
    // 海伯站回原位，面朝走近的玩家
    if (ch.state === 'idle') {
      if (d2(ch.x, ch.z, H.x, H.z) > 2.25) ch.place(H.x, H.z, H.h);
      ch.h = d2(p.x, p.z, H.x, H.z) < 400 ? Math.atan2(p.x - H.x, p.z - H.z) : H.h;
    }
    const zh = this.zhang, Z = this.pier; if (zh.state === 'idle') { if (d2(zh.x, zh.z, Z.x, Z.z) > 2.25) zh.place(Z.x, Z.z, Z.h); zh.h = d2(p.x, p.z, Z.x, Z.z) < 200 ? Math.atan2(p.x - Z.x, p.z - Z.z) : Z.h; }
    if (this.endT > 0) { this.endT -= dt; if (this.endT <= 0) { if (this.done) G.hud.banner('晚霞湾 · 主线完成', '谢谢游玩！城市还在，想去哪就去哪。', '#fff1c0', 6.5); else G.hud.banner('第一幕 · 完', '旧港保住了。可是海上的事，才刚开头。', '#fff1c0', 6); } }
    // 第一幕打完了的老存档：海伯打个电话过来，免得不知道还有下文
    if (this.save.ch === ACT1 + 1 && !G.missions.active && G.state === 'play' && !this.rung && this.endT <= 0 && !G.hud.talking && (this.ringT -= dt) <= 0) { this.rung = true; for (const t of [0, 0.62]) for (let i = 0; i < 4; i++) G.sfx.tone(i % 2 ? 1108 : 880, 0.07, 0.06, 'square', t + i * 0.08); G.hud.say([['海伯（电话）', '有空来我这儿一趟。昨天夜里出了点事，电话里说不方便。']]); }
    if (this.hintT > 0) {
      this.hintT -= dt;
      if (this.hintT <= 0 && !this.done) { const at = CHAPTERS[this.save.ch - 1].at; G.hud.toast(`下一章：去找${WHO[at]}${WHERE[at] || '（地图上的白色光柱）'}`); }
    }
  }
  start(M, mk) {
    const G = this.G, C = CHAPTERS[mk.n - 1];
    if (C.car && (!G.playerCar || G.playerCar.isBoat)) { G.hud.toast(`${WHO[C.at]}：开辆车来再说。`, 'warn'); M.cool = 2; return; }
    M.giver = { id: 'story', name: C.title, color: GOLD, n: mk.n };
    this.tries = this.lastN === mk.n ? this.tries + 1 : 0; this.lastN = mk.n;
    M.active = new C.K(M, this);
    if (!M.active) return;
    G.hud.banner(`第${CN[mk.n]}章`, C.title, '#fff1c0', 3);
    G.sfx.blip();
  }
  complete(reward, msg) {
    const G = this.G, n = this.save.ch, C = CHAPTERS[n - 1];
    this.save.ch = n + 1; this.lastN = 0; this.tries = 0;
    G.addMoney(reward);
    G.hud.banner(`第${CN[n]}章完成`, `「${C.title}」${msg}  +$${reward.toLocaleString('en-US')}`, '#fff1c0', 4.2);
    G.sfx.win();
    this.cool = 6;
    if (n === ACT1) { this.endT = 4.6; this.ringT = 26; G.achieve('story'); }
    else if (n >= CHAPTERS.length) { this.endT = 4.6; G.achieve('tide'); }
    else this.hintT = 5;
    G.persist();
  }
  // 暂停菜单里显示的进度
  status() {
    if (this.done) return '主线已完成：潮爷没了，旧港保住了';
    const n = this.save.ch;
    return `主线进度：第 ${n} / ${CHAPTERS.length} 章「${CHAPTERS[n - 1].title}」· 去找${WHO[CHAPTERS[n - 1].at]}`;
  }
}
