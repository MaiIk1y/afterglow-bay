// 魏记悬赏：警察局后院里一辆停了二十年的旧房车。铝皮车身、条纹雨棚、折叠桌上的警用电台、通缉板，墙根一个铁丝网围的候审区。
// 这里只有摆放和模型（world.js 建城市时调用，不能引用会引用 world.js 的模块），抓人的规则在 bounty.js。
import { GeoBuilder } from './geo.js';
import { U, vcMat } from './materials.js';
import { linkMat } from './escortsite.js';
const T = window.THREE, { PI, sin, cos, atan2, acos, hypot, max, min } = Math;

const Y0 = 0.15, ORANGE = '#e8743b', CREAM = '#f7ecd2', TEAL = '#1f5f66';
// 房车、交人的地方、你站的地方、老魏的旧车、候审区（靠着警察局后墙）和里面站人的位置
export const LOT = {
  van: { x0: 280.9, x1: 288.1, z0: 565.45, z1: 567.95 }, drop: { x: 301.6, z: 565.6, r: 5 }, me: { x: 288.0, z: 561.2, h: -0.74 }, boss: { x: 286.1, z: 563.3 }, car: [300.6, 557.6, 0], spare: [[309.6, 560, 0], [281.9, 558.6, -PI / 2]],
  pen: { x0: 306.2, x1: 311.4, z0: 548.02, z1: 551.5, gx: [308.2, 309.3] }, cell: [[307.2, 549.6, 0.2], [308.75, 549.2, 0], [310.3, 549.6, -0.25]], gate: [308.75, 553.2],
};

export function siteBounty(L, col) {
  const V = LOT.van, P = LOT.pen, S = (text, sub, x, y, z, w, h, ry, bg, fg, o) => L.signs.push(Object.assign({ text, sub, x, y, z, w, h, ry, bg, fg }, o));
  S('魏记悬赏', '活的全价 · 死的四折', 284.5, 3.92, V.z0 + 0.5, 5.4, 1.34, PI, ORANGE, CREAM, { neon: true }); S('魏记悬赏', '活的全价 · 死的四折', 284.5, 3.92, V.z0 + 0.7, 5.4, 1.34, 0, ORANGE, CREAM);
  S('候审区', '请勿投喂', 308.75, 2.98, P.z1 + 0.05, 2.3, 0.62, 0, TEAL, CREAM);
  col(V.x0 - 0.25, V.z0 - 0.02, V.x1 + 0.25, V.z1, 3.0); col(V.x1 + 0.2, 566.3, V.x1 + 1.3, 567.1, 0.9);
  for (const x of [281.35, 287.75]) col(x - 0.05, 562.9, x + 0.05, 563.0, 2.6);
  col(282.55, 563.55, 283.95, 564.35, 0.9); col(288.95, 564.3, 291.55, 564.5, 2.6);
  // 候审区的三面网、门边的柱子
  col(P.x0 - 0.05, P.z0, P.x0 + 0.05, P.z1, 2.7); col(P.x1 - 0.05, P.z0, P.x1 + 0.05, P.z1, 2.7); col(P.x0, P.z1 - 0.05, P.gx[0], P.z1 + 0.05, 2.7); col(P.gx[0], P.z1 - 0.05, P.gx[1], P.z1 + 0.05, 2.7); col(P.gx[1], P.z1 - 0.05, P.x1, P.z1 + 0.05, 2.7); col(P.x0 + 0.3, 548.05, P.x1 - 0.3, 548.55, 0.6);
  L.glows.push(...[[284.5, 562.6, 7, 5, 0.66], [290.2, 562.9, 4.5, 4, 0.5], [308.75, 551, 6, 5, 0.5], [297.5, 565.6, 9, 7, 0.26]].map(([x, z, rx, rz, k]) => ({ x, z, rx, rz, k, c: '255,222,176' })));
  L.places.bounty = { x: LOT.drop.x, z: LOT.drop.z };
  L.places.givers.push({ id: 'bounty', name: '魏记悬赏 · 老魏', who: '老魏', x: LOT.boss.x, z: LOT.boss.z, h: PI, color: 0xe8743b });
}

// ---------- 通缉板 ----------
// 软木板上钉着几张悬赏令：手画的头像、绰号、价钱，几张盖了「已归案」
function posters() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 576; const g = c.getContext('2d'), F = '"ZCOOL QingKe HuangYou","Noto Sans SC",sans-serif', N = '"Noto Sans SC",sans-serif'; let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const draw = () => {
    s = 7; g.fillStyle = '#a97c4e'; g.fillRect(0, 0, 1024, 576); for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '70,42,20' : '214,170,118'},${0.1 + r() * 0.22})`; const q = 1 + r() * 4; g.fillRect(r() * 1024, r() * 576, q, q * (0.5 + r())); }
    const P = [
      [92, 36, 196, 262, -0.03, '笑面佛', '$2,600', { sk: '#d6a27a', hr: '#9a9a96', top: '#ece6d6', f: 1 }, 0], [312, 28, 196, 262, 0.02, '万能钥匙', '$1,500', { sk: '#e2b793', hr: '#17110e', top: '#4a6c92', long: 1 }, 0], [532, 40, 196, 262, -0.015, '快手阿七', '$800', { sk: '#cf9a72', hr: '#1b1410', top: '#3f6b46', cap: '#e6b32e' }, 0], [752, 30, 196, 262, 0.035, '假票老周', '$800', { sk: '#c68a62', hr: '#b9b6ae', top: '#a33b32', f: 1 }, 1],
      [196, 318, 176, 232, 0.04, '倒车王', '$1,500', { sk: '#d4a888', hr: '#1b1410', top: '#5a2a22', cap: '#55585c' }, 1], [420, 322, 176, 232, -0.03, '车铃怪客', '$800', { sk: '#b07c58', hr: '#1b1410', top: '#d9762a', cap: '#2b5f9e' }, 1], [650, 320, 176, 232, 0.012, '算盘', '$2,600', { sk: '#e0ac86', hr: '#120f0d', top: '#26282e' }, 0],
    ];
    for (const [x, y, w, h, a, nm, pay, o, done] of P) {
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(a); g.fillStyle = 'rgba(30,16,6,.34)'; g.fillRect(-w / 2 + 5, -h / 2 + 7, w, h); g.fillStyle = '#f1e6c8'; g.fillRect(-w / 2, -h / 2, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#9c2f1e'; g.font = `400 ${h * 0.15}px ${F}`; g.fillText('悬 赏', 0, -h * 0.4); const X = w * 0.34, T0 = -h * 0.3, H = h * 0.42; g.fillStyle = '#c3c6c0'; g.fillRect(-X, T0, X * 2, H); g.save(); g.beginPath(); g.rect(-X, T0, X * 2, H); g.clip(); const cy = T0 + H * 0.52, R = H * 0.25;
      g.fillStyle = o.top; g.beginPath(); g.ellipse(0, T0 + H * 1.12, R * 2.1, R * 1.35, 0, 0, 7); g.fill(); if (o.long) { g.fillStyle = o.hr; g.beginPath(); g.roundRect(-R * 1.25, cy - R * 0.9, R * 2.5, R * 2.5, R * 0.8); g.fill(); } g.fillStyle = o.sk; g.fillRect(-R * 0.4, cy, R * 0.8, R * 1.4); g.beginPath(); g.ellipse(0, cy, R * 0.88, R * 1.1, 0, 0, 7); g.fill();
      g.fillStyle = o.hr; g.beginPath(); g.ellipse(0, cy - R * 0.42, R * 0.96, R * 0.8, 0, PI, 0); g.fill(); if (o.cap) { g.fillStyle = o.cap; g.beginPath(); g.ellipse(0, cy - R * 0.45, R * 1.02, R * 0.92, 0, PI, 0); g.fill(); g.fillRect(-R * 0.2, cy - R * 0.52, R * 1.5, R * 0.2); }
      g.fillStyle = '#1d1712'; for (const e of [-1, 1]) { g.beginPath(); g.arc(e * R * 0.34, cy + R * 0.02, R * 0.09, 0, 7); g.fill(); } g.strokeStyle = '#7a4a34'; g.lineWidth = 3; g.beginPath(); if (o.f) g.arc(0, cy + R * 0.3, R * 0.3, 0.3, PI - 0.3); else { g.moveTo(-R * 0.25, cy + R * 0.5); g.lineTo(R * 0.25, cy + R * 0.46); } g.stroke(); g.restore();
      g.fillStyle = '#2a1d14'; g.font = `400 ${h * 0.13}px ${F}`; g.fillText(nm, 0, h * 0.235); g.fillStyle = '#9c2f1e'; g.font = `900 ${h * 0.13}px Oswald,${N}`; g.fillText(pay, 0, h * 0.385);
      if (done) { g.rotate(-0.32); g.strokeStyle = g.fillStyle = 'rgba(190,30,24,.82)'; g.lineWidth = 5; g.strokeRect(-w * 0.4, -h * 0.1, w * 0.8, h * 0.2); g.font = `900 ${h * 0.14}px ${N}`; g.fillText('已归案', 0, h * 0.008); g.rotate(0.32); }
      g.fillStyle = done ? '#2f83b8' : '#c9402c'; g.beginPath(); g.arc(0, -h / 2 + 9, 7, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.arc(-2, -h / 2 + 7, 2.2, 0, 7); g.fill(); g.restore();
    }
    g.save(); g.translate(914, 420); g.rotate(-0.05); g.fillStyle = '#ffe27a'; g.fillRect(-62, -62, 124, 124); g.fillStyle = '#3a2c14'; g.textAlign = 'center'; g.font = `700 19px ${N}`; ['先看清楚', '再动手。', '上回抓的是', '我小舅子。'].forEach((t, i) => g.fillText(t, 0, -30 + i * 27)); g.restore();
  };
  draw(); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { draw(); t.needsUpdate = true; }).catch(() => {});
  return new T.MeshStandardMaterial({ map: t, roughness: 0.9, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.05 });
}

export function buildBounty(scene) {
  const g = new GeoBuilder(), V = LOT.van, cyl = new T.CylinderGeometry(1, 1, 1, 12), ball = new T.SphereGeometry(1, 10, 8), B = (...a) => g.box(...a), W = (x0, x1, y0, y1, z0, z1, c, e) => g.box((x0 + x1) / 2, Y0 + (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, e || 0);
  const tube = (x0, y0, z0, x1, y1, z1, r, c, e) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = hypot(dx, dy, dz); g.geo(cyl, (x0 + x1) / 2, Y0 + (y0 + y1) / 2, (z0 + z1) / 2, r, l, r, c, e || 0, atan2(dx, dz), acos(max(-1, min(1, dy / l)))); };
  const ALU = 0xc4c9cb, ALU2 = 0x9ba3a7, INK = 0x1a1d20, IRON = 0x2b3036, TEA = 0x1f5f66, ORG = 0xe8743b, CRM = 0xf0e6cc, GALV = 0x9aa3a8, CONC = 0xa9a59c, WOOD = 0x8a6238;
  // ---- 车身：圆角的铝皮壳子，两头收圆 ----
  const xm = (V.x0 + V.x1) / 2, zm = (V.z0 + V.z1) / 2, shape = (w, y0, y1, rt, rb) => { const s = new T.Shape(); s.moveTo(-w + rb, y0); s.lineTo(w - rb, y0); s.quadraticCurveTo(w, y0, w, y0 + rb); s.lineTo(w, y1 - rt); s.quadraticCurveTo(w, y1, w - rt, y1); s.lineTo(-w + rt, y1); s.quadraticCurveTo(-w, y1, -w, y1 - rt); s.lineTo(-w, y0 + rb); s.quadraticCurveTo(-w, y0, -w + rb, y0); return s; };
  const body = new T.ExtrudeGeometry(shape(0.93, 0.78, 2.5, 0.52, 0.16), { depth: 6.42, bevelEnabled: true, bevelThickness: 0.38, bevelSize: 0.3, bevelSegments: 6, curveSegments: 7 }).translate(0, 0, -3.21); g.geo(body, xm, Y0, zm, 1, 1, 1, ALU, 0, PI / 2);
  const rib = new T.ExtrudeGeometry(shape(1.234, 0.476, 2.804, 0.7, 0.3), { depth: 0.025, bevelEnabled: false, curveSegments: 7 }); for (let i = 0; i < 6; i++) g.geo(rib, V.x0 + 0.75 + i * 1.14, Y0, zm, 1, 1, 1, ALU2, 0, PI / 2);
  for (const z of [V.z0 + 0.012, V.z1 - 0.012]) { W(V.x0 + 0.36, V.x1 - 0.36, 1.02, 1.34, z - 0.012, z + 0.012, TEA); W(V.x0 + 0.36, V.x1 - 0.36, 1.37, 1.42, z - 0.013, z + 0.013, ORG); }
  // 门、门上的小窗、踏板；两扇窗，里面亮着灯，拉着百叶
  const N = V.z0; W(285.42, 286.42, 0.56, 2.56, N - 0.03, N + 0.02, INK); W(285.48, 286.36, 0.6, 2.5, N - 0.05, N - 0.01, CRM); W(285.68, 286.16, 1.62, 2.26, N - 0.06, N - 0.04, 0x2c3a3e, 0.35); W(286.2, 286.27, 1.28, 1.42, N - 0.09, N - 0.05, 0xb98a3c); W(285.3, 286.54, 0.0, 0.3, N - 0.55, N - 0.02, IRON); W(285.3, 286.54, 0.27, 0.31, N - 0.56, N - 0.02, 0x8d9499);
  for (const [x0, x1] of [[281.75, 283.55], [286.72, 287.5]]) { W(x0 - 0.06, x1 + 0.06, 1.5, 2.36, N - 0.035, N + 0.02, INK); W(x0, x1, 1.56, 2.3, N - 0.045, N - 0.03, 0x4b4434, 0.62); for (let y = 1.6; y < 2.3; y += 0.09) W(x0, x1, y, y + 0.035, N - 0.055, N - 0.045, 0xd9cfb4, 0.12); W(x0 - 0.1, x1 + 0.1, 1.42, 1.5, N - 0.1, N + 0.02, 0x9ba3a7); }
  W(281.9, 284.4, 1.5, 2.3, V.z1 - 0.02, V.z1 + 0.035, INK); W(281.96, 284.34, 1.56, 2.24, V.z1 + 0.03, V.z1 + 0.045, 0x2c3a3e, 0.4);
  // 底盘、轮子、车挂、煤气罐、水泥砖垫着（早就不动了）
  W(V.x0 + 0.5, V.x1 - 0.4, 0.34, 0.52, V.z0 + 0.25, V.z1 - 0.25, IRON); for (const z of [V.z0 + 0.16, V.z1 - 0.16]) { g.geo(cyl, 284.1, Y0 + 0.33, z, 0.33, 0.2, 0.33, 0x16181a, 0, 0, PI / 2); g.geo(cyl, 284.1, Y0 + 0.33, z + (z < zm ? -0.11 : 0.11), 0.17, 0.03, 0.17, 0xb9c0c4, 0, 0, PI / 2); g.geo(cyl, 284.1, Y0 + 0.44, z + (z < zm ? -0.005 : 0.005), 0.43, 0.14, 0.43, 0x2b3036, 0, 0, PI / 2); g.geo(new T.TorusGeometry(0.44, 0.03, 6, 20, PI), 284.1, Y0 + 0.44, z + (z < zm ? -0.1 : 0.1), 1, 1, 1, 0x9ba3a7); }
  for (const x of [281.6, 287.3]) for (const z of [V.z0 + 0.35, V.z1 - 0.35]) { W(x - 0.2, x + 0.2, 0, 0.18, z - 0.14, z + 0.14, CONC); W(x - 0.17, x + 0.17, 0.18, 0.36, z - 0.12, z + 0.12, 0xb7b2a7); }
  for (const s of [-1, 1]) tube(V.x1 - 0.1, 0.42, zm + s * 0.6, V.x1 + 1.15, 0.42, zm, 0.045, IRON); tube(V.x1 + 1.05, 0.0, zm, V.x1 + 1.05, 0.55, zm, 0.035, GALV); for (const z of [zm - 0.2, zm + 0.2]) { g.geo(cyl, V.x1 + 0.52, Y0 + 0.72, z, 0.16, 0.5, 0.16, 0xd8d3c4); g.geo(ball, V.x1 + 0.52, Y0 + 0.97, z, 0.16, 0.09, 0.16, 0xd8d3c4); g.geo(cyl, V.x1 + 0.52, Y0 + 1.08, z, 0.05, 0.1, 0.05, 0xb98a3c); }
  // 车顶：空调、天线锅、通风帽、招牌架子和一圈灯泡
  B(282.4, Y0 + 2.93, zm + 0.2, 1.0, 0.28, 0.8, 0xe2e5e4); for (let i = 0; i < 5; i++) B(282.4, Y0 + 2.86 + i * 0.04, zm - 0.205, 0.86, 0.014, 0.02, 0x6a7276); g.geo(cyl, 287.2, Y0 + 2.88, zm + 0.4, 0.17, 0.2, 0.17, GALV); g.geo(cyl, 287.2, Y0 + 3.0, zm + 0.4, 0.24, 0.05, 0.24, GALV);
  tube(281.6, 2.8, zm + 0.7, 281.6, 5.6, zm + 0.7, 0.03, GALV); for (const [y, w] of [[5.5, 0.5], [5.2, 0.7], [4.9, 0.9]]) tube(281.6 - w / 2, y, zm + 0.7, 281.6 + w / 2, y, zm + 0.7, 0.012, GALV); g.geo(new T.SphereGeometry(1, 16, 8, 0, 7, 0, 0.9), 286.3, Y0 + 3.2, zm + 0.75, 0.5, 0.5, 0.5, 0xd5d9da, 0, 0.6, PI - 0.85); tube(286.3, 2.8, zm + 0.75, 286.3, 3.1, zm + 0.75, 0.04, GALV);
  for (const x of [282.1, 284.5, 286.9]) { tube(x, 2.78, V.z0 + 0.6, x, 4.4, V.z0 + 0.6, 0.035, IRON); tube(x, 2.8, V.z0 + 1.3, x, 3.9, V.z0 + 0.62, 0.025, IRON); } for (let i = 0; i < 17; i++) { const x = 281.72 + i * 0.3475; for (const y of [3.06, 4.47]) g.geo(ball, x, Y0 + y, V.z0 + 0.47, 0.045, 0.055, 0.045, 0xffe3a8, 1.7); } for (let i = 1; i < 4; i++) for (const x of [281.72, 287.28]) g.geo(ball, x, Y0 + 3.06 + i * 0.35, V.z0 + 0.47, 0.045, 0.055, 0.045, 0xffe3a8, 1.7);
  // ---- 条纹雨棚和小灯串 ----
  const n = 12, x0 = 281.2, x1 = 287.9, zi = V.z0 + 0.02, zo = 562.85, yi = 2.66, yo = 2.36, a = atan2(yi - yo, zi - zo), l = hypot(zi - zo, yi - yo); for (let i = 0; i < n; i++) { const c = i % 2 ? CRM : ORG, x = x0 + (i + 0.5) * (x1 - x0) / n, w = (x1 - x0) / n; B(x, Y0 + (yi + yo) / 2, (zi + zo) / 2, w, 0.02, l, c, 0, 0, -a); B(x, Y0 + yo - 0.1, zo, w, 0.2, 0.016, c); g.geo(cyl, x, Y0 + yo - 0.2, zo, w / 2, 0.016, 0.07, c, 0, 0, PI / 2); }
  for (const x of [281.35, 287.75]) { tube(x, 0, 562.95, x, 2.36, 562.95, 0.026, GALV); tube(x, 1.5, V.z0, x, 2.36, 563.4, 0.016, GALV); W(x - 0.12, x + 0.12, 0, 0.03, 562.83, 563.07, GALV); } tube(x0, yo + 0.01, zo + 0.02, x1, yo + 0.01, zo + 0.02, 0.018, GALV);
  for (let i = 0; i <= 15; i++) { const u = i / 15, x = x0 + 0.1 + u * (x1 - x0 - 0.2), y = yo - 0.26 - 0.1 * sin((u * 3 % 1) * PI); g.geo(ball, x, Y0 + y, zo + 0.06, 0.035, 0.045, 0.035, [0xffd98a, 0xffb36b, 0xffe9c4][i % 3], 1.6); if (i) { const v = (i - 1) / 15; tube(x0 + 0.1 + v * (x1 - x0 - 0.2), yo - 0.22 - 0.1 * sin((v * 3 % 1) * PI), zo + 0.06, x, y + 0.04, zo + 0.06, 0.005, INK); } }
  // ---- 折叠桌：警用电台、台灯、咖啡、案卷、烟灰缸；两把折叠椅、冷藏箱、花盆 ----
  W(282.6, 283.9, 0.7, 0.735, 563.6, 564.3, 0xd9d2bf); for (const x of [282.7, 283.8]) { tube(x, 0, 563.65, x, 0.7, 564.25, 0.014, GALV); tube(x, 0, 564.25, x, 0.7, 563.65, 0.014, GALV); }
  B(282.95, Y0 + 0.865, 564.08, 0.42, 0.25, 0.22, 0x2c3135); B(282.88, Y0 + 0.91, 563.965, 0.2, 0.07, 0.012, 0x8dffb4, 1.1); for (let i = 0; i < 3; i++) g.geo(cyl, 282.8 + i * 0.1, Y0 + 0.81, 563.97, 0.022, 0.03, 0.022, 0xb9c0c4, 0, 0, PI / 2); B(283.09, Y0 + 0.9, 563.965, 0.09, 0.14, 0.01, 0x14171a); tube(283.12, 0.98, 564.15, 283.2, 1.6, 564.2, 0.005, GALV);
  B(283.35, Y0 + 0.745, 563.85, 0.3, 0.02, 0.22, 0xe7d9a8, 0, 0.15); B(283.37, Y0 + 0.76, 563.86, 0.3, 0.012, 0.22, 0xf4efe2, 0, -0.08); g.geo(cyl, 283.68, Y0 + 0.785, 563.78, 0.04, 0.1, 0.04, 0xc9402c); g.geo(cyl, 283.68, Y0 + 0.833, 563.78, 0.034, 0.008, 0.034, 0x2a170c); g.geo(cyl, 283.72, Y0 + 0.745, 564.08, 0.06, 0.02, 0.06, 0x6a7276);
  for (const [x, z, r, c] of [[282.05, 563.75, 1.35, 0x2f6f86], [284.55, 563.95, -1.3, 0xc4622a]]) { const s = sin(r), q = cos(r), P = (u, v) => [x + q * u + s * v, z - s * u + q * v]; B(x, Y0 + 0.45, z, 0.46, 0.03, 0.44, c, 0, r); { const [bx, bz] = P(0, -0.24); B(bx, Y0 + 0.74, bz, 0.46, 0.34, 0.025, c, 0, r, -0.14); } for (const u of [-0.24, 0.24]) { const [a0, a1] = P(u, 0.22), [b0, b1] = P(u, -0.24), [c0, c1] = P(u, -0.3); tube(a0, 0, a1, c0, 0.92, c1, 0.013, GALV); tube(b0, 0, b1, a0, 0.46, a1, 0.013, GALV); } }
  B(284.9, Y0 + 0.2, 565.05, 0.6, 0.4, 0.4, 0x2f83b8); B(284.9, Y0 + 0.43, 565.05, 0.63, 0.07, 0.43, 0xf2f0ea); for (const [x, z] of [[281.55, 564.9], [287.9, 564.95]]) { g.geo(cyl, x, Y0 + 0.17, z, 0.19, 0.34, 0.19, 0xb5603c); g.geo(cyl, x, Y0 + 0.345, z, 0.17, 0.01, 0.17, 0x3a2a1c); for (let i = 0; i < 9; i++) { const e = i * 2.4, k = 0.12 + (i % 3) * 0.05; B(x + cos(e) * k * 0.7, Y0 + 0.52 + (i % 3) * 0.08, z + sin(e) * k * 0.7, 0.07, 0.38, 0.012, i % 2 ? 0x4f8a4a : 0x3b6f3c, 0, -e, 0.28 * sin(e), 0.28 * cos(e)); } }
  // ---- 通缉板 ----
  const bx = 290.25, bz = 564.42; for (const x of [289.05, 291.45]) { W(x - 0.05, x + 0.05, 0, 2.55, bz - 0.05, bz + 0.05, WOOD); W(x - 0.14, x + 0.14, 0, 0.08, bz - 0.3, bz + 0.3, WOOD); } W(289.0, 291.5, 0.84, 2.36, bz - 0.03, bz + 0.03, 0x6b4a2a); for (const [y0, y1] of [[0.8, 0.9], [2.3, 2.4]]) W(288.98, 291.52, y0, y1, bz - 0.07, bz + 0.05, WOOD); for (const x of [289.03, 291.47]) W(x - 0.05, x + 0.05, 0.84, 2.36, bz - 0.07, bz + 0.05, WOOD);
  B(bx, Y0 + 2.62, bz - 0.1, 2.9, 0.04, 0.5, 0x5b2f22, 0, 0, 0.22); W(289.6, 290.9, 2.5, 2.54, bz - 0.26, bz - 0.2, 0xfff0cc, 1.5);
  const pm = new T.Mesh(new T.PlaneGeometry(2.36, 1.38), posters()); pm.position.set(bx, Y0 + 1.6, bz - 0.036); pm.rotation.y = PI; pm.receiveShadow = true; pm.onBeforeRender = () => { pm.material.emissiveIntensity = 0.05 + 0.5 * U.uNight.value; }; scene.add(pm);
  // ---- 候审区：钢管架子、铁丝网、一条长凳、门上挂锁、顶上一盏灯 ----
  const P = LOT.pen, H = 2.62; for (const [x, z] of [[P.x0, P.z0 + 0.06], [P.x1, P.z0 + 0.06], [P.x0, P.z1], [P.gx[0], P.z1], [P.gx[1], P.z1], [P.x1, P.z1]]) { tube(x, 0, z, x, H, z, 0.04, GALV); B(x, Y0 + 0.03, z, 0.2, 0.06, 0.2, CONC); }
  const PP = [], NN = [], UU = [], II = []; for (const [x0, z0, x1, z1] of [[P.x0, P.z0, P.x0, P.z1], [P.x0, P.z1, P.gx[0], P.z1], [P.gx[0], P.z1, P.gx[1], P.z1], [P.gx[1], P.z1, P.x1, P.z1], [P.x1, P.z1, P.x1, P.z0]]) { for (const y of [0.1, 1.3, H]) tube(x0, y, z0, x1, y, z1, 0.022, GALV); const l = hypot(x1 - x0, z1 - z0), k = PP.length / 3; PP.push(x0, Y0 + 0.1, z0, x1, Y0 + 0.1, z1, x1, Y0 + H, z1, x0, Y0 + H, z0); for (let i = 0; i < 4; i++) NN.push((z1 - z0) / l, 0, (x0 - x1) / l); UU.push(0, 0, l / 0.2, 0, l / 0.2, H / 0.2, 0, H / 0.2); II.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(PP, 3)); ng.setAttribute('normal', new T.Float32BufferAttribute(NN, 3)); ng.setAttribute('uv', new T.Float32BufferAttribute(UU, 2)); ng.setIndex(II); const nm = new T.Mesh(ng, linkMat()); nm.renderOrder = 2; scene.add(nm);
  W(P.gx[1] - 0.12, P.gx[1] + 0.04, 1.02, 1.24, P.z1 + 0.02, P.z1 + 0.1, 0xb98a3c); W(P.x0 + 0.3, P.x1 - 0.3, 0.42, 0.48, 548.1, 548.5, WOOD); for (const x of [P.x0 + 0.6, 308.8, P.x1 - 0.6]) W(x - 0.04, x + 0.04, 0, 0.42, 548.14, 548.46, IRON); W(307.55, 309.95, 2.5, 3.16, P.z1 - 0.03, P.z1 + 0.03, IRON);
  W(308.3, 309.2, 3.0, 3.08, 548.0, 548.5, IRON); W(308.36, 309.14, 2.96, 3.0, 548.16, 548.46, 0xfff0cc, 1.5); g.geo(cyl, P.x0 + 0.45, Y0 + 0.2, 550.9, 0.15, 0.4, 0.15, 0x4f6f7f);
  // ---- 交人的地方：地上一圈黄线 ----
  const D = LOT.drop; for (const u of [-1, 1]) for (const v of [-1, 1]) { B(D.x + u * 2.55, Y0 + 0.006, D.z + v * 1.6, 0.9, 0.012, 0.1, 0xf2b52c); B(D.x + u * 2.95, Y0 + 0.006, D.z + v * 1.2, 0.1, 0.012, 0.9, 0xf2b52c); }
  const m = new T.Mesh(g.build(), vcMat('static')); m.castShadow = m.receiveShadow = true; scene.add(m);
}
