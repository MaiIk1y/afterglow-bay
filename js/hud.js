// 界面：金钱、通缉星、时间和天气、任务目标、提示、对话字幕、电台、速度表、小地图与大地图
import { PIER, PLAT, RAMPS, WHEEL } from './const.js';
import { DECKS, HARBORS } from './deck.js';
import { CITY, CHANNEL } from './city.js';
import { fmtMoney, fmtTime, clamp } from './util.js';
import { WP_COLOR } from './nav.js';
import { terrainH } from './terrain.js';

const $ = id => document.getElementById(id);
const MAPC = {
  field: '#2d4033', water: '#1d5470', sand: '#c9b48a', quay: '#5a5f63', road: '#d6cebd', block: '#39434c',
  bld: '#58646f', park: '#4b7d4f', plaza: '#b9a888', pier: '#a88a68',
};

function buildMap(W) {
  const S = 0.75, X0 = -430, Z0 = -970, X1 = 1910, Z1 = 1250;
  const cv = document.createElement('canvas');
  cv.width = Math.round((X1 - X0) * S); cv.height = Math.round((Z1 - Z0) * S);
  const g = cv.getContext('2d');
  const R = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.fillRect((x0 - X0) * S, (z0 - Z0) * S, (x1 - x0) * S, (z1 - z0) * S); };
  const L = W.L, net = W.net;
  R(X0, Z0, X1, Z1, MAPC.water);
  R(CITY.seaX, CITY.northZ - 2, 1313, CITY.quayZ, MAPC.field);
  R(CITY.seaX, CITY.northZ - 2, CITY.beachX, CITY.portZ - 5, MAPC.sand);
  R(CITY.seaX, CITY.portZ - 5, CITY.beachX, CITY.quayZ, MAPC.quay);
  R(CITY.beachX, CITY.portZ, CITY.eastX + 4, CITY.quayZ, MAPC.quay);
  shadeHills(g, cv.width, cv.height, S, X0, Z0);
  // 道路：每段路按它的宽度画一条粗线（方头，路口处正好补满），断头路尽头画个圆
  g.lineCap = 'square'; g.lineJoin = 'round'; g.strokeStyle = MAPC.road;
  for (const e of net.edges) {
    g.lineWidth = e.hw * 2 * S;
    g.beginPath();
    e.pts.forEach((p, i) => { const sx = (p[0] - X0) * S, sy = (p[2] - Z0) * S; if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
    g.stroke();
  }
  g.fillStyle = MAPC.road;
  for (const nd of net.nodes) if (nd.bulb) { g.beginPath(); g.arc((nd.bulb.x - X0) * S, (nd.bulb.z - Z0) * S, nd.bulb.r * S, 0, Math.PI * 2); g.fill(); }
  // 人行道、街区
  for (const o of L.outer) R(o.x0, o.z0, o.x1, o.z1, '#4a535b');
  const lotC = { park: MAPC.park, river: MAPC.park, plaza: MAPC.plaza, port: '#4d5256', ind: '#4d5256' };
  for (const b of W.blocks) {
    R(b.bx0, b.bz0, b.bx1, b.bz1, '#4a535b');
    R(b.x0, b.z0, b.x1, b.z1, lotC[b.kind] || MAPC.block);
  }
  // 清水河：桥和桥之间露出来的混凝土河道、中间一道水，西岸的维修通道画一条细线
  for (const b of W.blocks) {
    if (b.kind !== 'river') continue;
    const z0 = Math.max(b.bz0, CHANNEL.z0), z1 = Math.min(b.bz1, CHANNEL.z1);
    if (z1 <= z0) continue;
    R(CHANNEL.x0, z0, CHANNEL.x1, z1, '#8d8a82');
    R(CHANNEL.t0, z0, CHANNEL.t1, z1, '#7c7972');
    R(CHANNEL.cx - 2.6, z0, CHANNEL.cx + 2.6, z1, MAPC.water);
  }
  g.lineCap = 'butt'; g.strokeStyle = '#b3ab98';
  for (const e of net.edges) {
    if (e.kind !== 'channel') continue;
    g.lineWidth = e.hw * 1.3 * S;
    g.beginPath();
    e.pts.forEach((p, i) => { const sx = (p[0] - X0) * S, sy = (p[2] - Z0) * S; if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
    g.stroke();
  }
  g.lineCap = 'square'; g.strokeStyle = MAPC.road;
  for (const k of ['tower', 'normal', 'house', 'rib']) for (const o of L.bld[k]) if (o.base < 1) R(o.x - o.w / 2, o.z - o.d / 2, o.x + o.w / 2, o.z + o.d / 2, k === 'rib' ? '#6a6458' : MAPC.bld);
  R(PIER.x0, PIER.z0, PIER.x1, PIER.z1, MAPC.pier);
  R(PLAT.x0, PLAT.z0, PLAT.x1, PLAT.z1, MAPC.pier);
  for (const d of DECKS) R(d.x0, d.z0, d.x1, d.z1, d.k === 'timber' ? MAPC.pier : '#c4bba8');
  for (const r of RAMPS) R(r.x - r.wid / 2, Math.min(r.z, r.z + r.dz * r.len), r.x + r.wid / 2, Math.max(r.z, r.z + r.dz * r.len), '#f2b632');
  // 山上：别墅、露台、泳池、天文台和电视塔的广场
  const H = L.hill;
  if (H) {
    const disc = (x, z, r, c) => { g.fillStyle = c; g.beginPath(); g.arc((x - X0) * S, (z - Z0) * S, r * S, 0, Math.PI * 2); g.fill(); };
    if (H.obs) disc(H.obs.x, H.obs.z, H.obs.r, MAPC.plaza);
    if (H.tv) disc(H.tv.x, H.tv.z, 14.6, MAPC.plaza);
    for (const d of H.drives) R(d.x0, d.z0, d.x1, d.z1, '#8d8a82');
    for (const d of H.decks) R(d.x0, d.z0, d.x1, d.z1, d.wood ? MAPC.pier : '#9c937f');
    for (const o of L.bld.villa) R(o.x - o.w / 2, o.z - o.d / 2, o.x + o.w / 2, o.z + o.d / 2, MAPC.bld);
    for (const p of H.pools) R(p.x0, p.z0, p.x1, p.z1, '#4fb3cf');
  }
  // 高架快速路和匝道：盖在街区、河道上面，深色描边、橙黄色路面
  g.lineCap = 'butt';
  for (const pass of [0, 1]) for (const e of net.edges) {
    if (!e.deck) continue;
    g.lineWidth = (e.hw * 2 + (pass ? 0 : 2.6)) * S;
    g.strokeStyle = pass ? (e.kind === 'ramp' ? '#d6a24e' : '#e9b452') : 'rgba(18,24,30,0.8)';
    g.beginPath();
    e.pts.forEach((p, i) => { const sx = (p[0] - X0) * S, sy = (p[2] - Z0) * S; if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
    g.stroke();
  }
  g.lineCap = 'square';
  return { cv, S, X0, Z0 };
}

// 北边、东边的山：按海拔上色（低处深绿，越高越偏枯黄，陡坡发灰），西北来的光打出山体明暗，每 10 米一条淡淡的等高线
function shadeHills(g, W, Hp, S, X0, Z0) {
  if (Hp <= 0) return;
  const hs = new Float32Array(W * Hp);
  for (let py = 0; py < Hp; py++) for (let px = 0; px < W; px++) {
    const h = terrainH(X0 + (px + 0.5) / S, Z0 + (py + 0.5) / S);
    hs[py * W + px] = h === h ? h : -99;
  }
  const img = g.getImageData(0, 0, W, Hp), d = img.data;
  const stops = [[0, 45, 64, 51], [24, 58, 80, 54], [50, 84, 92, 62], [90, 112, 108, 82], [160, 128, 122, 100]];
  const lx = -0.5, ly = 0.7, lz = -0.5, flat = ly / Math.hypot(lx, ly, lz);
  const at = (px, py) => hs[Math.min(Hp - 1, Math.max(0, py)) * W + Math.min(W - 1, Math.max(0, px))];
  for (let py = 0; py < Hp; py++) for (let px = 0; px < W; px++) {
    const h = hs[py * W + px];
    if (!(h > -1.2)) continue;
    const x = X0 + (px + 0.5) / S, z = Z0 + (py + 0.5) / S, i0 = (py * W + px) * 4;
    d[i0] = 45; d[i0 + 1] = 64; d[i0 + 2] = 51;
    const gx = (at(px + 2, py) - at(px - 2, py)) * S / 4, gz = (at(px, py + 2) - at(px, py - 2)) * S / 4;
    let k = 0;
    while (k < stops.length - 2 && h > stops[k + 1][0]) k++;
    const a = stops[k], b = stops[k + 1], t = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0])));
    let r = a[1] + (b[1] - a[1]) * t, gg = a[2] + (b[2] - a[2]) * t, bb = a[3] + (b[3] - a[3]) * t;
    const sl = Math.hypot(gx, gz), rk = Math.min(1, Math.max(0, (sl - 0.35) / 0.3));
    r += (104 - r) * rk; gg += (102 - gg) * rk; bb += (96 - bb) * rk;
    // 海边低处是沙滩
    if (h < 2.5 && (x < 10 || x > 1700 || z < -800 || z > 985)) { const sd = clamp(1.15 - h / 2.5, 0, 1); r += (201 - r) * sd; gg += (180 - gg) * sd; bb += (138 - bb) * sd; }
    // 山体明暗：平地正好是原色
    const nl = Math.hypot(gx, 1, gz), dot = (-gx * lx + ly - gz * lz) / (nl * Math.hypot(lx, ly, lz));
    let sh = Math.min(1.35, Math.max(0.5, dot / flat));
    // 等高线
    const c0 = Math.floor(h / 10);
    if (Math.floor(at(px + 1, py) / 10) !== c0 || Math.floor(at(px, py + 1) / 10) !== c0) sh *= 0.86;
    // 和城市的草地衔接：很低的地方慢慢过渡回原来的底色
    const f = x < 10 || x > 1700 || z < -800 || z > 985 ? 1 : Math.min(1, Math.max(0, h) / 1.5), i = i0;
    d[i] = d[i] + (Math.min(255, r * sh) - d[i]) * f;
    d[i + 1] = d[i + 1] + (Math.min(255, gg * sh) - d[i + 1]) * f;
    d[i + 2] = d[i + 2] + (Math.min(255, bb * sh) - d[i + 2]) * f;
  }
  g.putImageData(img, 0, 0);
}

const hex = c => '#' + c.toString(16).padStart(6, '0');
// 地图上的一片地方：虚线圈，里面淡淡填色
const ring = (g, x, y, r, c, w) => { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = rgba(c, 0.28); g.fill(); g.lineWidth = w; g.strokeStyle = hex(c); g.setLineDash([w * 4, w * 3]); g.stroke(); g.setLineDash([]); };
const rgba = (c, a) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
const WPC = hex(WP_COLOR);
const GOLD = '#fff1c0', LOCKUP = '#8fb3c9';
// 字幕里说话人名字的颜色
const WHO = {
  海伯: '#ffcf4a', 你: '#fff6ea', 大飞: '#ff6a4d', 小雷: '#ff8a5c', 阿梅: '#ff5fa2', 老K: '#b97cff',
  打手: '#9aa3ad', 广播: '#7ee0e8', 五金铺老板: '#c9b48a', 胖姐: '#7bd84f',
  莺姐: '#ff7d8c', 老张: '#6fc3e6', 潮爷: '#e8e2cf', 销售: '#c9b48a',
};
const whoC = w => WHO[(w || '').replace('（电话）', '')];
// 导航路线：深色描边 + 目标颜色
function strokeRoute(g, path, to, w0, w1, col) {
  g.beginPath();
  path.forEach(([x, z], i) => { const [sx, sy] = to(x, z); if (i) g.lineTo(sx, sy); else g.moveTo(sx, sy); });
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.lineWidth = w0; g.strokeStyle = 'rgba(16,32,43,0.85)'; g.stroke();
  g.lineWidth = w1; g.strokeStyle = col; g.stroke();
}

const LABELS = [
  ['天际中心', 397, 262], ['晚霞广场', 363, 500], ['老城街区', 470, 712], ['海风公园', 135, 582], ['金沙海滩', -42, 200],
  ['晚霞栈桥', -98, 518], ['旧港码头', 600, 905], ['清水河', 710, 440], ['东港工业区', 953, 160], ['棕榈住宅区', 953, 600],
  ['东郊荒野', 1238, 720], ['云顶山', 580, -200], ['北岸', 620, -860], ['东岸', 1740, 420], ['晚霞湾', -250, 330],
];

const HOMEC = '#7fe08a';
function house(g, x, y, r, col) {
  g.beginPath(); g.moveTo(x, y - r * 1.15); g.lineTo(x + r * 1.2, y - r * 0.1); g.lineTo(x + r * 0.85, y - r * 0.1); g.lineTo(x + r * 0.85, y + r); g.lineTo(x - r * 0.85, y + r); g.lineTo(x - r * 0.85, y - r * 0.1); g.lineTo(x - r * 1.2, y - r * 0.1); g.closePath();
  g.fillStyle = col; g.fill(); g.lineWidth = r * 0.28; g.strokeStyle = '#10202b'; g.stroke();
}
// 名车馆：深色小方块里一台车
function carMark(g, x, y, r, bg = '#10202b', fg = '#e9d3a2') {
  g.fillStyle = bg; g.fillRect(x - r, y - r, r * 2, r * 2); if (bg !== '#10202b') { g.lineWidth = r * 0.24; g.strokeStyle = '#10202b'; g.strokeRect(x - r, y - r, r * 2, r * 2); } g.fillStyle = fg; g.beginPath(); g.moveTo(x - r * 0.8, y + r * 0.35); g.lineTo(x - r * 0.8, y); g.lineTo(x - r * 0.42, y - r * 0.12); g.lineTo(x - r * 0.18, y - r * 0.52); g.lineTo(x + r * 0.3, y - r * 0.52); g.lineTo(x + r * 0.55, y - r * 0.08); g.lineTo(x + r * 0.8, y + r * 0.05); g.lineTo(x + r * 0.8, y + r * 0.35); g.closePath(); g.fill();
  g.beginPath(); g.arc(x - r * 0.42, y + r * 0.38, r * 0.2, 0, 7); g.arc(x + r * 0.42, y + r * 0.38, r * 0.2, 0, 7); g.fill();
}
// 自己的车船：珊瑚色小方块
const MINE = '#ff6a4d';
function boatMark(g, x, y, r) {
  g.fillStyle = MINE; g.fillRect(x - r, y - r, r * 2, r * 2); g.lineWidth = r * 0.24; g.strokeStyle = '#10202b'; g.strokeRect(x - r, y - r, r * 2, r * 2); g.fillStyle = '#10202b';
  g.beginPath(); g.moveTo(x - r * 0.72, y + r * 0.18); g.lineTo(x + r * 0.72, y + r * 0.18); g.lineTo(x + r * 0.4, y + r * 0.62); g.lineTo(x - r * 0.45, y + r * 0.62); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(x + r * 0.02, y - r * 0.72); g.lineTo(x + r * 0.55, y + r * 0.04); g.lineTo(x + r * 0.02, y + r * 0.04); g.closePath(); g.moveTo(x - r * 0.1, y - r * 0.5); g.lineTo(x - r * 0.1, y + r * 0.04); g.lineTo(x - r * 0.55, y + r * 0.04); g.closePath(); g.fill();
}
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
    this.sayQ = []; this.line = null; this.sayAge = 0; this.sayDur = 0;
    this.radioT = 0;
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
  // 旁边的人随口说的话：一行小字幕，不打断操作
  sub(text, who = '') { $('subW').textContent = who; $('subW').style.color = whoC(who) || ''; $('subT').textContent = text; $('sub').classList.add('show'); this.subT = 1.6 + text.length * 0.1; }
  banner(title, sub = '', color = '', dur = 3) {
    $('bTitle').textContent = title;
    $('bSub').textContent = sub;
    const b = $('banner');
    b.style.setProperty('--bc', color || 'var(--sun)');
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    this.bannerT = dur;
  }
  // ---------- 支线：记分牌、成绩卡 ----------
  // l 左边的字、n 分数、r 右边的字、need 三块奖牌的分数线、c 下面一行（连击），bad 表示那行是坏消息
  score(o) {
    this.set('score', 'scOn', !!o, (e, v) => (e.hidden = !v)); if (!o) { this.scN = undefined; return; }
    const n = o.n, N = o.need, t = typeof n === 'number' ? String(Math.round(n)) : n;
    this.set('scL', 'scL', o.l || '', (e, v) => (e.textContent = v)); this.set('scR', 'scR', o.r || '', (e, v) => (e.textContent = v));
    this.set('scC', 'scC', o.c || '', (e, v) => (e.textContent = v)); this.set('scC', 'scCb', !!o.bad, (e, v) => e.classList.toggle('bad', v));
    this.set('scN', 'scN', t, (e, v) => { e.textContent = v; if (typeof n === 'number' && this.scN !== undefined && Math.abs(n - this.scN) >= 1 && !o.calm) { e.classList.remove('up', 'dn'); void e.offsetWidth; e.classList.add(n > this.scN ? 'up' : 'dn'); } });
    if (typeof n === 'number') this.scN = n;
    this.set('scB', 'scBh', !N, (e, v) => (e.hidden = v)); if (!N) return;
    const top = N[2] * 1.08, k = Math.max(0, Math.min(1, n / top)), m = n >= N[2] ? 3 : n >= N[1] ? 2 : n >= N[0] ? 1 : 0;
    this.set('scB', 'scBn', N.join(), e => e.querySelectorAll('u').forEach((u, i) => (u.style.left = `${N[i] / top * 100}%`)));
    this.set('scB', 'scBk', Math.round(k * 200), (e, v) => (e.firstElementChild.style.width = v / 2 + '%'));
    this.set('scB', 'scBm', m, (e, v) => e.querySelectorAll('u').forEach((u, i) => u.classList.toggle('on', i < v)));
  }
  // 成绩卡：{ title, sub, medal 0–3, rows [[名目, 数]], pay, fail }；传 null 收起来
  result(o) {
    const e = $('result'); clearTimeout(this.rsT); if (!o) { e.classList.remove('show'); return; }
    const C = [null, ['#a9673a', '#d29a68', '#f0c8a0'], ['#8f9ca5', '#c6d0d6', '#f4f8fa'], ['#c98a14', '#f2b92e', '#fff0b8']][o.medal || 0];
    e.classList.toggle('nm', !C); e.classList.toggle('fail', !!o.fail); if (C) ['rm0', 'rm1', 'rm2'].forEach((k, i) => e.querySelector('.' + k).setAttribute('fill', C[i]));
    $('rsT').textContent = o.title; $('rsS').textContent = o.sub || '';
    $('rsR').replaceChildren(...(o.rows || []).flatMap(([a, b]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = a; d.textContent = b; return [t, d]; }));
    $('rsP').hidden = !(o.pay > 0); $('rsP').lastElementChild.textContent = '+$' + Math.round(o.pay || 0).toLocaleString('en-US');
    this.bannerT = 0; $('banner').classList.remove('show'); e.classList.add('show'); this.rsT = setTimeout(() => e.classList.remove('show'), 7600);
  }
  // ---------- 对话字幕 ----------
  // lines：[[说话人, 内容], …]；整段说完后调用 done。正在说话时再来一段就排在后面
  say(lines, done) {
    this.sayQ.push({ lines: lines.slice(), done: done || null });
    if (this.subT > 0) { this.subT = 0; $('sub').classList.remove('show'); }      // 旁人的随口话让开，免得和对话叠在一起
    if (!this.line) this.next();
  }
  get talking() { return !!this.line; }
  next() {
    const box = $('say');
    for (;;) {
      const seg = this.sayQ[0];
      if (!seg) { this.line = null; box.classList.remove('show'); return; }
      const l = seg.lines.shift();
      if (l) {
        this.line = l; this.sayAge = 0;
        this.sayDur = 1.8 + l[1].length * 0.11;
        box.style.setProperty('--wc', whoC(l[0]) || 'var(--sun)');
        $('sayWho').textContent = l[0];
        $('sayText').textContent = l[1];
        $('sayHint').textContent = this.G.input.touchMode ? '点「互动」跳过' : '按 E 跳过';
        box.classList.add('show');
        this.G.sfx.talk();
        return;
      }
      // 这一段说完了：先收起字幕再回调，回调里可以接着说下一段
      this.sayQ.shift();
      this.line = null;
      if (seg.done) seg.done();
      if (this.line) return;
    }
  }
  // 按游戏时间推进字幕。skip：这一帧按了 E。返回 true 表示这次按键给字幕用掉了
  sayTick(dt, skip) {
    if (!this.line) return false;
    this.sayAge += dt;
    if (skip) { if (this.sayAge > 0.25) this.next(); return true; }
    if (this.sayAge >= this.sayDur) this.next();
    return false;
  }
  stopSay() {
    this.sayQ.length = 0;
    this.line = null;
    $('say').classList.remove('show');
  }
  // 电台：换台或换歌时在右下角显示几秒
  radio(name, title) {
    const el = $('radio');
    el.textContent = '';
    if (name) {
      const b = document.createElement('b');
      b.textContent = name;
      el.append(b, title || '');
    } else el.textContent = '电台：关';
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    this.radioT = 4.5;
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
    const wx = G.weather ? ' · ' + G.weather.label() : '';
    this.set('clock', 'clock', `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}${wx}`, (e, v) => (e.textContent = v));
    // 任务
    const M = G.missions;
    const obj = M.objective();
    this.set('objText', 'obj', obj ? obj.text : '', (e, v) => { e.textContent = v; $('obj').hidden = !v; });
    const tm = obj && obj.timer != null ? fmtTime(obj.timer) : obj && typeof obj.up === 'number' ? fmtTime(obj.up) : '';      // timer 倒计时，up 正着数
    this.set('objTimer', 'tm', tm, (e, v) => { e.textContent = v; e.hidden = !v; });
    this.set('objTimer', 'tmw', obj && obj.timer != null && obj.timer < 10, (e, v) => e.classList.toggle('warn', v));
    this.set('prompt', 'prompt', G.prompt || '', (e, v) => { e.textContent = v; e.classList.toggle('show', !!v); });
    // 速度表
    const car = G.playerCar;
    this.set('speedo', 'inCar', !!car, (e, v) => e.classList.toggle('show', v));
    if (car) {
      this.set('spd', 'spd', Math.round(Math.abs(car.vf) * (car.isBoat ? 1.944 : 3.6)), (e, v) => (e.textContent = v));
      this.set('spdu', 'spdu', car.isBoat ? '节' : 'km/h', (e, v) => (e.textContent = v));
      this.set('carName', 'cn', car.t.cn, (e, v) => (e.textContent = v));
      this.set('carHp', 'chp', Math.round((car.hp / car.t.hp) * 100), (e, v) => { e.firstElementChild.style.width = v + '%'; e.classList.toggle('low', v < 35); });
    }
    if (this.subT > 0 && (this.subT -= dt) <= 0) $('sub').classList.remove('show');
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').classList.remove('show'); }
    if (this.areaT > 0) { this.areaT -= dt; if (this.areaT <= 0) $('area').classList.remove('show'); }
    if (this.radioT > 0) {
      this.radioT -= dt;
      if (this.radioT <= 0 || !car) { this.radioT = 0; $('radio').classList.remove('show'); }
    }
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
    g.fillStyle = MAPC.water; g.fillRect(0, 0, W, W);      // 地图画布外面全是海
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
    const M = G.missions, mk = this.storyMark();
    const gz = G.W.places.garage, lk = G.W.places.lockup;
    if (gz) dot(gz.x, gz.z, 4 * s, '#ffcf4a', G.wanted >= 1, '#10202b');
    if (lk) dot(lk.x, lk.z, 3.6 * s, G.save.garage && G.save.garage.owned ? LOCKUP : 'rgba(143,179,201,0.5)', false, '#10202b');
    if (!M.active) { const L = M.givers.filter(gv => !mk || mk.giver !== gv.id).map(gv => [(gv.x - p.x) ** 2 + (gv.z - p.z) ** 2, gv]).sort((a, b) => a[0] - b[0]); L.forEach(([, gv], i) => dot(gv.x, gv.z, 5 * s, hex(gv.color), i < 4, '#10202b')); }
    if (mk) dot(mk.x, mk.z, 5.5 * s, GOLD, true, '#10202b');
    // 自己的家：绿色小房子
    if (G.estate) for (const h of G.estate.homes) if (G.estate.owns(h.id)) { const [sx, sy] = to(h.out.x, h.out.z); if (Math.hypot(sx - c, sy - c) < c - 7 * s) house(g, sx, sy, 5 * s, HOMEC); }
    if (G.W.places.dealer) { const q = G.W.places.dealer, [sx, sy] = to(q.x, q.z); if (Math.hypot(sx - c, sy - c) < c - 7 * s) carMark(g, sx, sy, 5.4 * s); }
    for (const [q, m] of this.mine()) { const [sx, sy] = to(q.x, q.z); if (Math.hypot(sx - c, sy - c) < c - 7 * s) m(g, sx, sy, 4.6 * s, MINE, '#10202b'); }
    // 枪店：深色小方块里一个准星
    for (const o of G.rooms.marks) {
      const [sx, sy] = to(o.x, o.z); if (Math.hypot(sx - c, sy - c) > c - 7 * s) continue;
      const r = 5 * s; g.fillStyle = '#10202b'; g.fillRect(sx - r, sy - r, r * 2, r * 2); g.strokeStyle = '#f0c050'; g.lineWidth = 1.3 * s;
      g.beginPath(); g.arc(sx, sy, r * 0.5, 0, Math.PI * 2); g.moveTo(sx - r * 0.85, sy); g.lineTo(sx - r * 0.2, sy); g.moveTo(sx + r * 0.2, sy); g.lineTo(sx + r * 0.85, sy); g.moveTo(sx, sy - r * 0.85); g.lineTo(sx, sy - r * 0.2); g.moveTo(sx, sy + r * 0.2); g.lineTo(sx, sy + r * 0.85); g.stroke();
    }
    const blink = Math.floor(G.clock * 4) % 2;
    for (const car of G.cars.concat(G.fleet.cops)) if (car.kind === 'police' && car.active && !car.dead && car.ai) dot(car.x, car.z, 3.6 * s, G.wanted >= 1 ? (blink ? '#ff3b3b' : '#3b6bff') : '#7fa0ff', !!G.save.bag.gear.scan, '#10202b');
    for (const o of G.traffic.officers) dot(o.x, o.z, 2.6 * s, '#3b6bff');
    for (const t of M.targets()) if (t.area) { const [sx, sy] = to(t.x, t.z), L = Math.hypot(sx - c, sy - c), R = t.area * k; if (L < c + R) { g.save(); g.beginPath(); g.arc(c, c, c - 1, 0, Math.PI * 2); g.clip(); ring(g, sx, sy, R, t.color, 2 * s); g.restore(); } if (L > c - 8) dot(t.x, t.z, 6 * s, hex(t.color), true, '#10202b'); } else if (t.foe) dot(t.x, t.z, 3 * s, '#ff5a46', false, '#10202b'); else dot(t.x, t.z, (t.small ? 4 : 6) * s, t.small ? rgba(t.color || 0xffcf4a, 0.55) : hex(t.color || 0xffcf4a), !t.small, '#10202b');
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
    const text = (t, sx, sy, size, col, bold = 700, align = 'center') => {
      g.font = `${bold} ${size}px "Noto Sans SC",sans-serif`;
      g.textAlign = align;
      g.lineWidth = size * 0.28; g.strokeStyle = 'rgba(16,32,43,0.85)'; g.strokeText(t, sx, sy);
      g.fillStyle = col; g.fillText(t, sx, sy);
    };
    const P = G.W.places, names = [], busy = [], big = [];      // busy：图标占的地方；big：地区名占的地方
    for (const [t, x, z] of LABELS) { const [sx, sy] = to(x, z); text(t, sx, sy, fs * 1.05, 'rgba(255,246,234,0.82)', 900); const w2 = g.measureText(t).width / 2; big.push([sx - w2, sy - fs * 0.6, sx + w2, sy + fs * 0.6]); }
    // 名字先记下来，等图标都画完再写。at：先试圆点的下（b）、上（t）、左（l）、右（r）；pr 大的先占地方，9 以上一定要写
    const name = (t, sx, sy, r, at, pr, col = '#fff6ea') => { if (t) names.push({ t, sx, sy, r, at, pr, col }); };
    const pin = (x, z, col, n, at = 'b', r = 0.45, pr = 4) => {
      const [sx, sy] = to(x, z), q = fs * r;
      g.beginPath(); g.arc(sx, sy, q, 0, Math.PI * 2); g.fillStyle = col; g.fill();
      g.lineWidth = fs * 0.15; g.strokeStyle = '#10202b'; g.stroke();
      busy.push([sx - q, sy - q, sx + q, sy + q]); name(n, sx, sy, q, at, pr);
    };
    const mark = (x, z, r, draw, n, pr, col) => { const [sx, sy] = to(x, z), q = fs * r; draw(sx, sy, q); busy.push([sx - q, sy - q, sx + q, sy + q]); name(n, sx, sy, q, 'b', pr, col); };
    const M = G.missions, mk = this.storyMark(), own = G.save.garage && G.save.garage.owned;
    G.rooms.marks.forEach(o => pin(o.x, o.z, '#8a7a4a', o.named ? o.name : '', 'r', 0.34, 1));
    for (const r of RAMPS) pin(r.x, r.z + r.len / 2, '#f2b632', '特技跳台', 'b', 0.4, 2);
    pin(P.police.x, P.police.z, '#3b6bff', '警察局', 'b', 0.45, 3);
    pin(P.hospital.x, P.hospital.z, '#ff5a52', '晚霞医院', 'b', 0.45, 3);
    if (P.observatory) pin(P.observatory.x, P.observatory.z, '#c3d6e6', '云顶天文台', 't', 0.38, 3);
    if (P.tvtower) pin(P.tvtower.x, P.tvtower.z, '#e8574a', '电视塔', 't', 0.38, 3);
    if (P.viewpoint) pin(P.viewpoint.x, P.viewpoint.z, '#c9a46a', '望海台', 'r', 0.38, 3);
    pin(WHEEL.x, WHEEL.z, '#ff6a4d', '摩天轮');
    for (const h of HARBORS) pin(h.px ?? h.x, h.pz ?? h.z, '#5fb0c9', h.name, h.at || 'l', 0.4);
    if (P.lockup) pin(P.lockup.x, P.lockup.z, own ? LOCKUP : 'rgba(143,179,201,0.6)', own ? '车库' : '车库（$3,000）', 't', 0.38, 5);
    pin(P.garage.x, P.garage.z, '#ffcf4a', '快喷车行（换色甩通缉）', 'l', 0.45, 6);
    if (P.dealer) mark(P.dealer.x, P.dealer.z, 0.42, (x, y, r) => carMark(g, x, y, r), '霞光名车馆', 5);
    if (G.estate) for (const h of G.estate.homes) { const mine = G.estate.owns(h.id); mark(h.out.x, h.out.z, mine ? 0.62 : 0.4, (x, y, r) => house(g, x, y, r, mine ? HOMEC : 'rgba(143,214,150,0.55)'), mine ? h.n : '', 7, '#d8f7dc'); }
    for (const [q, m] of this.mine()) mark(q.x, q.z, 0.44, (x, y, r) => m(g, x, y, r, MINE, '#10202b'), q.t.cn, 7, '#ffd9cf');
    if (!M.active) for (const gv of M.givers) if (!mk || mk.giver !== gv.id) pin(gv.x, gv.z, hex(gv.color), gv.name, 'b', 0.45, 6);
    if (mk) pin(mk.x, mk.z, GOLD, `主线 · 第 ${mk.n} 章`, 'b', 0.55, 9);
    for (const t of M.targets()) {
      if (t.area) { const [ax, ay] = to(t.x, t.z); ring(g, ax, ay, t.area * m.S * sc, t.color, fs * 0.16); pin(t.x, t.z, rgba(t.color, 0), t.label, 'b', 0.3, 10); } else if (!t.small) pin(t.x, t.z, hex(t.color || 0xffcf4a), t.label || '目标', 'b', 0.45, 10);
      else if (t.label) pin(t.x, t.z, rgba(t.color || 0xffcf4a, 0.7), t.label, 'b', 0.36, 8);
    }
    if (nav && nav.waypoint) pin(nav.waypoint.x, nav.waypoint.z, WPC, '导航点', 'b', 0.45, 9);
    const nf = fs * 0.82, hh2 = nf * 0.6, put = [], cut = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    g.font = `700 ${nf}px "Noto Sans SC",sans-serif`;
    for (const q of names.sort((a, b) => b.pr - a.pr)) {
      const w2 = g.measureText(q.t).width / 2, d = q.r + fs * 0.4, v = q.r + nf * 0.72, X = q.sx, Y = q.sy, C = { b: [X, Y + v], t: [X, Y - v], l: [X - d - w2, Y], r: [X + d + w2, Y] }; let best = null, bs = 1e9;
      for (const k of [q.at, 'r', 'l', 'b', 't']) {
        const [cx, cy] = C[k], box = [cx - w2, cy - hh2, cx + w2, cy + hh2]; let s = k === q.at ? 0 : 0.02;
        const A = 4 * w2 * hh2; for (const o of put) s += cut(box, o) / A * 8; for (const o of busy) s += cut(box, o) / A * 2.5; for (const o of big) s += cut(box, o) / A * 0.6;
        if (box[0] < 4 || box[2] > cv.width - 4) s += 1;
        if (s < bs) { bs = s; best = [cx, cy, box]; }
      }
      if (bs > 0.34 && q.pr < 9) continue;
      put.push(best[2]); text(q.t, best[0], best[1], nf, q.col);
    }
    g.textAlign = 'center';
    const p = G.playerPos, [px, py] = to(p.x, p.z);
    const hh = G.playerCar ? G.playerCar.h : G.player.h;
    g.save(); g.translate(px, py); g.rotate(Math.atan2(Math.cos(hh), Math.sin(hh)));
    const s = fs * 0.9;
    g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * 0.7, s * 0.7); g.lineTo(-s * 0.35, 0); g.lineTo(-s * 0.7, -s * 0.7); g.closePath();
    g.fillStyle = '#fff6ea'; g.fill(); g.lineWidth = s * 0.25; g.strokeStyle = '#ff6a4d'; g.stroke();
    g.restore();
  }
  // 自己停在外面的车、泊位里的船：[车船, 画图标的函数]
  mine() {
    const G = this.G, me = G.playerCar, out = [];
    for (const q of G.cars) if (q.kind === 'owned' && !q.dead && q !== me) out.push([q, carMark]);
    for (const q of G.boats) if (q.own && !q.dead && !q.gone && q !== me) out.push([q, boatMark]);
    return out;
  }
  // 主线标记（正在做任务时不显示）
  storyMark() {
    const G = this.G;
    return !G.missions.active && G.story && G.state !== 'title' ? G.story.marker() : null;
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
