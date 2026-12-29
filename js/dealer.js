// 霞光名车馆：走进去看车、试颜色、当场买。大厅是 tools/blender/rooms/dealer.py 烘好的模型（灯一遍、天光一遍，按时间混合），
// 太阳用真的阴影；车漆、车窗、轮毂在大厅里的倒影由 materials.js 的 hallEnv 按盒子算；抛光地板另外把大厅倒着画一遍当倒影。
import { U, HALL_GLSL, patched, std } from './materials.js';
import { SURF, SURF_FN, paneMat } from './rooms.js';
import { HALL, FLOORCARS, YAW } from './dealersite.js';
import { ROOMS, FLOOR, toWorld, toLocal } from './indoor.js';
import { Car, VT, paintsOf } from './vehicles.js';
import { Char } from './people.js';
import { fullLook } from './people/looks.js';
import { clamp, damp, dampAngle, pick } from './util.js';
const T = window.THREE, { sin, cos, atan2, hypot, PI, max, min } = Math;
const LMAX = 16, MIRROR = 3;      // MIRROR：画倒影时用的层
const Y0 = HALL.base + FLOOR, MID = toWorld(HALL, 15, 10), HUB = toWorld(HALL, ...HALL.hub);
export const kmh = v => Math.round(v * 3.6 / 5) * 5;
const money = n => '$' + Math.round(n).toLocaleString('en-US');

// ---------- 卖的车 ----------
// 名车馆和手机上的车行共用这份目录：分类、卖点
export const CARS = [
  ['yunhe', '豪车', '后排能把腿伸直。关上门，外面在下雨都听不见。'], ['hupo', '豪车', '敞篷四座，海滨大道专用。棕色皮子晒久了更好看。'], ['yanyang', '豪车', '四四方方，重得像保险柜，山路、沙滩照样上。'],
  ['baihong', '跑车', '全城最快的车，一共造了四十台。油门请轻一点。'], ['jiying', '跑车', '中置十缸，声音隔两条街就能听出来。'], ['liuxing', '跑车', '长车头、大马力，跑一整夜也不累。'], ['haiyan', '跑车', '轻、灵、没有顶。弯道里它说了算。'], ['kestrel', '跑车', '第一台跑车就选它，好开，也不算太贵。'], ['thunder', '跑车', '直线凶得很，过弯记得先松油门。'],
  ['shanmao', '日常', '一家人加一只狗，再塞两块冲浪板。'], ['lumen', '日常', '满街都是，因为它就是不坏。'], ['mule', '日常', '拉货、搬家、拖船，什么活都干。'], ['hauler', '日常', '里面能放下一间卧室。'], ['pebble', '日常', '省油，好停，在晚霞湾够用了。'],
];
const ENG = { v12: '6.0 升 V12', v8l: '5.5 升 V8', v12s: '6.5 升 V12', i6: '3.0 升直列六缸', v10: '5.2 升 V10', v8f: '4.0 升 V8', i4s: '2.0 升高转四缸', v6s: '3.5 升 V6', v8m: '6.2 升 V8', v8: '5.0 升 V8', v6: '3.0 升 V6', i4: '1.6 升四缸', diesel: '2.5 升柴油' };
const LAYOUT = { baihong: '中置后驱', jiying: '中置后驱', kestrel: '中置后驱', pebble: '前驱', lumen: '前驱', hauler: '前驱', yanyang: '四驱', shanmao: '四驱' };
// 从静止到 100 公里要几秒：按游戏里的加速算
const zero100 = t => { let v = 0, s = 0; while (v < 27.78 && s < 30) { const q = v / t.max; v += t.acc * max(0, 1 - q * q) * 0.02; s += 0.02; } return s; };
const NAMES = [['白', 0xf3f2ee], ['黑', 0x141517], ['银', 0xa4a9ae], ['深灰', 0x5b6066], ['炭灰', 0x24262a], ['红', 0xc8161d], ['酒红', 0x7a1f2b], ['深红', 0x9b1c22], ['橙', 0xe85f0c], ['铜棕', 0xd8661c], ['黄', 0xf2c014], ['香槟金', 0xb08a4e], ['沙色', 0xb8a98c], ['绿', 0x3aa856], ['墨绿', 0x2c4a3e], ['军绿', 0x4a5340], ['青', 0x1f9aa0], ['蓝', 0x1d5fd0], ['深蓝', 0x15233f], ['藏青', 0x1f3556], ['灰蓝', 0x2c5aa0], ['棕', 0x5a4030]];
export const paintName = c => { let b = '', bd = 1e9; for (const [n, h] of NAMES) { const r = (c >> 16) - (h >> 16), g = (c >> 8 & 255) - (h >> 8 & 255), l = (c & 255) - (h & 255), d = r * r + g * g + l * l; if (d < bd) { bd = d; b = n; } } return b; };
export function carItem(k, tab, d) {
  const t = VT[k], P = paintsOf(k), z = zero100(t);
  return {
    id: 'car:' + k, k, n: t.cn, p: t.price, tab, d, fx: `${ENG[t.eng] || ''} · ${LAYOUT[k] || '后驱'} · 极速 ${kmh(t.max)} km/h`, paints: P,
    vars: P.map(c => ({ n: paintName(c), c })), bars: [{ n: '极速', v: clamp(t.max / 92, 0.05, 1) }, { n: '加速', v: clamp(1.12 - z / 9, 0.08, 1) }, { n: '抓地', v: clamp((t.grip - 4.5) / 4.9, 0.08, 1) }, { n: '结实', v: clamp(t.hp / 220, 0.08, 1) }],
  };
}

// ---------- 大厅的材质 ----------
const hallMat = u => patched('hall', `
vec3 p_ = hallPos(vWP), nw_ = normalize(cross(dFdx(vWP), dFdy(vWP))), n = vec3(nw_.z, nw_.x, nw_.y), an = abs(n);
if (uPass > 0.5 && p_.z < 0.03) discard;      // 画倒影的时候地板自己不画
vec2 q = an.z > 0.6 ? p_.xy : an.y > an.x * 1.04 ? p_.xz : p_.yz;
float a = max(length(dFdx(q)), length(dFdy(q))), k = vK, rough = 0.65, day = 1.0 - uNight; vec3 c = vC;
${SURF}
bool flr = n.z > 0.9 && p_.z < 0.03; if (flr && abs(k - 10.0) < 0.5) c *= 0.5;      // 地板：抛光的灰色大砖
if (abs(k - 15.0) < 0.5) c = mix(vC * dot(c, vec3(0.333)) / max(dot(vC, vec3(0.333)), 1e-3), vC, 0.6);      // 墙面的花纹淡一些
if (n.z < -0.7 && p_.z > 5.0) c = max(c, vec3(0.045, 0.046, 0.05));
vec4 L = vL.w > 0.998 ? texture2D(uLm, vLm / uLmS) : vL;
if (k > 15.5) { c *= L.r * 12.0; c = mix(c, 0.6 + 0.4 * (1.0 - exp(-(c - 0.6) / 0.4)), step(0.6, c)); glow = c * uHall.w * (1.0 + 2.2 * smoothstep(0.8, 1.0, min(c.r, min(c.g, c.b)))); diffuseColor.rgb = vec3(0.0); }
else {
  vec3 e = c * (L.rgb * L.rgb * L.rgb * ${LMAX.toFixed(1)}); e = mix(e, 0.6 + 0.4 * (1.0 - exp(-(e - 0.6) / 0.4)), step(0.6, e));
  glow = e * uHall.w + c * (L.w * L.w * L.w) * uSkyH * day * 1.2;
  if (rough < 0.55 || (k > 1.5 && k < 3.5)) {
    vec3 vw = normalize(vWP - cameraPosition), v = vec3(vw.z, vw.x, vw.y), r = reflect(v, n); float f5 = pow(1.0 - clamp(-dot(v, n), 0.0, 1.0), 5.0), gl = (1.0 - rough) * (1.0 - rough);
    vec3 en = hallEnv(p_ + n * 0.01, r, rough * rough);
    if (k > 1.5 && k < 3.5) { float mt = k > 2.5 ? 0.96 : 0.68; glow = mix(glow, en * mix(c, vec3(1.0), f5), mt); c *= 1.0 - mt; }
    else {
      float F = ((flr ? 0.085 : 0.04) + 0.92 * f5) * gl;
      if (uRefK > 0.0 && flr) {
        // 抛光的地板：查倒着画的那一张，糊一点点；压过色调的颜色先还原回去
        vec4 rc = uRefM * vec4(vWP, 1.0); vec2 uv = rc.xy / rc.w, st = vec2(0.0016, 0.0042); vec3 s = vec3(0.0);
        for (int i = -2; i <= 2; i++) s += unTone(texture2D(uRef, uv + st * vec2(float((i * 2) % 3), float(i))).rgb);
        en = mix(en, s * 0.2, uRefK);
      }
      glow = mix(glow, en, F); c *= 1.0 - F;
    }
  }
  diffuseColor.rgb = c;
}
rough_ = max(rough, 0.16); metal_ = 0.0; lampK = 0.0;`, { flatShading: true }, {
  vert: 'vC = aCol.rgb * aCol.rgb; vK = floor(aCol.w * 255.0 + 0.5); vL = aLit; vLm = aLm / 32.0;',
  pre: `
varying vec3 vC; varying vec4 vL; varying vec2 vLm; FLATV float vK;
uniform sampler2D uLm; uniform vec2 uLmS; uniform float uPass; uniform sampler2D uRef; uniform mat4 uRefM; uniform float uRefK;
${HALL_GLSL}
${SURF_FN}
// ACES 色调映射倒回去（three.js 的那一版）
vec3 unTone(vec3 c){
  c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
  vec3 y = clamp(mat3(0.64304, 0.05927, 0.00596, 0.31119, 0.93144, 0.06393, 0.04578, 0.00929, 0.93012) * c, 0.0, 0.985);
  vec3 A = 1.0 - 0.983729 * y, B = 0.0245786 - 0.4329510 * y, C = -(0.000090537 + 0.238081 * y), v = (-B + sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A);
  return max(mat3(1.76474, -0.14703, -0.03634, -0.67578, 1.16025, -0.16244, -0.08896, -0.01322, 1.19877) * v, 0.0) * 0.6 / toneMappingExposure;
}`,
  post: sh => {
    Object.assign(sh.uniforms, u, { uHall: U.uHall });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol; attribute vec4 aLit; attribute vec2 aLm;\nvarying vec3 vC; varying vec4 vL; varying vec2 vLm;')
      .replace('uniform float uTime;', 'uniform float uTime; FLATV float vK;');
    // 环境光都烘在里面了；太阳只从玻璃进来
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ float hs = hallSun(hallPos(vWP), vec3(uSunDir.z, uSunDir.x, uSunDir.y)); reflectedLight.directDiffuse *= hs; reflectedLight.directSpecular *= hs; reflectedLight.indirectDiffuse = vec3(0.0); reflectedLight.indirectSpecular = vec3(0.0); }`);
  },
});

// 屋顶边上立着的大字
function signTex() {
  const cv = document.createElement('canvas'); cv.width = 1536; cv.height = 256;
  const draw = () => { const g = cv.getContext('2d'); g.clearRect(0, 0, 1536, 256); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.font = '900 210px "Noto Sans SC",sans-serif'; g.fillText('霞光名车馆', 8, 206, 1040); g.font = '700 62px "Noto Sans SC",sans-serif'; g.fillText('AFTERGLOW', 1092, 112, 430); g.fillText('MOTORS', 1092, 200, 430); };
  draw(); const t = new T.CanvasTexture(cv); t.anisotropy = 4; t.encoding = T.sRGBEncoding;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { draw(); t.needsUpdate = true; }).catch(() => {});
  return t;
}
// 墙上的字：一轮落日加三道水纹，下面是店名
function logoTex() {
  const cv = document.createElement('canvas'); cv.width = 1536; cv.height = 512;
  const draw = () => {
    const g = cv.getContext('2d'), G2 = '#e9c98a'; g.clearRect(0, 0, 1536, 512); g.fillStyle = g.strokeStyle = G2; g.lineCap = 'round';
    g.beginPath(); g.arc(210, 268, 112, PI, 0); g.fill(); g.lineWidth = 15;
    [[118, 306], [88, 342], [54, 378]].forEach(([w, y]) => { g.beginPath(); g.moveTo(210 - w, y); g.lineTo(210 + w, y); g.stroke(); });
    g.textBaseline = 'alphabetic'; g.font = '900 218px "Noto Sans SC",sans-serif'; g.fillText('霞光名车馆', 390, 300, 1110); g.font = '500 74px "Noto Sans SC",sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '20px'; g.fillText('AFTERGLOW MOTORS', 400, 410, 1090);
  };
  draw(); const t = new T.CanvasTexture(cv); t.anisotropy = 4; t.encoding = T.sRGBEncoding;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { draw(); t.needsUpdate = true; }).catch(() => {});
  return t;
}
const ASK = ['看上哪台了？颜色可以现场换着看。', '不急，您慢慢挑。', '转盘上可以换成任何一台给您看。'];
const SOLD = ['恭喜！车停在门口路边，钥匙给您。', '好眼光。车已经开到门口了。', '手续办好了，门口那台就是您的。'];

export class Dealer {
  constructor(G, scene, W, hi) {
    this.G = G; this.scene = scene; this.hi = hi; this.o = HALL; this.cars = []; this.hub = null; this.rot = 0.5; this.drag = 0; this.lit = 0.6; this.li = 0; this.t = 0; this.pt = 0; this.on = false; this.ready = false; this.open = 0; this.site = W.places.dealer;
    HALL.slot = this.slot = { i: 4, shop: HALL, staff: [], hall: true };
    const u = (this.u = { uLm: { value: null }, uLmS: { value: new T.Vector2(1, 1) }, uPass: { value: 0 }, uRef: { value: null }, uRefM: { value: new T.Matrix4() }, uRefK: { value: 0 } });
    const blank = new T.BufferGeometry();
    for (const [n, c, A] of [['position', 3, Int16Array], ['aCol', 4, Uint8Array], ['aLit', 4, Uint8Array], ['aLm', 2, Uint16Array]]) blank.setAttribute(n, new T.BufferAttribute(new A(c * 3), c, c === 4));
    const m = (this.mesh = new T.Mesh(blank, hallMat(u))); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false;
    m.matrix.set(0, 0.001, 0, HALL.ox, 0, 0, 0.001, Y0, 0.001, 0, 0, HALL.oz, 0, 0, 0, 1); scene.add(m);
    // 玻璃：正面、门头上、两边；门扇两块
    const P = [], N = [], I = [], quad = (a, b, c, d, n) => { const o = P.length / 3; for (const [X, Y, Z] of [a, b, c, d]) { const [x, z] = toWorld(HALL, X, Y); P.push(x, Y0 + Z, z); N.push(...n); } I.push(o, o + 2, o + 1, o, o + 3, o + 2); };
    const fr = (x0, x1, z0, z1) => quad([x1, 0, z0], [x0, 0, z0], [x0, 0, z1], [x1, 0, z1], [-1, 0, 0]);
    fr(0, 13.2, 0.07, 5.84); fr(16.8, 30, 0.07, 5.84); fr(13.2, 16.8, 3.04, 5.84);
    quad([0, 0, 0.07], [0, 12.6, 0.07], [0, 12.6, 5.84], [0, 0, 5.84], [0, 0, -1]); quad([30, 12.6, 0.07], [30, 0, 0.07], [30, 0, 5.84], [30, 12.6, 5.84], [0, 0, 1]);
    const geo = (p, n, i) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.setIndex(i); return g; };
    const pm = paneMat(); this.pane = new T.Mesh(geo(P, N, I), pm); this.pane.renderOrder = 2; scene.add(this.pane);
    const fm = std(0x26272a, 0.35, 0.7), bm = std(0xb99a63, 0.3, 0.9), bg = new T.BoxGeometry(1, 1, 1);
    this.leaves = [-1, 1].map(s => {
      const g = new T.Group(), b = (z0, z1, y0, y1, mt) => { const q = new T.Mesh(bg, mt); q.position.set(0, (y0 + y1) / 2, (z0 + z1) / 2); q.scale.set(0.05, y1 - y0, z1 - z0); q.castShadow = true; g.add(q); };
      b(-0.76, 0.76, 0.02, 0.12, fm); b(-0.76, 0.76, 2.75, 2.83, fm); b(-0.76, -0.70, 0.12, 2.75, fm); b(0.70, 0.76, 0.12, 2.75, fm); b(-s * 0.62 - 0.02, -s * 0.62 + 0.02, 0.85, 1.75, bm); g.children[4].scale.x = 0.14;
      const q = new T.Mesh(geo([0, 0.12, 0.7, 0, 0.12, -0.7, 0, 2.75, -0.7, 0, 2.75, 0.7], [-1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0], [0, 2, 1, 0, 3, 2]), pm); q.renderOrder = 2; g.add(q);
      g.s = s; scene.add(g); return g;
    });
    // 背景墙上的字
    this.logo = new T.Mesh(new T.PlaneGeometry(6.9, 2.3), new T.MeshBasicMaterial({ map: logoTex(), transparent: true, depthWrite: false })); const [lx, lz] = toWorld(HALL, 15, 19.76); this.logo.position.set(lx, Y0 + 3.45, lz); this.logo.rotation.y = -PI / 2; scene.add(this.logo);
    // 屋顶边上的大字：白天深色，夜里自己亮
    { const t = signTex(), q = (this.sign = new T.Mesh(new T.PlaneGeometry(9.6, 1.6), new T.MeshStandardMaterial({ map: t, emissiveMap: t, color: 0x2a2119, emissive: 0xffdcae, emissiveIntensity: 0, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.4, metalness: 0.2 }))); q.material.color.convertSRGBToLinear(); q.position.set(24.7, 7.92, HALL.z); q.rotation.y = -PI / 2; q.castShadow = true; scene.add(q); }
    this.all = [m, this.pane, this.logo, ...this.leaves];
    this.slide(0); HALL.open = 0; U.uRoom.value.set([HALL.ox, HALL.oz, 1 / 30, 1 / 20, HALL.ax, HALL.az, HALL.nx, HALL.nz, HALL.base, 1, 1, 0], 48);
  }
  async load() {
    try {
      const b = await (await fetch(new URL('./models/rooms/dealer.bin', import.meta.url))).arrayBuffer(), n = new DataView(b).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
      const TY = { i2: Int16Array, u2: Uint16Array, u4: Uint32Array, u1: Uint8Array }, arr = k => { const [t, s, l] = m.a[k]; return new TY[t](b, 4 + n + s, l); }, g = new T.BufferGeometry(), lmc = new Uint16Array(m.r.nv * 2), [w, h] = m.lm, L = arr('lm'), S = arr('sky'), D = new Uint8Array(w * h * 4);
      lmc.set(arr('lmc'));
      g.setAttribute('position', new T.BufferAttribute(arr('pos'), 3)); g.setAttribute('aCol', new T.BufferAttribute(arr('col'), 4, true)); g.setAttribute('aLit', new T.BufferAttribute(arr('lit'), 4, true)); g.setAttribute('aLm', new T.BufferAttribute(lmc, 2)); g.setIndex(new T.BufferAttribute(arr('idx'), 1));
      for (let i = 0; i < w * h; i++) { D[i * 4] = L[i * 3]; D[i * 4 + 1] = L[i * 3 + 1]; D[i * 4 + 2] = L[i * 3 + 2]; D[i * 4 + 3] = S[i]; }
      const x = new T.DataTexture(D, w, h, T.RGBAFormat); x.minFilter = x.magFilter = T.LinearFilter; x.needsUpdate = true; this.u.uLm.value = x; this.u.uLmS.value.set(w, h);
      this.mesh.geometry.dispose(); this.mesh.geometry = g; this.m = m;
      const box = (X0, X1, Y_0, Y_1, Z1, q) => Object.assign({ X0, X1, Y0: Y_0, Y1: Y_1, Z0: 0, Z1 }, q), sp = m.spot;
      HALL.sol = m.solid.map(q => ({ X0: q[0], X1: q[1], Y0: q[2], Y1: q[3], Z0: q[4], Z1: q[5] }));
      HALL.sol.push(box(-0.5, 13.4, -0.12, 0.1, 6, { glass: true, door: true }), box(16.6, 30.5, -0.12, 0.1, 6, { glass: true, door: true }), box(10.42, 10.58, 14.42, 14.58, 4.6), box(19.42, 19.58, 14.42, 14.58, 4.6));
      HALL.clerk = sp.rep; HALL.desk = sp.desk; HALL.serve = [18.2, 12.2]; HALL.stand = sp.stand;
      ROOMS.push(HALL); (HALL.b.rooms || (HALL.b.rooms = [])).push(HALL); this.probes(true); this.ready = true;
    } catch (e) { console.warn('名车馆没载入', e); }
  }

  // ---------- 展车 ----------
  put(k, X, Y, h, paint) {
    const [x, z] = toWorld(HALL, X, Y), c = new Car(this.scene, k, paint); c.show = true; c.kind = 'show'; c.reset(x, z, h, Y0); c.y = Y0; c.sleep = true; this.G.cars.push(c); this.layer(c.mesh); this.layer(c.glass);
    return c;
  }
  // 转盘上换一台（颜色不一样就只换漆）
  setHub(k, paint) {
    if (this.hub && this.hub.type === k && !this.hub.dead) { if (this.hub.paint !== paint) this.hub.setPaint(paint); return; }
    if (this.hub) this.G.removeCar(this.hub);
    this.hub = this.put(k, HALL.hub[0], HALL.hub[1], this.rot, paint); this.hub.y += 0.014;
  }
  // 走近了才把车摆出来，一次一台；走远了收走（被打坏的下次来又是新的）
  fill(d) {
    if (d < 175) { if (!this.hub) this.setHub('baihong', VT.baihong.paints[0]); else if (this.cars.length < FLOORCARS.length) { const [k, X, Y, s, c] = FLOORCARS[this.cars.length]; this.cars.push(this.put(k, X, Y, atan2(-cos(YAW), s * sin(YAW)), c)); } }
    else if (d > 250 && this.hub) { for (const c of [this.hub, ...this.cars]) if (this.G.cars.includes(c)) this.G.removeCar(c); this.hub = null; this.cars = []; }
  }
  get shows() { return this.hub ? [this.hub, ...this.cars] : []; }

  // ---------- 店员 ----------
  staff(d) {
    const G = this.G, st = G.rooms.staff, S = this.slot;
    if (d < 70 && !this.on) {
      this.on = true; st.enter(S);
      if (!(HALL.deadT > G.clock)) { const q = HALL.desk, [x, z] = toWorld(HALL, q[0], q[1]), ch = new Char(fullLook({ female: true, outfit: 'f_blouse', head: 'f3', shirt: 0x1a1a1c, pants: 0x1a1a1c, pat: 'plain', pat2: 'plain' }), 'clerk'); ch.h0 = st.head(HALL, q[2], q[3]); ch.place(x, z, ch.h0); ch.y = Y0; ch.state = 'idle'; ch.shop = HALL; ch.fear = 0; ch.give = 0; ch.waveT = 0; if (G.people.alloc(ch)) { G.chars.push(ch); S.staff.push(ch); } }
    } else if (d > 100 && this.on && !st.busy(S)) { this.on = false; st.leave(S); }
  }

  // ---------- 每一步 ----------
  update(dt, ctl) {
    const G = this.G, p = G.playerPos, d = hypot(p.x - MID[0], p.z - MID[1]); this.d = d;
    if (!this.ready) return;
    if ((this.t -= dt) <= 0) { this.t = 0.12; this.fill(d); this.staff(d); }
    if (d > 60) return;
    // 转盘慢慢转
    const show = G.shop.open && G.shop.src.hall;
    if (show && this.goal !== null) { this.rot = dampAngle(this.rot, this.goal, 3.5, dt); if (Math.abs(sin((this.rot - this.goal) / 2)) < 0.02) this.goal = null; }
    else this.rot += dt * (show ? 0.16 : 0.10);
    const h = this.hub;
    if (h && !h.dead) { h.h = this.rot + this.drag; h.vx = h.vz = 0; }
    // 门：有人走近就开
    let near = false; for (const c of G.chars) if (c.visible && c.state !== 'seated' && Math.abs(c.x - HALL.ox) < 2.8 && Math.abs(c.z - HALL.z) < 2.2) { near = true; break; }
    const was = this.open; this.open = clamp(this.open + (near ? dt / 0.7 : -dt / 1.1), 0, 1); if (was !== this.open) this.slide((HALL.open = this.open));
    if (was === 0 && near && G.sfx.ready) { G.sfx.burst(520, 0.55, 0.05, 'bandpass'); G.sfx.tone(1047, 0.5, 0.035, 'sine', 0.05); G.sfx.tone(1568, 0.8, 0.03, 'sine', 0.2); }
    if (G.rooms.cur !== HALL || G.busy || G.claimed || G.hud.talking || G.playerCar || G.player.state !== 'player' || G.player.aiming) return;
    const c = G.rooms.staff.of(HALL); let best = null, bd = 1.25;
    for (const q of this.shows) { if (q.dead) continue; const s = sin(q.h), k = cos(q.h), dx = p.x - q.x, dz = p.z - q.z, e = hypot(max(0, Math.abs(dx * k - dz * s) - q.t.wid / 2), max(0, Math.abs(dx * s + dz * k) - q.t.len / 2)); if (e < bd) { bd = e; best = q; } }
    if (!best && h && hypot(p.x - h.x, p.z - h.z) < HALL.rad + 0.9) best = h;
    const by = c && hypot(p.x - c.x, p.z - c.z) < 2.2;
    if (!best && !by) return;
    if (!c) { G.prompt = '没有人看店'; return; }
    if (c.fear > 0) return;
    if (G.wanted >= 1 && G.policeSeen) { G.prompt = '销售：先把外面的警察甩掉再说'; return; }
    G.prompt = `${G.touchHint('E')}${best ? `看车：${best.t.cn}  ${money(best.t.price)}` : '跟销售聊聊'}`;
    if (!ctl.action) return;
    if (HALL.robT > G.clock) { G.hud.sub('你还敢来？！保安！', '销售'); G.sfx.talk(); c.fear = 3; return; }
    this.browse(best ? best.type : h ? h.type : 'baihong', best ? best.paint : h ? h.paint : undefined, c);
  }
  slide(o) { const e = o * o * (3 - 2 * o); for (const g of this.leaves) { const [x, z] = toWorld(HALL, 15 + g.s * (0.76 + 1.44 * e), 0.13); g.position.set(x, Y0, z); } }

  // ---------- 看车、买车 ----------
  goods() {
    return CARS.map(([k, tab, d]) => Object.assign(carItem(k, tab, d), {
      have: G => { const n = G.garage.count(k); return n ? `已有 ${n} 台` : ''; }, verb: () => '买下',
      cur: () => (this.hub && this.hub.type === k ? max(0, paintsOf(k).indexOf(this.hub.paint)) : 0),
      prev: (G, v) => this.setHub(k, paintsOf(k)[v]),
      buy: (G, v) => { this.sell(k, paintsOf(k)[v]); return pick(SOLD); },
    }));
  }
  sell(k, paint) {
    const G = this.G; G.garage.put({ type: k, paint, hp: VT[k].hp }, this.site.spawn);
    G.hud.toast(`${VT[k].cn}是你的了，停在名车馆门口`, 'ach'); G.achieve('owner'); if (k === 'baihong') G.achieve('hyper');
  }
  browse(k, paint, c) {
    const G = this.G, me = G.player, A = 0.30; this.drag = 0; this.goal = atan2(-cos(A), sin(A)) + 0.62;      // 先把车头转过来，斜对着镜头
    if (paint !== undefined) this.setHub(k, paint);
    G.shop.show({
      title: '霞光名车馆', sub: 'AFTERGLOW MOTORS', bg: HALL.s.panel, fg: HALL.s.text, items: () => this.goods(), at: 'car:' + k, hi: pick(ASK), room: HALL, clerk: c, hall: true,
      cam: (V, it, v, dt, turn) => {
        // 镜头停在大门这一侧，车在转盘上转；拖动鼠标就是拨转盘
        me.hideBody = true; this.drag = turn;
        const L = this.hub ? this.hub.t.len : 4.6, d = 3.7 + L * 0.62; V.x = HUB[0] - cos(A) * d; V.z = HUB[1] + sin(A) * d; V.y = Y0 + 1.42; V.lx = HUB[0]; V.ly = Y0 + 0.66; V.lz = HUB[1]; V.fov = 40;
      },
      done: () => { me.hideBody = false; this.rot += this.drag; this.drag = 0; },
    });
  }

  // ---------- 光 ----------
  // 照在人身上的光：灯和天光两份量光点按现在的时间混合
  probes(force) {
    const m = this.m; if (!m && !force) return;
    const pd = this.G.rooms.pd, L = this.lit, s = U.uSkyH.value, day = (1 - U.uNight.value) * 1.2, k0 = this.pk || (this.pk = (() => { let a = 0; m.probe.forEach((v, i) => { if (i % 6 < 4) a += (v[0] + v[1] + v[2]) / 108; }); return clamp(0.74 / a, 0.16, 1.15); })()), sk = [s.r * day, s.g * day, s.b * day];
    m.probe.forEach((v, i) => { const p = Math.floor(i / 6), x = i % 6 * 3 + p % 3, y = 12 + Math.floor(p / 3), k = (y * 18 + x) * 4; for (let c = 0; c < 3; c++) pd[k + c] = Math.round(Math.cbrt(min(1, (v[c] * k0 * L + m.probeS[i][c] * sk[c]) / LMAX)) * 255); pd[k + 3] = 255; });
    this.G.rooms.pt.needsUpdate = true;
  }
  // 每帧画之前
  view(dt, cam) {
    const c = cam.position, d = hypot(c.x - MID[0], c.z - MID[1]), on = this.ready && d < U.fogFar.value + 40, night = U.uNight.value;
    for (const q of this.all) q.visible = on; this.sign.material.emissiveIntensity = night * 1.5; this.sign.visible = d < U.fogFar.value + 40;
    U.uRoom.value[59] = this.ready && d < 130 ? 1 : 0;
    if (!on) { U.uHall.value.w = 0; return; }
    this.li = damp(this.li, this.G.rooms.cur === HALL ? 1 : 0, 3, dt); this.lit = (0.55 + 0.4 * night) * (1 - this.li) + 0.95 * this.li;
    U.uHall.value.set(HALL.ox, HALL.oz, Y0, this.lit); this.logo.material.color.setScalar(this.lit * 1.5);
    if (d < 130 && (this.pt -= dt) <= 0) { this.pt = 0.3; this.probes(); }
  }

  // 预热：材质先编译好（模型还没载入，画的是空的）
  warm(on) { for (const q of this.all) q.visible = on; }

  // ---------- 地板上的倒影 ----------
  layer(o) { o.layers.enable(MIRROR); }
  // 把镜头翻到地板下面，车、人、屋子画到一张小图里（地板的着色器去查）。只在高画质、镜头在店里或门口时画
  mirror(R, scene, cam) {
    const c = cam.position, u = this.u, [X, Y] = toLocal(HALL, c.x, c.z), near = this.ready && this.hi && this.mesh.visible && X > -14 && X < 44 && Y > -18 && Y < 22 && c.y > Y0 + 0.15 && c.y < Y0 + 9;
    this.rk = damp(this.rk || 0, near ? clamp((18 + Math.min(0, Y)) / 6, 0, 1) : 0, 6, 0.016); u.uRefK.value = near ? this.rk : 0;
    if (!near || this.rk < 0.01) return;
    if (!this.rt) {
      this.rt = new T.WebGLRenderTarget(16, 16, { minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, generateMipmaps: true }); this.rt.texture.encoding = T.sRGBEncoding; u.uRef.value = this.rt.texture; this.rc = new T.PerspectiveCamera(); this.rc.layers.set(MIRROR); this.rc.matrixAutoUpdate = false; this.v = [0, 1, 2].map(() => new T.Vector3());
      scene.traverse(o => { if (o.isLight || o.name === 'sky') this.layer(o); }); for (const o of [this.mesh, this.logo, ...this.leaves.flatMap(g => g.children)]) this.layer(o); for (const o of this.G.people.meshes) this.layer(o); for (const k in this.G.wheels.sets) this.layer(this.G.wheels.sets[k].mesh);
    }
    const s = R.getDrawingBufferSize(this.sz || (this.sz = new T.Vector2())), w = Math.max(64, Math.round(s.x * 0.5)), h = Math.max(64, Math.round(s.y * 0.5)); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    const rc = this.rc, [e, t, up] = this.v; cam.updateMatrixWorld();
    e.copy(c); e.y = 2 * Y0 - e.y; t.set(0, 0, -1).transformDirection(cam.matrixWorld); t.y = -t.y; t.add(e); up.set(0, 1, 0).transformDirection(cam.matrixWorld); up.y = -up.y;
    rc.position.copy(e); rc.up.copy(up); rc.lookAt(t); rc.updateMatrix(); rc.updateMatrixWorld(true); rc.matrixWorldInverse.copy(rc.matrixWorld).invert(); rc.projectionMatrix.copy(cam.projectionMatrix); rc.projectionMatrixInverse.copy(cam.projectionMatrixInverse);
    u.uRefM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rc.projectionMatrix).multiply(rc.matrixWorldInverse);
    // 展车用简化车身（倒影里看不出来）
    const sw = []; for (const q of this.shows) if (q.mesh.visible && q.model.lod) { sw.push([q, q.mesh.geometry, q.glass.visible]); q.mesh.geometry = q.model.lod; q.glass.visible = false; }
    const au = R.shadowMap.autoUpdate, tg = R.getRenderTarget(); R.shadowMap.autoUpdate = false; u.uPass.value = 1; u.uRef.value = null;
    R.setRenderTarget(this.rt); R.clear(); R.render(scene, rc); R.setRenderTarget(tg);
    R.shadowMap.autoUpdate = au; u.uPass.value = 0; u.uRef.value = this.rt.texture; for (const [q, g, v] of sw) { q.mesh.geometry = g; q.glass.visible = v; }
  }
}
