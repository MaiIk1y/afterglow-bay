// 剧情里能摊开看的纸：潮爷的海图、和大飞的合影、提车单。整屏摊开，看完按 E 放下；同一张画也缩小了贴在屋里的桌面上。
const T = window.THREE, { sin, cos, PI, hypot, max, min, round } = Math;
const PHOTO = new URL('./photos/', import.meta.url).href;
const HAN = '"Noto Sans SC",sans-serif', DISP = '"ZCOOL QingKe HuangYou","Noto Sans SC",sans-serif', NUM = 'Oswald,"Noto Sans SC",sans-serif';
export const YACHT = { x: -600, z: 700, cn: '夜潮号' };      // 潮爷的船停在哪（海图上的红圈、提车单的去处、结局的地方，都是这里）

// 同一个种子每次画出来都一样
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
// 纸的颜色：先铺底色，再撒一层深浅不匀的斑
function stock(g, W, H, base, spot, R, n = 90) {
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < n; i++) { const x = R() * W, y = R() * H, r = 30 + R() * 160, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, spot); q.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.03 + R() * 0.05; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.globalAlpha = 1;
}
// 折痕：竖着、横着各一道，一边亮一边暗
function creases(g, W, H, xs, ys) {
  const L = (x0, y0, x1, y1, c, o) => { g.strokeStyle = c; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x0 + o, y0 + o); g.lineTo(x1 + o, y1 + o); g.stroke(); };
  for (const x of xs) { L(x * W, 0, x * W, H, 'rgba(70,50,20,.20)', 0); L(x * W, 0, x * W, H, 'rgba(255,255,255,.45)', 1.6); }
  for (const y of ys) { L(0, y * H, W, y * H, 'rgba(70,50,20,.20)', 0); L(0, y * H, W, y * H, 'rgba(255,255,255,.45)', 1.6); }
}
// 手写的字：斜着一点，带笔的颜色
function hand(g, s, x, y, size, col, rot = 0, weight = 700) {
  g.save(); g.translate(x, y); g.rotate(rot); g.transform(1, 0, -0.16, 1, 0, 0); g.font = `${weight} ${size}px ${HAN}`; g.fillStyle = col; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(s, 0, 0); g.restore();
}
// 手画的圈：绕两圈，每圈都有点歪
function ring(g, x, y, r, col, w, R) {
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath();
  const a0 = -2.2, k1 = R() * 0.1, k2 = R() * 6; for (let i = 0; i <= 120; i++) { const a = a0 + i / 120 * PI * 4.15, q = r * (1 + 0.055 * sin(a * 1.5 + k2) + k1 * i / 120); const X = x + cos(a) * q * 1.07, Y = y + sin(a) * q; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); } g.stroke();
}

// ---------- 海图：西边这片海，红圈是他停船的地方 ----------
function chart(g, W, H, G) {
  const R = seeded(77), X0 = -1010, Z0 = 268, k = W / 1260, px = x => (x - X0) * k, pz = z => (z - Z0) * k, INK = '#4b3d28';
  stock(g, W, H, '#dfe0cf', '#7a8a70', R);
  // 等深线：从岸边一圈圈往外，越深颜色越重
  const band = (d, c, l) => { g.beginPath(); const x = px(-66 - d), y = pz(-915 - d), w = px(1850 + d) - x, h = pz(985 + d) - y, r = (40 + d * 0.8) * k; g.roundRect(x, y, w, h, r); if (c) { g.fillStyle = c; g.fill(); } g.strokeStyle = 'rgba(66,96,104,.55)'; g.lineWidth = l; g.stroke(); };
  g.fillStyle = 'rgba(120,160,168,.42)'; g.fillRect(0, 0, W, H);
  for (const [d, c] of [[640, 'rgba(214,226,214,.22)'], [470, 'rgba(218,228,214,.25)'], [310, 'rgba(222,230,214,.30)'], [170, 'rgba(226,232,214,.36)'], [70, 'rgba(232,234,214,.45)']]) band(d, c, 1.3);
  // 陆地：把游戏里的地图裁过来，去掉水，改成旧纸的颜色
  const M = G.hud.map, lx = -160, c = document.createElement('canvas'); c.width = W - round(px(lx)); c.height = H; const q = c.getContext('2d');
  const s = M.S; q.drawImage(M.cv, (lx - M.X0) * s, (Z0 - M.Z0) * s, c.width / k * s, H / k * s, 0, 0, c.width, H);
  const D = q.getImageData(0, 0, c.width, H), a = D.data, w0 = a[0], w1 = a[1], w2 = a[2];
  for (let i = 0; i < a.length; i += 4) {
    if (hypot(a[i] - w0, a[i + 1] - w1, a[i + 2] - w2) < 26) { a[i + 3] = 0; continue; }
    const l = (a[i] * 0.3 + a[i + 1] * 0.55 + a[i + 2] * 0.15) / 255, t = min(1, 0.25 + l * 1.05); a[i] = 120 + 116 * t; a[i + 1] = 98 + 124 * t; a[i + 2] = 62 + 128 * t;
  }
  q.putImageData(D, 0, 0); g.save(); g.shadowColor = INK; for (const [x, y] of [[1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]]) { g.shadowOffsetX = x; g.shadowOffsetY = y; g.drawImage(c, round(px(lx)), 0); } g.restore();
  // 经纬线、边框
  g.strokeStyle = 'rgba(75,61,40,.28)'; g.lineWidth = 1; for (let x = -1000; x < 260; x += 200) { g.beginPath(); g.moveTo(px(x), 0); g.lineTo(px(x), H); g.stroke(); } for (let z = 300; z < 1100; z += 200) { g.beginPath(); g.moveTo(0, pz(z)); g.lineTo(W, pz(z)); g.stroke(); }
  // 水深
  g.fillStyle = 'rgba(52,82,92,.85)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < 62; i++) { const x = -990 + R() * 900, z = 290 + R() * 780; if (hypot(x - YACHT.x, z - YACHT.z) < 95) continue; const o = -66 - x, d = 3 + o * 0.068 + (R() - 0.5) * 3; g.font = `500 ${15 + R() * 3}px ${NUM}`; g.fillText(String(round(max(2, d))), px(x), pz(z)); }
  // 罗盘
  { const x = px(-880), y = pz(420), r = 74; g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 1.5; for (const e of [r, r * 0.8]) { g.beginPath(); g.arc(x, y, e, 0, PI * 2); g.stroke(); } for (let i = 0; i < 36; i++) { const b = i * PI / 18, e = i % 3 ? 0.9 : 0.84; g.beginPath(); g.moveTo(x + cos(b) * r, y + sin(b) * r); g.lineTo(x + cos(b) * r * e, y + sin(b) * r * e); g.stroke(); }
    for (let i = 0; i < 8; i++) { const b = i * PI / 4 - PI / 2, L = i % 2 ? r * 0.5 : r * 0.96; for (const m of [-1, 1]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + cos(b + m * PI / 8) * r * 0.2, y + sin(b + m * PI / 8) * r * 0.2); g.lineTo(x + cos(b) * L, y + sin(b) * L); g.closePath(); if (m > 0) g.fill(); g.stroke(); } }
    g.font = `700 24px ${HAN}`; g.fillText('北', x, y - r - 17); }
  // 地名
  g.fillStyle = INK; g.font = `700 21px ${HAN}`; const name = (t, x, z, al = 'left') => { g.textAlign = al; g.lineWidth = 5; g.strokeStyle = 'rgba(236,230,206,.9)'; g.strokeText(t, px(x), pz(z)); g.fillText(t, px(x), pz(z)); };
  name('金沙海滩', -30, 520); name('旧港渔码头', -28, 985); name('旧港码头', 118, 868);
  // 图题
  g.save(); g.translate(34, H - 134); g.fillStyle = 'rgba(238,232,208,.92)'; g.strokeStyle = INK; g.lineWidth = 2; g.fillRect(0, 0, 350, 104); g.strokeRect(0, 0, 350, 104); g.strokeRect(6, 6, 338, 92); g.fillStyle = INK; g.textAlign = 'center'; g.font = `400 40px ${DISP}`; g.fillText('晚霞湾近岸海图', 175, 42); g.font = `400 16px ${HAN}`; g.fillText('水深以米计 · 每格二百米', 175, 78); g.restore();
  g.strokeStyle = INK; g.lineWidth = 5; g.strokeRect(12, 12, W - 24, H - 24); g.lineWidth = 1.4; g.strokeRect(20, 20, W - 40, H - 40);
  creases(g, W, H, [0.25, 0.5, 0.75], [0.5]);
  // 红笔：圈出停船的地方，虚线是快艇来回的路
  const RD = '#c8261c', X = px(YACHT.x), Y = pz(YACHT.z); g.setLineDash([13, 10]); g.strokeStyle = 'rgba(200,38,28,.85)'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(X + 60, Y + 12); g.quadraticCurveTo(px(-300), pz(860), px(-150), pz(1015)); g.quadraticCurveTo(px(60), pz(1075), px(230), pz(1012)); g.stroke(); g.setLineDash([]);
  ring(g, X, Y, 56, RD, 5, R); g.fillStyle = RD; g.beginPath(); g.moveTo(X - 24, Y + 2); g.lineTo(X + 24, Y + 2); g.lineTo(X + 14, Y + 15); g.lineTo(X - 16, Y + 15); g.closePath(); g.fill(); g.fillRect(X - 11, Y - 9, 20, 10);
  hand(g, '夜潮号', X - 62, Y - 92, 46, RD, -0.05, 900); hand(g, '不靠岸，退潮走小船', X - 118, Y + 88, 25, RD, 0.03);
}

// ---------- 合影：潮爷和大飞，背后是他的船 ----------
let duo = null, duoP = null;
export const loadDuo = () => duoP || (duoP = new Promise(ok => { const im = new Image(); im.onload = () => { duo = im; ok(im); }; im.onerror = () => ok(null); im.src = PHOTO + 'story-duo.webp'; }));
function photo(g, W, H) {
  const R = seeded(31); stock(g, W, H, '#f1ead8', '#b89a5a', R, 40);
  const x = 46, y = 44, w = W - 92, h = H - 178; g.fillStyle = '#4a5a60'; g.fillRect(x, y, w, h);
  if (duo) { const k = max(w / duo.width, h / duo.height), sw = w / k, sh = h / k; g.drawImage(duo, (duo.width - sw) / 2, (duo.height - sh) / 2, sw, sh, x, y, w, h); }
  // 褪了点色、四角压暗
  g.save(); g.globalCompositeOperation = 'soft-light'; g.fillStyle = 'rgba(232,170,90,.32)'; g.fillRect(x, y, w, h); g.restore(); const v = g.createRadialGradient(W / 2, y + h / 2, h * 0.45, W / 2, y + h / 2, h * 0.98); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(30,14,4,.45)'); g.fillStyle = v; g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(60,40,20,.35)'; g.lineWidth = 2; g.strokeRect(x, y, w, h);
  hand(g, '「夜潮号」下水那天。这小子跑腿还行。', x + 14, H - 88, 40, '#23344e', -0.012, 700); hand(g, '—— 潮', W - 220, H - 44, 36, '#23344e', -0.03, 900);
}

// ---------- 提车单 ----------
function slip(g, W, H) {
  const R = seeded(9), INK = '#26324a', RD = '#c5271e'; stock(g, W, H, '#f3f1e8', '#9aa4b4', R, 40);
  g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'middle'; g.font = `900 46px ${HAN}`; g.fillText('霞光名车馆', 60, 84); g.font = `500 17px ${NUM}`; g.fillText('AFTERGLOW MOTORS', 62, 122);
  g.textAlign = 'right'; g.font = `900 50px ${HAN}`; g.fillText('提 车 单', W - 60, 84); g.fillStyle = RD; g.font = `700 25px ${NUM}`; g.fillText('No. 000317', W - 62, 124);
  g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(56, 152); g.lineTo(W - 56, 152); g.stroke(); g.lineWidth = 1; g.beginPath(); g.moveTo(56, 158); g.lineTo(W - 56, 158); g.stroke();
  const rows = [['车型', '流星 GT'], ['颜色', '曜石黑'], ['车款', '$165,000，已付全款'], ['提车人', '周先生（代提）'], ['提车时间', '明天上午，开门就到'], ['送到哪里', '东湾码头，有船来接'], ['备注', '别留手印。别问是谁的。']], y0 = 176, rh = (H - 176 - 96) / rows.length;
  rows.forEach(([a, b], i) => {
    const y = y0 + rh * i; g.strokeStyle = 'rgba(38,50,74,.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(60, y + rh); g.lineTo(W - 60, y + rh); g.stroke();
    g.fillStyle = 'rgba(38,50,74,.72)'; g.font = `400 25px ${HAN}`; g.textAlign = 'left'; g.fillText(a, 74, y + rh * 0.56); hand(g, b, 262, y + rh * 0.56, 34, '#1d3f8a', -0.006 + R() * 0.008, 700);
  });
  g.strokeStyle = 'rgba(38,50,74,.5)'; g.beginPath(); g.moveTo(236, y0); g.lineTo(236, y0 + rh * rows.length); g.stroke();
  // 红章
  g.save(); g.translate(W - 190, H - 168); g.rotate(-0.24); g.globalAlpha = 0.82; g.strokeStyle = g.fillStyle = RD; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 88, 0, PI * 2); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 77, 0, PI * 2); g.stroke(); g.textAlign = 'center'; g.font = `900 58px ${HAN}`; g.fillText('付讫', 0, 4); g.font = `700 17px ${HAN}`; g.fillText('霞光名车馆', 0, -46); g.fillText('财务专用', 0, 50); g.restore();
  g.fillStyle = 'rgba(38,50,74,.7)'; g.textAlign = 'left'; g.font = `400 19px ${HAN}`; g.fillText('第二联 · 客户留存', 62, H - 50); creases(g, W, H, [0.5], [0.36, 0.7]);
}

export // ---------- 小雷电脑上的定位器画面：会动，t 是打开以后的秒数 ----------
const TX0 = -1010, TZ0 = -140, TW = 2520;      // 屏幕上看得到的范围（米）
const TRACK = [[1203, 1004], [1206, 1052], [1150, 1118], [820, 1142], [300, 1138], [-120, 1120], [-330, 1010], [-470, 850], [YACHT.x, YACHT.z]];
let night = null;
function dark(G, W, H) {      // 把游戏里的地图染成屏幕上的青绿色
  if (night) return night; const c = (night = document.createElement('canvas')); c.width = W; c.height = H; const q = c.getContext('2d'), M = G.hud.map, k = W / TW, s = M.S;
  q.fillStyle = '#06171c'; q.fillRect(0, 0, W, H); const x = (M.X0 - TX0) * k, z = (M.Z0 - TZ0) * k; q.drawImage(M.cv, x, z, M.cv.width / s * k, M.cv.height / s * k);
  const D = q.getImageData(0, 0, W, H), a = D.data, p = (round(max(x + 6, 2)) + round(H * 0.3) * W) * 4, w0 = a[p], w1 = a[p + 1], w2 = a[p + 2];
  for (let i = 0; i < a.length; i += 4) { const l = (a[i] * 0.3 + a[i + 1] * 0.55 + a[i + 2] * 0.15) / 255, sea = hypot(a[i] - w0, a[i + 1] - w1, a[i + 2] - w2) < 26 || (a[i] < 12 && a[i + 1] < 30); if (sea) { a[i] = 6; a[i + 1] = 27; a[i + 2] = 34; } else { a[i] = 12 + l * 40; a[i + 1] = 46 + l * 92; a[i + 2] = 50 + l * 84; } }
  q.putImageData(D, 0, 0); return c;
}
function track(g, W, H, G, t = 99) {
  const k = W / TW, px = x => (x - TX0) * k, pz = z => (z - TZ0) * k, C = '#6ff2cf', A = '#ffc861'; g.drawImage(dark(G, W, H), 0, 0);
  g.strokeStyle = 'rgba(111,242,207,.10)'; g.lineWidth = 1; for (let x = 0; x < W; x += 60) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); } for (let y = 0; y < H; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
  // 走过的路：越来越长，点跟着往前跑
  const L = []; let all = 0; for (let i = 0; i + 1 < TRACK.length; i++) { L.push(hypot(TRACK[i + 1][0] - TRACK[i][0], TRACK[i + 1][1] - TRACK[i][1])); all += L[i]; }
  const u = min(1, max(0, (t - 0.6) / 6.4)), e = u * u * (3 - 2 * u); let left = all * e, x = TRACK[0][0], z = TRACK[0][1]; g.setLineDash([12, 9]); g.strokeStyle = A; g.lineWidth = 4; g.beginPath(); g.moveTo(px(x), pz(z));
  for (let i = 0; i < L.length && left > 0; i++) { const q = min(1, left / L[i]); x = TRACK[i][0] + (TRACK[i + 1][0] - TRACK[i][0]) * q; z = TRACK[i][1] + (TRACK[i + 1][1] - TRACK[i][1]) * q; g.lineTo(px(x), pz(z)); left -= L[i]; } g.stroke(); g.setLineDash([]);
  const X = px(x), Y = pz(z), stop = e >= 1; for (let i = 0; i < 3; i++) { const q = (t * 0.7 + i / 3) % 1; g.strokeStyle = `rgba(255,200,97,${(1 - q) * 0.8})`; g.lineWidth = 3; g.beginPath(); g.arc(X, Y, 8 + q * 46, 0, PI * 2); g.stroke(); } g.fillStyle = A; g.beginPath(); g.arc(X, Y, 9, 0, PI * 2); g.fill();
  g.textBaseline = 'middle'; g.textAlign = 'left'; const tag = (s, a, b, c = C, f = 20) => { g.font = `700 ${f}px ${HAN}`; const w = g.measureText(s).width; g.fillStyle = 'rgba(4,20,24,.78)'; g.fillRect(a - 8, b - f * 0.8, w + 16, f * 1.6); g.fillStyle = c; g.fillText(s, a, b); };
  tag('东湾码头', px(1230) + 14, pz(975)); tag('金沙海滩', px(-20), pz(470)); if (e > 0.02) tag('流星 GT', X + 22, Y - 30, A, 22);
  if (stop) { g.strokeStyle = '#ff6a55'; g.lineWidth = 4; g.setLineDash([10, 7]); g.beginPath(); g.arc(X, Y, 66, 0, PI * 2); g.stroke(); g.setLineDash([]); tag('不动了', X - 34, Y + 92, '#ff8d7a', 24); }
  // 上下两条栏
  g.fillStyle = 'rgba(4,16,20,.92)'; g.fillRect(0, 0, W, 58); g.fillRect(0, H - 50, W, 50); g.fillStyle = C; g.font = `900 25px ${HAN}`; g.fillText('车辆定位 · 03 号', 26, 30); g.textAlign = 'right'; g.font = `700 20px ${HAN}`; g.fillText('小雷的电脑', W - 120, 30); for (let i = 0; i < 4; i++) { g.globalAlpha = i < 3 || (t * 2 | 0) % 2 ? 1 : 0.25; g.fillRect(W - 96 + i * 18, 42 - (i + 1) * 7, 11, (i + 1) * 7); } g.globalAlpha = 1;
  g.textAlign = 'left'; g.font = `500 20px ${NUM}`; g.fillText(stop ? '信号稳定　离金沙海滩 530 米　已停留' : '正在移动　海上　快放 60 倍', 26, H - 24); if (stop) { const m = Math.floor((t - 7) * 60); g.fillText(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, 26 + g.measureText('信号稳定　离金沙海滩 530 米　已停留').width + 14, H - 24); }
  g.strokeStyle = '#0c1a1e'; g.lineWidth = 22; g.strokeRect(0, 0, W, H); g.strokeStyle = 'rgba(111,242,207,.35)'; g.lineWidth = 2; g.strokeRect(12, 12, W - 24, H - 24);
}

const KINDS = { chart: [1200, 780, chart], photo: [1060, 780, photo], slip: [900, 780, slip], track: [1200, 760, track] };
export const LIVE = { track: '合上电脑' };      // 会动的画面（要一直重画）→ 看完按 E 的提示
export function drawPaper(G, kind, cv, t) {
  if (typeof kind === 'function') { kind(cv); return cv; }      // 临时画的一张（悬赏令）
  const [W, H, fn] = KINDS[kind]; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } const g = cv.getContext('2d'); g.clearRect(0, 0, W, H); g.save(); fn(g, W, H, G, t); g.restore(); return cv;
}

// 屋里桌上的那一张：w 米宽，平放，转 rot
export class Sheet {
  constructor(G, kind, x, y, z, w, rot) {
    this.G = G; this.x = x; this.y = y; this.z = z; this.kind = kind; this.out = false;
    const big = drawPaper(G, kind, document.createElement('canvas')), c = document.createElement('canvas'), k = 512 / big.width; c.width = 512; c.height = round(big.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(big, 0, 0, c.width, c.height);
    const t = new T.CanvasTexture(c); t.anisotropy = 4; t.encoding = T.sRGBEncoding; this.mat = new T.MeshBasicMaterial({ map: t, color: 0xb9b2a4, toneMapped: false }); this.mesh = new T.Mesh(new T.PlaneGeometry(w, w * c.height / c.width), this.mat);
    this.mesh.rotation.order = 'YXZ'; this.mesh.rotation.set(-PI / 2, rot, 0); this.mesh.position.set(x, y, z); G.scene.add(this.mesh);
  }
  update() {}
  remove() { this.G.scene.remove(this.mesh); this.mat.map.dispose(); this.mat.dispose(); this.mesh.geometry.dispose(); }
}
