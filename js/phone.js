// 手机：按 Tab 掏出来。浏览器里有卖房子、卖车、卖船的网站；还能看自己的资产、叫车、翻背包。
// 手机开着时世界照常走，人也能边走边看；挨打、下水、进店会自动收起来。样式在 index.html 里（#phone）。
// 每个页面是一个 v_xxx(参数, 状态) 函数，返回一段 HTML；按钮都用 data-a="动作 参数…"，点了以后走 act()。
import { VT, paintsOf } from './vehicles.js';
import { CARS, carItem } from './dealer.js';
import { BT } from './boats.js';
import { HARBORS, boatLen } from './deck.js';
import { BIZ, DAY, curbSpot } from './homesite.js';
import { WEAPONS, W_LIST } from './weapons.js';
import { CASES } from './guns.js';
import { TRIPS, TOYS, MAX, GEAR } from './goods.js';
import { INFO } from './missions.js';
import { districtAt } from './world.js';
import { money } from './shop.js';
import { news } from './news.js';
import { clamp, d2 } from './util.js';

const $ = id => document.getElementById(id), { sin, cos, max, min, round, hypot, PI } = Math;
const PHOTO = new URL('./photos/', import.meta.url).href;
const pic = n => `<img src="${PHOTO}${n}.webp" alt="" loading="lazy" decoding="async" draggable="false">`;
const hex = c => '#' + c.toString(16).padStart(6, '0');
const KNOT = v => round(v * 1.944);

// ---------- 图标 ----------
const svg = (body, vb = 28) => `<svg viewBox="0 0 ${vb} ${vb}" aria-hidden="true">${body}</svg>`;
const L = (d, w = 2.2, c = 'currentColor') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const F = (d, c = 'currentColor') => `<path d="${d}" fill="${c}" fill-rule="evenodd"/>`;
const ICON = {
  back: svg(L('M17 6l-8 8 8 8', 2.6)), next: svg(L('M11 6l8 8-8 8', 2.6)),
  home: svg(L('M5 13.5 14 6l9 7.5M8 12v10h12V12')),
  house: svg(F('M3.5 14.2 14 5l10.500 9.200-1.700 1.900L21.500 15v8.500h-5.500v-6h-4v6H6.500V15l-1.300 1.100z')),
  sun: svg(F('M5 16.200a9 9 0 0 1 18 0z') + L('M3.800 19.600h20.400M8 23.200h12', 1.9)),
  sail: svg(F('M13.200 4v13.300H5.400zM15.400 7.600v9.700h7.200zM4 19.400h20.400l-3.200 4.400H7.200z')),
  news: svg(L('M5 6h15v14.500a2 2 0 0 0 2 2H7a2 2 0 0 1-2-2zM20 11h3v9.500a2 2 0 0 1-2 2', 2) + L('M8.500 10h8M8.500 14h8M8.500 18h5', 2)),
  flag: svg(L('M7 4.500v20', 2.400) + F('M8 5.500h13.500l-3.600 4.600 3.600 4.700H8z')),
  cup: svg(L('M9 5h10v6.500a5 5 0 0 1-10 0zM9 7H5.500a3.500 3.500 0 0 0 3.800 4.600M19 7h3.500a3.500 3.500 0 0 1-3.800 4.600M14 16.500V21M9.500 22.500h9')),
  map: svg(L('M4.500 8 10.500 5.500l7 2.500 6-2.500V20l-6 2.500-7-2.500-6 2.500z', 2) + L('M8.500 16.500l3.500-4 4 2.500 4-5', 2.200, '#ff6a4d')),
  dial: svg(L('M5 9h18M5 14h18M5 19h18', 2) + `<g fill="currentColor"><circle cx="10.500" cy="9" r="2.800"/><circle cx="18" cy="14" r="2.800"/><circle cx="9" cy="19" r="2.800"/></g>`),
  compass: svg(`<circle cx="14" cy="14" r="9.600" fill="none" stroke="currentColor" stroke-width="2.200"/>` + F('M19 9l-3.200 6.800L9 19l3.200-6.800z')),
  key: svg(`<circle cx="9.600" cy="10.200" r="5" fill="none" stroke="currentColor" stroke-width="2.600"/>` + L('M13.300 13.700 23 23.200M18.600 18.800l2.600-2.600M21 21.200l2-2', 2.600)),
  taxi: svg(F('M11 4.500h6l.6 2.700h-7.200zM8.900 8.400h10.200a2.200 2.200 0 0 1 2 1.300l2 4.900a2.600 2.600 0 0 1 1.100 2.100V23h-3.400v-2.300H7.200V23H3.800v-6.300c0-.9.400-1.600 1.100-2.100l2-4.900a2.200 2.200 0 0 1 2-1.300zM7.600 14h12.800l-1.300-3.200H8.900zM8 15.900a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zm12 0a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z')),
  bag: svg(F('M10.500 5h7v2.200a6.500 6.500 0 0 1 4 6V21a2.500 2.500 0 0 1-2.500 2.500H9A2.500 2.500 0 0 1 6.500 21v-7.800a6.500 6.500 0 0 1 4-6zM10 15.500v3h8v-3z')),
  pin: svg(F('M14 3.500a7.500 7.500 0 0 1 7.500 7.500c0 5.200-7.500 13.500-7.500 13.500S6.500 16.200 6.500 11A7.500 7.500 0 0 1 14 3.500zm0 4.800a2.800 2.800 0 1 0 0 5.600 2.800 2.800 0 0 0 0-5.600z')),
};
// 主屏幕上的图标：名字、底色、图案的颜色、打开哪一页
const APPS = [
  ['湾景房产', '#1f4f8a', '#fff', 'house', 'go wj'], ['霞光名车', '#17181b', '#e9d3a2', 'sun', 'go xg'], ['蓝湾游艇', '#0f6f86', '#fff', 'sail', 'go lw'], ['晚霞日报', '#efe3cb', '#14232b', 'news', 'go np'],
  ['任务', '#b3402c', '#fff', 'flag', 'go task'], ['成就', '#6b4a86', '#ffe3a0', 'cup', 'go ach'], ['地图', '#fff6ea', '#14232b', 'map', 'map'], ['设置', '#3f5560', '#fff', 'dial', 'go set'],
];
const DOCK = [['浏览器', '#fff', '#0f6f86', 'compass', 'go web'], ['我的资产', '#ff6a4d', '#14232b', 'key', 'go own'], ['打车', '#ffcf4a', '#14232b', 'taxi', 'go taxi'], ['背包', '#3c7a5e', '#fff', 'bag', 'go bag']];
const app = ([n, bg, fg, ic, a]) => `<button class="p-app" data-a="${a}"><i style="background:${bg};color:${fg}">${ICON[ic]}</i><span>${n}</span></button>`;

// ---------- 蓝湾游艇卖的船 ----------
const BOATS = [
  ['superyacht', '豪华游艇', '船尾有贴着水面的平台，顶上的日光甲板有按摩池、吧台和躺椅。开出去的时候，别的船会自己让开。'],
  ['cruiser', '豪华游艇', '两层都能开船。飞桥上风大，视野也大，周末带一船朋友刚刚好。'],
  ['sailer', '帆船渔船', '关掉发动机，剩下的交给风。'],
  ['trawler', '帆船渔船', '老张退休了，船还硬朗。慢，稳，什么浪都不怕，甲板上还留着鱼筐。'],
  ['classic', '帆船渔船', '木头船壳，清漆上了一层又一层，太阳底下会发光。坐垫颜色跟着木色走。'],
  ['gofast', '快艇', '一大半是船头，剩下的全是发动机。浪大的时候请抓稳。'],
  ['console', '快艇', '三台外挂机，本来是出海钓大鱼用的，也有人拿它跟水警比快。'],
  ['runabout', '快艇', '很多人的第一条船。好开，好停，坐得下全家。'],
  ['jetski', '小船', '骑上去拧一把油门，就知道为什么叫飞鱼。'],
  ['dinghy', '小船', '最便宜的一条。去对面沙滩，或者给大船当脚。'],
];
const SITES = { wj: ['湾景房产', 'wanjing.bay', '公寓、别墅、铺面', 'home-cliff-0'], xg: ['霞光名车', 'xiaguang.bay', '豪车、跑车，也有买菜车', 'car-baihong-0'], lw: ['蓝湾游艇', 'lanwan.bay', '从小艇到五十米的游艇', 'boat-superyacht-0'], np: ['晚霞日报', 'ribao.bay', '湾里今天的事', 'to-pier'] };
// 打车能去的地方：旅行社那几条线，加上码头和车馆
const GO = [...TRIPS.map((t, i) => Object.assign({ pic: ['to-pier', 'to-downtown', 'to-lookout', 'to-port', 'to-suburb'][i] }, t)),
  { n: '金沙游艇会', d: '全城最大的游艇码头', hb: 'marina', pic: 'to-marina' }, { n: '霞光名车馆', d: '能进去看车的大厅', at: 'dealer', pic: 'to-dealer' }, { n: '河口码头', d: '清水河出海的地方', hb: 'river', pic: 'to-river' }, { n: '摩托艇码头', d: '海滩边上，骑上就走', hb: 'jet', pic: 'to-jet' }];
// 花钱、丢东西的动作：第一下变成「再按一次」，第二下才算数
const ASK2 = new Set(['buyhome', 'buybiz', 'buycar', 'buyboat', 'claim', 'claimb', 'quit', 'ride']);

export class Phone {
  constructor(G) {
    this.G = G; this.on = false; this.jobs = []; this.sigT = 0; this.sig = ''; this.arm = ''; this.armT = 0; this.noteT = 0; this.stack = [{ v: 'home', s: {} }];
    this.box = $('phone'); this.scr = $('phScr');
    this.scr.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) this.act(b.dataset.a); });
    $('phHome').addEventListener('click', () => (this.stack.length > 1 ? this.act('top') : this.show(false)));
    window.addEventListener('keydown', e => this.key(e), true);
    const fit = () => { const k = clamp((window.innerHeight - 36) / 764, 0.55, 1.5); this.box.style.zoom = k.toFixed(3); this.reach = Math.round(394 * k); document.documentElement.style.setProperty('--phw', this.reach + 'px'); };      // reach：手机从右边占掉多宽
    window.addEventListener('resize', fit); fit();
  }
  get cur() { return this.stack[this.stack.length - 1]; }
  // 现在能不能掏手机
  get no() {
    const G = this.G, c = G.player;
    return G.state !== 'play' || G.paused || G.mapOpen || G.garageOpen || G.settingsOpen || G.shop.open || G.busy || G.hud.talking || (!G.playerCar && (c.swim || G.pc.climb || c.state !== 'player'));
  }

  // ---------- 掏出来、收起来 ----------
  show(on) {
    const G = this.G; if (on === this.on || (on && this.no)) return;
    this.on = on; this.arm = ''; this.box.classList.toggle('show', on); document.body.classList.toggle('phoning', on);
    G.input.panel = on;
    if (on) {
      this.box.style.setProperty('--case', hex(CASES[G.save.bag.case][1])); G.input.unlock();
      this.stack = [{ v: 'home', s: {} }]; this.render(); G.sfx.tone(520, 0.06, 0.05, 'sine'); G.sfx.tone(780, 0.08, 0.05, 'sine', 0.06);
    } else {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      G.sfx.tone(700, 0.05, 0.04, 'sine'); G.sfx.tone(480, 0.07, 0.04, 'sine', 0.05);
      if (!G.paused && !G.mapOpen && !G.garageOpen && !G.settingsOpen) G.input.tryLock();
    }
  }
  key(e) {
    if (!this.on || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.code, m = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k];
    if (m) this.move(m[0], m[1]);
    else if (k === 'Enter' || k === 'NumpadEnter') { if (!e.repeat) this.press(); }
    else if (k === 'Escape' || k === 'Backspace') { if (!e.repeat) this.back(); }
    else if (k === 'Tab') { if (!e.repeat) this.show(false); }
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }
  press() { const a = document.activeElement; if (a && this.scr.contains(a) && a.dataset.a) a.click(); else this.move(0, 1); }
  // 方向键：找那个方向上最近的按钮；没有近的就先滚一滚页面
  move(dx, dy) {
    const all = [...this.scr.querySelectorAll('[data-a]')].filter(b => !b.disabled && b.offsetParent), a = document.activeElement, body = this.body; if (!all.length) return;
    if (!a || !this.scr.contains(a) || !a.dataset.a) { const top = body ? body.getBoundingClientRect().top : 0, f = all.find(b => b.getBoundingClientRect().bottom > top + 8 && !b.closest('.p-url')) || all[0]; f.focus({ preventScroll: true }); f.scrollIntoView({ block: 'nearest' }); return; }
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bs = 1e9;
    for (const b of all) {
      if (b === a) continue; const q = b.getBoundingClientRect();
      const px = dx ? (dx > 0 ? q.left - r.right : r.left - q.right) : dy > 0 ? q.top - r.bottom : r.top - q.bottom, off = dx ? Math.abs(q.top + q.height / 2 - cy) : max(0, Math.abs(q.left + q.width / 2 - cx) - q.width / 2);
      if (px < -6 || (dx && off > max(q.height, r.height) * 0.75)) continue;
      const s = max(0, px) + off * (dx ? 3 : 1.6); if (s < bs) { bs = s; best = b; }
    }
    if (dy && body && (!best || (bs > 320 && !best.closest('.p-foot')))) { const t = body.scrollTop; body.scrollTop += dy * 130; if (body.scrollTop !== t) return; }
    if (best) { best.focus({ preventScroll: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); if (dy < 0 && body && body.contains(best) && best === all.filter(b => body.contains(b))[0]) body.scrollTop = 0; this.G.sfx.tone(1500, 0.02, 0.025, 'sine'); }
  }

  // ---------- 翻页 ----------
  get body() { return this.scr.querySelector('.p-b'); }
  leave() { const c = this.cur, a = document.activeElement, b = this.body; c.top = b ? b.scrollTop : 0; c.foc = a && this.scr.contains(a) ? a.dataset.a : ''; }
  go(v, a) { this.leave(); this.stack.push({ v, a, s: {} }); if (this.stack.length > 24) this.stack.splice(1, 1); this.render(); }
  back() { if (this.stack.length < 2) { this.show(false); return; } this.stack.pop(); this.arm = ''; this.render(); this.G.sfx.tone(620, 0.03, 0.035, 'sine'); }
  render(keep) {
    const c = this.cur, a = document.activeElement, b = this.body, top = keep && b ? b.scrollTop : c.top || 0, foc = keep ? (a && this.scr.contains(a) ? a.dataset.a : '') : c.foc;
    this.scr.innerHTML = this['v_' + c.v](c.a, c.s); this.box.dataset.v = c.v; this.sig = this.sign();
    const nb = this.body; if (nb) nb.scrollTop = top;
    const e = foc && [...this.scr.querySelectorAll('[data-a]')].find(q => q.dataset.a === foc); if (e) e.focus({ preventScroll: true }); else if (!keep && this.stack.length > 1) { const f = nb && nb.querySelector('[data-a]'); if (f) f.focus({ preventScroll: true }); }
    this.clock();
  }
  // 屏幕最上面弹一行字
  say(t, bad) { const n = $('phNote'); n.textContent = t; n.className = 'on' + (bad ? ' bad' : ''); this.noteT = 3.6; if (bad) this.G.sfx.blip(); }
  clock() {
    const G = this.G, h = Math.floor(G.time) % 24, m = Math.floor((G.time % 1) * 60), t = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    $('phT').textContent = t; $('phW').textContent = G.weather.label(); const c = $('phClock'); if (c) c.textContent = t;
  }
  // 页面上会变的东西：变了才重画
  sign() {
    const G = this.G, g = G.save.garage, p = G.save.prop, c = this.cur.v, n = p => round((p || 0) / 25);
    return [G.save.money, g.slots.map(s => (s ? s.type + s.hp : '-')).join(), g.lot.length, this.jobs.length, p.homes.length, p.biz.length, p.boats.map(b => { const q = G.fleet.boatOf(b); return b.at + (b.hp > 0 ? 1 : 0) + (q && q.dead ? 'x' : ''); }).join(), G.wanted >= 1, G.save.bag.med, !!G.missions.active, G.playerHP < 100, c === 'own' || c === 'taxi' || c === 'task' ? n(G.playerPos.x) + '/' + n(G.playerPos.z) : ''].join('|');
  }

  // ---------- 每帧 ----------
  update(dt, st) {
    const G = this.G; this.deliver(dt);
    if (st.phone) { if (this.on) this.show(false); else if (!this.no) this.show(true); else if (G.state === 'play' && !G.playerCar && G.player.swim) G.hud.toast('手都湿了，上岸再看手机', 'warn'); }
    if (this.on && (this.no || G.clock - G.lastHurt < 0.25)) this.show(false);
    const foot = this.on && !G.playerCar && !G.player.swim; if (G.arms.ph !== foot && (foot || G.arms.ph)) G.arms.phone(foot);
    if (!this.on) return;
    if (st.dpx || st.dpy) this.move(st.dpx, st.dpy);      // 键盘的方向键在 key() 里，WASD 留着走路
    if (st.ok) this.press(); if (st.back) { this.back(); if (!this.on) return; }
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) $('phNote').className = '';
    if (this.arm && (this.armT -= dt) <= 0) { this.arm = ''; this.render(true); }
    if ((this.sigT -= dt) < 0) { this.sigT = 0.5; if (this.sign() !== this.sig) this.render(true); else this.clock(); }
  }
  hide() { this.show(false); }

  // ---------- 送车 ----------
  // 路边找个空位：离人 15 米以外、最好在镜头外面，不挤掉看得见的车
  spot() {
    const G = this.G, net = G.W.L.net, h = G.estate.at, p = h ? h.out : G.playerPos;
    if (h && h.park) return h.park;
    let best = null, bs = 1e9;
    for (const r of [20, 34, 52, 80, 130, 220, 400, 800, 1400]) {
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * 2 * PI, s = curbSpot(net, p.x + sin(a) * r, p.z + cos(a) * r, 60); if (!s) continue;
        const d = hypot(s.x - p.x, s.z - p.z); if (d < 12) continue;
        const cars = G.cars.filter(c => d2(c.x, c.z, s.x, s.z) < 36), see = G.inView(s.x, s.z, 4); if (cars.some(c => c.mission || c.kind === 'owned' || c === G.playerCar || c.show)) continue;
        const q = d + (see ? 45 : 0) + (cars.length ? (see ? 200 : 6) : 0); if (q < bs) { bs = q; best = s; }
      }
      if (best && bs < r * 1.6 + 60) break;
    }
    return best;
  }
  order(s) { this.jobs.push({ s, t: 6 + Math.random() * 4 }); }
  pending() { return this.jobs.map(j => j.s); }
  deliver(dt) {
    const G = this.G, j = this.jobs[0], c = G.playerCar; if (!j || G.state !== 'play') return;
    if ((j.t -= dt) > 0 || G.busy || (c && c.speed > 8)) return;      // 开得飞快的时候送不上来，等慢下来
    const S = this.spot(), n = VT[j.s.type].cn; this.jobs.shift();
    if (!S) { const ok = G.garage.keep(j.s, 0); G.hud.toast(`附近没有能停车的路，${n}${ok ? '停进你的车位了' : '先放在拖车场，免费领'}`); G.persist(); return; }
    const car = G.garage.put(j.s, S); this.gps(car.x, car.z); G.persist();
    G.hud.toast(`${n}送到了，就停在${this.far(car.x, car.z)}外的路边`, 'ach'); G.sfx.tone(880, 0.12, 0.05, 'sine'); G.sfx.tone(1175, 0.16, 0.05, 'sine', 0.12);
  }
  gps(x, z) { const N = this.G.nav; if (!N.setWaypoint(x, z, 3)) N.setWaypoint(x, z, 3); }
  dist(x, z) { const p = this.G.playerPos, h = this.G.estate.at, o = h ? h.out : p; return hypot(x - o.x, z - o.z); }
  far(x, z) { const d = this.dist(x, z); return d < 950 ? `${max(1, round(d / 10)) * 10} 米` : `${(d / 1000).toFixed(1)} 公里`; }
  pay(p) { const G = this.G; if (G.save.money < p) { this.say(`余额不够，还差 ${money(p - G.save.money)}`, true); return false; } if (p) { G.addMoney(-p); G.sfx.cash(); } return true; }

  // ---------- 点了按钮 ----------
  act(s) {
    const [v, a, b, c] = s.split(' '), G = this.G, S = this.cur.s;
    if (ASK2.has(v) && this.arm !== s) { this.arm = s; this.armT = 4; G.sfx.tone(880, 0.05, 0.05, 'sine'); this.render(true); return; }
    this.arm = ''; G.sfx.tone(1250, 0.025, 0.035, 'sine');
    switch (v) {
      case 'go': this.go(a, b); return;
      case 'back': this.back(); return;
      case 'top': this.leave(); this.stack.length = 1; this.render(); return;
      case 'tab': S.tab = a; S.i = 0; this.render(true); if (this.body) this.body.scrollTop = min(this.body.scrollTop, (this.scr.querySelector('.p-tabs') || { offsetTop: 0 }).offsetTop); return;
      case 'pic': S.i = (S.i || 0) + +a; this.render(true); return;
      case 'var': S.i = +a; this.render(true); return;
      case 'hb': S.hb = a; this.render(true); return;
      case 'open': S.open = S.open === a ? '' : a; this.render(true); return;
      case 'map': this.show(false); G.ui.map(true); return;
      case 'opts': this.show(false); G.ui.settings(true); return;
      case 'gps': this.gps(+a, +b); this.say('路线画好了，跟着地图上的线走'); return;
      case 'wall': G.save.bag.wall = +a; break;
      case 'buyhome': { const h = G.estate.by[a]; if (!h || G.estate.owns(a) || !this.pay(h.p)) return; G.estate.buyHome(a); this.gps(h.out.x, h.out.z); this.say('钥匙到手了，地址已经标在导航上'); break; }
      case 'buybiz': { const o = BIZ.find(q => q.id === a), D = G.save.prop; if (!o || D.biz.includes(a) || !this.pay(o.p)) return; D.biz.push(a); G.achieve('boss'); this.say('合同签好了，钱会按天打给你'); G.hud.toast(`${o.n}是你的生意了`, 'ach'); break; }
      case 'buycar': {
        const t = VT[a], q = { type: a, paint: paintsOf(a)[+b], hp: t.hp }, slot = c === 'slot' && G.garage.free() >= 0; if (!this.pay(t.price)) return;
        if (slot) { G.garage.keep(q); this.say(`${t.cn}停进你的车位了`); G.hud.toast(`${t.cn}是你的了，停在你的车位里`, 'ach'); } else { this.order(q); this.say('付好了，车正在开过来'); G.hud.toast(`${t.cn}是你的了，马上送到`, 'ach'); }
        G.achieve('owner'); if (a === 'baihong') G.achieve('hyper'); break;
      }
      case 'buyboat': {
        const t = BT[a]; if (!G.fleet.slips(a, c).length) { this.say('这个码头没有空泊位了', true); return; } if (!this.pay(t.price)) return;
        const o = G.fleet.buy(a, +b, c), q = o && G.fleet.boatOf(o); if (q) this.gps(q.x, q.z);
        this.say('船已经下水，泊位标在导航上'); G.hud.toast(`${t.cn}是你的了，停在${HARBORS.find(h => h.id === c).name}`, 'ach'); G.achieve('captain'); if (a === 'superyacht') G.achieve('yacht'); break;
      }
      case 'send': { const g = G.save.garage, q = g.slots[+a]; if (!q) return; g.slots[+a] = null; this.order(q); this.say('代驾出发了，车马上到你附近'); break; }
      case 'claim': { const g = G.save.garage, q = g.lot[+a]; if (!q || !this.pay(q.fee || 0)) return; g.lot.splice(+a, 1); this.order({ type: q.type, paint: q.paint, hp: q.hp }); this.say('手续办好了，车马上送到'); break; }
      case 'park': { const k = G.cars.find(q => q.id === +a && q.kind === 'owned'); if (!k || k === G.playerCar || G.garage.free() < 0) return; const n = k.t.cn; G.removeCar(k); G.garage.keep({ type: k.type, paint: k.paint, hp: round(max(1, k.hp)) }); this.say(`${n}拖回车位了`); break; }
      case 'dock': { const o = G.save.prop.boats[+a]; if (!o) return; const q = G.fleet.boatOf(o); if (q && q.dead) return; if (q) o.hp = clamp(q.hp / q.t.hp, 0.05, 1); G.fleet.dock(o); this.say('船开回泊位了'); break; }
      case 'shift': { const o = G.save.prop.boats[+a]; if (!o || !G.fleet.shift(o, b)) { this.say('那边没有停得下的空泊位', true); return; } S.open = ''; const q = G.fleet.boatOf(o); if (q) this.gps(q.x, q.z); this.say(`开到${HARBORS.find(h => h.id === b).name}了，已经标在导航上`); break; }
      case 'claimb': { const o = G.save.prop.boats[+a]; if (!o || o.hp > 0 || !this.pay(G.fleet.fee(o))) return; o.hp = 1; G.fleet.dock(o); this.say('新船下水了，停在老地方'); break; }
      case 'fixb': { const o = G.save.prop.boats[+a], q = o && G.fleet.boatOf(o); if (!q || q.dead || !this.pay(this.boatFix(o))) return; q.repair(); o.hp = 1; this.say('修好了，跟新的一样'); break; }
      case 'ride': this.ride(+a); return;
      case 'med': if (G.save.bag.med < 1 || G.playerHP >= 100) return; G.save.bag.med--; G.playerHP = min(100, G.playerHP + 60); G.sfx.door(); this.say('包扎好了'); break;
      case 'quit': if (G.missions.active) { this.show(false); G.missions.fail('你把这一单推掉了'); } return;
      default: return;
    }
    G.persist(); this.render(true);
  }

  // ---------- 拼页面用的小块 ----------
  bar(t, sub = '') { return `<header class="p-h"><button data-a="back" aria-label="返回">${ICON.back}</button><h1>${t}</h1>${sub ? `<b>${sub}</b>` : ''}</header>`; }
  url(k) { return `<div class="p-url"><button data-a="back" aria-label="后退">${ICON.back}</button><span>${SITES[k] ? SITES[k][1] : k}</span><button data-a="top" aria-label="回主屏幕">${ICON.home}</button></div>`; }
  tabs(list, on) { return `<nav class="p-tabs">${list.map(t => `<button data-a="tab ${t}" aria-pressed="${t === on}">${t}</button>`).join('')}</nav>`; }
  // 带价格的按钮；第一下变成「再按一次」
  btn(act, label, { cls = '', off = '' } = {}) { return off ? `<button class="p-btn ${cls}" disabled>${off}</button>` : `<button class="p-btn ${cls}${this.arm === act ? ' arm' : ''}" data-a="${act}">${this.arm === act ? '再按一次就成交' : label}</button>`; }
  short(p) { const m = this.G.save.money; return m < p ? `余额不够，还差 ${money(p - m)}` : ''; }
  carPic(s) { const i = paintsOf(s.type).indexOf(s.paint); return pic(`car-${s.type}-${max(0, i)}`); }
  boatFix(o) { const q = this.G.fleet.boatOf(o); return q ? max(50, round((1 - clamp(q.hp / q.t.hp, 0, 1)) * BT[o.type].price * 0.04 / 10) * 10) : 0; }

  // ---------- 主屏幕 ----------
  v_home() {
    const G = this.G, mk = G.story.marker(), M = G.missions, act = M.active, p = G.playerPos;
    const card = act ? ['正在做', act.text || '任务进行中', '看看'] : mk ? [`主线第 ${mk.n} 章`, mk.title, '导航'] : ['主线完成了', '湾里还有不少活可以接', '看看'];
    return `<div class="p-wall" style="background-image:url('${PHOTO}wall-${G.save.bag.wall || 0}.webp')"></div>
      <div class="p-home"><div class="p-clock"><b id="phClock"></b><span>${G.weather.label()}，${G.estate.at ? G.estate.at.n : districtAt(p.x, p.z)}</span></div>
      <button class="p-card" data-a="${!act && mk ? `gps ${mk.x} ${mk.z}` : 'go task'}"><span><small>${card[0]}</small>${card[1]}</span><b>${card[2]}</b></button>
      <button class="p-card" data-a="go own"><span><small>余额</small><em>${money(G.save.money)}</em></span><b>资产</b></button>
      <div class="p-grid">${APPS.map(app).join('')}</div><div class="p-dock">${DOCK.map(app).join('')}</div></div>`;
  }
  v_web() {
    return `${this.url('常去的网站')}<div class="p-b p-web">${Object.entries(SITES).map(([k, [n, u, d, ph]]) => `<button class="p-site" data-a="go ${k}">${pic(ph)}<span><b>${n}</b><small>${u}</small>${d}</span></button>`).join('')}</div>`;
  }

  // ---------- 湾景房产 ----------
  v_wj(a, S) {
    const G = this.G, E = G.estate, tab = S.tab || (S.tab = '住宅'), D = G.save.prop;
    const card = (act, ph, own, p, n, d) => `<button class="w-card" data-a="${act}"><figure>${pic(ph)}${own ? `<i class="own">${own}</i>` : ''}</figure><span class="r"><b>${n}</b><em>${money(p)}</em></span><small>${d}</small></button>`;
    const list = tab === '住宅' ? E.homes.map(h => card('go wjd ' + h.id, `home-${h.id}-0`, E.owns(h.id) ? '你的家' : '', h.p, h.n, `${h.area}，${h.m2} 平米，${h.cars} 个车位`)) : BIZ.map(o => card('go wjb ' + o.id, 'biz-' + o.id, D.biz.includes(o.id) ? '是你的' : '', o.p, o.n, `每天到账 ${money(o.day)}`));
    return `${this.url('wj')}<div class="p-b s-wj"><header class="w-top">${ICON.house}<h1>湾景房产</h1></header>${this.tabs(['住宅', '生意'], tab)}<div class="w-list">${list.join('')}</div></div>`;
  }
  gallery(ph, i, n) { return `<figure class="p-big">${pic(ph(i))}${n > 1 ? `<button class="l" data-a="pic -1" aria-label="上一张">${ICON.back}</button><button class="n" data-a="pic 1" aria-label="下一张">${ICON.next}</button><i>${i + 1} / ${n}</i>` : ''}</figure>`; }
  facts(rows) { return `<dl class="p-facts">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`; }
  v_wjd(id, S) {
    const E = this.G.estate, h = E.by[id], i = (((S.i || 0) % 4) + 4) % 4, own = E.owns(id);
    return `${this.url('wj')}<div class="p-b s-wj">${this.gallery(k => `home-${id}-${k}`, i, 4)}<div class="p-th">${[0, 1, 2, 3].map(k => `<button data-a="var ${k}" aria-pressed="${k === i}" aria-label="第 ${k + 1} 张照片">${pic(`home-${id}-${k}`)}</button>`).join('')}</div><div class="p-pad"><h2>${h.n}</h2><p>${h.d}</p>${this.facts([['位置', h.area], ['面积', h.m2 + ' 平米'], ['车位', h.cars + ' 个'], ['窗外', h.see]])}</div></div>
      <footer class="p-foot s-wj"><b class="pr">${own ? '你的家' : money(h.p)}</b>${own ? '' : this.btn('buyhome ' + id, '买下这套', { off: this.short(h.p) })}<button class="p-btn alt" data-a="gps ${h.out.x.toFixed(1)} ${h.out.z.toFixed(1)}">${own ? '导航回家' : '去现场看看'}</button></footer>`;
  }
  v_wjb(id) {
    const o = BIZ.find(q => q.id === id), own = this.G.save.prop.biz.includes(id);
    return `${this.url('wj')}<div class="p-b s-wj">${this.gallery(() => 'biz-' + id, 0, 1)}<div class="p-pad"><h2>${o.n}</h2><p>${o.d}</p>${this.facts([['每天到账', money(o.day)], ['回本', `大约 ${Math.ceil(o.p / o.day)} 天`], ['一天', `大约 ${round(DAY / 60)} 分钟`]])}</div></div>
      <footer class="p-foot s-wj"><b class="pr">${own ? '是你的生意' : money(o.p)}</b>${own ? '' : this.btn('buybiz ' + id, '盘下来', { off: this.short(o.p) })}</footer>`;
  }

  // ---------- 霞光名车 ----------
  v_xg(a, S) {
    const tab = S.tab || (S.tab = '豪车');
    return `${this.url('xg')}<div class="p-b s-xg"><header class="x-top">${ICON.sun}<h1>霞光名车</h1></header>${this.tabs(['豪车', '跑车', '日常'], tab)}<div class="x-list">${CARS.filter(c => c[1] === tab).map(([k]) => `<button class="x-card" data-a="go xgd ${k}">${pic(`car-${k}-0`)}<span class="r"><b>${VT[k].cn}</b><em>${money(VT[k].price)}</em></span></button>`).join('')}</div><button class="x-hall" data-a="gps 23.5 226.5">想坐进去看看？去名车馆，车都在大厅里</button></div>`;
  }
  v_xgd(k, S) {
    const G = this.G, c = CARS.find(q => q[0] === k), it = carItem(k, c[1], c[2]), i = clamp(S.i || 0, 0, it.vars.length - 1), off = this.short(it.p), free = G.garage.free() >= 0, near = `buycar ${k} ${i} near`, slot = `buycar ${k} ${i} slot`, n = G.garage.count(k);
    return `${this.url('xg')}<div class="p-b s-xg"><figure class="p-big">${pic(`car-${k}-${i}`)}</figure><div class="p-pad"><div class="p-sw">${it.vars.map((q, j) => `<button data-a="var ${j}" aria-pressed="${j === i}" aria-label="${q.n}" style="--c:${hex(q.c)}"></button>`).join('')}<span>${it.vars[i].n}</span></div><h2>${it.n}</h2><p>${it.d}</p><p class="em">${it.fx}</p>
      <div class="p-bars">${it.bars.map(q => `<div><span>${q.n}</span><i><b style="width:${(q.v * 100).toFixed(0)}%"></b></i></div>`).join('')}</div>${n ? `<p class="em">你已经有 ${n} 台了</p>` : ''}</div></div>
      <footer class="p-foot s-xg"><b class="pr">${money(it.p)}</b>${this.btn(near, '买下，送到身边', { off })}${off ? '' : this.btn(slot, '买下，停进车位', { cls: 'alt', off: free ? '' : '没有空车位' })}</footer>`;
  }

  // ---------- 蓝湾游艇 ----------
  v_lw(a, S) {
    const tab = S.tab || (S.tab = '豪华游艇');
    return `${this.url('lw')}<div class="p-b s-lw"><header class="l-top">${ICON.sail}<h1>蓝湾游艇</h1></header>${this.tabs(['豪华游艇', '帆船渔船', '快艇', '小船'], tab)}<div class="l-list">${BOATS.filter(b => b[1] === tab).map(([k]) => `<button class="l-card" data-a="go lwd ${k}">${pic(`boat-${k}-0`)}<span class="r"><b>${BT[k].cn}</b><em>${money(BT[k].price)}</em></span><small>${BT[k].kind}，长 ${boatLen(k)} 米，最快 ${KNOT(BT[k].max)} 节</small></button>`).join('')}</div></div>`;
  }
  // 停得下这种船、还有空位的码头
  ports(k) { return HARBORS.map(h => [h, this.G.fleet.slips(k, h.id).length]).filter(q => q[1]); }
  v_lwd(k, S) {
    const G = this.G, t = BT[k], P = t.p, i = clamp(S.i || 0, 0, P.length - 1), ps = this.ports(k), hb = ps.some(q => q[0].id === S.hb) ? S.hb : ps.length ? ps[0][0].id : '', full = G.save.prop.boats.length >= 12;
    const name = c => (Array.isArray(c) ? c : [c, 0xffffff]);
    return `${this.url('lw')}<div class="p-b s-lw"><figure class="p-big">${pic(`boat-${k}-${i}`)}</figure><div class="p-pad"><div class="p-sw two">${P.map((q, j) => `<button data-a="var ${j}" aria-pressed="${j === i}" aria-label="配色 ${j + 1}" style="--c:${hex(name(q)[0])};--d:${hex(name(q)[1])}"></button>`).join('')}</div><h2>${t.cn}</h2><p>${BOATS.find(b => b[0] === k)[2]}</p>${this.facts([['种类', t.kind], ['船长', boatLen(k) + ' 米'], ['最快', KNOT(t.max) + ' 节'], ['耐撞', t.hp > 600 ? '很结实' : t.hp > 250 ? '结实' : t.hp > 125 ? '还行' : '轻']])}
      <h3>停在哪里</h3><div class="p-pick">${ps.map(([h, n]) => `<button data-a="hb ${h.id}" aria-pressed="${h.id === hb}"><b>${h.name}</b><small>${n} 个空泊位，离你 ${this.far(h.x, h.z)}</small></button>`).join('') || '<p>停得下它的泊位都满了，先挪走一条再来。</p>'}</div></div></div>
      <footer class="p-foot s-lw"><b class="pr">${money(t.price)}</b>${hb ? `<span class="to">停在${HARBORS.find(q => q.id === hb).name}</span>` : ''}${this.btn(`buyboat ${k} ${i} ${hb}`, '买下，开到码头', { off: full ? '最多 12 条船' : !hb ? '没有空泊位' : this.short(t.price) })}</footer>`;
  }

  // ---------- 晚霞日报 ----------
  v_np() {
    const A = news(this.G);
    return `${this.url('np')}<div class="p-b s-np"><header class="n-top"><h1>晚霞日报</h1><span>天气：${this.G.weather.label()}</span></header>${A.map((q, i) => `<article${i ? '' : ' class="one"'}>${q.pic ? pic(q.pic) : ''}<h2>${q.t}</h2><p>${q.d}</p>${q.go ? `<button data-a="${q.go}">${q.gl}</button>` : ''}</article>`).join('')}</div>`;
  }

  // ---------- 我的资产 ----------
  v_own(a, S) {
    const G = this.G, tab = S.tab || (S.tab = '车'), g = G.save.garage, D = G.save.prop, E = G.estate; let h = '';
    const row = (ph, n, d, btns) => `<li>${ph}<div><b>${n}</b><small>${d}</small><span class="bs">${btns}</span></div></li>`, b = (act, t) => `<button data-a="${act}"${this.arm === act ? ' class="arm"' : ''}>${this.arm === act ? '再按一次' : t}</button>`;
    if (tab === '车') {
      const hp = (s, m) => `车况 ${round(clamp(s.hp / m, 0, 1) * 100)}%`, wait = this.jobs.map(j => row(this.carPic(j.s), VT[j.s.type].cn, '正在开过来', '')), out = G.cars.filter(c => c.kind === 'owned' && !c.dead), n = G.garage.cap, used = g.slots.slice(0, n).filter(Boolean).length;
      const rows = [...wait, ...out.map(c => row(this.carPic(c), c.t.cn, c === G.playerCar ? `正在开，${hp(c, c.t.hp)}` : `停在外面，离你 ${this.far(c.x, c.z)}`, c === G.playerCar ? '' : b(`gps ${c.x.toFixed(1)} ${c.z.toFixed(1)}`, '导航') + (G.garage.free() >= 0 ? b(`park ${c.id}`, '拖回车位') : ''))),
        ...g.slots.map((s, i) => (s ? row(this.carPic(s), VT[s.type].cn, `在车位里，${hp(s, VT[s.type].hp)}`, b(`send ${i}`, '开到我这来')) : '')), ...g.lot.map((s, i) => row(this.carPic(s), VT[s.type].cn, '在拖车场', b(`claim ${i}`, `交 ${money(s.fee || 0)} 领回`)))].filter(Boolean);
      h = `<p class="sum">${n ? `${n} 个车位，用了 ${used} 个` : '还没有车位。买套房子，或者去快喷车行隔壁盘下车库。'}</p><ul class="o-list">${rows.join('')}</ul>${rows.length ? '' : this.empty('还没有自己的车', 'go xg', '去霞光名车看看')}`;
    } else if (tab === '船') {
      h = `<ul class="o-list">${D.boats.map((o, i) => { const q = G.fleet.boatOf(o), t = BT[o.type], ph = pic(`boat-${o.type}-${o.paint}`); if (!q || o.hp <= 0) return row(ph, t.cn, '沉了，保险公司赔一条新的', b(`claimb ${i}`, `交 ${money(G.fleet.fee(o))} 领新船`));
        if (q.dead) return row(ph, t.cn, '着火了，正在往下沉。沉下去以后可以找保险公司', '');
        const here = q === G.playerCar, away = hypot(q.x - q.home.x, q.z - q.home.z) > 6, hb = HARBORS.find(e => e.id === q.home.a), w = q.hp / q.t.hp, others = this.ports(o.type).filter(e => e[0].id !== q.home.a);
        return row(ph, t.cn, `${here ? '正在开' : away ? '停在外面' : hb ? hb.name : '海上'}，离你 ${this.far(q.x, q.z)}，船况 ${round(w * 100)}%`, (here ? '' : b(`gps ${q.x.toFixed(1)} ${q.z.toFixed(1)}`, '导航')) + (away && !here ? b(`dock ${i}`, '叫回泊位') : '') + (w < 0.98 ? b(`fixb ${i}`, `修好 ${money(this.boatFix(o))}`) : '') + (!here && others.length ? b(`open m${i}`, '换码头') : '')) + (S.open === 'm' + i ? `<li class="sub"><span class="bs">${others.map(([e, n]) => b(`shift ${i} ${e.id}`, `${e.name} ${n} 位`)).join('')}</span></li>` : ''); }).join('')}</ul>${D.boats.length ? '' : this.empty('还没有自己的船', 'go lw', '去蓝湾游艇看看')}`;
    } else if (tab === '房子') {
      const H = E.homes.filter(q => E.owns(q.id)); h = `<ul class="o-list">${H.map(q => row(pic(`home-${q.id}-0`), q.n, `${q.area}，${q.cars} 个车位，离你 ${this.far(q.out.x, q.out.z)}`, E.at === q ? '' : b(`gps ${q.out.x.toFixed(1)} ${q.out.z.toFixed(1)}`, '导航回家'))).join('')}</ul>${H.length ? '' : this.empty('还没有自己的房子', 'go wj', '去湾景房产看看')}`;
    } else {
      const B = BIZ.filter(q => D.biz.includes(q.id)), sum = B.reduce((n, q) => n + q.day, 0), left = DAY - (D.acc || 0); h = `${B.length ? `<p class="sum">每天到账 <b>${money(sum)}</b>，下一笔还有 ${left > 60 ? Math.ceil(left / 60) + ' 分钟' : '不到一分钟'}</p>` : ''}<ul class="o-list">${B.map(q => row(pic('biz-' + q.id), q.n, `每天 ${money(q.day)}`, '')).join('')}</ul>${B.length ? '' : this.empty('还没有生意', 'go wj', '去湾景房产看看')}`;
    }
    return `${this.bar('我的资产', money(G.save.money))}<div class="p-b s-own">${this.tabs(['车', '船', '房子', '生意'], tab)}${h}</div>`;
  }
  empty(t, act, l) { return `<div class="p-empty"><p>${t}</p><button class="p-btn" data-a="${act}">${l}</button></div>`; }

  // ---------- 打车 ----------
  // 能去的地方：{n, d, x, z, y, h, pic}；路边放人
  rides() {
    const G = this.G, P = G.W.places, net = G.W.L.net, mk = !G.missions.active && G.story.marker(), wp = G.nav.waypoint, kerb = (x, z, m) => { const s = curbSpot(net, x, z, m); return s ? { x: s.cx, z: s.cz, y: s.y, h: Math.atan2(x - s.cx, z - s.cz) } : null; };
    const out = [];
    if (wp) { const q = kerb(wp.x, wp.z, 400); if (q) out.push(Object.assign(q, { n: '地图上的导航点', d: districtAt(q.x, q.z), ic: 'pin' })); }
    if (mk) { const q = kerb(mk.x, mk.z, 200); if (q) out.push(Object.assign(q, { n: `主线「${mk.title}」`, d: districtAt(q.x, q.z), ic: 'flag' })); }
    for (const h of G.estate.homes) if (G.estate.owns(h.id) && G.estate.at !== h) out.push({ n: h.n, d: '回家', x: h.out.x, z: h.out.z, y: h.out.y, h: h.out.h + PI, pic: `home-${h.id}-0` });
    for (const t of GO) { const q = t.hb ? (e => kerb(e.x, e.z, 400))(HARBORS.find(e => e.id === t.hb)) : t.at === 'dealer' ? kerb(P.dealer.x, P.dealer.z - 6) : t.at ? P[t.at] : t; if (q) out.push({ n: t.n, d: t.d, pic: t.pic, x: q.x, z: q.z, y: t.hb || t.at === 'dealer' ? q.y : t.y, h: t.h ?? q.h }); }
    for (const o of out) { const m = this.dist(o.x, o.z); o.m = m; o.p = max(15, round((10 + m * 0.035) / 5) * 5); }
    return out.filter(o => o.m > 40);
  }
  v_taxi() {
    const G = this.G, no = G.wanted >= 1 ? '你正被通缉，司机不敢接单。先把警察甩掉。' : G.missions.active ? '手上的活还没做完，先做完再叫车。' : '', R = (this.list = this.rides());
    return `${this.bar('打车', money(G.save.money))}<div class="p-b s-taxi">${no ? `<p class="stop">${no}</p>` : ''}${R.map((o, i) => { const act = 'ride ' + i, on = this.arm === act; return `<button class="t-row${on ? ' arm' : ''}" data-a="${act}"${no || G.save.money < o.p ? ' disabled' : ''}>${o.pic ? pic(o.pic) : `<i>${ICON[o.ic]}</i>`}<span><b>${o.n}</b><small>${on ? '再按一次就出发' : `${o.d}，${this.far(o.x, o.z)}`}</small></span><em>${money(o.p)}</em></button>`; }).join('')}</div>`;
  }
  ride(i) {
    const G = this.G, o = this.list && this.list[i]; if (!o || G.wanted >= 1 || G.missions.active || !this.pay(o.p)) return;
    const w = G.nav.waypoint; if (w && o.ic === 'pin') { G.nav.setWaypoint(w.x, w.z, 3); }
    this.show(false); G.persist(); G.shop.travel({ n: o.n, x: o.x, z: o.z, y: o.y, h: o.h });
  }

  // ---------- 背包、任务、成就、设置 ----------
  v_bag() {
    const G = this.G, B = G.save.bag, S = G.save.weapons, it = (n, d, r = '') => `<li><div><b>${n}</b><small>${d}</small></div>${r}</li>`;
    const gear = [B.med ? it(`急救包 × ${B.med}`, `最多带 ${MAX.med} 个。快不行的时候会自动用掉`, `<button data-a="med"${G.playerHP >= 100 ? ' disabled' : ''}>${G.playerHP >= 100 ? '现在用不着' : '用一个'}</button>`) : '', B.kit ? it(`修车工具包 × ${B.kit}`, '站在撞坏的车旁边按 E') : '', B.flower ? it(`花 × ${B.flower}`, '走到路人跟前按 E 送出去') : '',
      ...Object.keys(GEAR).map(k => (B.gear[k] ? it(GEAR[k].n, GEAR[k].fx) : ''))].filter(Boolean);
    const guns = W_LIST.filter(k => k !== 'fist' && S.own[k]).map(k => { const w = WEAPONS[k], o = S.own[k]; return it(w.cn, w.kind === 'gun' || w.kind === 'throw' ? `弹药 ${(o.m || 0) + (o.a || 0)}` : '近身用', G.arms.hud.icons[k] ? `<img class="gi" src="${G.arms.hud.icons[k]}" alt="">` : ''); });
    const toys = TOYS.filter(t => B.toys[t[0]]);
    return `${this.bar('背包')}<div class="p-b s-bag"><h3>随身的东西</h3>${gear.length ? `<ul>${gear.join('')}</ul>` : '<p>空的。药店、五金行、花店里都能买到有用的。</p>'}<h3>武器</h3>${guns.length ? `<ul>${guns.join('')}</ul>` : '<p>只有两个拳头。</p>'}${S.armor > 0 ? `<p>防弹衣还剩 ${round(S.armor)}%</p>` : ''}<h3>海湾小动物盲盒</h3><p>${toys.length ? `收集了 ${toys.length} / ${TOYS.length}：${toys.map(t => t[1]).join('、')}` : `一共 ${TOYS.length} 只，便利店和杂货店有卖。`}</p></div>`;
  }
  v_task() {
    const G = this.G, M = G.missions, A = M.active, mk = G.story.marker(), g = M.giver;
    // 战绩：有关卡的画奖牌，没关卡的写做过几次
    const rec = q => { const J = M.jobs[q.id], n = G.save.done[q.id] || 0; return J && J.levels ? [`<span class="mds">${J.levels.map(L => `<i class="m${G.save.medal[L.id] || 0}" title="${L.n}"></i>`).join('')}</span>`, ''] : ['', n ? `　<span class="nb">做过 ${n} 次</span>` : '']; };
    const list = A ? '' : `<h3>接活</h3><ul>${M.givers.filter(q => !mk || mk.giver !== q.id).map(q => [this.dist(q.x, q.z), q, rec(q)]).sort((a, b) => a[0] - b[0]).map(([, q, r]) => `<li><i style="background:${hex(q.color)}"></i><div><b>${q.name.includes(INFO[q.id].title) ? q.name : `${q.name}，${INFO[q.id].title}`}${r[0]}</b><small>${INFO[q.id].brief}${r[1]}</small></div><button data-a="gps ${q.x.toFixed(1)} ${q.z.toFixed(1)}">${this.far(q.x, q.z)}</button></li>`).join('')}</ul>`;
    return `${this.bar('任务')}<div class="p-b s-task">${A ? `<section><small>正在做</small><h2>${g && INFO[g.id] ? INFO[g.id].title : '主线'}</h2><p>${A.text || ''}</p><button class="p-btn alt${this.arm === 'quit' ? ' arm' : ''}" data-a="quit">${this.arm === 'quit' ? '再按一次，不做了' : '不做这一单了'}</button></section>` : mk ? `<section><small>主线第 ${mk.n} 章</small><h2>${mk.title}</h2><p>${G.story.status().split('· ').pop()}，离你 ${this.far(mk.x, mk.z)}</p><button class="p-btn" data-a="gps ${mk.x.toFixed(1)} ${mk.z.toFixed(1)}">导航过去</button></section>` : `<section><small>主线</small><h2>${G.story.done ? '旧港保住了' : '等一会儿'}</h2><p>${G.story.done ? '两幕十二章全部完成。潮爷下落不明，码头上的渔船又都出海了。' : '过一会儿会有人找你。'}</p></section>`}${list}</div>`;
  }
  v_ach() {
    const G = this.G, A = Object.entries(G.ach), n = A.filter(([k]) => G.save.ach[k]).length;
    return `${this.bar('成就', `${n} / ${A.length}`)}<div class="p-b s-ach"><ul>${A.sort((a, b) => (G.save.ach[b[0]] ? 1 : 0) - (G.save.ach[a[0]] ? 1 : 0)).map(([k, t]) => { const [a, b] = t.split('：'); return `<li class="${G.save.ach[k] ? 'ok' : ''}">${ICON.cup}<div><b>${a}</b><small>${b}</small></div></li>`; }).join('')}</ul></div>`;
  }
  v_set() {
    const G = this.G, w = G.save.bag.wall || 0;
    return `${this.bar('设置')}<div class="p-b s-set"><h3>壁纸</h3><div class="walls">${[0, 1, 2].map(i => `<button data-a="wall ${i}" aria-pressed="${i === w}" aria-label="壁纸 ${i + 1}">${pic('wall-' + i)}</button>`).join('')}</div><h3>手机壳</h3><p>${CASES[G.save.bag.case][0]}。想换颜色，去电子产品店买一个。</p><button class="p-btn" data-a="opts">画质、声音、操作设置</button></div>`;
  }
}
