// 界面：金钱、通缉星、时间、任务目标、提示、速度表、小地图与大地图
import { SIZE, PIER, PLAT, RAMPS, WHEEL } from './const.js';
import { fmtMoney, fmtTime, clamp } from './util.js';
import { WP_COLOR } from './nav.js';

const $ = id => document.getElementById(id);
const MAPC = {
  field: '#2d4033', water: '#1d5470', sand: '#c9b48a', quay: '#5a5f63', road: '#d6cebd', block: '#39434c',
  bld: '#58646f', park: '#4b7d4f', plaza: '#b9a888', pier: '#a88a68',
};

function buildMap(W) {
  const S = 0.75, X0 = -215, Z0 = -70, X1 = 845, Z1 = 840;
  const cv = document.createElement('canvas');
  cv.width = Math.round((X1 - X0) * S); cv.height = Math.round((Z1 - Z0) * S);
  const g = cv.getContext('2d');
  const R = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect((x0 - X0) * S, (z0 - Z0) * S, (x1 - x0) * S, (z1 - z0) * S); };
  R(X0, Z0, X1, Z1, MAPC.field);
  R(X0, Z0, -70, Z1, MAPC.water);
  R(-70, Z0, -8, 300, MAPC.quay);
  R(-70, 300, -8, Z1, MAPC.sand);
  R(-12, -12, SIZE + 12, SIZE + 12, '#8d877c');
  R(-8, -8, SIZE + 8, SIZE + 8, MAPC.road);
  for (const b of W.blocks) {
    R(b.bx0, b.bz0, b.bx1, b.bz1, '#4a535b');
    R(b.x0, b.z0, b.x1, b.z1, b.kind === 'park' ? MAPC.park : b.kind === 'plaza' ? MAPC.plaza : MAPC.block);
  }
  for (const k of ['tower', 'normal', 'house', 'rib']) for (const o of W.L.bld[k]) if (o.base < 1) R(o.x - o.w / 2, o.z - o.d / 2, o.x + o.w / 2, o.z + o.d / 2, k === 'rib' ? '#6a6458' : MAPC.bld);
  R(PIER.x0, PIER.z0, PIER.x1, PIER.z1, MAPC.pier);
  R(PLAT.x0, PLAT.z0, PLAT.x1, PLAT.z1, MAPC.pier);
  for (const r of RAMPS) R(r.x - r.wid / 2, Math.min(r.z, r.z + r.dz * r.len), r.x + r.wid / 2, Math.max(r.z, r.z + r.dz * r.len), '#f2b632');
  return { cv, S, X0, Z0 };
}

const hex = c => '#' + c.toString(16).padStart(6, '0');
const WPC = hex(WP_COLOR);
// 导航路线：深色描边 + 目标颜色
function strokeRoute(g, path, to, w0, w1, col) {
  g.beginPath();
  path.forEach(([x, z], i) => { const [sx, sy] = to(x, z); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.lineWidth = w0; g.strokeStyle = 'rgba(16,32,43,0.85)'; g.stroke();
  g.lineWidth = w1; g.strokeStyle = col; g.stroke();
}

const LABELS = [
  ['旧港码头', -38, 150], ['金沙海滩', -38, 660], ['晚霞栈桥', -150, 600], ['天际中心', 470, 300], ['晚霞广场', 416, 452],
  ['老城街区', 224, 470], ['棕榈住宅区', 690, 720], ['东郊荒野', 805, 470],
];

export class HUD {
  constructor(G) {
    this.G = G;
    this.map = buildMap(G.W);
    this.mini = $('mini');
    this.mctx = this.mini.getContext('2d');
    this.big = $('bigc');
    this.bctx = this.big.getContext('2d');
    this.prev = {};
    this.money = 0;
    this.bannerT = 0;
    this.areaT = 0;
    this.lastArea = '';
    this.stars = Array.from($('stars').children);
  }
  set(id, key, val, fn) {
    if (this.prev[key] === val) return;
    this.prev[key] = val;
    fn($(id), val);
  }
  toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    el.textContent = text;
    const box = $('toasts');
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => el.classList.add('out'), 2600);
    setTimeout(() => el.remove(), 3200);
  }
  banner(title, sub = '', color = '', dur = 3) {
    $('bTitle').textContent = title;
    $('bSub').textContent = sub;
    const b = $('banner');
    b.style.setProperty('--bc', color || 'var(--sun)');
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    this.bannerT = dur;
  }
  area(name) {
    if (name === this.lastArea) return;
    this.lastArea = name;
    const a = $('area');
    a.textContent = name;
    a.classList.remove('show'); void a.offsetWidth; a.classList.add('show');
    this.areaT = 3.2;
  }
  update(dt) {
    const G = this.G;
    // 金钱滚动显示
    const target = G.save.money;
    this.money += (target - this.money) * Math.min(1, dt * 6);
    if (Math.abs(target - this.money) < 1) this.money = target;
    this.set('money', 'money', Math.round(this.money), (e, v) => (e.textContent = fmtMoney(v)));
    // 通缉星
    const st = Math.floor(G.wanted + 1e-6);
    const flash = G.wanted >= 1 && !G.policeSeen && Math.floor(G.clock * 3) % 2 === 0;
    const key = st + (flash ? 'f' : '') + (G.wanted >= 1 ? 'w' : '');
    if (this.prev.stars !== key) {
      this.prev.stars = key;
      this.stars.forEach((s, i) => { s.classList.toggle('on', i < st && !flash); s.classList.toggle('dim', i < st && flash); });
      $('stars').classList.toggle('hot', G.wanted >= 1);
    }
    this.set('hpbar', 'hp', Math.round(G.playerHP), (e, v) => { e.firstElementChild.style.width = v + '%'; e.classList.toggle('low', v < 30); });
    const hh = Math.floor(G.time) % 24, mm = Math.floor((G.time % 1) * 60);
    this.set('clock', 'clock', `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, (e, v) => (e.textContent = v));
    // 任务
    const M = G.missions;
    const obj = M.objective();
    this.set('objText', 'obj', obj ? obj.text : '', (e, v) => { e.textContent = v; $('obj').hidden = !v; });
    const tm = obj && obj.timer != null ? fmtTime(obj.timer) : '';
    this.set('objTimer', 'tm', tm, (e, v) => { e.textContent = v; e.hidden = !v; });
    this.set('objTimer', 'tmw', obj && obj.timer != null && obj.timer < 10, (e, v) => e.classList.toggle('warn', v));
    this.set('prompt', 'prompt', G.prompt || '', (e, v) => { e.textContent = v; e.classList.toggle('show', !!v); });
    // 速度表
    const car = G.playerCar;
    this.set('speedo', 'inCar', !!car, (e, v) => e.classList.toggle('show', v));
    if (car) {
      this.set('spd', 'spd', Math.round(Math.abs(car.vf) * 3.6), (e, v) => (e.textContent = v));
      this.set('carName', 'cn', car.t.cn, (e, v) => (e.textContent = v));
      this.set('carHp', 'chp', Math.round((car.hp / car.t.hp) * 100), (e, v) => { e.firstElementChild.style.width = v + '%'; e.classList.toggle('low', v < 35); });
    }
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').classList.remove('show'); }
    if (this.areaT > 0) { this.areaT -= dt; if (this.areaT <= 0) $('area').classList.remove('show'); }
    // 导航距离
    const nav = G.nav;
    const nd = nav && nav.path ? (nav.len >= 1000 ? (nav.len / 1000).toFixed(1) + ' 公里' : Math.max(10, Math.round(nav.len / 10) * 10) + ' 米') : '';
    this.set('navd', 'navd', nd, (e, v) => { e.textContent = v; e.hidden = !v; });
    this.set('navd', 'navc', nav ? nav.color : '', (e, v) => e.style.setProperty('--nc', v));
    this.drawMini();
    if (G.mapOpen) this.drawBig();
  }
  drawMini() {
    const G = this.G, cv = this.mini, g = this.mctx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = cv.clientWidth || 160;
    if (cv.width !== Math.round(size * dpr)) { cv.width = cv.height = Math.round(size * dpr); }
    const W = cv.width, c = W / 2;
    const p = G.playerPos;
    const range = G.playerCar ? 150 + Math.min(80, G.playerCar.speed * 2) : 110;
    const k = c / range;
    const yaw = G.cam.yaw;
    const a = -Math.PI / 2 - Math.atan2(Math.cos(yaw), Math.sin(yaw));
    const ca = Math.cos(a), sa = Math.sin(a);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, W);
    g.save();
    g.beginPath(); g.arc(c, c, c - 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = MAPC.field; g.fillRect(0, 0, W, W);
    g.translate(c, c); g.rotate(a); g.scale(k / this.map.S, k / this.map.S);
    g.drawImage(this.map.cv, -(p.x - this.map.X0) * this.map.S, -(p.z - this.map.Z0) * this.map.S);
    g.restore();
    const to = (x, z) => { const dx = (x - p.x) * k, dz = (z - p.z) * k; return [c + dx * ca - dz * sa, c + dx * sa + dz * ca]; };
    const s = W / 180;
    const nav = G.nav;
    if (nav && nav.path) {
      g.save();
      g.beginPath(); g.arc(c, c, c - 1, 0, Math.PI * 2); g.clip();
      strokeRoute(g, nav.path, to, 7 * s, 3.8 * s, nav.color);
      g.restore();
    }
    const dot = (x, z, r, fill, edge = false, ring = null) => {
      let [sx, sy] = to(x, z);
      const dx = sx - c, dy = sy - c, L = Math.hypot(dx, dy), lim = c - r - 3;
      if (L > lim) { if (!edge) return; sx = c + (dx / L) * lim; sy = c + (dy / L) * lim; }
      g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill();
      if (ring) { g.lineWidth = r * 0.35; g.strokeStyle = ring; g.stroke(); }
    };
    const M = G.missions;
    if (!M.active) for (const gv of M.givers) dot(gv.x, gv.z, 5 * s, '#' + gv.color.toString(16).padStart(6, '0'), true, '#10202b');
    const gz = G.W.places.garage;
    if (gz) dot(gz.x, gz.z, 4 * s, '#ffcf4a', G.wanted >= 1, '#10202b');
    const blink = Math.floor(G.clock * 4) % 2;
    for (const car of G.cars) if (car.kind === 'police' && car.active && !car.dead && car.ai) dot(car.x, car.z, 3.6 * s, G.wanted >= 1 ? (blink ? '#ff3b3b' : '#3b6bff') : '#7fa0ff', false, '#10202b');
    for (const o of G.traffic.officers) dot(o.x, o.z, 2.6 * s, '#3b6bff');
    for (const t of M.targets()) dot(t.x, t.z, (t.small ? 4 : 6) * s, t.small ? 'rgba(255,207,74,0.45)' : '#' + (t.color || 0xffcf4a).toString(16).padStart(6, '0'), !t.small, '#10202b');
    if (nav && nav.waypoint) dot(nav.waypoint.x, nav.waypoint.z, 5.5 * s, WPC, true, '#10202b');
    // 玩家箭头
    const h = G.playerCar ? G.playerCar.h : G.player.h;
    const hx = Math.sin(h), hz = Math.cos(h);
    const ang = Math.atan2(hx * sa + hz * ca, hx * ca - hz * sa);
    g.save(); g.translate(c, c); g.rotate(ang);
    g.beginPath(); g.moveTo(9 * s, 0); g.lineTo(-6 * s, 6 * s); g.lineTo(-3 * s, 0); g.lineTo(-6 * s, -6 * s); g.closePath();
    g.fillStyle = '#fff6ea'; g.fill(); g.lineWidth = 2 * s; g.strokeStyle = '#10202b'; g.stroke();
    g.restore();
    // 北向标记
    const [nx, ny] = (() => { const dx = 0, dz = -1; return [dx * ca - dz * sa, dx * sa + dz * ca]; })();
    g.fillStyle = '#fff6ea'; g.font = `700 ${11 * s}px "Noto Sans SC",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('北', c + nx * (c - 9 * s), c + ny * (c - 9 * s));
  }
  drawBig() {
    const G = this.G, cv = this.big, g = this.bctx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const m = this.map;
    const sc = Math.min((cv.width - 40 * dpr) / m.cv.width, (cv.height - 40 * dpr) / m.cv.height);
    const ox = (cv.width - m.cv.width * sc) / 2, oy = (cv.height - m.cv.height * sc) / 2;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#10202b'; g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(m.cv, ox, oy, m.cv.width * sc, m.cv.height * sc);
    const to = (x, z) => [ox + (x - m.X0) * m.S * sc, oy + (z - m.Z0) * m.S * sc];
    this.bt = { ox, oy, sc, dpr };
    const fs = Math.max(11, Math.min(16, cv.width / 70)) * (dpr > 1 ? 1.4 : 1);
    const nav = G.nav;
    if (nav && nav.path) strokeRoute(g, nav.path, to, fs * 0.62, fs * 0.34, nav.color);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const label = (t, x, z, size, col, bold = 700) => {
      const [sx, sy] = to(x, z);
      g.font = `${bold} ${size}px "Noto Sans SC",sans-serif`;
      g.lineWidth = size * 0.28; g.strokeStyle = 'rgba(16,32,43,0.85)'; g.strokeText(t, sx, sy);
      g.fillStyle = col; g.fillText(t, sx, sy);
    };
    for (const [t, x, z] of LABELS) label(t, x, z, fs * 1.05, 'rgba(255,246,234,0.82)', 900);
    const P = G.W.places;
    const pin = (x, z, col, text) => {
      const [sx, sy] = to(x, z);
      g.beginPath(); g.arc(sx, sy, fs * 0.45, 0, Math.PI * 2); g.fillStyle = col; g.fill();
      g.lineWidth = fs * 0.15; g.strokeStyle = '#10202b'; g.stroke();
      if (text) label(text, x, z + 22 / (m.S * sc) * dpr * 0.9, fs * 0.82, '#fff6ea');
    };
    pin(P.police.x, P.police.z, '#3b6bff', '警察局');
    pin(P.hospital.x, P.hospital.z, '#ff5a52', '晚霞医院');
    pin(P.garage.x, P.garage.z, '#ffcf4a', '快喷车行（换色甩通缉）');
    for (const r of RAMPS) pin(r.x, r.z + r.len / 2, '#f2b632', '特技跳台');
    pin(WHEEL.x, WHEEL.z, '#ff6a4d', '摩天轮');
    if (!G.missions.active) for (const gv of G.missions.givers) pin(gv.x, gv.z, '#' + gv.color.toString(16).padStart(6, '0'), gv.name);
    for (const t of G.missions.targets()) if (!t.small) pin(t.x, t.z, '#' + (t.color || 0xffcf4a).toString(16).padStart(6, '0'), t.label || '目标');
    if (nav && nav.waypoint) pin(nav.waypoint.x, nav.waypoint.z, WPC, '导航点');
    const p = G.playerPos, [px, py] = to(p.x, p.z);
    const hh = G.playerCar ? G.playerCar.h : G.player.h;
    g.save(); g.translate(px, py); g.rotate(Math.atan2(Math.cos(hh), Math.sin(hh)));
    const s = fs * 0.9;
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.7, s * 0.7); g.lineTo(-s * 0.35, 0); g.lineTo(-s * 0.7, -s * 0.7); g.closePath();
    g.fillStyle = '#fff6ea'; g.fill(); g.lineWidth = s * 0.25; g.strokeStyle = '#ff6a4d'; g.stroke();
    g.restore();
  }
  // 大地图上的点击位置换算成世界坐标；tol 是“点在已有导航点上”的判定半径（米）
  bigToWorld(clientX, clientY) {
    const t = this.bt;
    if (!t) return null;
    const r = this.big.getBoundingClientRect(), k = this.map.S * t.sc;
    const px = (clientX - r.left) * t.dpr, py = (clientY - r.top) * t.dpr;
    return { x: (px - t.ox) / k + this.map.X0, z: (py - t.oy) / k + this.map.Z0, tol: (26 * t.dpr) / k };
  }
}
