// 房产：八处能买下来住的房子，几门能收钱的小生意。
// 房子的大门口按 E：先进去看房，或者直接买下。买了以后进门是真的 3D 房间（tools/blender/rooms/homes.py 导出，models/rooms/h_*.bin），
// 摆在那栋楼真实的那一层、朝着真实的方向，窗外就是真的城市。家里能睡觉（存档、回血、换时间）、换衣服、去枪柜补子弹；门外有自己的车位。
import { toWorld, toLocal, inHome, roomCircle, HOME, FLOOR } from './indoor.js';
import { frontPt } from './shops.js';
import { wardrobe } from './goods.js';
import { WEAPONS, W_LIST } from './weapons.js';
import { HOMES, BIZ, DAY } from './homesite.js';
import { d2 } from './util.js';

const $ = id => document.getElementById(id);
const cn = n => '$' + Math.round(n).toLocaleString('en-US');
const NRM4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export class Estate {
  constructor(G) {
    this.G = G; this.at = null; this.trip = null; this.last = -1;
    const L = G.W.L;
    this.homes = HOMES.map(o => this.site(o, L)).filter(Boolean);
    this.by = Object.fromEntries(this.homes.map(h => [h.id, h]));
  }
  get data() { return this.G.save.prop; }
  owns(id) { return this.data.homes.includes(id); }
  get slots() { return this.data.homes.reduce((n, id) => n + (this.by[id] ? this.by[id].cars : 0), 0); }

  // 这处房子的大门、窗户、车位都在哪
  site(o, L) {
    const h = Object.assign({}, o); let c, n;      // c 窗户那面墙的中点；n 往屋里的方向
    if (o.at) {
      const all = [...L.bld.tower, ...L.bld.normal], b = all.reduce((a, q) => (d2(q.x, q.z, o.at[0], o.at[1]) < d2(a.x, a.z, o.at[0], o.at[1]) ? q : a)), [fx, fz] = NRM4[o.at[2]];
      n = [-fx, -fz]; c = [b.x + fx * (b.w / 2 - 0.12) + fz * o.at[4], b.z + fz * (b.d / 2 - 0.12) + fx * o.at[4]]; h.base = o.at[3];
      const f = o.door[0], [nx, nz] = NRM4[f], ds = L.doors.filter(q => q.b === b && q.fid === f).map(q => frontPt(b, f, q.a0, 0)).sort((p, q) => d2(p[0], p[1], o.door[1], o.door[2]) - d2(q[0], q[1], o.door[1], o.door[2]));
      const d = ds.length && !o.gate ? ds[0] : [o.door[1], o.door[2]];
      h.out = { x: d[0] + nx * (o.gate ? 1.1 : 0.95), z: d[1] + nz * (o.gate ? 1.1 : 0.95), y: b.base, h: Math.atan2(nx, nz) };
    } else if (o.house) {
      const b = L.bld.house.reduce((a, q) => (d2(q.x, q.z, o.house[0], o.house[1]) < d2(a.x, a.z, o.house[0], o.house[1]) ? q : a)), s = b.hs, [fx, fz] = NRM4[s.fid];
      n = [-fx, -fz]; c = [s.x + fx * (s.FD / 2 - 0.15), s.z + fz * (s.FD / 2 - 0.15)]; h.base = 0.62;
      h.out = { x: s.step[0] + fx * 0.6, z: s.step[1] + fz * 0.6, y: 0.15, h: Math.atan2(fx, fz) };
      const D = s.drive || s.path; h.park = { x: (D.x0 + D.x1) / 2 + fx * 1.2, z: (D.z0 + D.z1) / 2 + fz * 1.2, y: 0.15, h: Math.atan2(fx, fz) };
    } else {
      const v = L.hill.villas.reduce((a, q) => { const A = a.P.at(0, 0), Q = q.P.at(0, 0); return d2(Q[0], Q[1], ...o.villa) < d2(A[0], A[1], ...o.villa) ? q : a; }), M = v.M, a = v.P.at(0, 0), r = v.P.at(0, -1);
      n = [Math.round(a[0] - r[0]), Math.round(a[1] - r[1])]; c = v.P.at((M.rear[0] + M.rear[1]) / 2, -M.D / 2 + 0.25); h.base = v.y + 0.12;
      const e = v.P.at(...M.entry), dr = v.P.at(M.drive[0], M.drive[1] + 4.5);
      h.out = { x: e[0] + n[0] * 1.0, z: e[1] + n[1] * 1.0, y: v.y, h: Math.atan2(n[0], n[1]) }; h.park = { x: dr[0], z: dr[1], y: v.y, h: Math.atan2(n[0], n[1]) };
    }
    h.nx = n[0]; h.nz = n[1]; h.ax = -n[1]; h.az = n[0]; h.cx = c[0]; h.cz = c[1]; h.home = true; h.key = h.kind; h.name = o.n;
    if (h.park && h.park.y === undefined) h.park.y = 0;
    return h;
  }

  // ---------- 买 ----------
  buyHome(id) {
    const G = this.G, D = this.data;
    if (this.owns(id)) return;
    D.homes.push(id); if (!D.last) D.last = id;
    G.garage.fit(); G.achieve('homeowner'); if (id === 'pent') G.achieve('skyhigh');
    G.hud.toast(`${this.by[id].n}是你的了！车位多了 ${this.by[id].cars} 个`, 'ach'); G.persist();
  }
  // 给商店面板、手机用的条目
  goods(kind) {
    if (kind === 'biz') return BIZ.map(b => ({ n: b.n, p: b.p, firm: true, d: b.d, fx: `每天到账 ${cn(b.day)}（一天大约 10 分钟）`, tab: '生意', have: () => (this.data.biz.includes(b.id) ? '是你的' : ''), no: () => (this.data.biz.includes(b.id) ? '已经是你的了' : ''), verb: () => '买下', buy: G => { this.data.biz.push(b.id); G.persist(); return '合同签好了，钱会按天打给你'; } }));
    return this.homes.map(h => ({ n: h.n, p: h.p, firm: true, d: h.d, fx: `${h.area} · ${h.m2} 平米 · ${h.cars} 个车位 · 窗外：${h.see}`, tab: '住宅', have: () => (this.owns(h.id) ? '你的家' : ''), no: () => (this.owns(h.id) ? '已经是你的了' : ''), verb: () => '买下', buy: G => { this.buyHome(h.id); G.nav.setWaypoint(h.out.x, h.out.z); return '钥匙给你，地址标在导航上了'; } })).concat(this.goods('biz'));
  }

  // ---------- 进门、出门 ----------
  enter(h, quick) {
    const G = this.G; if (this.trip) return;
    G.busy = true; $('fade').classList.add('on'); this.trip = { t: quick ? 0.5 : 0, h, in: true, ready: false };
    G.rooms.fetch(h.key).then(() => { if (this.trip) this.trip.ready = true; }, () => { this.trip = null; G.busy = false; $('fade').classList.remove('on'); G.hud.toast('门锁坏了，过一会儿再来', 'warn'); });
    if (!quick) { G.sfx.door(); if (h.base > 6) { G.sfx.tone(880, 0.5, 0.05, 'sine', 0.55); G.sfx.tone(660, 0.7, 0.05, 'sine', 0.75); } }
  }
  leave() { const G = this.G; if (this.trip || !this.at) return; G.busy = true; $('fade').classList.add('on'); G.sfx.door(); this.trip = { t: 0, h: this.at, in: false, ready: true }; }
  // 马上出去（复活、旅行、被抓时）：不用淡入淡出
  drop() { if (!this.at) return; this.at = null; HOME.o = null; this.G.rooms.leaveHome(); }
  moving(dt) {
    const G = this.G, T = this.trip; T.t += dt;
    if (T.done) { if (T.t > 0.25) { this.trip = null; G.busy = false; $('fade').classList.remove('on'); } return; }
    if (T.t < 0.55 || !T.ready) return;
    const h = T.h; T.done = true; T.t = 0;
    if (T.in) {
      if (this.at !== h) { this.drop(); G.rooms.goHome(h); this.at = h; HOME.o = h; }      // 万一已经在别的屋里：先把那间收掉
      const [X, Y, a] = h.spot.in, r = a * Math.PI / 180, lx = -Math.sin(r), ly = Math.cos(r), q = { x: 0, z: 0 }; let [x, z] = toWorld(h, X, Y); const hd = Math.atan2(h.ax * lx + h.nx * ly, h.az * lx + h.nz * ly);
      // 从门口往里走一步，背后留点地方给镜头
      [q.x, q.z] = toWorld(h, X + lx * 0.75, Y + ly * 0.75); if (roomCircle(HOME, q, 0.32, h.base + FLOOR) <= 0) { x = q.x; z = q.z; }
      G.pc.spawn(x, z, hd); G.player.y = h.base + FLOOR; G.cam.yaw = hd; G.cam.pitch = 0.12; G.cam.blend = 1; G.cam.vk = 0;
      if (this.owns(h.id)) { this.data.last = h.id; G.persist(); }
    } else {
      const o = h.out; this.drop();
      G.pc.spawn(o.x, o.z, o.h); G.player.y = o.y; G.cam.yaw = o.h; G.cam.pitch = 0.2; G.cam.blend = 1; G.cam.vk = 0;
    }
  }
  sleep() {
    const G = this.G, night = G.time >= 20 || G.time < 5;
    G.busy = true; $('fade').classList.add('on'); this.nap = { t: 0, to: night ? 7.5 : (G.time + 8) % 24 };
  }
  napping(dt) {
    const G = this.G, N = this.nap; N.t += dt;
    if (N.t > 1.1 && !N.done) {
      N.done = true; G.time = N.to; G.playerHP = 100; G.weather.roll && G.weather.roll(); this.data.last = this.at.id; G.persist();
      for (const k of ['drunk']) G.buff[k] = 0;
    }
    if (N.t > 1.7) { this.nap = null; G.busy = false; $('fade').classList.remove('on'); G.hud.toast(`睡醒了，${String(Math.floor(G.time)).padStart(2, '0')}:${String(Math.floor(G.time % 1 * 60)).padStart(2, '0')}。进度存好了`); }
  }
  // 枪柜：有的枪都补满子弹，一天一次
  arm() {
    const G = this.G, day = Math.floor(G.clock / DAY);
    if (this.armed === day) { G.hud.toast('今天补过了，明天再来', 'warn'); G.sfx.blip(); return; }
    let n = 0;
    for (const id of W_LIST) { const q = WEAPONS[id]; if (q.kind === 'gun' && q.max && G.arms.has(id) && G.arms.ammo(id).a < q.max) { G.arms.give(id, q.max, true); n++; } }
    if (!n) { G.hud.toast('子弹都是满的'); G.sfx.blip(); return; }
    this.armed = day; G.hud.toast('枪柜：子弹补满了'); G.sfx.thud(); G.persist();
  }

  // ---------- 每帧 ----------
  update(dt, ctl) {
    const G = this.G, p = G.player;
    if (this.trip) { this.moving(dt); return; }
    if (this.nap) { this.napping(dt); return; }
    // 生意到账
    const D = this.data;
    if (D.biz.length && G.state === 'play' && (D.acc += dt) >= DAY) { D.acc = 0; const n = BIZ.reduce((a, b) => a + (D.biz.includes(b.id) ? b.day : 0), 0); G.addMoney(n); G.sfx.cash(); G.hud.toast(`生意到账 ${cn(n)}`); G.persist(); }
    // 不管是怎么离开的（打车、被带走、复活）：人不在屋里了就把屋子收掉
    if (this.at && (G.playerCar || !HOME.o || !inHome(p.x, p.z, p.y, 1))) { this.drop(); return; }
    if (G.busy || G.state !== 'play' || G.playerCar || G.hud.talking || G.claimed || G.prompt || p.state !== 'player' || p.swim) return;
    const E = G.touchHint('E');
    if (this.at) {
      // 门、床、衣柜、枪柜：离哪个最近就是哪个
      const h = this.at, [X, Y] = toLocal(h, p.x, p.z), own = this.owns(h.id); let k = '', bd = 1.2;
      for (const n of ['in', 'bed', 'ward', 'arms']) { const s = h.spot[n], d = s ? Math.hypot(X - s[0], Y - s[1]) : 9; if (d < bd) { bd = d; k = n; } }
      if (k === 'in') {
        G.prompt = own ? `${E}出门` : `${E}出去，或者买下这里（${cn(h.p)}）`;
        if (ctl.action) { if (own) this.leave(); else this.offer(h, true); }
      } else if (k && !own) G.prompt = { bed: '样板床，买下来才能睡', ward: '衣柜是空的，买下来就能放你的衣服', arms: '枪柜，买下来就归你用' }[k];
      else if (k === 'bed') {
        if (G.wanted >= 1) G.prompt = '外面还在找你，睡不着';
        else { G.prompt = `${E}睡一觉（回满血、存进度）`; if (ctl.action) { G.sfx.door(); this.sleep(); } }
      } else if (k === 'ward') { G.prompt = `${E}换衣服`; if (ctl.action) this.dress(h); }
      else if (k === 'arms') { G.prompt = `${E}补满子弹`; if (ctl.action) this.arm(); }
      return;
    }
    if (p.y > 80) return;
    for (const h of this.homes) {
      if (d2(p.x, p.z, h.out.x, h.out.z) > 2.6 * 2.6 || Math.abs(p.y - h.out.y) > 2) continue;
      const own = this.owns(h.id);
      if (G.wanted >= 1) { G.prompt = own ? '先甩掉警察再回家' : ''; return; }
      G.prompt = own ? `${E}回家：${h.n}` : `${E}看房：${h.n}（${cn(h.p)}）`;
      if (ctl.action) { if (own) this.enter(h); else this.offer(h, false); }
      return;
    }
  }
  dress(h) { const G = this.G; G.shop.show({ title: '衣柜', sub: '我的衣服', bg: 0x2a2f36, fg: 0xf0e6d0, items: () => wardrobe(G), hi: '', me: true, room: h }); }
  // 没买的房子：看房、买下
  offer(h, inside) {
    const G = this.G;
    const visit = { n: inside ? '先出去' : '进去看看', p: 0, d: inside ? '再想想也行。' : '中介给了你一把备用钥匙，随便看。', fx: '', verb: () => (inside ? '出门' : '进门看房'), buy: () => { G.shop.hide(); if (inside) this.leave(); else this.enter(h); return ''; } };
    const buy = { n: '买下这套房', p: h.p, firm: true, d: h.d, fx: `${h.area} · ${h.m2} 平米 · ${h.cars} 个车位 · 窗外：${h.see}`, verb: () => '买下', buy: () => { this.buyHome(h.id); G.shop.hide(); if (!inside) this.enter(h); return ''; } };
    G.shop.show({ title: h.n, sub: '湾景房产', bg: 0x17384a, fg: 0xf2e6c8, items: () => [visit, buy], hi: inside ? '怎么样，喜欢吗？' : '这套正在卖，要看看吗？', room: inside ? h : null });
  }
}
