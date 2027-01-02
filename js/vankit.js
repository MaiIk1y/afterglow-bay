// 晚霞押运的装甲和涂装：保险杠护栏、车窗铁栅、射击孔、车顶警示灯和空调、后门的锁轮和踏板，还有车身上的字。
// 挂在 car.mesh 下面，跟着车走；停在院子里的和任务里开的是同一套。
import { GeoBuilder } from './geo.js';
import { vcMat, U } from './materials.js';
const T = window.THREE, { PI, sin, cos, acos, atan2, hypot } = Math;
export const NAVY = 0x21384d;
const IRON = 0x2b3036, STEEL = 0x727b82, AMBER = 0xf2b52c, INK = 0x17191c;

let hardG = null, artG = null, artM = null;
function hard() {
  if (hardG) return hardG;
  const g = new GeoBuilder(), cyl = new T.CylinderGeometry(1, 1, 1, 10), B = (...a) => g.box(...a);
  const tube = (x0, y0, z0, x1, y1, z1, r, c) => { const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = hypot(dx, dy, dz); g.geo(cyl, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, r, l, r, c, 0, atan2(dx, dz), acos(dy / l)); };
  // 前护栏：三道横管、两根立柱、底下一块撞板（黄黑斜条）
  B(0, 0.47, 2.80, 1.84, 0.30, 0.12, IRON); for (let i = -4; i <= 4; i++) B(i * 0.205, 0.47, 2.862, 0.085, 0.31, 0.006, AMBER, 0, 0, 0, 0.5);
  for (const e of [-1, 1]) { tube(e * 0.44, 0.40, 2.84, e * 0.44, 1.14, 2.87, 0.036, IRON); tube(e * 0.80, 1.08, 2.86, e * 1.0, 0.90, 2.72, 0.034, IRON); tube(e * 1.0, 0.90, 2.72, e * 1.0, 0.56, 2.68, 0.034, IRON); tube(e * 0.80, 0.80, 2.86, e * 1.0, 0.70, 2.70, 0.028, IRON); }
  tube(-0.80, 1.08, 2.86, 0.80, 1.08, 2.86, 0.036, IRON); tube(-0.80, 0.80, 2.86, 0.80, 0.80, 2.86, 0.03, IRON);
  // 前挡风的铁栅、遮阳板
  for (let i = -2; i <= 2; i++) tube(i * 0.33, 1.40, 2.17, i * 0.31, 2.03, 1.66, 0.012, INK); for (const [y, z, w] of [[1.40, 2.17, 0.80], [1.72, 1.91, 0.79], [2.03, 1.66, 0.74]]) tube(-w, y, z, w, y, z, 0.013, INK);
  B(0, 2.17, 1.60, 1.56, 0.17, 0.05, IRON, 0, 0, -0.35);
  for (const e of [-1, 1]) {
    // 侧窗铁栅
    for (const [z, a, b] of [[1.02, 1.40, 2.0], [1.20, 1.40, 2.0], [1.38, 1.40, 1.99], [1.56, 1.40, 1.90], [1.74, 1.40, 1.72]]) tube(e * 1.045, a, z, e * 1.01, b, z, 0.011, INK); tube(e * 1.045, 1.40, 0.96, e * 1.045, 1.40, 1.86, 0.013, INK); tube(e * 1.03, 1.70, 0.96, e * 1.03, 1.70, 1.78, 0.011, INK);
    // 裙板、两道铆钉加强条、射击孔
    B(e * 1.03, 0.55, 0.22, 0.05, 0.27, 2.3, IRON); B(e * 1.042, 0.92, -0.86, 0.016, 0.07, 3.44, STEEL); B(e * 0.985, 2.12, -0.86, 0.016, 0.06, 3.44, STEEL);
    for (let i = 0; i < 14; i++) { const z = -2.5 + i * 0.252; B(e * 1.053, 0.92, z, 0.012, 0.028, 0.028, 0x9aa2a8); B(e * 0.996, 2.12, z, 0.012, 0.026, 0.026, 0x9aa2a8); }
    for (const z of [0.62, -2.32]) { g.geo(cyl, e * 1.035, 1.30, z, 0.085, 0.035, 0.085, STEEL, 0, 0, 0, PI / 2); g.geo(cyl, e * 1.05, 1.30, z, 0.05, 0.03, 0.05, INK, 0, 0, 0, PI / 2); B(e * 1.055, 1.40, z, 0.02, 0.06, 0.1, IRON); }
    // 后门：铰链、后窗铁栅、锁杆、踏板支架
    for (const y of [0.86, 1.38, 1.98]) { B(e * 0.90, y, -2.70, 0.17, 0.085, 0.05, STEEL); g.geo(cyl, e * 0.985, y, -2.70, 0.026, 0.15, 0.026, IRON); }
    for (let i = 0; i < 4; i++) tube(e * (0.24 + i * 0.16), 1.50, -2.70, e * (0.24 + i * 0.16), 2.08, -2.69, 0.011, INK); tube(e * 0.18, 1.79, -2.70, e * 0.78, 1.79, -2.70, 0.011, INK);
    tube(e * 0.10, 0.60, -2.71, e * 0.10, 1.46, -2.71, 0.018, STEEL); B(e * 0.6, 0.38, -2.80, 0.07, 0.07, 0.3, IRON);
  }
  // 锁轮、踏板
  g.geo(new T.TorusGeometry(0.185, 0.022, 8, 22), 0, 1.06, -2.79, 1, 1, 1, 0xb9c0c4); g.geo(cyl, 0, 1.06, -2.75, 0.06, 0.12, 0.06, STEEL, 0, 0, PI / 2); for (let i = 0; i < 3; i++) { const a = i * PI * 2 / 3 + 0.4; tube(0, 1.06, -2.79, cos(a) * 0.18, 1.06 + sin(a) * 0.18, -2.79, 0.014, 0xb9c0c4); }
  B(0, 0.36, -2.90, 1.72, 0.05, 0.36, IRON); for (let i = -4; i <= 4; i++) B(i * 0.18, 0.39, -2.90, 0.04, 0.012, 0.32, STEEL);
  // 车顶：警示灯、天窗、空调、天线、四角的提手
  B(0, 2.33, 1.02, 1.36, 0.05, 0.24, INK); for (const e of [-1, 1]) B(e * 0.48, 2.40, 1.02, 0.34, 0.10, 0.20, 0xff9a1f, 1.3); B(0, 2.39, 1.02, 0.52, 0.08, 0.18, 0xe6ecef, 0.25);
  B(0, 2.315, 0.12, 0.86, 0.05, 0.82, IRON); B(0, 2.35, 0.12, 0.70, 0.04, 0.66, 0x3a4248); B(0.2, 2.385, 0.12, 0.05, 0.03, 0.2, STEEL);
  B(0, 2.41, -1.72, 0.94, 0.24, 0.90, 0xd9dedf); B(0, 2.535, -1.72, 0.60, 0.02, 0.60, INK); for (let i = -2; i <= 2; i++) B(0, 2.55, -1.72 + i * 0.12, 0.58, 0.012, 0.03, 0xb4babd);
  tube(-0.78, 2.28, 0.5, -0.80, 3.02, 0.34, 0.008, INK); for (const e of [-1, 1]) for (const z of [-2.45, 0.66]) { B(e * 0.72, 2.33, z, 0.05, 0.07, 0.05, STEEL); }
  for (const e of [-1, 1]) tube(e * 0.72, 2.37, -2.45, e * 0.72, 2.37, 0.66, 0.014, STEEL);
  return (hardG = g.build());
}

// 涂装：一张图上画好侧面、后门、车顶编号、遮阳板几块，再按块贴
function paint() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), HY = '"ZCOOL QingKe HuangYou","Noto Sans SC",sans-serif', cream = '#f4e9cf', gold = '#f2b84a';
  g.textBaseline = 'middle'; g.textAlign = 'left';
  // 侧面 0–352：落日徽标、公司名、两道斜条
  const sun = (x, y, r) => { g.save(); g.beginPath(); g.arc(x, y, r, PI, 0); g.closePath(); g.fillStyle = gold; g.fill(); g.strokeStyle = gold; g.lineCap = 'round'; g.lineWidth = r * 0.13; for (let i = 0; i < 5; i++) { const a = PI + (i + 0.5) * PI / 5; g.beginPath(); g.moveTo(x + cos(a) * r * 1.2, y + sin(a) * r * 1.2); g.lineTo(x + cos(a) * r * 1.5, y + sin(a) * r * 1.5); g.stroke(); } g.strokeStyle = cream; g.lineWidth = r * 0.15; for (let i = 0; i < 2; i++) { const w = r * (1.25 - i * 0.35), yy = y + r * (0.24 + i * 0.27); g.beginPath(); for (let k = 0; k <= 24; k++) { const q = x - w + 2 * w * k / 24, v = yy + sin(k / 24 * PI * 4) * r * 0.05; k ? g.lineTo(q, v) : g.moveTo(q, v); } g.stroke(); } g.restore(); };
  sun(132, 176, 78); g.fillStyle = cream; g.font = `400 176px ${HY}`; [...'晚霞押运'].forEach((k, i) => g.fillText(k, 262 + i * 184, 140)); g.font = '600 50px Oswald,sans-serif'; g.fillStyle = gold; { const s = [...'AFTERGLOW SECURE TRANSIT'], w = s.map(k => g.measureText(k).width), gap = (722 - w.reduce((a, b) => a + b, 0)) / (s.length - 1); let x = 268; s.forEach((k, i) => { g.fillText(k, x, 262); x += w[i] + gap; }); }
  g.fillStyle = gold; g.beginPath(); g.moveTo(0, 318); g.lineTo(1024, 318); g.lineTo(1006, 342); g.lineTo(0, 342); g.fill();
  // 后门 352–692（左半）：徽标和一句提醒
  sun(170, 470, 66); g.textAlign = 'center'; g.fillStyle = cream; g.font = `900 62px "Noto Sans SC",sans-serif`; g.fillText('押运车辆', 170, 590); g.fillText('请勿靠近', 170, 658);
  // 车顶编号 352–692（中间）
  g.fillStyle = cream; g.font = '700 300px Oswald,sans-serif'; g.fillText('07', 512, 536);
  // 反光斜条 704–804
  for (let i = -2; i < 22; i++) { g.fillStyle = i % 2 ? '#d33a22' : '#f4e9cf'; g.beginPath(); g.moveTo(i * 52, 704); g.lineTo(i * 52 + 52, 704); g.lineTo(i * 52 + 102, 804); g.lineTo(i * 52 + 50, 804); g.fill(); }
  // 遮阳板上的字 820–940
  g.fillStyle = cream; g.font = `900 104px "Noto Sans SC",sans-serif`; [...'晚霞押运'].forEach((k, i) => g.fillText(k, 512 + (i - 1.5) * 190, 884));
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
}
function art() {
  if (artG) return artG;
  const P = [], N = [], UV = [], I = [], quad = (a, b, c, d, n, [u0, v0, u1, v1]) => { const k = P.length / 3; P.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) N.push(...n); const y = v => 1 - v / 1024, x = u => u / 1024; UV.push(x(u0), y(v1), x(u1), y(v1), x(u1), y(v0), x(u0), y(v0)); I.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  // a→b 是字的左下到右下，c、d 是右上、左上
  const S = [0, 6, 1024, 346], y0 = 1.02, y1 = 2.04, x0 = 1.047, x1 = 1.002, za = 0.36, zb = -2.66 + 0.30;
  quad([x0, y0, za], [x0, y0, zb], [x1, y1, zb], [x1, y1, za], [1, 0, 0], S); quad([-x0, y0, zb], [-x0, y0, za], [-x1, y1, za], [-x1, y1, zb], [-1, 0, 0], S);
  quad([-0.19, 0.64, -2.692], [-0.79, 0.64, -2.692], [-0.79, 1.26, -2.692], [-0.19, 1.26, -2.692], [0, 0, -1], [10, 372, 330, 700]);
  quad([-0.62, 2.302, -0.42], [0.62, 2.302, -0.42], [0.62, 2.302, -1.24], [-0.62, 2.302, -1.24], [0, 1, 0], [340, 380, 684, 692]);
  quad([0.98, 0.44, -2.775], [-0.98, 0.44, -2.775], [-0.98, 0.58, -2.775], [0.98, 0.58, -2.775], [0, 0, -1], [0, 704, 1024, 804]);
  quad([-0.74, 2.098, 1.653], [0.74, 2.098, 1.653], [0.74, 2.244, 1.600], [-0.74, 2.244, 1.600], [0, 0.34, 0.94], [0, 828, 1024, 940]);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  const t = paint(); artM = new T.MeshStandardMaterial({ map: t, transparent: true, alphaTest: 0.02, roughness: 0.5, metalness: 0.05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 });
  return (artG = g);
}
// 给一辆货运厢车装上；已经装过的不再装
export function armorUp(car) {
  if (car.armor) return car; const g = art(), a = new T.Mesh(hard(), vcMat('static')), b = new T.Mesh(g, artM); a.castShadow = a.receiveShadow = true; b.receiveShadow = true; b.renderOrder = 2; b.onBeforeRender = () => { artM.emissiveIntensity = 0.22 * U.uNight.value; };
  car.mesh.add(a, b); car.armor = a; return car;
}
// 车顶两盏黄灯的位置（车身坐标）
export const BEACONS = [[-0.48, 2.46, 1.02], [0.48, 2.46, 1.02]];
