// 船：模型和船漆（models/boats.bin）、开船的物理、停在码头上随浪轻轻晃的船、上下船、外海上自己开来开去的船。
// 坐标和车一样：h 是朝向，船头朝 +z，左舷是 +x；y 是船身水线那一圈的高度（模型里 y = 0）。
import { U, patched, particleMat } from './materials.js';
import { SEA, QZ, QX, BEACH, seaY, waterAt, offshore } from './sea.js';
import { collideCircle, groundAt } from './world.js';
import { BERTHS, SLIPS, boatLen, AFLOAT, halfWidth, toBoat, fromBoat, dockFloor, boatFloor, BF, KICK, kickAt, kickRise, SHOWBOATS } from './deck.js';
import { clamp, damp, lerp, rand, pick, d2 } from './util.js';
import { Ropes } from './harbor.js';
import { GLASS_MAT } from './carmodel.js';
const T = window.THREE;
const { sin, cos, abs, hypot, min, max, exp, PI } = Math, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- 数据 ----------
// max 最高速（米/秒）、acc 加速、turn 转弯（弧度/秒）、grip 侧滑消得多快、yl 舵反应多快、k 浮力有多硬、lift 滑行时抬起多高、trim 船头翘多少、
// bank 转弯时往里倾多少、vt 多快的时候舵完全有效、vec 推力转向（舷外机、喷水推进，停着也能转头）；p：[船身, 点缀] 的颜色
const WHITE = 0xf2f1ec, NAVY = 0x14233d;
export const BT = {
  jetski: { cn: '飞鱼', kind: '水上摩托', eng: 'jet', max: 27, acc: 9, turn: 1.75, grip: 2.3, mass: 0.35, hp: 70, k: 46, yl: 5, lift: 0.10, trim: 0.12, bank: 0.22, vt: 4, vec: 0.5, price: 16000, p: [[0x1c6fd0, WHITE], [0xd8341c, 0x16171a], [0xf2c014, 0x16171a], [0x1fa58a, WHITE], [0x16171a, 0xe0641c], [WHITE, 0xd21f6a]] },
  dinghy: { cn: '小螃蟹', kind: '橡皮艇', eng: 'ob', max: 16, acc: 5.5, turn: 1.4, grip: 1.9, mass: 0.4, hp: 60, k: 46, yl: 4, lift: 0.10, trim: 0.16, bank: 0.14, vt: 3.5, vec: 0.5, price: 9000, p: [[0x8d9298, 0x2b2f36], [0x2b2f36, 0xd8341c], [0xd8d6cf, 0x1c4f8a], [0xe0641c, 0x16171a]] },
  runabout: { cn: '浪花 21', kind: '快艇', eng: 'mv6', max: 24, acc: 5.6, turn: 1.15, grip: 1.7, mass: 1.1, hp: 110, k: 34, yl: 3.2, lift: 0.18, trim: 0.13, bank: 0.24, vt: 5, vec: 0.35, price: 42000, p: [[0x1c4f8a, 0xc9b48a], [0xa81e22, WHITE], [0x16171a, 0xb9bfc4], [0x1f7f86, 0xf0ead8], [WHITE, 0x2b5f9a]] },
  classic: { cn: '红桃木 28', kind: '木壳游艇', eng: 'mv8', max: 22, acc: 4.6, turn: 0.95, grip: 1.7, mass: 1.8, hp: 110, k: 30, yl: 2.8, lift: 0.18, trim: 0.11, bank: 0.2, vt: 5, vec: 0.2, price: 128000, stain: 1, p: [[0x7c3a1a, 0xe2d2ae], [0x4a2414, 0x8f2f25], [0xa8743c, 0x1f5a5a]] },
  console: { cn: '黑旗 36', kind: '钓鱼快艇', eng: 'ob3', max: 31, acc: 6.4, turn: 1.0, grip: 1.7, mass: 2.4, hp: 150, k: 26, yl: 2.8, lift: 0.22, trim: 0.11, bank: 0.2, vt: 5, vec: 0.35, price: 165000, p: [[0x23272d, 0x1f2328], [0x1c5f8a, 0x24303a], [0x9fb8b4, 0x2b3a3a], [WHITE, 0x1f3f66]] },
  patrol: { cn: '巡逻艇', kind: '水警', eng: 'ob3', max: 32, acc: 7.2, turn: 1.05, grip: 1.8, mass: 2.8, hp: 220, k: 26, yl: 2.8, lift: 0.22, trim: 0.11, bank: 0.2, vt: 5, vec: 0.35, police: true, p: [[0xe9ebec, 0x1b3f8f]] },
  gofast: { cn: '箭鱼 40', kind: '竞速快艇', eng: 'mv8r', max: 40, acc: 8, turn: 0.8, grip: 1.6, mass: 3.2, hp: 130, k: 24, yl: 2.4, lift: 0.26, trim: 0.09, bank: 0.2, vt: 7, vec: 0.25, price: 320000, p: [[0xe9ebec, 0xc8161d], [0x16171a, 0xf2a014], [0xf2c014, 0x16171a], [0x1230a0, 0xf3f2ee], [0xe0520c, 0x16171a]] },
  sailer: { cn: '白帆 38', kind: '帆船', eng: 'mds', max: 8, acc: 1.35, turn: 0.55, grip: 1.6, mass: 8, hp: 200, k: 14, yl: 1.4, lift: 0, trim: 0.01, bank: 0, vt: 2.6, vec: 0.1, sail: true, price: 210000, p: [[WHITE, NAVY], [NAVY, 0xd9d2c0], [WHITE, 0x7a1f2b], [0xd9dee0, 0x1f5a5a], [WHITE, 0x4a5a3a]] },
  trawler: { cn: '老张号', kind: '渔船', eng: 'mdl', max: 9, acc: 1.5, turn: 0.45, grip: 1.3, mass: 22, hp: 320, k: 9, yl: 1.1, lift: 0, trim: 0.012, bank: -0.03, vt: 2.6, vec: 0.1, price: 88000, p: [[0x2a5f8f, WHITE], [0x2c6e4a, WHITE], [0x8f2f25, WHITE], [0x23405e, 0xd98a1f], [0xe4e0d2, 0x1f5f8a]] },
  cruiser: { cn: '海风 55', kind: '豪华游艇', eng: 'mdt', max: 17, acc: 2.7, turn: 0.5, grip: 1.4, mass: 24, hp: 380, k: 9, yl: 1.3, lift: 0.3, trim: 0.055, bank: 0.05, vt: 4, vec: 0.15, price: 980000, p: [[WHITE, 0xb8b2a6], [WHITE, NAVY], [NAVY, 0xd9d2c0], [0xb9bdc0, 0x24282c]] },
  superyacht: { cn: '晚霞号', kind: '超级游艇', eng: 'mdx', max: 13, acc: 1.25, turn: 0.2, grip: 0.9, mass: 160, hp: 900, k: 4, yl: 0.7, lift: 0, trim: 0.008, bank: -0.015, vt: 3, vec: 0.35, price: 6800000, p: [[WHITE, 0xb8b2a6], [NAVY, 0xc9b48a], [0x8d9499, 0x24282c], [WHITE, 0x1f3f66]] },
  tug: { cn: '大力', kind: '拖轮', eng: 'mdx', max: 7, acc: 1.4, turn: 0.35, grip: 1.2, mass: 90, hp: 900, k: 6, yl: 0.9, fixed: true, p: [[0x1b1f26, 0xb8321f], [0x1f3f66, 0xe0a01c]] },
  cargo: { cn: '远山号', kind: '集装箱船', mass: 9000, hp: 9000, k: 1, fixed: true, boot: 1.5, p: [[0x1d3f63, WHITE]] },
  bulk: { cn: '金穗号', kind: '散货船', mass: 5000, hp: 9000, k: 1, fixed: true, boot: 1.3, p: [[0x6e2a20, WHITE]] },
};
// 船舱外壳以外、挡人的东西（模型数据里没有的小船）：操控台、座位
const SOLID = {
  console: [[-0.62, 0.62, -0.95, 1.55, 0.36, 1.75]], patrol: [[-0.62, 0.62, -0.95, 1.55, 0.36, 1.75]],
  runabout: [[0.1, 0.95, 0.5, 1.0, 0.28, 1.1], [-0.95, -0.1, 0.5, 1.0, 0.28, 1.1]], classic: [[-0.9, 0.9, 0.62, 0.95, 0.26, 1.0]], gofast: [[-1.05, 1.05, -0.25, 0.1, 0.32, 1.3]],
};
// 驾驶位置：c 方向盘中心、r 半径、tilt 倾角、floor 脚下的地板、rake 靠背；ride 骑着、stand 站着掌舵（at 站的地方）
const HELM = {
  jetski: { c: [0, 0.965, 0.25], r: 0.36, tilt: 0, floor: 0.315, rake: -0.10, ride: 1 }, dinghy: { c: [0.06, 0.88, -0.14], r: 0.15, tilt: 0.5, floor: 0.27, rake: 0.05 },
  runabout: { c: [0.66, 0.92, 0.56], r: 0.17, tilt: 0.5, floor: 0.28, rake: 0.18 }, classic: { c: [0.54, 0.82, 0.72], r: 0.19, tilt: 0.4, floor: 0.26, rake: 0.05 }, gofast: { c: [0.42, 1.0, -0.20], r: 0.17, tilt: 0.35, floor: 0.32, rake: 0.1 },
  console: { c: [0.20, 1.12, -0.42], r: 0.17, tilt: 0.25, floor: 0.36, rake: 0 }, patrol: { c: [0.20, 1.12, -0.42], r: 0.17, tilt: 0.25, floor: 0.36, rake: 0 },
  sailer: { c: [0, 1.30, -4.45], r: 0.46, tilt: 0.12, floor: 0.52, stand: 1, at: [0, 1.4, -4.88] }, cruiser: { c: [0.65, 4.15, 0.95], r: 0.19, tilt: 0.4, floor: 3.55, rake: 0.12 }, superyacht: { c: [0, 9.26, 2.86], r: 0.2, tilt: 0.4, floor: 8.6, rake: 0.12 },
};
let KINDS = [];

// ---------- 夜航灯：左红右绿、船尾白，抛锚的桅顶一盏白灯；玩家的船还有一盏跟着视线转的探照灯 ----------
class Lamps {
  constructor(G) {
    this.G = G; const N = (this.N = 240), g = new T.BufferGeometry(), A = (n, k) => { const a = new T.BufferAttribute(new Float32Array(N * n), n).setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.p = A(3, 'position'); this.c = A(4, 'aCol'); this.s = A(1, 'aSize'); g.setDrawRange(0, 0); this.g = g; this.m = new T.Points(g, particleMat('glow')); this.m.frustumCulled = false; this.m.renderOrder = 4; G.scene.add(this.m);
    // 光柱：淡淡的一道，越远越淡
    const L = 46, cone = new T.CylinderGeometry(5.6, 0.1, L, 28, 1, true).translate(0, L / 2, 0).rotateX(PI / 2);
    this.beam = new T.Mesh(cone, new T.ShaderMaterial({ uniforms: { uK: { value: 0 } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: 'varying float vT; varying vec3 vN, vV; void main(){ vT = position.z / 46.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uK; varying float vT; varying vec3 vN, vV; void main(){ float e = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(vec3(1.0, 0.94, 0.80), uK * pow(1.0 - vT, 2.2) * smoothstep(0.0, 0.9, e) * smoothstep(0.5, 3.0, length(vV))); }' }));
    this.beam.frustumCulled = false; this.beam.visible = false; this.beam.renderOrder = 3; G.scene.add(this.beam); this.k = 0; this.yaw = 0;
  }
  begin() { this.n = 0; this.on = clamp((U.uNight.value - 0.15) * 2.2, 0, 1); }
  dot(e, x, y, z, r, g, b, a, d, s = 0.34) { const n = this.n; if (n >= this.N) return; this.n++; this.p.setXYZ(n, e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); this.c.setXYZW(n, r, g, b, a * this.on); this.s.setX(n, max(s, d * 0.0062)); }
  boat(b, e, d) {
    const t = b.t, z = t.L * 0.2, w = halfWidth(t, z) * 0.96, y = b.sheer(z) + 0.1; if (b.anchor) return this.dot(e, 0, t.top + 0.1, 0, 1, 0.95, 0.85, 0.9, d); if (!b.driver && !b.ai) return;
    this.dot(e, w, y, z, 1, 0.10, 0.06, 0.95, d); this.dot(e, -w, y, z, 0.08, 1, 0.35, 0.9, d); this.dot(e, 0, b.sheer(-t.L * 0.48) + (t.L < 5 ? 0.02 : 0.25), -t.L * 0.49, 1, 0.94, 0.84, 0.75, d, 0.2);
  }
  end(dt) {
    this.g.setDrawRange(0, this.n); this.m.visible = this.n > 0; this.p.needsUpdate = this.c.needsUpdate = this.s.needsUpdate = true;
    // 探照灯：船头往视线方向照，最多转到两侧
    const G = this.G, b = G.playerCar && G.playerCar.isBoat && !G.playerCar.dead ? G.playerCar : null; this.k = damp(this.k, b ? this.on : 0, 4, dt); const P = U.uBeamP.value, D = U.uBeamD.value, B = this.beam; B.visible = this.k > 0.02; P.w = this.k > 0.02 ? 2.3 * this.k : 0; if (!B.visible || !b) return;
    const e = b.sync(), z = b.t.L * 0.34, y = b.sheer(z) + 0.5; P.x = e[4] * y + e[8] * z + e[12]; P.y = e[5] * y + e[9] * z + e[13]; P.z = e[6] * y + e[10] * z + e[14];
    let a = G.cam.yaw - b.h; a -= 2 * PI * Math.round(a / (2 * PI)); this.yaw = damp(this.yaw, clamp(a, -1.5, 1.5), 9, dt); const h = b.h + this.yaw, q = clamp(-0.05 - P.y * 0.012 - (G.cam.pitch - 0.2) * 0.55, -0.5, 0.06), c = cos(q); D.x = sin(h) * c; D.y = sin(q); D.z = cos(h) * c;
    B.position.set(P.x, P.y, P.z); B.rotation.set(-q, h, 0, 'YXZ'); B.material.uniforms.uK.value = 0.16 * this.k;
  }
}
const CLEAR = 17;

// ---------- 模型 ----------
// 文件格式见 tools/blender/boats/boatkit.py；每条船两级精度
export const boatsReady = fetch(new URL('./models/boats.bin', import.meta.url)).then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('boats.bin ' + r.status)))).then(buf => {
  const n = new Uint32Array(buf, 0, 1)[0], J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), base = 4 + n;
  KINDS = Object.keys(J);
  for (const k of KINDS) {
    const m = J[k], t = (BT[k] = BT[k] || { cn: '', p: [[WHITE, WHITE]] });
    t.type = k; t.style = 'boat';
    t.geo = m.lod.map(l => {
      const nv = l.nv; let o = base + l.o;
      const p = new Int16Array(buf, o, nv * 3); o += nv * 6 + (nv & 1 ? 2 : 0);
      const nr = new Int8Array(buf, o, nv * 3); o += nv * 3; const mt = new Uint8Array(buf, o, nv); o += nv;
      const c = new Uint8Array(buf, o, nv * 3); o += nv * 3; const ao = new Uint8Array(buf, o, nv); o += nv;
      const ix = l.big ? new Uint32Array(buf, o, l.ni) : new Uint16Array(buf, o, l.ni);
      const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), C = new Uint8Array(nv * 4), M = new Uint8Array(nv * 4);
      for (let i = 0; i < nv * 3; i++) P[i] = p[i] * m.s;
      for (let i = 0; i < nv; i++) for (let a = 0; a < 3; a++) { N[i * 4 + a] = nr[i * 3 + a]; C[i * 4 + a] = c[i * 3 + a]; }
      for (let i = 0; i < nv; i++) { C[i * 4 + 3] = ao[i]; M[i * 4] = mt[i]; }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 4, true));
      g.setAttribute('aC', new T.BufferAttribute(C, 4, true)); g.setAttribute('aM', new T.BufferAttribute(M, 4));
      // 挡风玻璃（材质 17）单独拿出来，透明着画
      let ng = 0; for (let i = 0; i < l.ni; i += 3) if (mt[ix[i]] === CLEAR) ng += 3;
      if (ng) {
        const A = new ix.constructor(l.ni - ng), Q = new ix.constructor(ng); let a = 0, q = 0;
        for (let i = 0; i < l.ni; i += 3) { const w = mt[ix[i]] === CLEAR; for (let e = 0; e < 3; e++) if (w) Q[q++] = ix[i + e]; else A[a++] = ix[i + e]; }
        g.setIndex(new T.BufferAttribute(A, 1)); const k = (g.userData.glass = new T.BufferGeometry()); k.setAttribute('position', g.attributes.position); k.setAttribute('normal', g.attributes.normal); k.setIndex(new T.BufferAttribute(Q, 1));
      } else g.setIndex(new T.BufferAttribute(ix.slice(), 1));
      return g;
    });
    for (const q of ['len', 'wid', 'top', 'L', 'b', 'sh', 'w', 'dr', 'pads', 'stairs', 'holes', 'solid', 'eye', 'ride', 'bar', 'inside']) if (m[q] !== undefined) t[q] = m[q];
    const hm = (t.helm = HELM[k]), st = hm && hm.at ? hm.at : m.seat; if (st) t.seat = { x: st[0], y: st[1], z: st[2] };
    if (SOLID[k]) t.solid = (t.solid || []).concat(SOLID[k]);
    if (!t.b) continue;
    t.boot = t.boot || 0.05 + 0.004 * t.len;
    // 碰撞：沿船身一串圆，半径跟着船壳的宽度
    const hl = t.L / 2, w = t.wid / 2, n = clamp(Math.round(t.L / (w * 1.5)) + 1, 3, 11), re = max(w * 0.4, 0.3); t.circ = [];
    for (let i = 0; i < n; i++) { const z = lerp(-hl + w * 0.92, hl - re, i / (n - 1)); t.circ.push([z, max(re, halfWidth(t, z) * 0.97)]); }
    t.model = { seat: t.seat };
  }
  return true;
}, e => { console.warn('船的模型没载入', e); return false; });

const lin3 = (hex, o, i) => { const c = C_.setHex(hex).convertSRGBToLinear(); o[i] = c.r; o[i + 1] = c.g; o[i + 2] = c.b; }, C_ = new T.Color();

// 材质：编号和 boatkit.py 里一致
const FRAG = `
int m = int(vMt + 0.5);
vec3 col = vBc.rgb * vBc.rgb, P = vLoc, wn = normalize(vWN);
float dcam = distance(vWP, uCam), nr = 1.0 - smoothstep(16.0, 60.0, dcam), on = vS.x;
kAO = vBc.a;
rough_ = 0.3; metal_ = 0.0;
if (m == 7) {
  // 船壳：水线下是防污漆，水线上一道细的彩条，再往上是主色；水线附近有一点水渍
  float y = P.y, k = vS.z, aa = fwidth(y) + 1e-4, big = step(0.8, k);
  vec3 af = vB.a < 0.34 ? vec3(0.13, 0.018, 0.014) : vB.a < 0.67 ? vec3(0.012, 0.02, 0.045) : vec3(0.02, 0.022, 0.024);
  col = mix(af, mix(vB.rgb, vec3(0.75), big), smoothstep(k * 0.35 - aa, k * 0.35 + aa, y));
  col = mix(col, vA.rgb, smoothstep(k - aa, k + aa, y));
  float gr = (1.0 - smoothstep(k * 0.2, k * 3.4 + 0.12, y)) * vn(vec2(P.z * 1.7, y * 3.0));
  col = mix(col, vec3(0.06, 0.06, 0.035), 0.5 * gr);
  rough_ = 0.16 + 0.25 * gr;
  if (big > 0.5) {
    // 大货船：钢板的焊缝、一道道铁锈水
    float st = vn(vec2(P.z * 0.7, y * 0.05)), rs = smoothstep(0.62, 0.86, st * 0.7 + 0.45 * vn(vec2(P.z * 3.1, y * 0.35)));
    col = mix(col, vec3(0.13, 0.045, 0.018), rs * 0.75); rough_ = 0.55 + 0.3 * rs;
    col *= 1.0 - 0.16 * nr * max(aline(fract(P.z / 9.0) - 0.5, 0.004), aline(fract(y / 2.6) - 0.5, 0.008));
  }
} else if (m == 8 || m == 9 || m == 10) {
  col = (m == 8 ? vA.rgb : vB.rgb) * mix(vec3(1.0), col * 1.35, 0.35); rough_ = m == 10 ? 0.92 : 0.2;
  if (m == 10) { float wv = sin(P.x * 900.0) * sin(P.z * 900.0); col *= 0.94 + 0.06 * wv * nr; }
} else if (m == 1) rough_ = 0.72;
else if (m == 0) rough_ = 0.2;
else if (m == 2) {
  // 柚木甲板：一条条 6 厘米宽的木条，中间是黑色的填缝胶
  float q = P.x / 0.06, aa = fwidth(q), id = floor(q), sm = aline(fract(q) - 0.5, 0.05) * clamp(1.3 - aa * 1.6, 0.0, 1.0);
  col *= (0.82 + 0.36 * h21(vec2(id, 7.0))) * (0.84 + 0.3 * vn(vec2(q * 2.3, P.z * 2.6 + id * 3.1))) * (1.0 - 0.12 * uWet);
  col = mix(col, vec3(0.022), sm); rough_ = 0.62 - 0.3 * uWet;
} else if (m == 3) {
  col = vec3(0.010, 0.014, 0.018); rough_ = 0.03;
  // 夜里舱里有灯
  float ck = h21(floor(vec2(P.z / 1.9, P.y / 2.5)) + vB.a * 31.0);
  glow = vec3(1.0, 0.70, 0.40) * uNight * on * (0.10 + 0.34 * ck) * (0.75 + 0.25 * sin(P.z * 5.0)) * step(abs(wn.y), 0.75);
} else if (m == 4) { col = max(col, vec3(0.6)); metal_ = 1.0; rough_ = 0.14; }
else if (m == 5) rough_ = 0.85;
else if (m == 6) { glow = col * (0.06 + 3.2 * uNight * on); rough_ = 0.3; }
else if (m == 11) {
  // 上了好多层清漆的木头；木壳游艇的木色跟着配色走
  if (vA.a > 0.5) col *= vA.rgb / vec3(0.2016, 0.0423, 0.0103);
  float gn = vn(vec2(P.x * 30.0 + P.y * 34.0, P.z * 1.3)), g2 = vn(vec2(P.x * 90.0 + P.y * 70.0, P.z * 4.0));
  col *= 0.62 + 0.62 * gn + 0.16 * g2 * nr; rough_ = 0.1;
} else if (m == 12) { rough_ = 0.78; if (vA.a > 0.5) col = vB.rgb; col *= 0.95 + 0.1 * vn(P.xz * 9.0); }
else if (m == 13) { glow = (col + vec3(0.01, 0.03, 0.04)) * (0.35 + 0.9 * uNight) * max(on, 0.15); col *= 0.1; rough_ = 0.08; }
else if (m == 14) { float w1 = step(0.5, fract((P.x + P.y) * 40.0)) * nr; col = vec3(0.012 + 0.01 * w1); rough_ = 0.22; }
else if (m == 15) {
  // 集装箱：竖着的波纹板
  vec3 ln = normalize(vLN); float h = abs(ln.x) > 0.5 ? P.z : P.x, ph = h * 22.0, wf = clamp(1.6 - fwidth(ph) * 0.9, 0.0, 1.0) * step(abs(ln.y), 0.5);
  bumpW = (abs(ln.x) > 0.5 ? normalize(vec3(0.0, 0.0, 1.0)) : vec3(1.0, 0.0, 0.0)) * cos(ph) * 0.55 * wf;
  col *= 1.0 - 0.18 * wf * smoothstep(0.2, 1.0, sin(ph)); col = mix(col, vec3(0.12, 0.05, 0.02), 0.5 * smoothstep(0.6, 0.85, vn(vec2(h * 1.3, P.y * 0.5)))); rough_ = 0.58;
} else if (m == 16) {
  vec2 q = P.xz * 5.0 + uTime * vec2(0.6, 0.9); col = vec3(0.02, 0.24, 0.3); bumpW = vec3(vn(q) - 0.5, 0.0, vn(q + 9.0) - 0.5) * 0.35; rough_ = 0.04; glow = vec3(0.03, 0.42, 0.52) * (0.05 + 0.9 * uNight * on);
}
if (vS.y > 0.01) { col = mix(col, vec3(0.012) * (0.6 + 0.8 * vn(P.xz * 3.0)), vS.y); rough_ = mix(rough_, 0.92, vS.y); metal_ *= 1.0 - vS.y; glow *= 1.0 - vS.y; }
diffuseColor.rgb = col * mix(1.0, kAO, 0.3);`;
const FL = '\n#if __VERSION__ >= 300\n#define FLATV flat varying\n#else\n#define FLATV varying\n#endif\n', VARY = 'varying vec4 vBc; FLATV float vMt; FLATV vec4 vA; FLATV vec4 vB; FLATV vec4 vS;\n';
const boatMat = () => patched('boat', FRAG, {}, {
  vert: 'vBc = aC; vMt = aM.x; vA = iA; vB = iB; vS = iS;',
  post: sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <uv_pars_vertex>', FL + 'attribute vec4 aC, aM, iA, iB, iS;\n' + VARY + '#include <uv_pars_vertex>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <uv_pars_fragment>', FL + VARY + 'float kAO = 1.0;\n#include <uv_pars_fragment>')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= kAO; reflectedLight.indirectSpecular *= mix(kAO, 1.0, 0.25);');
  },
});

// ---------- 一条船 ----------
const HN = { x: 0, z: 0 }, q_ = { x: 0, z: 0 }, p_ = { x: 0, z: 0 };
// 圆（cx, cz, r）插进船 B 多深，往外推的方向写进 HN
function hullPen(B, cx, cz, r) {
  const t = B.t, q = toBoat(B, cx, cz, q_), hl = t.L / 2;
  if (abs(q.z) > hl + r || abs(q.x) > t.wid / 2 + r) return 0;
  let nx, nz, pen;
  if (q.z > hl) { const d = hypot(q.x, q.z - hl) || 1e-6; pen = r - d; nx = q.x / d; nz = (q.z - hl) / d; }
  else {
    const e = t.L / 32, zc = clamp(q.z, -hl, hl), w = halfWidth(t, zc), k = (halfWidth(t, min(hl, zc + e)) - halfWidth(t, max(-hl, zc - e))) / (2 * e), l = hypot(1, k), sd = (w + r * l - abs(q.x)) / l, bk = q.z + hl + r;
    if (sd <= 0 || bk <= 0) return 0;
    if (bk < sd) { nx = 0; nz = -1; pen = bk; } else { nx = (q.x < 0 ? -1 : 1) / l; nz = -k / l; pen = sd; }
  }
  if (pen <= 0) return 0;
  const s = sin(B.h), c = cos(B.h); HN.x = nx * c + nz * s; HN.z = -nx * s + nz * c;
  return pen;
}
const bedAt = (x, z) => groundAt(x, z, false, -9);
// 船底下的面：海面，或者海上跳台的斜面
const surf = (x, z) => { const y = seaY(x, z), q = kickAt(x, z); return q ? max(y, KICK.y + kickRise(q.u / KICK.L + 0.5)) : y; };
const polRed = new T.MeshBasicMaterial({ color: 0xff2020, toneMapped: false }), polBlue = new T.MeshBasicMaterial({ color: 0x2050ff, toneMapped: false }), polGeo = new T.BoxGeometry(0.34, 0.1, 0.16);

let boatId = 500000;
export class Boat {
  constructor(G, type, x, z, h, o = {}) {
    this.G = G; this.id = ++boatId; this.isBoat = true; this.type = type; const t = (this.t = BT[type]);
    this.model = t.model; this.active = true; this.kind = o.kind || 'moored'; this.anchor = !!o.anchor;
    this.home = { x, z, h, a: o.a || '' }; this.ctl = { thr: 0, steer: 0, hb: false }; this.driver = null; this.ai = null;
    this.mesh = new T.Object3D(); this.mesh.rotation.order = 'YXZ';
    if (t.bar) { for (const [m, e] of [[polRed, 1], [polBlue, -1]]) { const b = new T.Mesh(polGeo, m); b.position.set(e * t.bar[0], t.bar[1], t.bar[2]); this.mesh.add(b); } G.scene.add(this.mesh); }
    this.A = new Float32Array(4); this.B = new Float32Array(4); this.pi = Number.isInteger(o.paint) && t.p[o.paint] ? o.paint : Math.floor(Math.random() * t.p.length); this.setPaint(Array.isArray(o.paint) ? o.paint : t.p[this.pi]);
    if (o.y !== undefined) this.dry = o.y; this.ph = rand(0, 9); this.lit = o.lit ?? ((type === 'superyacht' || type === 'cruiser' || t.fixed) ? 1 : Math.random() < 0.18 ? 1 : 0);
    this.reset(x, z, h);
  }
  setPaint(p) { this.paint = p; const a = Array.isArray(p) ? p : [p, WHITE]; lin3(a[0], this.A, 0); lin3(a[1], this.B, 0); this.A[3] = this.t.stain ? 1 : 0; this.B[3] = (this.id * 0.377) % 1; }
  reset(x, z, h) {
    this.x = x; this.z = z; this.h = h; this.vx = this.vz = this.vy = this.vf = this.slip = this.av = this.yr = 0; this.steer = 0;
    this.y = seaY(x, z); this.pitch = this.roll = 0; this.live = false; this.moored = true; this.mx = x; this.mz = z; this.still = 0;
    this.grounded = true; this.air = 0; this.hp = this.t.hp; this.dead = false; this.fire = 0; this.exploded = false; this.wreck = 0; this.sunk = 0; this.gone = false; this.sail = 0;
    this.siren = false; this.wet = 0; this.wk = 0; this.sp = 0; this.engineWarm = false; this.aground = 0; this.ctl.thr = this.ctl.steer = 0; this.ctl.hb = false;
  }
  get speed() { return hypot(this.vx, this.vz); }
  wake() { this.live = true; this.moored = false; this.still = 0; this.ropes = null; }
  repair() { this.hp = this.t.hp; }
  makeWreck() { this.wreck = 1; this.lit = 0; }

  // 停着：跟着海面起伏，缆绳拉着，被撞开了会慢慢荡回来
  bob(dt) {
    if (this.dry !== undefined) { this.y = this.dry; return; }
    const t = this.t, s = sin(this.h), c = cos(this.h), a = t.L * 0.38, b = t.wid * 0.36, x = this.x, z = this.z;
    if (this.vx || this.vz) {
      this.vx += ((this.mx - x) * 1.4 - this.vx * 1.6) * dt; this.vz += ((this.mz - z) * 1.4 - this.vz * 1.6) * dt; this.x += this.vx * dt; this.z += this.vz * dt;
      if (abs(this.vx) + abs(this.vz) < 0.004 && d2(this.x, this.z, this.mx, this.mz) < 1e-4) { this.x = this.mx; this.z = this.mz; this.vx = this.vz = 0; }
    }
    const f = seaY(x + s * a, z + c * a), k = seaY(x - s * a, z - c * a), l = seaY(x + c * b, z - s * b), r = seaY(x - c * b, z + s * b), g = 1 / (1 + t.mass * 0.04), tm = SEA.t, sw = SEA.swell;
    const q = 1 - exp(-3 * dt);
    this.y += ((f + k + l + r) / 4 - this.y) * (dt > 0 ? 1 - exp(-6 * dt) : 1);
    this.pitch += (-Math.atan2(f - k, a * 2) * 0.8 + 0.008 * sw * g * sin(tm * 0.83 + this.ph) - this.pitch) * q;
    this.roll += (Math.atan2(l - r, b * 2) * 0.55 + 0.020 * sw * g * sin(tm * 1.17 + this.ph * 1.7) - this.roll) * q;
    this.vy = 0; if (this.siren) this.siren = false;
  }

  update(dt, G) {
    if (this.gone) return;
    if (this.sunk) return this.sinkStep(dt, G);
    if (!this.live) return;
    const t = this.t, c = this.ctl, me = this === G.playerCar, s = sin(this.h), co = cos(this.h), x0 = this.x, z0 = this.z;
    let vf = this.vx * s + this.vz * co, vr = -this.vx * co + this.vz * s;
    const a = t.L * 0.38, b = t.wid * 0.36;
    const F = surf(x0 + s * a, z0 + co * a), K = surf(x0 - s * a, z0 - co * a), Lh = surf(x0 + co * b, z0 - s * b), Rh = surf(x0 - co * b, z0 + s * b), w = (F + K + Lh + Rh) / 4;
    const wv = dt > 0 && this.wl !== undefined ? clamp((w - this.wl) / dt, -7, 7) : 0; this.wl = w;
    this.steer = damp(this.steer, this.dead ? 0 : c.steer, t.yl * 1.6, dt);
    const tn = this.tune || 1, thr = this.dead ? 0 : c.thr, sp = abs(vf) / (t.max * tn), inW = this.y - w < t.dr * 0.7, vf0 = vf;
    if (inW) {
      if (thr > 0.01) vf += t.acc * tn * thr * (vf < 0 ? 1.4 : max(0, 1 - sp * sp)) * dt;
      else if (thr < -0.01) vf -= t.acc * (vf > 0.5 ? 0.95 : 0.5 * max(0, 1 + vf / (t.max * 0.24))) * -thr * dt;
      // 松油门：小船很快慢下来（从滑行状态落回水里），大船要滑很远
      const dr = (0.10 + 0.5 / (1 + t.mass * 0.35)) * (1 - min(1, abs(thr))) + (c.hb && !this.dead ? 0.55 : 0);
      vf *= exp(-dr * dt); if (abs(vf) < 0.02 && !thr) vf = 0;
      vf *= 1 - min(0.5, 0.22 * abs(this.yr) * dt);
      vr *= exp(-t.grip * (c.hb ? 0.45 : 1) * dt);
      // 舵：有水流过才管用；舷外机、喷水推进给油就能转头
      const fl = clamp(vf / t.vt, -1, 1), want = -this.steer * t.turn * (fl * (1 - 0.35 * min(1, sp)) + t.vec * thr * (1 - abs(fl))) * (c.hb ? 1.25 : 1);
      this.yr = damp(this.yr, want, t.yl, dt);
    } else this.yr = damp(this.yr, 0, 0.6, dt);
    this.h += (this.yr + this.av) * dt; this.av *= exp(-2.2 * dt);
    this.vx = s * vf - co * vr; this.vz = co * vf + s * vr; this.vf = vf; this.slip = vr;
    this.x += this.vx * dt; this.z += this.vz * dt;

    // 上下：浮力是弹簧，船身整个离开水面就只剩重力（浪大的时候会飞起来）
    const pl = t.lift ? ss(0.26, 0.6, sp) : 0, ty = w + (t.lift || 0) * pl, sub = ty - this.y, G9 = 9.8;
    let ay = sub > -G9 / t.k ? t.k * sub - 1.15 * Math.sqrt(t.k) * (this.vy - wv) : -G9;
    this.vy = clamp(this.vy + ay * dt, -12, 9); this.y += this.vy * dt;
    if (sub < -G9 / t.k - 0.05) { this.air += dt; this.grounded = false; }
    else {
      if (!this.grounded && this.air > 0.22) {
        const hit = wv - this.vy, k = clamp(0.35 + hit * 0.16 + t.wid * 0.14, 0.4, 3);
        if (G.onSplash) G.onSplash(this.x + s * a * 0.4, w, this.z + co * a * 0.4, k, me ? this : null);
        if (me && this.air > 1.1 && G.onLand) G.onLand(this, this.air, 0);
      }
      this.grounded = true; this.air = 0;
    }
    // 俯仰、侧倾：跟着浪面；加速时船头先翘起来，滑行起来再压平；转弯往里倾
    const acc = clamp((vf - vf0) / max(dt, 1e-3), -12, 12), hump = 4 * clamp(sp / 0.62, 0, 1) * (1 - clamp(sp / 0.62, 0, 1)), wp = -Math.atan2(F - K, a * 2);
    const tp = this.grounded ? wp * (1 - 0.3 * pl) - t.trim * (hump * 0.8 + 0.25 * pl) - (t.lift ? 0.006 : 0.0015) * acc : clamp(-this.vy * 0.03, -0.22, 0.2);
    const heel = t.sail ? this.sail * 0.17 * ss(0.15, 0.8, sp) * (1 + 0.12 * sin(SEA.t * 0.6)) : 0, tr = Math.atan2(Lh - Rh, b * 2) * 0.85 - this.yr / t.turn * t.bank * ss(0.1, 0.7, sp) * (t.bank > 0 ? 1.6 : 1) - heel;
    const pk = clamp(9 / (1 + t.mass * 0.12), 0.9, 8);
    this.pitch = damp(this.pitch, clamp(tp, -0.42, 0.42), pk, dt); this.roll = damp(this.roll, clamp(tr, -0.6, 0.6), pk * 0.8, dt);
    if (t.sail) this.sail = damp(this.sail, this.driver && !this.dead ? 1 : 0, 0.9, dt);

    this.walls(dt, G, s, co);
    if (this.dead && !this.exploded) { this.fire -= dt; if (this.fire <= 0) { this.exploded = true; if (G.onExplode) G.onExplode(this); this.sunk = 0.01; } }
    // 没人开、停稳了：当成停着的船（省得每帧算物理）
    if (!this.driver && !this.dead && this.speed < 0.25 && abs(this.yr) < 0.03 && this.grounded) { this.still += dt; if (this.still > 1.2) { this.live = false; this.moored = true; this.mx = this.x; this.mz = this.z; this.vx = this.vz = this.vf = this.yr = 0; } } else this.still = 0;
  }

  // 海上跳台：停在坡上会往下滑；从侧面、背面撞上去就是一堵墙
  kick(dt, G, s, co, ia) {
    const t = this.t, v = this.speed, q0 = kickAt(this.x, this.z, t.L / 2 + 1.5); if (!q0) return; const r = q0.r, rs = sin(r.h), rc = cos(r.h);
    if (abs(q0.v) < KICK.W / 2 && abs(q0.u) < KICK.L / 2 && this.grounded) { const g = 9.8 * KICK.H / KICK.L * (0.3 + 1.4 * (q0.u / KICK.L + 0.5)) * 0.8 * dt; this.vx -= rs * g; this.vz -= rc * g; }
    if (abs(q0.v) < KICK.W / 2 + 0.3 && (v < 0.6 || this.vx * rs + this.vz * rc > v * 0.45 || q0.u < 0)) return;      // 顺着坡上来的
    for (const [oz, cr] of t.circ) {
      const bx = this.x + s * oz, bz = this.z + co * oz, q = kickAt(bx, bz, cr); if (!q || this.y > KICK.y + kickRise(clamp(q.u / KICK.L + 0.5, 0, 1)) - 0.5) continue;
      const pv = KICK.W / 2 + cr - abs(q.v), pu = KICK.L / 2 + cr - q.u, e = q.v < 0 ? -1 : 1; let nx, nz, p; if (pv < pu) { nx = rc * e; nz = -rs * e; p = pv; } else { nx = rs; nz = rc; p = pu; }
      this.x += nx * p; this.z += nz * p; this.bounce(nx, nz, oz, s, co, ia, 1e9, null, G, bx, bz);
    }
  }
  // 撞东西：码头、岸壁、浅滩、别的船
  walls(dt, G, s, co) {
    const t = this.t, ia = min(0.12, 2.2 / (t.L * t.L)), y = this.y; if (this.x < -140 && this.x > -420) this.kick(dt, G, s, co, ia);
    let shoal = 0, gx = 0, gz = 0;
    for (const [oz, r] of t.circ) {
      const bx = this.x + s * oz, bz = this.z + co * oz; let nx = 0, nz = 0, dx = 0, dz = 0;
      p_.x = bx; p_.z = bz;
      const hit = collideCircle(p_, r, y, t.top); if (hit) { nx = hit.nx; nz = hit.nz; }
      // 旧港和南岸的岸壁：整个城市就是一个大方块
      if (p_.z < QZ + r && p_.x > QX - r && p_.z > 860 && p_.x < 1313) { const e1 = p_.x - (QX - r), e2 = QZ + r - p_.z; if (p_.x < QX && p_.z > QZ) { const cx = p_.x - QX, cz = p_.z - QZ, d = hypot(cx, cz) || 1; if (d < r) { nx = cx / d; nz = cz / d; p_.x = QX + nx * r; p_.z = QZ + nz * r; } } else if (e1 < e2) { p_.x -= e1; nx = -1; nz = 0; } else { p_.z += e2; nx = 0; nz = 1; } }
      dx = p_.x - bx; dz = p_.z - bz;
      if (dx || dz) { this.x += dx; this.z += dz; this.bounce(nx, nz, oz, s, co, ia, 1e9, null, G, bx, bz); }
      // 海底：吃水比水深还深就搁浅
      if (bx < BEACH.x1 + 4 || bz < -840 || bx > 1300) { const k = 1 - 0.75 * max(0, oz / (t.L / 2)), pen = bedAt(bx, bz) + t.dr * k * 0.85 - y; if (pen > shoal) { shoal = pen; gx = bx; gz = bz; } }
    }
    if (shoal > 0) {
      let ex = bedAt(gx + 1.5, gz) - bedAt(gx - 1.5, gz), ez = bedAt(gx, gz + 1.5) - bedAt(gx, gz - 1.5); const l = hypot(ex, ez) || 1; ex /= l; ez /= l;
      const vn = this.vx * ex + this.vz * ez, q = vn > 0 ? 1 - exp(-(2 + 14 * shoal / t.dr) * dt) : 0;
      this.vx -= vn * q * ex; this.vz -= vn * q * ez; const e = exp(-0.8 * dt); this.vx *= e; this.vz *= e;
      if (shoal > t.dr * 0.4) { const u = min(shoal - t.dr * 0.4, 0.8) * 2.5 * dt; this.x -= ex * u; this.z -= ez * u; }
      this.y = max(this.y, y + min(shoal, 1.4 * dt)); if (this.vy < 0) this.vy = 0; this.aground = 0.4;
      if (vn > 4 && G.onImpact && this === G.playerCar && !(this.scr > 0)) { this.scr = 0.5; G.sfx.thud(); G.shake = min(1, G.shake + 0.2); }
    } else this.aground = max(0, this.aground - dt);
    this.scr = max(0, (this.scr || 0) - dt);
    for (const o of G.fleet.list) {
      if (o === this || o.gone || o.sunk > 5) continue;
      const R = (t.L + o.t.L) / 2 + 1; if (abs(o.x - this.x) > R || abs(o.z - this.z) > R) continue;
      for (const [oz, r] of t.circ) {
        const bx = this.x + s * oz, bz = this.z + co * oz, pen = hullPen(o, bx, bz, r); if (!pen) continue;
        const nx = HN.x, nz = HN.z, mo = o.t.fixed || o.anchor ? 1e9 : o.t.mass * (o.moored ? 4 : 1), f = mo / (mo + t.mass);
        this.x += nx * pen * f; this.z += nz * pen * f; if (mo < 1e8) { o.x -= nx * pen * (1 - f); o.z -= nz * pen * (1 - f); }
        this.bounce(nx, nz, oz, s, co, ia, mo, o, G, bx - nx * r, bz - nz * r);
      }
    }
  }
  bounce(nx, nz, off, s, co, ia, mo, o, G, px, pz) {
    const t = this.t, ox = o ? o.vx : 0, oz = o ? o.vz : 0, vn = (this.vx - ox) * nx + (this.vz - oz) * nz;
    if (vn >= 0) return;
    const j = -(1.18) * vn / (1 / t.mass + 1 / mo), ix = j * nx / t.mass, iz = j * nz / t.mass;
    this.vx += ix; this.vz += iz; if (o && mo < 1e8) { o.vx -= j * nx / mo; o.vz -= j * nz / mo; }
    const tx = -nz, tz = nx, vt = this.vx * tx + this.vz * tz; this.vx -= vt * 0.04 * tx; this.vz -= vt * 0.04 * tz;
    this.av = clamp(this.av + (co * off * ix - s * off * iz) * ia, -2, 2);
    const v = -vn; if (v < 3) { if (v > 0.8 && this === G.playerCar && !(this.scr > 0)) { this.scr = 0.4; G.sfx.thud(); } return; }
    if (G.onImpact) G.onImpact(this, v, px, pz);
    this.damage((v - 4) * 2.6 / Math.sqrt(max(2.2, t.mass * 0.5)), G);
    if (o && !o.t.fixed) { o.damage((v - 4) * 2.2 * min(1.5, t.mass / o.t.mass), G); o.hitByPlayer = this === G.playerCar ? G.clock : o.hitByPlayer; if (o.t.police && this === G.playerCar && G.ramCool <= 0) { G.ramCool = 3; G.crime('ramcop'); } }
  }
  damage(d, G) {
    if (this.dead || d <= 0 || this.t.fixed) return;
    if (this === G.playerCar && G.dmgMul) d *= G.dmgMul;
    this.hp -= d;
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.fire = 5; this.wake(); if (G.onWrecked) G.onWrecked(this); }
  }
  // 炸了以后：烧着，尾巴先往下沉
  sinkStep(dt, G) {
    this.sunk += dt; const k = this.sunk, t = this.t, w = seaY(this.x, this.z), bed = bedAt(this.x, this.z);
    this.vx *= exp(-0.8 * dt); this.vz *= exp(-0.8 * dt); this.x += this.vx * dt; this.z += this.vz * dt;
    this.pitch = damp(this.pitch, -0.5 * ss(1, 9, k), 0.6, dt); this.roll = damp(this.roll, 0.22 * sin(this.ph) * ss(2, 9, k), 0.5, dt);
    this.y = max(w - 0.06 * k * k * (1 + 0.3 * t.dr), bed - 0.5);
    if (this.y < w - t.top - t.len * 0.3 || this.y <= bed - 0.45) { if (k > 12) this.gone = true; }
    else if (Math.random() < dt * 9) { const z = rand(-0.4, 0.4) * t.L, x = this.x + sin(this.h) * z, q = this.z + cos(this.h) * z; G.wake.emit(x, q, 0.4, 2.4, 2.4, 0.7); G.fx.wet.emit(x, w, q, 0, rand(0.6, 1.6), 0, 0.6, 0.3, 0.9, 0.9, 0.95, 0.98, 0.8, 5, 0, w - 0.1); }
  }
  // 子弹、火箭弹：沿射线一小步一小步看进没进船壳、舱室
  rayHit(ox, oy, oz, dx, dy, dz, H) {
    const t = this.t; if (this.gone || !t.b) return;
    const R = t.len / 2 + 2, rx = this.x - ox, ry = this.y + 1 - oy, rz = this.z - oz, b = rx * dx + ry * dy + rz * dz, D2 = rx * rx + ry * ry + rz * rz - b * b;
    if (b < -R || b - R > H.t || D2 > R * R) return;
    const s = sin(this.h), c = cos(this.h), lx = -rx * c + rz * s, lz = -rx * s - rz * c, ly = oy - this.y, ux = dx * c - dz * s, uz = dx * s + dz * c;
    let t0 = 0, t1 = H.t;
    for (const [o, d, h0, h1] of [[lx, ux, -t.wid / 2, t.wid / 2], [ly, dy, -t.dr, t.top], [lz, uz, -t.len / 2, t.len / 2]]) { if (abs(d) < 1e-6) { if (o < h0 || o > h1) return; continue; } const a = (h0 - o) / d, e = (h1 - o) / d; t0 = max(t0, min(a, e)); t1 = min(t1, max(a, e)); }
    if (t0 >= t1) return;
    const st = max(0.12, (t1 - t0) / 160);
    for (let q = t0 + 0.02; q < t1; q += st) {
      const x = lx + ux * q, y = ly + dy * q, z = lz + uz * q; if (!this.inside(x, y, z)) continue;
      H.t = q; H.what = 'boat'; H.kind = 'metal'; H.boat = this; H.car = null; H.ch = null; H.glass = 0; const n = hypot(x, 0.001), up = y > this.sheer(z) - 0.1; H.nx = up ? 0 : c * x / n; H.ny = up ? 1 : 0; H.nz = up ? 0 : -s * x / n;
      return;
    }
  }
  sheer(z) { const t = this.t, f = clamp((z / t.L + 0.5) * 16, 0, 15.999), i = f | 0; return lerp(t.sh[i], t.sh[i + 1], f - i); }
  inside(x, y, z) {
    const t = this.t, w = halfWidth(t, z);
    if (t.solid) for (const r of t.solid) if (x > r[0] && x < r[1] && z > r[2] && z < r[3] && y > r[4] && y < r[5]) return true;
    if (abs(x) > w || y > this.sheer(z)) return false;
    if (abs(x) > w - 0.14 || !t.pads) return true;
    let f = -9; for (const r of t.pads) if (x > r[0] && x < r[1] && z > r[2] && z < r[3] && r[4] < y + 0.4 && r[4] > f) f = r[4];
    return f < -8 ? y < this.sheer(z) - 0.05 : y < f;
  }
  sync() { const m = this.mesh; m.position.set(this.x, this.y, this.z); m.rotation.set(this.pitch, this.h, this.roll); m.updateMatrix(); return m.matrix.elements; }
}

// ---------- 全部的船 ----------
const NH = 6, NR = 8;
// 船壳在各个高度的宽度做成贴图：海面着色器查它，把船里面的水挖掉、船边画泡沫
function hullMap() {
  const N = KINDS.length, d = new Uint8Array(17 * NR * N);
  KINDS.forEach((k, i) => { const t = BT[k]; t.row = i; if (t.w) for (let j = 0; j < NR; j++) for (let q = 0; q < 17; q++) d[(i * NR + j) * 17 + q] = clamp(Math.round((t.w[j][q] / (t.wid / 2)) * 255), 0, 255); });
  const tex = new T.DataTexture(d, 17, NR * N, T.LuminanceFormat, T.UnsignedByteType); tex.magFilter = tex.minFilter = T.LinearFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;
  return { tex, rows: NR * N };
}

// 自己开来开去的船：沿着这些点一圈一圈走
const LANES = [
  { type: 'sailer', v: 0.62, pts: [[-300, 330], [-380, 420], [-400, 640], [-310, 790], [-250, 640], [-255, 420]] },
  { type: 'sailer', v: 0.55, pts: [[-290, 40], [-250, -120], [-340, -260], [-430, -120], [-400, 60]] },
  { type: 'cruiser', v: 0.5, pts: [[-260, 1090], [-60, 1190], [420, 1200], [900, 1210], [1330, 1200], [1350, 1290], [600, 1330], [-120, 1300], [-330, 1190]] },
  { type: 'jetski', v: 0.72, pts: [[-170, 380], [-215, 350], [-240, 400], [-200, 440], [-160, 425]] },
  { type: 'jetski', v: 0.66, pts: [[-165, 640], [-210, 615], [-235, 670], [-190, 715], [-160, 690]] },
  { type: 'runabout', v: 0.6, pts: [[-240, 320], [-330, 300], [-430, 200], [-420, 40], [-280, 60], [-300, 110], [-350, 210], [-300, 290]] },
  { type: 'console', v: 0.5, pts: [[640, 1180], [300, 1150], [40, 1130], [-120, 1060], [-200, 1120], [60, 1230], [560, 1270], [960, 1190], [1000, 1150]] },
  { type: 'trawler', v: 0.8, pts: [[-190, 800], [-330, 900], [-480, 1020], [-300, 1140], [-170, 960]] },
];
export class Fleet {
  constructor(G) {
    this.G = G; this.list = G.boats = []; this.ok = !!KINDS.length; this.sets = {}; this.cops = []; this.copT = 0;
    if (!this.ok) return;
    const hm = hullMap(); this.hullU = [];
    const S = G.W.seaU; S.uHullT.value = hm.tex; S.uHullN.value = hm.rows;
    for (const b of BERTHS) if (!b.mine) this.add(b.type, b.x, b.z, b.h, { a: b.a, anchor: b.anchor });
    for (const b of SHOWBOATS) this.add(b.type, b.x, b.z, b.h, { kind: 'show', paint: b.paint, lit: 0, y: groundAt(b.x, b.z) + (b.up ?? 0.45) + BT[b.type].dr });
    this.mat = boatMat(); this.glassMat = GLASS_MAT.clone(); this.glassMat.color.setHex(0x1a262c).convertSRGBToLinear(); this.glassMat.transmission = 0.80; this.ropes = new Ropes(G);
    const cap = {}; for (const b of this.list) cap[b.type] = (cap[b.type] || 0) + 1;
    for (const k of KINDS) this.sets[k] = BT[k].geo.map((g, l) => {
      const n = (k === 'sails' ? cap.sailer : cap[k] || 0) + 16, m = new T.InstancedMesh(g, this.mat, n); m.frustumCulled = false; m.castShadow = l === 0; m.receiveShadow = true; m.count = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage);
      const at = s => { const a = new T.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(T.DynamicDrawUsage); g.setAttribute(s, a); return a; };
      m.userData = { A: at('iA'), B: at('iB'), S: at('iS'), n }; G.scene.add(m);
      if (g.userData.glass) { const w = new T.InstancedMesh(g.userData.glass, this.glassMat, 1); w.instanceMatrix = m.instanceMatrix; w.frustumCulled = false; w.renderOrder = 2; w.count = 0; w.receiveShadow = false; m.userData.w = w; G.scene.add(w); }
      return m;
    });
  }
  add(type, x, z, h, o) { const b = new Boat(this.G, type, x, z, h, o); this.list.push(b); return b; }
  remove(b) {
    if (b === this.G.playerCar) this.G.pc.exit(true);
    const i = this.list.indexOf(b); if (i >= 0) this.list.splice(i, 1);
    if (b.t.bar) this.G.scene.remove(b.mesh);
    if (b.driver && b.driver !== this.G.player) this.G.peds.remove(b.driver);
    b.driver = null; b.active = false; b.gone = true; const k = AFLOAT.indexOf(b); if (k >= 0) AFLOAT.splice(k, 1);
  }

  // ---------- 自己的船：用手机买，停在各个码头的空泊位上；沉了保险公司赔 ----------
  get mine() { return this.G.save.prop.boats; }
  // 还空着、停得下这种船的泊位（a 指定哪个码头）；先用小的，大泊位留给大船
  slips(type, a) { const l = boatLen(type); return SLIPS.filter(s => l >= s.min && l <= s.max && (!a || s.a === a) && !this.mine.some(o => o.at === s.id)).sort((p, q) => p.max - q.max); }
  boatOf(o) { return this.list.find(b => b.own === o) || null; }
  buy(type, paint, a) { const s = this.slips(type, a)[0]; if (!s) return null; const o = { type, paint, at: s.id, hp: 1 }; this.mine.push(o); this.dock(o); return o; }
  // 换到别的码头
  shift(o, a) { const s = this.slips(o.type, a)[0]; if (!s) return false; o.at = s.id; this.dock(o); return true; }
  // 停回自己的泊位；船还没造出来（刚进游戏、刚买、沉过）就造一条
  dock(o) {
    let b = this.boatOf(o), s = SLIPS.find(q => q.id === o.at); if (!s) { s = this.slips(o.type)[0]; if (!s) return null; o.at = s.id; }
    const q = s.at(o.type), l = boatLen(o.type); if (b && b === this.G.playerCar) this.G.pc.exit(true);
    for (const c of this.list) if (c !== b && c.kind !== 'owned' && !c.ai && c !== this.G.playerCar && !c.gone && d2(c.x, c.z, q.x, q.z) < ((l + c.t.len) * 0.36) ** 2) { c.kind = 'moored'; c.reset(c.home.x, c.home.z, c.home.h); }
    if (!b) { b = this.add(o.type, q.x, q.z, q.h, { kind: 'owned', paint: o.paint, a: s.a }); b.own = o; }
    else { b.home = { x: q.x, z: q.z, h: q.h, a: s.a }; b.reset(q.x, q.z, q.h); b.ropes = null; }
    b.hp = max(1, clamp(o.hp, 0, 1) * b.t.hp); return b;
  }
  // 进游戏的时候：存档里的船都放好
  own() { if (this.ok) for (const o of this.mine) if (o.hp > 0) this.dock(o); }
  stash() { for (const o of this.mine) { const b = this.boatOf(o); if (b && !b.gone && !b.sunk) o.hp = b.dead ? 1 : clamp(b.hp / b.t.hp, 0.05, 1); } }
  // 保险赔一条新的要交多少
  fee(o) { return max(300, Math.round(BT[o.type].price * 0.03 / 50) * 50); }
  // 载入时预热：每种船各画一条
  warm(on) {
    if (!this.ok) return;
    this.warmOn = on;
    for (const k of KINDS) this.sets[k].forEach(m => { m.count = on ? 1 : 0; if (m.userData.w) m.userData.w.count = m.count; if (on) { m.setMatrixAt(0, new T.Matrix4().setPosition(-90, SEA.t * 0 - 1, 240)); m.instanceMatrix.needsUpdate = true; } });
  }

  // 每个小步：会动的船的物理
  step(dt) { for (const b of this.list) if (b.live || b.sunk) { if (b.far) this.glide(b, dt); else b.update(dt, this.G); } }
  // 离得很远的自动船：不算浪和碰撞，沿路线匀速走
  glide(b, dt) { const s = sin(b.h), c = cos(b.h), v = b.t.max * (b.ai ? b.ai.v : 0); b.vf = v; b.vx = s * v; b.vz = c * v; b.x += b.vx * dt; b.z += b.vz * dt; b.y = seaY(b.x, b.z); b.h -= clamp(b.ctl.steer, -1, 1) * b.t.turn * 0.6 * dt; }

  update(dt) {
    if (!this.ok) return;
    const G = this.G, p = G.playerPos, cp = G.camera.position;
    AFLOAT.length = 0;
    for (const b of this.list) {
      const dd = d2(b.x, b.z, p.x, p.z), R = b.t.len / 2 + 40;
      b.dd = dd; b.near = dd < R * R; b.far = b.ai && !b.ai.police && dd > 520 * 520;
      if (b.gone) continue;
      if (b.near) { AFLOAT.push(b); if (!b.live && !b.sunk) b.bob(dt); }
      if (b.live && !b.far) this.trail(b, dt, cp);
    }
    if (G.state !== 'title') this.traffic(dt);
    // 沉了的、被开走扔在远处的船：看不见的时候放回原来的泊位
    if ((this.rt = (this.rt || 0) - dt) < 0) {
      this.rt = 2;
      for (const b of this.list.slice()) if (b.own && b.gone) { b.own.hp = 0; this.remove(b); G.hud.toast(`你的「${b.t.cn}」沉了，保险公司会赔一条新的，用手机领`, 'warn'); G.persist(); }
      for (const b of this.list.slice()) if (b.temp && b.kind !== 'mission' && b !== G.playerCar && G.pc.on !== b && (b.gone || b.dd > 300 * 300)) this.remove(b);      // 任务里临时放的船没有泊位：用完就收走
      for (const b of this.list) if (b !== G.playerCar && !b.ai && b.dd > 330 * 330 && b.kind !== 'owned' && (b.gone || b.kind === 'stolen') && !b.temp && d2(b.home.x, b.home.z, p.x, p.z) > 330 * 330) { b.kind = 'moored'; b.driver = null; b.reset(b.home.x, b.home.z, b.home.h); }
    }
    polRed.color.setRGB(Math.floor(G.clock * 6) % 2 ? 0.2 : 1, 0.03, 0.03); polBlue.color.setRGB(0.03, 0.06, Math.floor(G.clock * 6) % 2 ? 1 : 0.2);
  }

  // 尾迹、船头溅起来的水
  trail(b, dt, cp) {
    const G = this.G, t = b.t, v = abs(b.vf), dc = d2(b.x, b.z, cp.x, cp.z); if (dc > 260 * 260 || !b.grounded || v < 0.7) return;
    const s = sin(b.h), c = cos(b.h), sg = b.vf < 0 ? -1 : 1, W = t.wid, hl = t.L / 2, k = clamp(v / 9, 0.2, 1), E = G.wake;
    b.wk += v * dt; const st = clamp(W * 0.4, 0.5, 2.6);
    if (b.wk > st) {
      b.wk = 0; const z = -sg * (hl - W * 0.15), x = b.x + s * z, q = b.z + c * z;
      E.emit(x + rand(-0.1, 0.1) * W, q + rand(-0.1, 0.1) * W, W * 0.26, W * 0.55 + v * 0.035, 3 + v * 0.17, 0.85 * k, 0);
      for (const e of [-1, 1]) { const o = e * W * 0.44, u = v * 0.26; E.emit(x + c * o, q - s * o, 0.18 + W * 0.09, 0.55 + W * 0.2, 1.8 + v * 0.05, 0.75 * k, 0, c * e * u, -s * e * u); }
    }
    if (dc > 110 * 110) return;
    // 船头两侧：开得越快，水花从越靠后的地方飞出来
    const pl = v / t.max, rate = clamp((v - 3) * 2.4, 0, 46) * (t.lift ? 1 : 0.6); let n = rate * dt; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const e = Math.random() < 0.5 ? 1 : -1, z = lerp(0.34, -0.05, pl * 0.8) * t.L + rand(-0.12, 0.1) * t.L, o = e * (halfWidth(t, z) * 0.92 + 0.05), x = b.x + c * o + s * z, q = b.z - s * o + c * z, u = rand(0.10, 0.26) * v, w = seaY(x, q);
      G.fx.wet.emit(x, w + 0.08, q, c * e * u + b.vx * 0.55, rand(0.06, 0.17) * v + 0.4, -s * e * u + b.vz * 0.55, rand(0.35, 0.8), 0.28 + W * 0.05, 0.85 + W * 0.2, 0.9, 0.95, 0.98, 0.8, 9, 0.8, w - 0.1);
    }
  }

  // 自己开的船
  traffic(dt) {
    const G = this.G, p = G.playerPos;
    if (!this.lanes) this.lanes = LANES.map((l, i) => ({ l, b: null, i, t: 0 }));
    for (const L of this.lanes) {
      const b = L.b; if (this.clear && L.l.pts[0][1] < 1000) { if (b && b !== G.playerCar) { this.remove(b); L.b = null; } L.t = 1; continue; }      // 有比赛：海湾里的船先请走
      if (!b) {
        const P = L.l.pts, k = Math.floor(Math.random() * P.length), a = P[k], c = P[(k + 1) % P.length];
        if (d2(a[0], a[1], p.x, p.z) < 260 * 260 && G.state === 'play' && L.t !== 0) continue;
        const n = this.add(L.l.type, a[0], a[1], Math.atan2(c[0] - a[0], c[1] - a[1]), { kind: 'traffic', lit: 1 });
        n.ai = { pts: P, i: (k + 1) % P.length, v: L.l.v }; n.wake(); n.sail = L.l.type === 'sailer' ? 1 : 0; L.b = n; L.t = 1; continue;
      }
      if (b.gone || !b.ai) { if (b.dd > 330 * 330 || b.gone) { if (b.gone) this.remove(b); L.b = null; } continue; }
      // 有人看得见的时候才安排一个人坐在上面
      if (!b.driver && b.dd < 330 * 330 && b.t.seat && G.peds.driver) G.peds.driver(b); else if (b.driver && b.driver !== G.player && b.dd > 380 * 380) { const d = b.driver; b.driver = null; G.peds.remove(d); }
      this.steerTo(b, dt);
    }
    this.police(dt);
  }
  steerTo(b) {
    const A = b.ai, P = A.pts[A.i], dx = P[0] - b.x, dz = P[1] - b.z, d = hypot(dx, dz);
    if (d < 14 + b.t.len * 0.8) { A.i = (A.i + 1) % A.pts.length; return; }
    let a = Math.atan2(dx, dz) - b.h; a -= 2 * PI * Math.round(a / (2 * PI)); let thr = A.v, st = clamp(-a * 2.2, -1, 1);
    // 前面有船：往右让
    if (!b.far) for (const o of this.list) {
      if (o === b || o.gone) continue; const q = toBoat(b, o.x, o.z, q_), R = b.t.len * 0.8 + o.t.len * 0.6 + b.speed * 1.6; if (q.z < -2 || q.z > R || abs(q.x) > o.t.len * 0.5 + b.t.wid + 1.5) continue;
      st = q.x > 0 ? 0.9 : -0.9; thr = min(thr, 0.35); if (q.z < b.t.len * 0.7 + o.t.len * 0.4) thr = -0.4;
    }
    b.ctl.thr = b.vf > b.t.max * A.v ? 0 : max(-1, thr * (thr > 0 ? 1.3 : 1)); b.ctl.steer = st; b.ctl.hb = false;
  }
  // 水警：两星以上、人在海上，就有巡逻艇追过来
  police(dt) {
    const G = this.G, p = G.playerPos, stars = Math.floor(G.wanted + 1e-6), off = offshore(p.x, p.z), sea = G.state === 'play' && stars >= (this.cops.length ? 1 : 2) && waterAt(p.x, p.z) > -90 && (G.playerCar ? G.playerCar.isBoat : G.player.swim) && off < 1200, C = this.cops;
    for (let i = C.length - 1; i >= 0; i--) {
      const b = C[i];
      if (b.gone || !b.ai || b === G.playerCar) { C.splice(i, 1); continue; }
      const cm = G.camera, e = cm.matrixWorld.elements, back = (b.x - cm.position.x) * e[8] + (b.z - cm.position.z) * e[10] > 6;      // 在镜头后面
      if ((!sea && (b.dd > 170 * 170 || (b.ai.gone > 12 && (b.dd > 60 * 60 || (back && b.dd > 15 * 15))))) || b.dd > 420 * 420) { this.remove(b); C.splice(i, 1); continue; }
      b.siren = sea; if (b.dead) { b.ctl.thr = 0; continue; }
      if (this.unstick(b, dt)) continue;
      if (!sea) { b.ai.gone = (b.ai.gone || 0) + dt; this.retreat(b, dt); continue; }
      b.ai.gone = 0;
      const me = G.playerCar, tx = p.x + (me ? me.vx : 0) * clamp(Math.sqrt(b.dd) / 32, 0, 1.6), tz = p.z + (me ? me.vz : 0) * clamp(Math.sqrt(b.dd) / 32, 0, 1.6), q = toBoat(b, tx, tz, q_), d = hypot(q.x, q.z), A = b.ai;
      if ((A.hT = (A.hT || 0) - dt) <= 0) { A.hT = 0.4; const h = Math.atan2(tx - b.x, tz - b.z); A.off = d > 14 ? this.heading(b, h, d - 6) - h : 0; }
      let a = Math.atan2(q.x, q.z) + (A.off || 0); a -= 2 * PI * Math.round(a / (2 * PI));
      b.ctl.steer = clamp(-a * 1.9, -1, 1); b.ctl.hb = false;
      const want = d > 26 ? 1 : clamp((d - 9) / 14, me && me.speed > 6 ? 0.45 : 0, 1), vmax = b.t.max * (0.72 + 0.05 * stars);
      b.ctl.thr = b.vf > vmax || abs(a) > 2.2 && d < 30 ? 0.12 : b.vf > want * 30 + 3 ? -0.5 : want;
    }
    if (!sea) { this.copT = max(this.copT, 5); return; }
    if ((this.copT -= dt) > 0 || C.length >= (stars >= 4 ? 2 : 1)) return;
    this.copT = 9;
    for (let k = 0; k < 14; k++) {
      const a = rand(0, PI * 2), x = p.x + sin(a) * 190, z = p.z + cos(a) * 190; if (offshore(x, z) < 45 || bedAt(x, z) > -4 || dockFloor(x, z, 3) > -50 || this.list.some(o => d2(o.x, o.z, x, z) < (o.t.len + 14) ** 2)) continue;
      const b = this.add('patrol', x, z, a + PI, { kind: 'police', lit: 1 }); b.ai = { police: true, v: 1 }; b.wake(); b.vx = sin(b.h) * 14; b.vz = cos(b.h) * 14; if (G.peds.driver) G.peds.driver(b, true); C.push(b); break;
    }
  }

  // 想往 h 方向开，前面有码头、浅滩就挑最接近的那个走得通的方向；far = 看多远
  heading(b, h, far) {
    for (const o of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.45, -1.45, 1.9, -1.9, 2.4, -2.4]) {
      const sx = sin(h + o), sz = cos(h + o); let ok = true;
      for (const d of [9, 18, 28, 40]) { if (d > far + 2) break; const x = b.x + sx * d, z = b.z + sz * d; if (bedAt(x, z) > -2.4 || dockFloor(x, z, 3) > -50 || dockFloor(x + sz * 2, z - sx * 2, 3) > -50 || dockFloor(x - sz * 2, z + sx * 2, 3) > -50) { ok = false; break; } }
      if (ok) return h + o;
    }
    return h;
  }
  // 顶在码头、船上动不了：倒一会儿车，换个方向再走。返回 true 表示这会儿正在倒
  unstick(b, dt) {
    const A = b.ai;
    if (A.rev > 0) { A.rev -= dt; b.ctl.thr = b.vf < -5 ? 0 : -0.9; b.ctl.steer = A.rs || 1; b.ctl.hb = false; return true; }
    A.stk = b.ctl.thr > 0.3 && b.speed < 1.2 ? (A.stk || 0) + dt : 0;
    if (A.stk > 1.4) { A.stk = 0; A.rev = 2.4; A.rs = -(A.rs || 1); A.t = A.hT = A.gT = 0; }
    return false;
  }
  // 没星了：巡逻艇掉头开走，挑一个离人越来越远、前面都是深水的方向
  retreat(b, dt) {
    const A = b.ai, p = this.G.playerPos;
    if ((A.t = (A.t || 0) - dt) <= 0) {
      A.t = 9; let best = -1e9; const away = Math.atan2(b.x - p.x, b.z - p.z);
      for (let k = 0; k < 16; k++) {
        const h = k / 16 * 2 * PI, sx = sin(h), sz = cos(h); let s = Math.cos(h - away) * 1.6 + Math.cos(h - b.h) * 0.5;
        for (const d of [25, 55, 95, 150, 220]) { const x = b.x + sx * d, z = b.z + sz * d; if (bedAt(x, z) > -3 || dockFloor(x, z, 3) > -50 || offshore(x, z) < 12) { s -= 3 - d * 0.008; break; } }
        if (s > best) { best = s; A.pts = [[b.x + sx * 260, b.z + sz * 260]]; }
      }
      A.i = 0;
    }
    if ((A.gT = (A.gT || 0) - dt) <= 0) { A.gT = 0.4; A.h = this.heading(b, Math.atan2(A.pts[0][0] - b.x, A.pts[0][1] - b.z), 40); }
    let a = A.h - b.h; a -= 2 * PI * Math.round(a / (2 * PI));
    // 人的船就在船头前面：先倒车拉开，再转向开走
    const me = this.G.playerCar, q = toBoat(b, p.x, p.z, q_), stop = q.z > 0 && abs(q.x) < 7 && q.z < b.t.len * 0.5 + (me && me.t ? me.t.len * 0.6 : 1) + 7;
    b.ctl.hb = false; b.ctl.steer = clamp(-a * 2, -1, 1) * (stop ? -1 : 1);
    b.ctl.thr = stop ? (b.vf < -4 ? 0 : -0.8) : b.vf > b.t.max * 0.62 ? 0 : abs(a) > 1.4 ? 0.4 : 0.85;
  }

  // ---------- 上下船 ----------
  // 站在旁边够得着的、或者脚下这条：返回能开的船
  reach(ch) {
    let best = null, bd = 2.3;
    if (!AFLOAT.length) return null;
    if (!ch.swim) { boatFloor(ch.x, ch.z, ch.y + 0.2); const on = BF.b; if (on) return on.t.seat && !on.dead && !on.sunk && on.dry === undefined ? on : null; }
    for (const b of AFLOAT) {
      const t = b.t; if (!t.seat || b.dead || b.dry !== undefined || t.fixed || b.speed > 5 || abs(ch.y - b.y) > 4) continue;
      const q = toBoat(b, ch.x, ch.z, q_), hl = t.L / 2, d = hypot(max(0, abs(q.x) - halfWidth(t, clamp(q.z, -hl, hl))), max(0, abs(q.z) - hl)); if (d < bd) { bd = d; best = b; }
    }
    return best;
  }
  // 上大船：甲板上离人最近、站得下的一处（先挑低的甲板）
  board(ch, b) {
    const t = b.t, q = toBoat(b, ch.x, ch.z, { x: 0, z: 0 }), ly = ch.y - b.y; let best = null, bd = 1e9;
    for (const r of t.pads || []) for (let i = 0; i <= 8; i++) for (const m of [0.35, 0.9]) {
      const x0 = min(r[0] + m, (r[0] + r[1]) / 2), x1 = max(r[1] - m, (r[0] + r[1]) / 2), z0 = r[2] + 0.35, z1 = max(z0, r[3] - 0.35), x = clamp(q.x, x0, x1), z = i ? lerp(z0, z1, (i - 1) / 7) : clamp(q.z, z0, z1);
      if (t.solid && t.solid.some(s => r[4] < s[5] - 0.05 && r[4] + 1.6 > s[4] && x > s[0] - 0.36 && x < s[1] + 0.36 && z > s[2] - 0.36 && z < s[3] + 0.36)) continue;
      const d = hypot(x - q.x, z - q.z) + max(0, r[4] - ly - 0.8) * 3; if (d < bd) { bd = d; best = [x, z, r[4]]; }
    }
    if (!best) return null;
    const w = fromBoat(b, best[0], best[1]); return { x: w.x, z: w.z, y: b.y + best[2] + 0.05 };
  }
  // 下船站在哪儿：小船先找旁边的码头；大船留在驾驶台边上；都不行就下水
  spot(b) {
    const t = b.t, S = t.seat, hl = t.L / 2, big = t.len > 12.7; let best = null, bd = 1e9;
    if (!big) for (const sd of [1, -1]) for (let z = -hl; z <= hl; z += 0.7) for (const r of [0.45, 0.85, 1.35, 1.9]) this.tryDock(b, sd * (halfWidth(t, z) + r), z, S) && this.d_ < bd && (bd = this.d_, best = [this.x_, this.z_, this.y_]);
    if (!big) for (const e of [-1, 1]) for (const r of [0.5, 1, 1.6]) for (const x of [0, 0.7, -0.7]) this.tryDock(b, x, e * (hl + r), S) && this.d_ < bd && (bd = this.d_, best = [this.x_, this.z_, this.y_]);
    if (best) return { x: best[0], z: best[1], y: best[2], on: null };
    if (t.pads) for (const [x, z] of [[-0.9, -0.2], [0.9, -0.2], [0, -1.1], [-0.9, -1.2], [0.9, -1.2], [-1.4, -0.6], [1.4, -0.6], [0, -1.8], [0, 1], [-1.2, -2.6], [1.2, -2.6], [0, -3.2]]) {
      const lx = S.x + x, lz = S.z + z, w = fromBoat(b, lx, lz), f = boatFloor(w.x, w.z, b.y + S.y + 0.4); if (f < -50 || BF.b !== b || b.y + S.y - f > 2.3) continue;
      if (t.solid && t.solid.some(r => f - b.y < r[5] - 0.05 && f - b.y + 1.6 > r[4] && lx > r[0] - 0.3 && lx < r[1] + 0.3 && lz > r[2] - 0.3 && lz < r[3] + 0.3)) continue;
      return { x: w.x, z: w.z, y: f, on: b };
    }
    const w = fromBoat(b, halfWidth(t, clamp(S.z, -hl, hl)) + 0.9, S.z); return { x: w.x, z: w.z, y: b.y, on: null, swim: true };
  }
  tryDock(b, lx, lz, S) {
    const w = fromBoat(b, lx, lz, p_), x = w.x, z = w.z, f = max(dockFloor(x, z, b.y + 1.6), x > QX && z < QZ && z > 850 ? 0 : -99);
    if (f < b.y + 0.3) return false;
    const q = { x, z }; collideCircle(q, 0.32, f + 0.1); if (hypot(q.x - x, q.z - z) > 0.2) return false;
    for (const o of AFLOAT) if (o !== b && hullPen(o, x, z, 0.3)) return false;
    this.d_ = hypot(lx - S.x, lz - S.z); this.x_ = x; this.z_ = z; this.y_ = f; return true;
  }

  // ---------- 画 ----------
  view(cam) {
    if (!this.ok || this.warmOn) return;
    const G = this.G, cp = cam.position, far = U.fogFar.value, lo = U.uQ.value ? 1 : 0.6, dt = this.vdt || 0, cand = [], lamps = this.lamps || (this.lamps = new Lamps(G)); lamps.begin();
    for (const k of KINDS) for (const m of this.sets[k]) m.count = 0;
    const put = (m, b, e) => { const u = m.userData, i = m.count; if (i >= u.n) return; m.instanceMatrix.array.set(e, i * 16); u.A.array.set(b.A, i * 4); u.B.array.set(b.B, i * 4); const S = u.S.array; S[i * 4] = b.driver ? 1 : b.lit; S[i * 4 + 1] = b.wreck; S[i * 4 + 2] = b.t.boot; S[i * 4 + 3] = b.ph; m.count = i + 1; };
    for (const b of this.list) {
      const t = b.t, dd = d2(b.x, b.z, cp.x, cp.z), R = t.len / 2 + 6, vis = !b.gone && dd < (far + R) ** 2 && G.inView(b.x, b.z, R + t.top * 0.4);
      if (t.bar) b.mesh.visible = vis;
      if (!vis) { if (!b.gone && dd < 90 * 90) cand.push([dd, b]); continue; }
      if (!b.live && !b.near && !b.sunk) b.bob(dt);
      const e = b.sync(), l = dd < ((24 + t.len * 1.5) * lo) ** 2 ? 0 : 1;
      put(this.sets[b.type][l], b, e); if (lamps.on && !b.dead && !b.sunk && !b.wreck) lamps.boat(b, e, Math.sqrt(dd)); if (b.sail > 0.5 && this.sets.sails) put(this.sets.sails[l], b, e);
      if (b.dead && !b.sunk) { if (Math.random() < dt * 26) G.fx.fire(b.x - sin(b.h) * t.len * 0.25, b.y + 1.1, b.z - cos(b.h) * t.len * 0.25); if (Math.random() < dt * 9) G.fx.smoke(b.x - sin(b.h) * t.len * 0.25, b.y + 1.8, b.z - cos(b.h) * t.len * 0.25, 0.85, 1.4); }
      else if (b.wreck && b.sunk < 7 && Math.random() < dt * 8) G.fx.smoke(b.x, b.y + 1.2, b.z, 0.8, 1.6);
      else if (b.hp < t.hp * 0.45 && Math.random() < dt * 24 * (0.45 - b.hp / t.hp)) G.fx.smoke(b.x - sin(b.h) * t.L * 0.4, b.y + t.sh[0], b.z - cos(b.h) * t.L * 0.4, (0.45 - b.hp / t.hp) * 2);
      if (dd < 170 * 170) cand.push([dd - t.len * t.len * 0.2, b]);
    }
    for (const k of KINDS) for (const m of this.sets[k]) { m.visible = m.count > 0; if (m.userData.w) { m.userData.w.count = m.count; m.userData.w.visible = m.visible; } if (m.count) { m.instanceMatrix.needsUpdate = true; const u = m.userData; u.A.needsUpdate = u.B.needsUpdate = u.S.needsUpdate = true; } }
    lamps.end(dt); this.ropes.update(this.list, cp);
    // 离镜头最近的几条船：告诉海面它们的外形
    cand.sort((a, b) => a[0] - b[0]);
    const S = G.W.seaU;
    for (let i = 0; i < NH; i++) {
      const A = S.uHullA.value[i], B = S.uHullB.value[i], C = S.uHullC.value[i], b = cand[i] && cand[i][1];
      if (!b || !b.t.w) { B.x = 0; continue; }
      const t = b.t; A.set(b.x, b.z, sin(b.h), cos(b.h)); B.set(t.L / 2, b.speed, t.wid / 2, t.dr); C.set(-b.y, sin(b.pitch), sin(b.roll), t.row);
    }
  }
}
