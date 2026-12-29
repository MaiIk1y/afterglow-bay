// 街边每家店都能走进去：走近时把画出来的内景换成真的 3D 房间（tools/blender/rooms/mesh.py 导出，js/models/rooms/*.bin）。
// 画法：在店门口的开口上盖一个模板印章，印章里先把深度清空，再画房间；所以不用在墙上真的挖洞。
// 画的顺序（renderOrder）：街道 0 → 印章 1 → 清深度 1.1 → 房间 1.2 → 门扇 2 → 人、枪 3 → 玻璃（透明的）。
// 镜头跟着人进了屋，那间房就当普通模型画，从窗户看出去是真的街道。
import { U, NOISE, shopMat, patched } from './materials.js';
import { rayHit } from './world.js';
import { SHOPS, ROOM_KEY, DIM, KIT, frontPt, doorAt, leafParts } from './shops.js';
import { ROOMS, HOME, FLOOR, roomOf, toLocal, toWorld } from './indoor.js';
import { BOX0 } from './geo.js';
import { clamp, damp, d2 } from './util.js';
const T = window.THREE;

const ON = 15, OFF = 21, SLOTS = 4, W0 = 6.6, LMAX = 16;
const CELL = k => k >= 26 ? [(k - 26) * 1024, 3280] : [(k % 3) * 1024, Math.floor(k / 3) * 512];

// ---------- 房间的着色器 ----------
// 十几种表面：木板、砖、瓷砖、大理石……按米画花纹。名车馆的大厅也用这一套（q 平面坐标、a 一个像素多大、k 哪一种，改 c 和 rough）
export const SURF_FN = `float grain(vec2 q){ return 0.5 * vn(q) + 0.3 * vn(q * 2.03 + 7.1) + 0.2 * vn(q * 4.1 + 3.7); }
float ramp_(float f, float a, float b, float k){ return mix(1.0, mix(a, b, clamp((f - 0.3) / 0.4, 0.0, 1.0)), k); }
// 砖缝、板缝：x 是缝（0..1），y 是这一块的随机数
vec2 brick(vec2 q, vec2 s, float off, float mort, float a){
  float r = floor(q.y / s.y); q.x += off * s.x * mod(r, 2.0);
  vec2 c = vec2(floor(q.x / s.x), r), f = q - c * s, e = min(f, s - f);
  float m = 1.0 - smoothstep(mort - a * 0.6, mort + a * 0.6, min(e.x, e.y));
  return vec2(m * clamp(mort * 2.6 / max(a, 1e-4), 0.0, 1.0), h21(c * 0.37 + 3.1));
}
`;
export const SURF = `  #define FADE(f) clamp(1.5 - a * (f) * 1.6, 0.0, 1.0)
  if (k < 0.5) { }
  else if (k < 1.5) rough = 0.18;
  else if (k < 2.5) rough = 0.32;
  else if (k < 3.5) rough = 0.03;
  else if (k < 4.5) { c *= ramp_(grain(q * vec2(3.0, 40.0)), 0.7, 1.2, FADE(40.0)); rough = 0.4; }
  else if (k < 5.5) { vec2 b = brick(q, vec2(1.4, 0.13), 0.37, 0.004, a); c = mix(c * mix(1.0, 0.72, b.y) * ramp_(grain(q * vec2(2.0, 34.0) + b.y * 9.0), 0.78, 1.18, FADE(34.0)), vec3(0.023, 0.010, 0.005), b.x); rough = 0.35; }
  else if (k < 6.5) { vec2 b = brick(q, vec2(0.16, 9.0), 0.0, 0.004, a); c = mix(c * mix(1.0, 0.86, b.y) * ramp_(grain(q * vec2(30.0, 1.6) + b.y * 9.0), 0.78, 1.16, FADE(30.0)), vec3(0.023, 0.010, 0.005), b.x); rough = 0.5; }
  else if (k < 7.5) { vec2 b = brick(q, vec2(0.24, 0.076), 0.5, 0.009, a); c = mix(c * mix(1.0, 0.7, b.y) * ramp_(grain(q * 5.0), 0.8, 1.15, 1.0), vec3(0.32, 0.29, 0.25) * min(1.0, dot(c, vec3(0.2126, 0.7152, 0.0722)) * 7.0), b.x); rough = 0.85; }
  else if (k < 8.5) { vec2 b = brick(q, vec2(0.2, 0.1), 0.5, 0.004, a); c = mix(c * mix(1.0, 0.96, b.y), vec3(0.434, 0.434, 0.402), b.x); rough = 0.12; }
  else if (k < 9.5) { vec2 b = brick(q, vec2(0.45), 0.0, 0.005, a); c = mix(c * mix(1.0, 0.95, b.y), vec3(0.254, 0.254, 0.238), b.x); rough = 0.2; }
  else if (k < 10.5) { vec2 b = brick(q, vec2(0.9), 0.0, 0.004, a); c = mix(c * mix(1.0, 0.94, b.y), vec3(0.184, 0.178, 0.195), b.x) * ramp_(grain(q * 2.2), 0.88, 1.1, 1.0); rough = 0.12; }
  else if (k < 11.5) { vec2 b = brick(q, vec2(0.6), 0.0, 0.012, a); c = mix(c * mix(1.0, 0.97, b.y), vec3(0.262, 0.262, 0.246), b.x); rough = 0.9; }
  else if (k < 12.5) { vec2 f = q * 2.2, w = max(fwidth(f), 1e-4), e = 2.0 * (abs(fract((f - 0.5 * w) * 0.5) - 0.5) - abs(fract((f + 0.5 * w) * 0.5) - 0.5)) / w; c = mix(vec3(0.02, 0.02, 0.022), c, 0.5 + 0.5 * e.x * e.y); rough = 0.15; }
  else if (k < 13.5) { c *= ramp_(grain(q * 60.0), 0.75, 1.2, FADE(60.0)); rough = 1.0; }
  else if (k < 14.5) { c *= ramp_(grain(q * 1.3) * 0.7 + 0.3 * grain(q * 9.0), 0.72, 1.12, 1.0); rough = 0.12; }
  else if (k < 15.5) { c *= ramp_(grain(q * 3.0), 0.9, 1.06, 1.0); rough = 0.9; }
`;
const VERT = `
#define FLATV flat varying
attribute float aAnc; attribute vec4 aCol; attribute vec4 aLit; attribute vec2 aLm;
uniform float uS;
varying vec3 vP; varying vec3 vW; varying vec3 vC; varying vec3 vL; varying vec2 vLm; FLATV vec2 vK;
void main(){
  vec3 p = position * 0.001;
  float xc = aAnc < -32000.0 ? p.x : aAnc * 0.001;      // 店面比模型宽：墙和柜台拉长，一组一组的家具只挪位置
  p.x = xc * uS + p.x - xc;
  vP = p; vC = aCol.rgb * aCol.rgb; vK = vec2(floor(aCol.w * 255.0 + 0.5), aLit.w); vL = aLit.rgb; vLm = aLm / 32.0;
  vec4 w = modelMatrix * vec4(p.x, p.z, p.y, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const FRAG = `
#define FLATV flat varying
uniform sampler2D uLm; uniform vec2 uLmS; uniform sampler2D uRooms; uniform vec2 uCell; uniform vec3 uSz; uniform vec4 uAx;
uniform float uLit; uniform float uNight; uniform vec3 uSkyH; uniform vec3 uCam; uniform vec4 uCut; uniform vec4 uWin; uniform vec4 uWinB; uniform vec4 uWinC; uniform vec3 uSunL; uniform vec3 uSunC; uniform float uAwn;
varying vec3 vP; varying vec3 vW; varying vec3 vC; varying vec3 vL; varying vec2 vLm; FLATV vec2 vK;
${NOISE}
vec3 amb_;
${SURF_FN}// 内景图里 c 的亮度换成画面上的亮度：和墙面着色器 interior() 最后一行一样
vec3 shade(vec3 c, float depth){
  return c * amb_ * mix(0.6, 0.12, depth / uSz.z) + c * vec3(1.0, 0.97, 0.92) * uLit * (1.0 + 1.5 * smoothstep(0.8, 1.0, min(c.r, min(c.g, c.b))));
}
// 不发光的面：没有灯具那种增亮
vec3 shade0(vec3 c, float depth){ return c * (amb_ * mix(0.6, 0.12, depth / uSz.z) + vec3(1.0, 0.97, 0.92) * uLit); }
// 从屋里的 p 朝 d 看出去看到什么：打在盒子上的点，反查内景图；朝窗户那边看到的是天光
vec3 mirror_(vec3 p, vec3 d, float rough){
  d = (step(vec3(0.0), d) * 2.0 - 1.0) * max(abs(d), 1e-4);
  vec3 b = vec3(uSz.x, uSz.z, uSz.y), t3 = (step(vec3(0.0), d) * b - p) / d;
  float t = max(min(t3.x, min(t3.y, t3.z)), 0.0); vec3 h = p + d * t;
  float win_ = d.y < 0.0 ? 1.0 - smoothstep(0.0, 1.2 + rough * 3.0, h.y) : 0.0;
  vec2 uv = vec2(0.5, 0.456) + (vec2(h.x / uSz.x, h.z / uSz.y) - vec2(0.5, 0.456)) * 7.0 / (7.0 + h.y);
  float lod = clamp(log2(1.0 + rough * t * 150.0), 0.0, 6.0); vec2 m = (0.5 * exp2(lod) + 0.5) / vec2(1024.0, 512.0);
  uv = clamp(uv, m, 1.0 - m);
  vec3 c = textureLod(uRooms, (uCell + vec2(uv.x, 1.0 - uv.y) * vec2(1024.0, 512.0)) / vec2(3072.0, 4032.0), lod).rgb;
  c *= c * (0.7 + 0.3 * c);
  return mix(shade(c, h.y), uSkyH * (1.0 - uNight) * 0.55 + vec3(0.05, 0.04, 0.03), win_);
}
void main(){
  // 门口那一段：橱窗的台子、陈列都断开
  if (vP.x > uCut.x && vP.x < uCut.y && vP.y < uCut.z && vP.z > 0.004 && vP.z < 2.6) discard;
  amb_ = uSkyH * (1.0 - uNight) * 1.3 + 0.01;
  // 法线用屋里的坐标算：世界坐标离原点上千米，精度不够，镜子里会全是杂点
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))) * (uAx.y * uAx.z - uAx.x * uAx.w), an = abs(n);
  vec3 vw = normalize(vW - uCam), v = vec3(dot(vw.xz, uAx.xy), dot(vw.xz, uAx.zw), vw.y);
  vec2 q = an.z > 0.6 ? vP.xy : an.y > an.x * 1.04 ? vP.xz : vP.yz;
  float a = max(length(dFdx(q)), length(dFdy(q))), k = vK.x, rough = 0.65; vec3 c = vC;
${SURF}  vec3 L = vK.y > 0.5 ? texture2D(uLm, vLm / uLmS).rgb : vL, col;
  if (k > 15.5) { c = c * L.r * 12.0; c = mix(c, 0.6 + 0.4 * (1.0 - exp(-(c - 0.6) / 0.4)), step(0.6, c)); col = shade(c, vP.y); }
  else {
    L = L * L * L * ${LMAX.toFixed(1)};
    vec3 e = c * L; e = mix(e, 0.6 + 0.4 * (1.0 - exp(-(e - 0.6) / 0.4)), step(0.6, e));      // 和拼图集时一样压高光
    col = shade0(e, vP.y);
    // 太阳从橱窗照进来：往太阳那边退回到玻璃上，看是不是在窗洞里、有没有被遮阳篷挡住
    if (uSunL.y < -0.02) {
      float t = vP.y / -uSunL.y, x = vP.x + uSunL.x * t, z = vP.z + uSunL.z * t, w = 0.012 + 0.012 * t, nd = max(dot(n, uSunL), 0.0);
      float s = smoothstep(uWin.x - w, uWin.x + w, x) * (1.0 - smoothstep(uWin.y - w, uWin.y + w, x)) * smoothstep(uWin.z - w, uWin.z + w, z) * (1.0 - smoothstep(uWin.w - w, uWin.w + w, z + uAwn * uSunL.z / -uSunL.y));
      #define PANE(W_) smoothstep(W_.x - w, W_.x + w, x) * (1.0 - smoothstep(W_.y - w, W_.y + w, x)) * smoothstep(W_.z - w, W_.z + w, z) * (1.0 - smoothstep(W_.w - w, W_.w + w, z))
      if (uWinB.y > 0.0) s = max(s, max(PANE(uWinB), PANE(uWinC)));
      col += c * uSunC * (s * nd * 0.8);
    }
    if (rough < 0.55 || (k > 1.5 && k < 3.5)) {
      vec3 r = reflect(v, n); float f5 = pow(1.0 - clamp(-dot(v, n), 0.0, 1.0), 5.0), gl = (1.0 - rough) * (1.0 - rough);
      if (k > 1.5 && k < 3.5) { float mt = k > 2.5 ? 0.96 : 0.68; col = mix(col, mirror_(vP + n * 0.01, r, rough) * mix(c, vec3(1.0), f5), mt); }
      else { float F = (0.04 + 0.96 * f5) * gl; if (F > 0.012) col = mix(col, mirror_(vP + n * 0.01, r, rough), F); }
    }
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`;

// 印章和清深度用的盒子：从玻璃前面 4 毫米到屋里 0.7 米（镜头贴着玻璃穿过去的那一下也不会漏）
const boxGeo = () => { const g = new T.BoxGeometry(1, 1, 1); g.translate(0.5, 0.5, 0.5); return g; };
const markMat = () => new T.ShaderMaterial({
  uniforms: { uFade: { value: 0 } }, side: T.DoubleSide, colorWrite: false, depthWrite: false, stencilWrite: true, stencilFunc: T.AlwaysStencilFunc, stencilZPass: T.ReplaceStencilOp, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'uniform float uFade; void main(){ if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= uFade) discard; gl_FragColor = vec4(1.0); }',
});
const wipeMat = () => new T.ShaderMaterial({
  side: T.DoubleSide, colorWrite: false, depthFunc: T.AlwaysDepth, stencilWrite: true, stencilFunc: T.EqualStencilFunc,
  vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); gl_FragDepth = 1.0; }',
});
// 橱窗玻璃：几乎看不见，斜着看时映出天空和街道
export const paneMat = () => {
  const m = patched('pane', `
diffuseColor.rgb = vec3(0.004); rough_ = 0.05; metal_ = 0.1; lampK = 0.0;
vec3 V_ = normalize(vWP - uCam);
float F_ = 0.05 + 0.95 * pow(1.0 - clamp(abs(dot(V_, normalize(vWN))), 0.0, 1.0), 5.0);
diffuseColor.a = gl_FrontFacing ? F_ : F_ * 0.35;`, { transparent: true, side: T.DoubleSide, depthWrite: false }, {
    // 高光本来就带着菲涅耳，不要再乘一遍透明度；从屋里往外看时反光弱得多
    post: sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (!gl_FrontFacing) { reflectedLight.directSpecular *= 0.1; reflectedLight.indirectSpecular *= 0.12; }'); },
  });
  m.blending = T.CustomBlending; m.blendEquation = T.AddEquation; m.blendSrc = T.OneFactor; m.blendDst = T.OneMinusSrcAlphaFactor;
  return m;
};

// ---------- 载入 ----------
const TYPES = { i2: Int16Array, u2: Uint16Array, u4: Uint32Array, u1: Uint8Array };
const KINDS = {};       // 名字 → 载入好的房间
async function loadKind(name) {
  const r = await fetch(new URL('./models/rooms/' + name + '.bin', import.meta.url)), b = await r.arrayBuffer();
  const n = new DataView(b).getUint32(0, true), m = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
  const arr = k => { const [t, s, l] = m.a[k]; return new TYPES[t](b, o + s, l); };
  const part = (t, q) => {
    const g = {}, full = k => { const a = new (k === 'uv' ? Int16Array : Uint16Array)(q.nv * 2); a.set(arr(t + '_' + k)); return a; };
    g.position = new T.BufferAttribute(arr(t + '_pos'), 3); g.aAnc = new T.BufferAttribute(arr(t + '_anc'), 1); g.aCol = new T.BufferAttribute(arr(t + '_col'), 4, true);
    g.aLit = new T.BufferAttribute(arr(t + '_lit'), 4, true); g.aLm = new T.BufferAttribute(full('lm'), 2);
    return { g, idx: q.ni ? arr(t + '_idx') : new Uint16Array(0), grp: q.grp };
  };
  const K = { name, m, room: part('r', m.r), disp: part('d', m.d) }, [w, h] = m.lm, L = arr('lm'), D = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { D[i * 4] = L[i * 3]; D[i * 4 + 1] = L[i * 3 + 1]; D[i * 4 + 2] = L[i * 3 + 2]; D[i * 4 + 3] = 255; }
  K.lm = new T.DataTexture(D, w, h, T.RGBAFormat); K.lm.minFilter = K.lm.magFilter = T.LinearFilter; K.lm.needsUpdate = true;
  const i = (Math.floor(m.wall[1] / 32) * w + Math.floor(m.wall[0] / 32)) * 4; K.wall = [D[i], D[i + 1], D[i + 2]];
  return (KINDS[name] = K);
}

// 被拿走的家具在墙上、地上留着烘进去的黑影：把那一块的光换成从四周亮处匀过去的样子。同一种店拿走同样几件的共用一张
function relit(K, gone) {
  const all = K.alt || (K.alt = new Map()), key = gone.map(q => q.slice(0, 6).join()).sort().join('|'); if (all.has(key)) return all.get(key);
  const { m, room: { g, idx } } = K, W = m.lm[0], D = K.lm.image.data.slice(), P = g.position.array, L = g.aLm.array, A = g.aAnc.array, lit = g.aLit.array;
  // 屋子的墙和地：不跟家具走、有整面那么大的方块。每一面记下图里的位置，横、竖各对着屋里的哪个方向
  if (!K.faces) {
    K.faces = [];
    for (let t = 0; t + 5 < idx.length; t += 3) if (idx[t] === idx[t + 3] && A[idx[t]] === -32768 && lit[idx[t] * 4 + 3] === 255) {
      const V = [idx[t], idx[t + 1], idx[t + 2], idx[t + 5]], lo = [], hi = []; for (let c = 0; c < 3; c++) { const q = V.map(i => P[i * 3 + c]); lo.push(Math.min(...q)); hi.push(Math.max(...q)); }
      if (lo.some((v, c) => hi[c] - v > 1 && hi[c] - v < [6500, 5400, 3300][c]) || lo[2] > 3300) continue;
      const U = V.map(i => [L[i * 2] / 32, L[i * 2 + 1] / 32]), at = [0, 1].map(k => Math.floor(Math.min(...U.map(q => q[k])))), sz = [0, 1].map(k => Math.ceil(Math.max(...U.map(q => q[k]))) - at[k]), ax = lo.findIndex((v, c) => hi[c] - v < 1);
      // 图里走一格，屋里走多少米
      const dir = [0, 1].map(k => { const a = V.findIndex((v, i) => i && Math.abs(U[i][1 - k] - U[0][1 - k]) < 1e-3), c = [0, 1, 2].findIndex(c => c !== ax && Math.abs(P[V[a] * 3 + c] - P[V[0] * 3 + c]) > 1), s = (P[V[a] * 3 + c] - P[V[0] * 3 + c]) / 1000 / (U[a][k] - U[0][k]); return [c, P[V[0] * 3 + c] / 1000 + (at[k] + 0.5 - U[0][k]) * s, s]; });
      K.faces.push({ at, sz, ax, z: lo[ax] / 1000, dir });
    }
  }
  for (const { at: [x0, y0], sz: [w, h], ax, z, dir } of K.faces) {
    const S = new Uint8Array(w * h);
    const mark = (q, v, e, n) => {
      if (z < q[ax * 2] - n || z > q[ax * 2 + 1] + n) return;
      const r = [0, 1].map(k => { const [c, o, s] = dir[k], a = (q[c * 2] - e - o) / s, b = (q[c * 2 + 1] + e - o) / s; return [Math.max(0, Math.ceil(Math.min(a, b))), Math.min((k ? h : w) - 1, Math.floor(Math.max(a, b)))]; });
      for (let y = r[1][0]; y <= r[1][1]; y++) for (let x = r[0][0]; x <= r[0][1]; x++) S[y * w + x] = v;
    };
    // 2 还被别的家具挡着：不拿来当亮处，也不换；1 要换的
    for (const q of m.solid) if (!gone.includes(q)) mark(q, 2, 0.05, 0.16);
    for (const q of gone) mark(q, 1, 0.2, 0.25);
    const N = []; let fix = 0; for (let i = 0; i < w * h; i++) if (S[i]) { N.push(i); fix += S[i] === 1; }
    if (!fix || N.length === w * h) continue;
    const C = new Float32Array(w * h * 4), px = i => ((y0 + Math.floor(i / w)) * W + x0 + i % w) * 4;
    for (let i = 0; i < w * h; i++) if (!S[i]) { const d = px(i); C[i * 4] = D[d]; C[i * 4 + 1] = D[d + 1]; C[i * 4 + 2] = D[d + 2]; }
    // 先按上下左右最近的亮处估一个，再来回抹匀
    const sweep = (o, a, n, b, l) => { for (let j = 0; j < l; j++) for (let i = 0, d = 0, s = -1, k = o + j * b; i < n; i++, k += a) if (!S[k]) { s = k * 4; d = 0; } else if (s >= 0) { const q = 1 / (++d * d); C[k * 4] += C[s] * q; C[k * 4 + 1] += C[s + 1] * q; C[k * 4 + 2] += C[s + 2] * q; C[k * 4 + 3] += q; } };
    sweep(0, 1, w, w, h); sweep(w - 1, -1, w, w, h); sweep(0, w, h, 1, w); sweep((h - 1) * w, -w, h, 1, w);
    for (const i of N) { const q = C[i * 4 + 3] || 1; for (let c = 0; c < 3; c++) C[i * 4 + c] /= q; }
    const near = new Int32Array(N.length * 4); N.forEach((i, k) => { const x = i % w; near.set([x ? i - 1 : i, x < w - 1 ? i + 1 : i, i >= w ? i - w : i, i < w * (h - 1) ? i + w : i].map(v => v * 4), k * 4); });
    for (let t = 0; t < 50; t++) for (let k = 0; k < N.length; k++) { const i = N[k] * 4, l = near[k * 4], r = near[k * 4 + 1], u = near[k * 4 + 2], d = near[k * 4 + 3]; for (let c = 0; c < 3; c++) C[i + c] += 1.75 * ((C[l + c] + C[r + c] + C[u + c] + C[d + c]) / 4 - C[i + c]); }
    for (const i of N) if (S[i] === 1) { const d = px(i); for (let c = 0; c < 3; c++) D[d + c] = Math.max(0, Math.min(255, Math.round(C[i * 4 + c]))); }
  }
  const t = new T.DataTexture(D, W, m.lm[1], T.RGBAFormat); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; all.set(key, t); return t;
}

// 正面墙朝屋里的一侧：窗下矮墙、门头、两边的柱子、门两边的挡板。直接按这家店的真实尺寸搭
function frontGeo(m, s, K) {
  const P = [], A = [], C = [], L = [], I = [], F = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], sh = [0.8, 1.02, 0.75, 1, 1.05, 1];
  const box = (x0, x1, y0, y1, z0, z1, hex, cls = 0, k = 1) => {
    if (x1 - x0 < 0.004 || y1 - y0 < 0.004 || z1 - z0 < 0.004) return;
    const V = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    F.forEach((f, q) => {
      const o = P.length / 3;
      for (const i of f) { P.push(...V[i].map(v => Math.round(v * 1000))); A.push(0); C.push(...[16, 8, 0].map(b => Math.round(Math.sqrt(srgb(hex >> b & 255)) * 255)), cls); L.push(...K.wall.map(v => Math.min(255, Math.round(v * Math.cbrt(sh[q] * k)))), 0); }
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
  };
  const wall = WALLC[K.name] || 0xe4e0d6, wood = s.frame === 2 ? s.face : s.frame === 1 ? 0x33312e : 0xc9c9c6;
  box(0, m.sw, 0, 0.12, DIM.top, 3.4, wall, 15);
  box(0, m.w0, 0, 0.12, 0, DIM.top, wall, 15); box(m.w1, m.sw, 0, 0.12, 0, DIM.top, wall, 15);
  for (const [a, b] of [[m.w0, m.d0], [m.d1, m.w1]]) if (b - a > 0.3) {
    if (m.hr > 0.03) { box(a, b, 0, 0.09, 0, m.hr, wall, 15, 0.7); box(a, b, 0, 0.13, m.hr, m.hr + 0.03, wood, 4); }
  }
  // 门两边的挡板：橱窗台子的侧面
  const h = Math.max(0.95, m.hr + 0.35);
  if (m.d0 - m.w0 > 0.3) { box(m.d0 - 0.03, m.d0, 0.09, 0.86, 0, h, wood, 4); box(m.d0 - 0.045, m.d0 + 0.015, 0.08, 0.87, h, h + 0.03, wood, 4, 1.2); }
  if (m.w1 - m.d1 > 0.3) { box(m.d1, m.d1 + 0.03, 0.09, 0.86, 0, h, wood, 4); box(m.d1 - 0.015, m.d1 + 0.045, 0.08, 0.87, h, h + 0.03, wood, 4, 1.2); }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Int16Array(P), 3)); g.setAttribute('aAnc', new T.BufferAttribute(new Int16Array(A), 1));
  g.setAttribute('aCol', new T.BufferAttribute(new Uint8Array(C), 4, true)); g.setAttribute('aLit', new T.BufferAttribute(new Uint8Array(L), 4, true));
  g.setAttribute('aLm', new T.BufferAttribute(new Uint16Array(P.length / 3 * 2), 2)); g.setIndex(I);
  return g;
}
const srgb = v => { v /= 255; return v < 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const WALLC = { boutique: 0xe6e0d6, cafe: 0xd8cdb8, noodle: 0xd8c4a0, books: 0x6a4a30, gunshop: 0x6a5440, bar: 0x16302a, salon: 0xe2ddd4, florist: 0xdfe4d8 };

export class Rooms {
  constructor(G, scene, W) {
    this.G = G; this.scene = scene; this.slots = []; this.t = 0; this.cur = null; this.in = 0; this.ready = false;
    // 每家店：门在哪、局部坐标怎么摆
    this.shops = W.L.fronts.map((f, i) => {
      const s = SHOPS[f.d], fl = f.fl, u0 = fl ? f.sw : 0, [ox, oz] = frontPt(f.b, f.fid, f.a0 + u0, 0), [ax, az] = frontPt(f.b, f.fid, f.a0 + (fl ? f.sw - 1 : 1), 0), [ix, iz] = frontPt(f.b, f.fid, f.a0 + u0, -1);
      const d = doorAt(s, f.sw), d0 = fl ? f.sw - d - 1 : d, c = d0 + 0.5;
      const o = { i, f, s, key: ROOM_KEY[s.k], k: s.k, name: s.n.split('  ')[0], b: f.b.box, base: f.b.base, ox, oz, ax: ax - ox, az: az - oz, nx: ix - ox, nz: iz - oz, sw: f.sw, D: 5.5, H: 3.4, d0, d1: d0 + 1, w0: DIM.pil, w1: f.sw - DIM.pil, hr: s.r, fl, open: 0, sol: [] };
      o.x = ox + o.ax * c; o.z = oz + o.az * c; o.cx = ox + o.ax * f.sw / 2; o.cz = oz + o.az * f.sw / 2;      // 门口；店面中点
      return o;
    });
    this.marks = this.shops.filter(o => o.key === 'gunshop'); this.marks.forEach((o, i) => { o.named = !this.marks.some((q, k) => k < i && q.named && d2(q.x, q.z, o.x, o.z) < 130 * 130); });      // 地图上标出来的：枪店
    const rm = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, side: T.BackSide, uniforms: { uS: { value: 1 }, uLm: { value: null }, uLmS: { value: new T.Vector2(1, 1) }, uRooms: U.uRooms, uCell: { value: new T.Vector2() }, uSz: { value: new T.Vector3(6.6, 3.4, 5.5) }, uAx: { value: new T.Vector4(1, 0, 0, 1) }, uLit: { value: 1 }, uNight: U.uNight, uSkyH: U.uSkyH, uCam: U.uCam, uCut: { value: new T.Vector4() }, uWin: { value: new T.Vector4() }, uWinB: { value: new T.Vector4(-9, -9, 0, 0) }, uWinC: { value: new T.Vector4(-9, -9, 0, 0) }, uSunL: { value: new T.Vector3(0, 1, 0) }, uSunC: U.uSunC, uAwn: { value: 0 } } });
    const blank = new T.BufferGeometry();
    for (const [n, c, A] of [['position', 3, Int16Array], ['aAnc', 1, Int16Array], ['aCol', 4, Uint8Array], ['aLit', 4, Uint8Array], ['aLm', 2, Uint16Array]]) blank.setAttribute(n, new T.BufferAttribute(new A(c * 3), c, c === 4));
    this.blank = blank; this.quad = new T.PlaneGeometry(1, 1).translate(0.5, 0.5, 0);
    const box = boxGeo(), pane = paneMat(), quad = this.quad;
    const add = (g, m, o) => { const q = new T.Mesh(g, m); q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = o; q.visible = false; scene.add(q); return q; };
    for (let i = 0; i < SLOTS; i++) {
      const mat = rm.clone();
      for (const k of ['uRooms', 'uNight', 'uSkyH', 'uCam', 'uSunC']) mat.uniforms[k] = U[k];
      mat.stencilFunc = T.EqualStencilFunc; mat.stencilRef = i + 1;
      const S = { i, mat, shop: null, fade: 0, room: add(blank, mat, 1.2), disp: add(blank, mat, 1.2), front: add(blank, mat, 1.2), mark: add(box, markMat(), 1), wipe: add(box, wipeMat(), 1.1), panes: [0, 1, 2, 3, 4].map(() => add(quad, pane, 2)), leaf: null, staff: [] };
      S.mark.material.stencilRef = S.wipe.material.stencilRef = i + 1;
      this.slots.push(S);
    }
    // 门扇：每家四块
    const lg = BOX0.clone(); this.leafS = new T.InstancedBufferAttribute(new Float32Array(SLOTS * 4 * 2), 2); lg.setAttribute('iSeed', this.leafS);
    const lm = (this.leaf = new T.InstancedMesh(lg, shopMat(), SLOTS * 4));
    lm.instanceColor = new T.InstancedBufferAttribute(new Float32Array(SLOTS * 12), 3); lm.count = 0; lm.frustumCulled = false; lm.matrixAutoUpdate = false; lm.renderOrder = 2; lm.receiveShadow = true;
    scene.add(lm);
    // 屋里的人受到的光：每间 3×3 个点、六个方向
    this.pd = new Uint8Array(18 * 15 * 4); this.pt = new T.DataTexture(this.pd, 18, 15, T.RGBAFormat); this.pt.minFilter = this.pt.magFilter = T.LinearFilter; this.pt.needsUpdate = true;
    U.uRoomP.value = this.pt;
    this.M = new T.Matrix4(); this.M2 = new T.Matrix4(); this.vA = new T.Vector3(); this.vB = new T.Vector3(); this.vC = new T.Vector3();
  }
  // 开游戏以后在后台一间一间载入
  async load() {
    for (const n of new Set(this.shops.map(s => s.key))) { try { await loadKind(n); } catch (e) { console.warn('房间没载入：' + n, e); } }
    this.ready = true;
  }
  // 预热：把每种材质都摆出来画一下，第一次走近商店时才不会顿
  warm(on) {
    for (const S of this.slots) { S.mark.material.uniforms.uFade.value = 1; S.mat.stencilWrite = S.i > 0; for (const q of [S.room, S.disp, S.front, S.mark, S.wipe, ...S.panes]) q.visible = on; }
    this.leaf.visible = on; this.leaf.count = on ? 1 : 0;
  }
  near(x, z, r = 4) { let b = null, bd = r * r; for (const s of this.shops) { const d = d2(s.x, s.z, x, z); if (d < bd) { bd = d; b = s; } } return b; }

  // ---------- 开关房间 ----------
  open(S, o) {
    const K = KINDS[o.key], m = K.m, s = o.sw / W0, u = S.mat.uniforms;
    S.shop = o; S.fade = 0; o.slot = S; o.open = 0;
    const X = (x, a) => a === null || a === undefined ? x * s : a * s + x - a;
    // 门口和刚进门那一块要空着：挡在那里的一整组家具拿走，连同摆在上面的东西
    const gone = [], ex0 = o.d0 + 0.05, ex1 = o.d1 - 0.05, dc = (o.d0 + o.d1) / 2;
    const inWay = (g, y0, y1, p) => { const a = X(g[2], g[6]), b = X(g[3], g[6]); return b > ex0 - p && a < ex1 + p && g[5] > y0 && g[4] < y1; };
    for (const q of m.solid) if (q[6] !== null && q[5] > 0.3 && q[4] < 1.8 && inWay([0, 0, q[0], q[1], q[2], q[3], q[6]], 0.05, 1.75, 0.12) && q[1] - q[0] < 2.4) gone.push(q);
    // 店员、顾客站的地方：跟着面前那件家具挪
    const sp = m.spot, near = (x, y) => { let b = null, bd = 1.3; for (const q of m.solid) if (q[6] !== null && q[5] > 0.6) { const dx = Math.max(q[0] - x, 0, x - q[1]), dy = Math.max(q[2] - y, 0, y - q[3]), d = Math.hypot(dx, dy); if (d < bd) { bd = d; b = q; } } return b ? b[6] : null; };
    const a = near(sp[0][0], sp[0][1]);
    o.clerk = [X(sp[0][0], a), sp[0][1], sp[0][2], sp[0][3]]; o.serve = [X(sp[1][0], a), sp[1][1]]; o.stand = sp[2].map(q => [X(q[0], null), q[1], q[2], q[3]]);
    const mid = q => ({ X0: X(q[0], q[6]), X1: X(q[1], q[6]), Y0: q[2], Y1: q[3], Z0: q[4], Z1: q[5] });
    // 窄店面里家具挤在一起，从门口走不到柜台前：拿走一组挡路的（桌子、货架），从小的试起
    if (o.sw < 6.6) {
      const base = m.solid.filter(q => !gone.includes(q) && q[5] > 0.3 && q[4] < 1.7), show = m.dsolid.filter(q => q[5] > 0.3 && q[4] < 1.7).map(mid).filter(z => z.X1 < o.d0 || z.X0 > o.d1), way = skip => this.reach(o, base.filter(q => !skip || !(q[6] === skip[6] && q[0] > skip[0] - 0.05 && q[1] < skip[1] + 0.05 && q[2] > skip[2] - 0.05 && q[3] < skip[3] + 0.05)).map(mid).concat(show));
      if (!way(null)) { const q = base.filter(q => q[6] !== null && q[6] !== a && q[1] - q[0] < 2.4).sort((u, v) => (u[1] - u[0]) * (u[3] - u[2]) - (v[1] - v[0]) * (v[3] - v[2])).find(way); if (q) gone.push(q); }
    }
    const filt = (part, disp) => {
      const out = [], I = part.idx; let at = 0;
      const drop = g => disp ? inWay(g, 0, 0.9, 0.03) : gone.some(q => q[6] === g[6] && g[2] > q[0] - 0.05 && g[3] < q[1] + 0.05 && g[4] > q[2] - 0.05 && g[5] < q[3] + 0.05);
      for (const g of part.grp) if (drop(g)) { if (g[0] > at) out.push(I.subarray(at, g[0])); at = Math.max(at, g[1]); }
      out.push(I.subarray(at));
      const n = out.reduce((a, b) => a + b.length, 0), R = new I.constructor(n); let k = 0; for (const a of out) { R.set(a, k); k += a.length; }
      return R;
    };
    const mk = (part, disp) => { const g = new T.BufferGeometry(); for (const k in part.g) g.setAttribute(k, part.g[k]); const I = filt(part, disp); if (!I.length) return null; g.setIndex(new T.BufferAttribute(I, 1)); return g; };
    S.geos = [mk(K.room, false), mk(K.disp, true), frontGeo(o, o.s, K)];
    [S.room, S.disp, S.front].forEach((q, i) => { q.has = !!S.geos[i]; if (q.has) q.geometry = S.geos[i]; });
    // 摆到位
    const B = this.M.makeBasis(this.vA.set(o.ax, 0, o.az), this.vB.set(0, 1, 0), this.vC.set(o.nx, 0, o.nz)); B.setPosition(o.ox, o.base + FLOOR, o.oz);
    for (const q of [S.room, S.disp, S.front]) { q.matrix.copy(B); q.matrixWorldNeedsUpdate = true; }
    const put = (q, x0, x1, y0, y1, z0, z1) => { q.matrix.copy(B).multiply(this.M2.set(x1 - x0, 0, 0, x0, 0, z1 - z0, 0, z0 - FLOOR, 0, 0, y1 - y0, y0, 0, 0, 0, 1)); q.matrixWorldNeedsUpdate = true; };
    for (const q of [S.mark, S.wipe]) put(q, o.w0, o.w1, -0.004, 0.7, 0, DIM.top);
    // 玻璃：门两边、门头上；门扇上的跟着门转
    const pn = (q, x0, x1, z0, z1) => { q.on = x1 - x0 > 0.06; if (q.on) { q.matrix.copy(B).multiply(this.M2.set(x1 - x0, 0, 0, x0, 0, z1 - z0, 0, z0 - FLOOR, 0, 0, -1, -0.01, 0, 0, 0, 1)); q.matrixWorldNeedsUpdate = true; } };
    pn(S.panes[0], o.w0, o.d0, o.hr, DIM.top); pn(S.panes[1], o.d1, o.w1, o.hr, DIM.top); pn(S.panes[2], o.d0, o.d1, 2.23, DIM.top); S.panes[3].on = true;
    // 柜台、冷柜的玻璃
    const gq = S.panes[4]; gq.on = !!(m.glass && m.glass.length);
    if (gq.on) {
      const P = [], N = [], I = [];
      for (const g of m.glass) {
        const V = g.slice(0, 4).map(p => [X(p[0], g[4]), p[2], p[1]]), o4 = P.length / 3, a = V[0], b1 = V[1], c1 = V[3];
        const ux = b1[0] - a[0], uy = b1[1] - a[1], uz = b1[2] - a[2], vx = c1[0] - a[0], vy = c1[1] - a[1], vz = c1[2] - a[2], nx = uz * vy - uy * vz, ny = ux * vz - uz * vx, nz = uy * vx - ux * vy, l = Math.hypot(nx, ny, nz) || 1;
        for (const v of V) { P.push(...v); N.push(nx / l, ny / l, nz / l); } I.push(o4, o4 + 2, o4 + 1, o4, o4 + 3, o4 + 2);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I);
      gq.geometry = g; gq.matrix.copy(B); gq.matrixWorldNeedsUpdate = true;
    }
    const [cx, cy] = CELL(o.k);
    u.uS.value = s; u.uLm.value = gone.length ? relit(K, gone) : K.lm; u.uLmS.value.set(m.lm[0], m.lm[1]); u.uCell.value.set(cx, cy); u.uSz.value.set(o.sw, o.H, o.D); u.uAx.value.set(o.ax, o.az, o.nx, o.nz);
    u.uCut.value.set(o.d0, o.d1, 0.86, 0); u.uWin.value.set(o.w0 + 0.03, o.w1 - 0.03, Math.max(0.02, o.hr), o.s.awn ? 2.55 : 2.97); u.uAwn.value = o.s.awn ? 1.05 : 0;
    // 碰撞：家具、两边的橱窗
    o.sol = m.solid.filter(q => !gone.includes(q)).map(mid);
    o.sol.push({ X0: -0.5, X1: o.d0 + 0.03, Y0: 0, Y1: 0.86, Z0: 0, Z1: 3.4, door: true }, { X0: o.d1 - 0.03, X1: o.sw + 0.5, Y0: 0, Y1: 0.86, Z0: 0, Z1: 3.4, door: true });
    for (const q of m.dsolid) { const z = mid(q); if (z.X1 < o.d0 || z.X0 > o.d1) { z.glass = true; o.sol.push(z); } }
    this.light(S, o, m);
    // 门扇：画的时候从街面那批里拿走
    S.leaf = leafParts(o.s, o.sw); KIT.open.add(o.f); KIT.dirty = true;
    const C = this.leaf.instanceColor.array, L = this.leafS.array;
    S.leaf.forEach((p, i) => { const c = p[6]; C.set([c.r, c.g, c.b], (S.i * 4 + i) * 3); L.set([p[7], p[8]], (S.i * 4 + i) * 2); });
    this.leaf.instanceColor.needsUpdate = this.leafS.needsUpdate = true; this.leaf.count = SLOTS * 4;
    ROOMS.push(o); (o.b.rooms || (o.b.rooms = [])).push(o);
    if (this.staff) this.staff.enter(S);
  }
  // 从门口走得到柜台前吗：10 厘米一格，人的半径 0.29 米
  reach(o, sol) {
    const g = 0.1, W = Math.ceil(o.sw / g), H = 46, seen = new Uint8Array(W * H), si = Math.round(o.serve[0] / g), sj = Math.round(o.serve[1] / g), q = [6 * W + Math.round((o.d0 + o.d1) / 2 / g)]; seen[q[0]] = 1;
    const free = (X, Y) => { if (X < 0.3 || X > o.sw - 0.3 || Y > o.D - 0.3 || (Y < 0.9 && (X < o.d0 + 0.3 || X > o.d1 - 0.3))) return false; for (const s of sol) { const dx = Math.max(s.X0 - X, 0, X - s.X1), dy = Math.max(s.Y0 - Y, 0, Y - s.Y1); if (dx * dx + dy * dy < 0.0841) return false; } return true; };
    while (q.length) {
      const e = q.pop(), i = e % W, j = (e - i) / W; if (Math.abs(i - si) < 3 && Math.abs(j - sj) < 3) return true;
      for (const [x, y] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (x > 0 && x < W && y > 5 && y < H && !seen[y * W + x]) { seen[y * W + x] = 1; if (free(x * g, y * g)) q.push(y * W + x); }
    }
    return false;
  }
  // 照在人身上的光
  light(S, o, m) {
    let av = 0; m.probe.forEach((v, i) => { if (i % 6 < 4) av += (v[0] + v[1] + v[2]) / 3 / 36; });
    const pk = clamp(0.74 / av, 0.16, 1.15);
    m.probe.forEach((v, i) => { const p = Math.floor(i / 6), d = i % 6, x = d * 3 + p % 3, y = S.i * 3 + Math.floor(p / 3), k = (y * 18 + x) * 4; for (let c = 0; c < 3; c++) this.pd[k + c] = Math.round(Math.cbrt(Math.min(1, v[c] * pk / LMAX)) * 255); this.pd[k + 3] = 255; });
    this.pt.needsUpdate = true;
    const R = U.uRoom.value, q = S.i * 12; R[q] = o.ox; R[q + 1] = o.oz; R[q + 2] = 1 / o.sw; R[q + 3] = 1 / o.D; R[q + 4] = o.ax; R[q + 5] = o.az; R[q + 6] = o.nx; R[q + 7] = o.nz; R[q + 8] = o.base; R[q + 9] = 1; R[q + 10] = 0; R[q + 11] = 1;
  }

  // ---------- 自己的家 ----------
  async fetch(key) { if (!KINDS[key]) await loadKind(key); return KINDS[key]; }
  // o：homes.js 里的一处房子（窗户那面墙的中点、朝向、楼层高）。整间屋子当普通模型画，窗外就是真的城市
  goHome(o) {
    for (const S of this.slots) if (S.shop) this.close(S);
    const K = KINDS[o.key], m = K.m, S = this.slots[0], u = S.mat.uniforms;
    Object.assign(o, { b: HOME, sw: m.W, D: m.D, H: m.H, d0: -9, d1: -9, w0: 0.05, w1: m.W - 0.05, hr: 0, open: 0, spot: m.spot, ox: o.cx - o.ax * m.W / 2, oz: o.cz - o.az * m.W / 2 });
    S.shop = o; S.fade = 1; S.sunT = 0; o.slot = S;
    const g = new T.BufferGeometry(); for (const k in K.room.g) g.setAttribute(k, K.room.g[k]); g.setIndex(new T.BufferAttribute(K.room.idx, 1));
    S.geos = [g, null, null]; [S.room, S.disp, S.front].forEach((q, i) => { q.has = !i; }); S.room.geometry = g;
    const B = this.M.makeBasis(this.vA.set(o.ax, 0, o.az), this.vB.set(0, 1, 0), this.vC.set(o.nx, 0, o.nz)); B.setPosition(o.ox, o.base + FLOOR, o.oz);
    S.room.matrix.copy(B); S.room.matrixWorldNeedsUpdate = true;
    S.panes.forEach((q, i) => { q.on = i === 0; }); const q0 = S.panes[0]; q0.matrix.copy(B).multiply(this.M2.set(m.W, 0, 0, 0, 0, m.H, 0, 0, 0, 0, -1, 0.05, 0, 0, 0, 1)); q0.matrixWorldNeedsUpdate = true;
    const [cx, cy] = CELL(o.key === 'h_loft' ? 25 : 18), w = m.win;
    u.uS.value = 1; u.uLm.value = K.lm; u.uLmS.value.set(m.lm[0], m.lm[1]); u.uCell.value.set(cx, cy); u.uSz.value.set(m.W, m.H, m.D); u.uAx.value.set(o.ax, o.az, o.nx, o.nz);
    u.uCut.value.set(-9, -9, 0, 0); u.uAwn.value = 0; [u.uWin, u.uWinB, u.uWinC].forEach((v, i) => { if (w[i]) v.value.fromArray(w[i]); else v.value.set(-9, -9, 0, 0); });
    const box = q => ({ X0: q[0], X1: q[1], Y0: q[2], Y1: q[3], Z0: q[4], Z1: q[5] });
    o.sol = m.solid.map(box); o.sol.push({ X0: -0.5, X1: m.W + 0.5, Y0: -0.4, Y1: 0.17, Z0: 0, Z1: m.H, door: true });
    this.light(S, o, m); ROOMS.push(o); this.homeOn = o; HOME.rooms[0] = o;
    if (o.cut) { U.uHomeP.value.set(o.ox, o.oz, o.ax, o.az); U.uHomeQ.value.set(m.W, m.D, o.base, m.H); U.uHomeE.value = o.cut; }
    const c = [toWorld(o, 0, 0), toWorld(o, m.W, m.D)]; Object.assign(HOME, { x0: Math.min(c[0][0], c[1][0]), x1: Math.max(c[0][0], c[1][0]), z0: Math.min(c[0][1], c[1][1]), z1: Math.max(c[0][1], c[1][1]), y0: o.base, h: o.base + m.H });
  }
  leaveHome() {
    const o = this.homeOn; if (!o) return;
    U.uHomeQ.value.x = 0;
    const S = o.slot; ROOMS.splice(ROOMS.indexOf(o), 1); o.slot = null; S.shop = null; this.homeOn = null; this.cur = null; this.in = 0; U.uRoom.value[S.i * 12 + 11] = 0;
    for (const q of [S.room, S.panes[0]]) q.visible = false;
    S.room.geometry = this.blank; const g = S.geos[0]; for (const k of Object.keys(g.attributes)) g.deleteAttribute(k); g.dispose();
    for (const k of ['uWinB', 'uWinC']) S.mat.uniforms[k].value.set(-9, -9, 0, 0);
    const K = KINDS[o.key]; if (K) { K.lm.dispose(); delete KINDS[o.key]; }
  }
  close(S) {
    const o = S.shop;
    if (this.staff) this.staff.leave(S);
    ROOMS.splice(ROOMS.indexOf(o), 1); o.b.rooms.splice(o.b.rooms.indexOf(o), 1); if (!o.b.rooms.length) o.b.rooms = null;
    KIT.open.delete(o.f); KIT.dirty = true; o.slot = null; S.shop = null; U.uRoom.value[S.i * 12 + 11] = 0;
    for (const q of [S.room, S.disp, S.front, S.mark, S.wipe, ...S.panes]) q.visible = false;
    // 顶点数据是同一种店共用的，别跟着删掉
    [S.room, S.disp, S.front].forEach((q, i) => { const g = S.geos[i]; q.geometry = this.blank; if (!g) return; if (i < 2) for (const k of Object.keys(g.attributes)) g.deleteAttribute(k); g.dispose(); });
    if (S.panes[4].geometry !== this.quad) { S.panes[4].geometry.dispose(); S.panes[4].geometry = this.quad; }
    const z = this.M.makeScale(0, 0, 0); for (let i = 0; i < 4; i++) this.leaf.setMatrixAt(S.i * 4 + i, z); this.leaf.instanceMatrix.needsUpdate = true;
  }
  // 有没有人在里面（玩家、追进来的警察）：有人就不能关
  busy(S) { return this.cur === S.shop || (this.staff && this.staff.busy(S)); }

  update(dt) {
    const G = this.G, p = G.playerPos, foot = !G.playerCar;
    if (this.homeOn) { this.cur = roomOf(p.x, p.z) === this.homeOn ? this.homeOn : null; this.in = damp(this.in, 1, 5, dt); return; }
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.2;
      const c = G.camera.position, cand = [];
      for (const o of this.shops) {
        if (!KINDS[o.key]) continue;
        // 离店面这条线段多远（人和镜头取近的）
        const f = (x, z) => { const dx = x - o.ox, dz = z - o.oz, X = dx * o.ax + dz * o.az, Y = dx * o.nx + dz * o.nz, e = Math.max(-X, 0, X - o.sw); return Y > 0 ? (Y < o.D && e === 0 ? 0 : 99) : Math.hypot(e, Y); };
        const d = Math.min(f(p.x, p.z), f(c.x, c.z)); o.dist = d;
        if (d < (o.slot ? OFF : ON)) cand.push(o);
      }
      cand.sort((a, b) => a.dist - (a.slot ? 2 : 0) - b.dist + (b.slot ? 2 : 0));
      const want = new Set(cand.slice(0, SLOTS));
      for (const S of this.slots) if (S.shop && !want.has(S.shop) && !this.busy(S)) this.close(S);
      for (const o of want) if (!o.slot) { const S = this.slots.find(q => !q.shop); if (S) this.open(S, o); }
    }
    // 人在哪间屋里；自己在的那间排在最前面（墙角两家店的房间会叠在一起）
    const was = this.cur, q = foot && ROOMS.length ? roomOf(p.x, p.z) : null;
    this.cur = q && p.y < q.base + 2.5 ? q : null;
    if (this.cur && this.cur !== was) { for (const L of [ROOMS, this.cur.b.rooms]) { L.splice(L.indexOf(this.cur), 1); L.unshift(this.cur); } }
    { const sm = this.cur && !this.cur.hall; this.in = damp(this.in, sm ? 1 : 0, sm ? 5 : 4, dt); }      // 小屋子里镜头拉近；名车馆够大，不用
    // 门：有人走近就开
    for (const S of this.slots) {
      const o = S.shop; if (!o) continue;
      let near = 9;
      for (const ch of G.chars) { if (!ch.visible || ch.state === 'seated' || Math.abs(ch.x - o.x) > 3 || Math.abs(ch.z - o.z) > 3 || (ch.kind === 'ped' && ch.state === 'walk' && !ch.out)) continue; const d = Math.hypot(ch.x - o.x, ch.z - o.z); if (ch.out && d > 2.4 && !roomOf(ch.x, ch.z)) ch.out = false; near = Math.min(near, d); }
      const to = near < 1.9 ? 1 : 0, was = o.open;
      o.open = clamp(o.open + (to > o.open ? dt / 0.42 : -dt / 0.8), 0, 1);
      if (was === 0 && o.open > 0) this.chime(o);
      S.fade = Math.min(1, S.fade + dt / 0.35);
    }
    if (this.staff) this.staff.update(dt);
  }
  chime(o) {
    const s = this.G.sfx, d = Math.sqrt(d2(this.G.playerPos.x, this.G.playerPos.z, o.x, o.z)); if (!s.ready || d > 8) return;
    const v = 0.05 * (1 - d / 9); s.burst(700, 0.16, v * 1.6, 'bandpass'); s.tone(1318, 0.5, v, 'sine', 0.12); s.tone(1047, 0.8, v, 'sine', 0.3);
  }

  // ---------- 每帧画之前 ----------
  view(dt, cam) {
    const G = this.G, c = cam.position, u = U, night = u.uNight.value, day = 1 - night;
    const li = damp(this.li === undefined ? 0 : this.li, this.in, 3, dt); this.li = li;
    let dirty = false;
    for (const S of this.slots) {
      const o = S.shop; if (!o) continue;
      const [X, Y] = toLocal(o, c.x, c.z), mine = this.cur === o && Y > 0.02, inBox = X > 0 && X < o.sw && Y > 0.02 && Y < o.D && c.y < o.base + o.H && c.y > o.base, solid = mine || (inBox && !this.cur), front = !solid && Y < 0.02 && S.fade > 0;
      S.room.visible = S.room.has && (solid || front); S.disp.visible = S.disp.has && (solid || front); S.front.visible = solid || front;
      S.mark.visible = S.wipe.visible = front; S.mark.material.uniforms.uFade.value = S.fade * 1.001;
      S.mat.stencilWrite = !solid;
      for (const q of S.panes) q.visible = q.on && (solid || (front && S.fade >= 1));
      // 白天屋里没有外面亮；人进去以后眼睛适应了，看着就亮起来
      const lit = ((0.42 + 0.58 * night) * (1 - li) + li * (0.42 + 0.58 * night + 0.55 * day)) * (o.home ? 0.78 : 1), m = S.mat.uniforms;
      m.uLit.value = lit; u.uRoom.value[S.i * 12 + 9] = lit;
      // 太阳：换到局部坐标；对面楼挡没挡着，隔一会儿查一次
      const s = u.uSunDir.value;
      m.uSunL.value.set(s.x * o.ax + s.z * o.az, s.x * o.nx + s.z * o.nz, s.y);
      if ((S.sunT = (S.sunT || 0) - dt) <= 0) { S.sunT = 1.5 + Math.random(); S.sun = m.uSunL.value.y < -0.02 && s.y > 0.02 && rayHit(o.ox + o.ax * o.sw / 2 - o.nx * (o.home ? 1.6 : 0.6), o.base + 1.6, o.oz + o.az * o.sw / 2 - o.nz * 0.6, s.x, s.y, s.z, 220) >= 219 ? 1 : 0; }
      if (!S.sun) m.uSunL.value.y = 1;
      if (o.home) continue;
      // 门扇转到的角度
      const e = o.open * o.open * (3 - 2 * o.open);
      if (S.ang !== e || S.angO !== o) { S.ang = e; S.angO = o; this.swing(S, o, e * 1.5); dirty = true; }
    }
    if (dirty) this.leaf.instanceMatrix.needsUpdate = true;
    this.leaf.visible = !this.homeOn && this.slots.some(S => S.shop);
  }
  swing(S, o, th) {
    // 沿墙方向 A（along 增大）、朝外 N；合页在 along 小的那一边，往屋里开
    const f = o.f, [x0, z0] = frontPt(f.b, f.fid, f.a0, 0), [x1, z1] = frontPt(f.b, f.fid, f.a0 + 1, 0), Ax = x1 - x0, Az = z1 - z0, Nx = -o.nx, Nz = -o.nz, h = doorAt(o.s, o.sw) + 0.035, c = Math.cos(th), s = Math.sin(th);
    const ax = Ax * c - Nx * s, az = Az * c - Nz * s, nx = Ax * s + Nx * c, nz = Az * s + Nz * c, sg = ax * nz - az * nx > 0 ? 1 : -1;      // sg：左右手系摆正
    const hx = x0 + Ax * h, hz = z0 + Az * h, M = this.M;
    S.leaf.forEach((p, i) => {
      const a = (p[0] + p[1]) / 2 - h, n = (p[2] + p[3]) / 2, w = p[1] - p[0], t = p[3] - p[2];
      M.set(ax * w * sg, 0, nx * t, hx + ax * a + nx * n, 0, p[5] - p[4], 0, o.base + p[4], az * w * sg, 0, nz * t, hz + az * a + nz * n, 0, 0, 0, 1);
      this.leaf.setMatrixAt(S.i * 4 + i, M);
    });
    const q = S.panes[3], a0 = 0.07, w = 0.79; q.matrix.set(ax * w * -sg, 0, nx, hx + ax * (sg > 0 ? a0 + w : a0) + nx * 0.02, 0, 1.93, 0, o.base + 0.24, az * w * -sg, 0, nz, hz + az * (sg > 0 ? a0 + w : a0) + nz * 0.02, 0, 0, 0, 1); q.matrixWorldNeedsUpdate = true;
  }
}
export { toWorld, toLocal, roomOf };
