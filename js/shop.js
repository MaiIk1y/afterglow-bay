// 买东西：走到店员面前按 E，左边是价目单，右边看得见店员；试衣服、理发时看得见自己。世界照常走，警察来了、挨打了会打断。
// 还管几件和东西有关的小事：吃喝的效果倒计时、送花、修车工具包、旅行社的专车。
import { stockOf, priceOf, ask, BUFF_END } from './goods.js';
import { toLocal, roomRay } from './indoor.js';
import { clamp, d2, dampAngle, pick, rand, chance } from './util.js';

const $ = id => document.getElementById(id), { sin, cos, atan2, hypot, PI, max, min } = Math;
const hex = c => '#' + c.toString(16).padStart(6, '0');
export const money = n => '$' + Math.round(n).toLocaleString('en-US');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const KEYS = '↑ ↓ 挑　← → 换颜色、换页　E 买　F 离开';
const BUFF_CN = { fast: '跑得快', regen: '回血快', tough: '抗打', steady: '手稳', drunk: '头晕' };
const THANKS = ['给我的？太好看了！', '哇，谢谢你！', '今天真是个好日子。', '我要插到最好看的瓶子里。', '好久没人送我花了……', '你人真好！'];

export class Shop {
  constructor(G) {
    this.G = G; this.src = null; this.i = 0; this.v = 0; this.tab = ''; this.rep = 0; this.trip = null; this.turn = 0; this.view = null; this.bt = 0;
    G.buff = { fast: 0, regen: 0, tough: 0, steady: 0, drunk: 0 };
    this.box = $('shop');
    this.box.addEventListener('click', e => {
      const q = k => e.target.closest(`[data-${k}]`), v = q('v'), i = q('i'), t = q('tab');
      if (v) this.setVar(+v.dataset.v); else if (i) this.select(+i.dataset.i); else if (t) this.setTab(t.dataset.tab);
      if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    });
    $('shList').addEventListener('dblclick', e => { if (e.target.closest('[data-i]')) this.buy(); });
    $('shBuy').addEventListener('click', () => this.buy());
    $('shBye').addEventListener('click', () => this.hide());
  }
  get open() { return !!this.src; }
  get item() { return this.rows[this.i]; }

  // ---------- 打开、关上 ----------
  // src：title sub bg fg（招牌的颜色）、items() 货架、at 一开始选中哪一件（id）、hi 开场白、me 看自己、room 在哪间屋里、clerk 店员、who 说话的人、cam(it, v) 自己摆镜头
  show(src) {
    const G = this.G;
    if (this.src) this.hide();
    this.src = src; this.fresh = true; G.busy = true; this.turn = 0; this.yaw0 = null; this.rep = 0;
    this.look0 = Object.assign({}, G.player.look);
    $('shName').textContent = src.title; $('shSub').textContent = src.sub || ''; $('shKeys').textContent = src.keys || KEYS; this.box.classList.toggle('job', !!src.job);
    this.box.style.setProperty('--sb', hex(src.bg)); this.box.style.setProperty('--sf', hex(src.fg));
    this.load(); const at = src.at && this.all.find(q => q.id === src.at); this.tab = (at && at.tab) || this.tabs[0] || ''; this.i = 0; this.v = 0;
    this.box.classList.add('show'); document.body.classList.add('shopping');
    G.input.panel = true; G.input.unlock();
    this.say(src.hi || '');
    $('shList').scrollTop = 0; this.select(at ? max(0, this.all.filter(q => !at.tab || q.tab === at.tab).indexOf(at)) : 0, true);
  }
  hide() {
    const G = this.G, s = this.src;
    if (!s) return;
    this.undo(); this.src = null; G.busy = false; G.cam.view = null;
    this.box.classList.remove('show'); document.body.classList.remove('shopping');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    G.input.panel = false;
    if (s.done) s.done();
    G.persist();
    if (!G.paused && !G.mapOpen && !G.busy && G.state !== 'title') G.input.tryLock();
  }
  load() { this.all = this.src.items(); this.tabs = [...new Set(this.all.map(q => q.tab).filter(Boolean))]; }
  // 试穿的脱下来
  undo() {
    const G = this.G, a = this.look0, b = G.player.look;
    if (a && Object.keys(Object.assign({}, a, b)).some(k => a[k] !== b[k])) { G.player.look = Object.assign({}, a); G.people.paint(G.player); }
  }

  // ---------- 挑 ----------
  setTab(t) { if (t === this.tab) return; this.tab = t; this.G.sfx.blip(); this.select(0, true); $('shList').scrollTop = 0; }
  select(i, quiet) {
    const G = this.G; this.rows = this.tabs.length ? this.all.filter(q => q.tab === this.tab) : this.all;
    this.i = clamp(i, 0, max(0, this.rows.length - 1)); const it = this.item;
    this.v = it && it.cur ? it.cur(G) : it && it.id && this.last && this.last.id === it.id ? this.last.v : 0;
    if (!quiet) G.sfx.blip();
    this.try_(); this.render();
    const r = $('shList').children[this.i]; if (r) r.scrollIntoView({ block: 'nearest' });
  }
  setVar(v) { const it = this.item, n = it && it.vars ? it.vars.length : 0; if (n < 2) return; this.v = (v + n) % n; this.G.sfx.blip(); this.try_(); this.render(); }
  try_() { const it = this.item; this.undo(); if (it && it.prev) it.prev(this.G, this.v); }
  say(t, bad) { const m = $('shMsg'); m.textContent = t ? `${t}` : ''; m.classList.toggle('bad', !!bad); if (t && !bad) this.G.sfx.talk(); }

  buy() {
    const G = this.G, it = this.item;
    if (!it || !this.src) return;
    const why = it.no && it.no(G);
    if (why) { this.say(why, true); G.sfx.blip(); return; }
    const p = priceOf(G, it);
    if (G.save.money < p) { this.say(`钱不够，还差 ${money(p - G.save.money)}`, true); G.sfx.blip(); return; }
    if (p) { G.addMoney(-p); G.sfx.cash(); } else G.sfx.door();
    const r = it.buy(G, this.v);
    G.persist();
    if (!this.src) return;         // 买的是车票之类，面板已经关了
    this.look0 = Object.assign({}, G.player.look);
    const n = it.n, t = this.tab; this.load(); if (!this.tabs.includes(t)) this.tab = this.tabs[0] || '';
    this.rows = this.tabs.length ? this.all.filter(q => q.tab === this.tab) : this.all;
    const k = this.rows.findIndex(q => q.n === n); if (k >= 0) this.i = k; else this.i = clamp(this.i, 0, max(0, this.rows.length - 1));
    this.render(); if (r) this.say(r); else this.say('');
  }

  // ---------- 价目单 ----------
  render() {
    const G = this.G, L = $('shList'), T = $('shTabs'), cash = G.save.money;
    T.hidden = this.tabs.length < 2;
    T.replaceChildren(...this.tabs.map(t => { const b = el('button', '', t); b.dataset.tab = t; b.setAttribute('aria-pressed', String(t === this.tab)); return b; }));
    L.replaceChildren(...this.rows.map((it, i) => {
      const b = el('button', 'it'), p = priceOf(G, it), have = it.have ? it.have(G) : '', free = it.free && it.free(G);
      b.dataset.i = i; if (i === this.i) b.classList.add('on');
      if (it.icon && G.arms.hud.icons[it.icon]) { const im = el('img'); im.src = G.arms.hud.icons[it.icon]; im.alt = ''; b.append(im); b.classList.add('ic'); }
      else if (it.md !== undefined) { b.append(el('i', `md m${max(0, it.md)}`)); b.classList.add('dt'); if (it.md < 0) b.classList.add('lock'); }
      else if (it.dot !== undefined) { const d = el('i'); d.style.background = hex(it.dot); b.append(d); b.classList.add('dt'); }
      const n = el('span', 'n', it.n); if (have) n.append(el('small', '', have));
      const c = el('b', p > cash ? 'no' : '', it.tag ? it.tag(G) : free ? '' : p ? money(p) : '免费');
      b.append(n, c); return b;
    }));
    const it = this.item;
    $('shInfo').hidden = !it;
    if (!it) { $('shBuy').hidden = true; return; }
    $('shD').textContent = it.d || ''; $('shF').textContent = typeof it.fx === 'function' ? it.fx(G) : it.fx || '';
    $('shBars').replaceChildren(...(it.bars || []).map(q => { const r = el('div', 'br', q.n), t = el('i'), f = el('b'); f.style.width = (q.v * 100).toFixed(0) + '%'; t.append(f); r.append(t); return r; }));
    const V = $('shVars'); V.hidden = !(it.vars && it.vars.length > 1);
    if (!V.hidden) V.replaceChildren(...it.vars.map((q, i) => { const b = el('button'); b.dataset.v = i; b.title = q.n; b.style.background = hex(q.c); b.setAttribute('aria-pressed', String(i === this.v)); b.setAttribute('aria-label', q.n); return b; }), el('span', '', it.vars[this.v].n));
    else V.replaceChildren();
    const B = $('shBuy'), why = it.no && it.no(G), p = priceOf(G, it), verb = it.verb ? it.verb(G) : '买下';
    B.hidden = false; B.disabled = !!why || p > cash; B.textContent = why || (p ? `${verb}  ${money(p)}` : verb);
    $('shCash').textContent = money(cash);
  }

  // ---------- 每帧 ----------
  // ctl：给角色用的控制（面板开着时是空的）；st：原始按键
  update(dt, ctl, st) {
    this.buffs(dt); this.trips(dt);
    if (this.src) { this.run(dt, st); return; }
    const G = this.G, p = G.player;
    if (G.busy || G.state !== 'play' || G.playerCar || G.hud.talking || G.claimed || p.state !== 'player' || p.swim) return;
    const o = G.rooms.cur;
    if (o && o.serve && !o.hall) {
      const [X, Y] = toLocal(o, p.x, p.z);
      if (hypot(X - o.serve[0], Y - o.serve[1]) < 1.45) { this.counter(o, ctl); return; }
      if (o.key === 'bar' && G.juke.serve(o, X, Y, ctl)) return;
    }
    this.gift(ctl); this.fix(ctl);
  }
  counter(o, ctl) {
    const G = this.G, c = G.rooms.staff.of(o);
    if (!c) { G.prompt = '没有人看店'; return; }
    if (c.fear > 0) return;
    if (G.player.aiming) return;
    if (G.wanted >= 1 && G.policeSeen) { G.prompt = `${o.who || '店员'}：先把外面的警察甩掉再说`; return; }
    G.prompt = `${G.touchHint('E')}${o.key === 'agency' ? '咨询' : o.key === 'salon' ? '理发' : '买东西'}：${o.name}`;
    if (!ctl.action) return;
    if (o.robT > G.clock) { G.hud.sub('你还敢来？！走，走！', '店员'); G.sfx.talk(); c.fear = 3; return; }
    const [title, sub] = o.s.n.split('  ');
    this.show({ title, sub, bg: o.s.panel, fg: o.s.text, items: () => stockOf(G, o), hi: ask(o) + (G.save.bag.sk.deal ? '老主顾便宜一成。' : ''), room: o, clerk: c });
  }
  run(dt, st) {
    const G = this.G, s = this.src;
    if (G.state !== 'play' || G.clock - G.lastHurt < 0.3 || G.playerCar || (s.room && G.rooms.cur !== s.room) || (s.clerk && (s.clerk.slain || s.clerk.fear > 0))) { this.hide(); return; }
    if (G.wanted >= 1 && G.policeSeen) { this.hide(); G.hud.toast('警察来了！', 'warn'); return; }
    if (this.fresh) { this.fresh = false; this.camera(dt, st); return; }      // 打开面板的那一下按键不算
    // 上下左右：按住会连续动
    let dy = (st.nd ? 1 : 0) - (st.nu ? 1 : 0), dx = (st.nr ? 1 : 0) - (st.nl ? 1 : 0);
    const h = Math.abs(st.my) > 0.6 ? -Math.sign(st.my) : 0;
    if (dy) this.rep = 0.38; else if (h) { this.rep -= dt; if (this.rep <= 0) { this.rep = 0.09; dy = h; } }
    if (dy) { const n = this.rows.length; if (n) this.select((this.i + dy + n) % n); }
    if (dx) { if (this.item && this.item.vars && this.item.vars.length > 1) this.setVar(this.v + dx); else if (this.tabs.length > 1) { const n = this.tabs.length; this.setTab(this.tabs[(this.tabs.indexOf(this.tab) + dx + n) % n]); } }
    if (st.reload && this.tabs.length > 1) { const n = this.tabs.length; this.setTab(this.tabs[(this.tabs.indexOf(this.tab) + 1) % n]); }
    if (st.action || st.jumpEdge || st.ok) { this.buy(); if (!this.src) return; }
    if ((st.enter && !st.ok) || st.back) { this.hide(); return; }
    this.camera(dt, st);
  }
  // 镜头：看店员，或者看自己（试衣服、鞋、帽子时对准那一块）
  camera(dt, st) {
    const G = this.G, ch = G.player, s = this.src, it = this.item, V = this.view || (this.view = {});
    if (st.lookX) this.turn += st.lookX * 0.009;
    if (s.cam) { s.cam(V, it, this.v, dt, this.turn); G.cam.view = V; return; }
    if (s.me || (it && it.prev)) {
      const o = s.room, dist = a => (o ? roomRay(o.b, ch.x, ch.y + 0.5, ch.z, sin(a), 0, cos(a), 4, false) : 4), up = a => (o ? roomRay(o.b, ch.x, ch.y + 1.4, ch.z, sin(a), 0, cos(a), 4, false) : 4);
      if (this.yaw0 === null) {
        // 找一个前面最空的方向摆镜头
        let best = -1; const back = ch.h;
        for (let k = 0; k < 16; k++) { const a = (k / 16) * 2 * PI, q = min(up(a), 3.2) + 0.7 * min(dist(a), 2.6) - 0.15 * Math.abs(Math.atan2(sin(a - back), cos(a - back))); if (q > best) { best = q; this.yaw0 = a; } }
      }
      const a = this.yaw0, k = it && it.tab === '鞋' ? 2 : it && (it.tab === '帽子' || /[发染]/.test(it.n)) ? 1 : 0;
      const [cy, want, half, eye] = [[0.93, 3.0, 1.06, 1.25], [1.62, 1.35, 0.36, 1.74], [0.20, 1.55, 0.46, 0.85]][k], hs = ch.hs || 1;
      const d = clamp(min(up(a) - 0.3, want), 0.9, want);
      V.x = ch.x + sin(a) * d; V.y = ch.y + eye * hs; V.z = ch.z + cos(a) * d; V.lx = ch.x; V.ly = ch.y + cy * hs; V.lz = ch.z; V.fov = clamp(2 * Math.atan(half / d) * 180 / PI, 22, 78);
      ch.h = dampAngle(ch.h, a + [0.3, 0.62, 0.5][k] + this.turn, 9, dt);
    } else if (s.clerk) {
      const c = s.clerk, dx = c.x - ch.x, dz = c.z - ch.z, L = hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
      V.x = ch.x - ux * 0.30 - uz * 0.46; V.z = ch.z - uz * 0.30 + ux * 0.46; V.y = ch.y + 1.66; V.lx = c.x; V.lz = c.z; V.ly = c.y + 1.28; V.fov = 50;
      ch.h = dampAngle(ch.h, atan2(dx, dz), 9, dt);
    } else { G.cam.view = null; return; }
    G.cam.view = V;
  }

  // ---------- 吃喝的效果 ----------
  buffs(dt) {
    const G = this.G, B = G.buff, b = G.save.bag;
    G.gripK = b.sk.drive ? 1.08 : 1; G.accK = b.gear.chip ? 1.08 : 1;
    for (const k in B) if (B[k] > 0 && (B[k] -= dt) <= 0) { B[k] = 0; if (BUFF_END[k]) G.hud.toast(BUFF_END[k]); }
    if ((this.bt -= dt) <= 0) {
      this.bt = 0.5;
      const s = Object.keys(B).filter(k => B[k] > 0).map(k => `${BUFF_CN[k]} ${B[k] >= 60 ? Math.ceil(B[k] / 60) + '分' : Math.ceil(B[k]) + '秒'}`).join('　');
      if (s !== this.bs) { this.bs = s; $('buffs').textContent = s; $('buffs').hidden = !s; }
    }
  }
  // ---------- 送花 ----------
  gift(ctl) {
    const G = this.G, b = G.save.bag, p = G.player;
    if (!b.flower || G.prompt || p.aiming || G.wanted >= 1) return;
    let best = null, bd = 4;
    for (const c of G.peds.peds) if ((c.state === 'walk' || c.state === 'browse') && c.kind === 'ped' && !c.gifted) { const d = d2(c.x, c.z, p.x, p.z); if (d < bd) { bd = d; best = c; } }
    if (!best) return;
    G.prompt = `${G.touchHint('E')}送一束花（还有 ${b.flower} 束）`;
    if (!ctl.action) return;
    b.flower--; best.gifted = true; best.state = 'wave'; best.thank = 2.6; best.speed = best.vx = best.vz = 0; best.h = atan2(p.x - best.x, p.z - best.z);
    b.gave = (b.gave || 0) + 1; G.hud.sub(pick(THANKS), '路人'); G.sfx.talk();
    if (chance(0.3)) { const n = Math.round(rand(8, 60)); G.addMoney(n); G.hud.toast(`对方塞给你 ${money(n)}`); G.sfx.cash(); }
    if (b.gave >= 10) G.achieve('florist');
    G.persist();
  }
  // ---------- 修车工具包 ----------
  fix(ctl) {
    const G = this.G, b = G.save.bag;
    if (!b.kit) return;
    const c = G.pc.nearCar();
    if (!c || c.dead || c.driver || c.isBoat || c.hp > c.t.hp * 0.8) return;
    G.prompt = `${G.prompt ? G.prompt + '　' : ''}${G.touchHint('E')}修车（工具包还有 ${b.kit} 个）`;
    if (!ctl.action) return;
    b.kit--; c.hp = c.t.hp; if (c.repair) c.repair(); G.arms.shots.dropCar(c); G.fx.sparks(c.x, c.y + 0.7, c.z, 10, 2); G.sfx.door(); G.hud.toast(`${c.t.cn}修好了`); G.persist();
  }
  // ---------- 旅行社的专车 ----------
  travel(t) { this.hide(); this.G.busy = true; this.trip = { t: 0, to: t }; $('fade').classList.add('on'); }
  trips(dt) {
    const G = this.G, T = this.trip;
    if (!T) return;
    T.t += dt;
    if (T.t > 0.8 && !T.done) {
      T.done = true; if (G.playerCar) G.pc.exit(true); const P = G.W.places, q = T.to.at ? P[T.to.at] : T.to, h = T.to.h ?? q.h ?? 0;
      G.pc.spawn(q.x, q.z, h); if (q.y !== undefined) G.player.y = q.y;
      G.time = (G.time + 0.5) % 24; G.cam.yaw = h; G.cam.pitch = 0.2; G.cam.blend = 1; G.cam.vk = 0; G.setWanted(0);
      G.hud.toast(`到了：${T.to.n}`);
    }
    if (T.t > 1.3) { this.trip = null; G.busy = false; $('fade').classList.remove('on'); }
  }
}
