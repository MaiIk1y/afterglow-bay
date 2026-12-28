// 人物渲染：连续蒙皮的写实人体。每套衣服、每个头、每顶帽子各一个实例化网格（近、中、远三档），
// 所有人的骨骼矩阵、配色放在一张浮点贴图里，一个人占一行；顶点着色器按行取矩阵做蒙皮，CPU 不碰顶点。
import { charMat, U } from '../materials.js';
import { makeRig, poseChar, NB, FEET } from './pose.js';
import { fullLook, PAT } from './looks.js';
import { BODIES, HEADS, HATS, RANGE } from './data/index.js';
const T = window.THREE;

// ---------- 读数据 ----------
function unpack(d, uv) {
  const s = atob(d.b), u8 = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i);
  const buf = u8.buffer;
  d.b = '';   // 解码完就不留文本了，省内存
  return d.lod.map(({ n, i, o }) => {
    const g = new T.InstancedBufferGeometry();
    const at = (A, off, size, norm) => new T.BufferAttribute(new A(buf, off, n * size), size, norm);
    g.setAttribute('position', at(Int16Array, o, 4, true)); o += n * 8;
    g.setAttribute('normal', at(Int8Array, o, 4, true)); o += n * 4;
    g.setAttribute('aBone', at(Uint8Array, o, 4, false)); o += n * 4;
    g.setAttribute('aWgt', at(Uint8Array, o, 4, true)); o += n * 4;
    g.setAttribute('aMisc', at(Uint8Array, o, 4, false)); o += n * 4;
    if (uv) { g.setAttribute('uv', at(Uint16Array, o, 2, true)); o += n * 4; }
    g.setIndex(new T.BufferAttribute(new Uint16Array(buf, o, i), 1));
    g.userData.tris = i / 3;
    return g;
  });
}
const texture = (name, srgb) => new Promise(res => {
  const t = new T.Texture(), im = new Image();
  t.flipY = false; t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter;
  im.onload = () => { t.image = im; t.needsUpdate = true; res(t); };
  im.onerror = () => { console.warn('人物贴图没载入：' + name); res(t); };
  im.src = new URL('./data/' + name, import.meta.url).href;
});
const [faceTex, hairTex] = await Promise.all([texture('face.jpg'), texture('hair.png')]);

// ---------- 骨骼贴图：每行 22 根骨头 × 3 + 12 种颜色 + 参数 + 手（握多紧、手腕位置和手的大小） ----------
const COLS = 82, PAL = NB * 3, PAR = 78;

const SKIN_V = `
attribute vec4 aBone; attribute vec4 aWgt; attribute vec4 aMisc; attribute float iRow;
uniform highp sampler2D uRows;
varying float vCut; varying vec2 vUvP;
#define ROW(c) texelFetch(uRows, ivec2(c, row_), 0)`;
const SKIN_M = `
int row_ = int(iRow + 0.5);
vec4 k0_ = vec4(0.0), k1_ = vec4(0.0), k2_ = vec4(0.0);
for (int i_ = 0; i_ < 4; i_++) {
  float w_ = aWgt[i_];
  if (w_ > 0.0) { int c_ = int(aBone[i_] + 0.5) * 3; k0_ += w_ * ROW(c_); k1_ += w_ * ROW(c_ + 1); k2_ += w_ * ROW(c_ + 2); }
}
vec4 par_ = ROW(${PAR}), par2_ = ROW(${PAR + 1});
vec3 rest_ = position * ${RANGE.toFixed(4)};
#ifdef PHEAD
rest_ += par_.xyz;
vCut = par_.w > 0.0 && abs(aMisc.x - 8.0) < 0.5 ? par_.w + 0.24 * rest_.z - rest_.y : 1.0;
vUvP = uv;
#else
vCut = 1.0; vUvP = vec2(0.0);
#endif
vec3 rn_ = normal;
#ifndef PHEAD
{
  // 手指整只手只有一根骨头，张开的。这里把四根手指绕着掌心卷起来：握拳、握枪、抓方向盘
  float hw_ = 0.0, sd_ = 0.0;
  for (int i_ = 0; i_ < 4; i_++) { if (abs(aBone[i_] - 9.0) < 0.5) { hw_ += aWgt[i_]; sd_ = -1.0; } else if (abs(aBone[i_] - 13.0) < 0.5) { hw_ += aWgt[i_]; sd_ = 1.0; } }
  if (hw_ > 0.7) {
    vec4 gp_ = ROW(80), hj_ = ROW(81);
    float g_ = sd_ > 0.0 ? gp_.y : gp_.x;
    if (g_ > 0.01) {
      vec3 mx_ = vec3(sd_, 1.0, 1.0), F_ = vec3(0.197, -0.954, 0.2225) * mx_, N_ = vec3(0.920, 0.102, -0.377) * mx_, T_ = vec3(0.338, 0.279, 0.899) * mx_, J_ = hj_.xyz * mx_;
      vec3 d_ = (rest_ - J_) / hj_.w, q_ = vec3(dot(d_, F_), dot(d_, N_), dot(d_, T_)), n_ = vec3(dot(normal, F_), dot(normal, N_), dot(normal, T_)), o_ = q_, m_ = n_;
      if (q_.z > 0.027) {
        // 大拇指：握拳时横过来压在手指外面
        float w_ = smoothstep(0.035, 0.075, q_.x) * gp_.z, a_ = 1.12 * w_, c_ = cos(a_), s_ = sin(a_); vec3 b_ = vec3(0.045, 0.008, 0.030), k_ = normalize(cross(vec3(0.985, 0.14, 0.10), vec3(0.45, 0.52, -0.68))), v_ = q_ - b_;
        o_ = b_ + v_ * c_ + cross(k_, v_) * s_ + k_ * dot(k_, v_) * (1.0 - c_); m_ = n_ * c_ + cross(k_, n_) * s_ + k_ * dot(k_, n_) * (1.0 - c_);
      } else {
        float f0_ = 0.088 + 0.35 * min(q_.z, 0.015), s_ = q_.x - f0_;
        if (s_ > 0.0) {
          float r_ = mix(0.0245, 0.0200, gp_.z), al_ = atan(13.2 * s_), t_ = min((q_.y - 6.6 * s_ * s_) * cos(al_), r_ * 0.75), th_ = (s_ + t_ * sin(al_)) / r_, e_ = th_ - al_;
          o_ = vec3(f0_ + (r_ - t_) * sin(th_), r_ - (r_ - t_) * cos(th_), q_.z); m_ = vec3(n_.x * cos(e_) - n_.y * sin(e_), n_.x * sin(e_) + n_.y * cos(e_), n_.z);
        }
      }
      q_ = mix(q_, o_, g_); n_ = normalize(mix(n_, m_, g_));
      rest_ = J_ + (F_ * q_.x + N_ * q_.y + T_ * q_.z) * hj_.w; rn_ = F_ * n_.x + N_ * n_.y + T_ * n_.z;
    }
  }
}
#endif`;
const SKIN_P = 'transformed = vec3(dot(k0_, vec4(rest_, 1.0)), dot(k1_, vec4(rest_, 1.0)), dot(k2_, vec4(rest_, 1.0)));';

// 皮肤：明暗交界处透出一点红（皮下散射），油光不强
const SKIN_F = `
{ float nl_ = dot(normalize(vWN), uSunDir);
  float wr_ = clamp((nl_ + 0.34) / 1.34, 0.0, 1.0) - clamp(nl_, 0.0, 1.0);
  glow += C * vec3(1.0, 0.40, 0.24) * uSunC * wr_ * 0.10 * vAO;
  rough_ = 0.50; }`;
const COMMON_F = `
uniform sampler2D uTex;
varying float vCut; varying vec2 vUvP; varying vec3 vRest; varying vec3 vRN; varying float vAO;
FLATV float vReg; FLATV vec4 vCol; FLATV vec4 vAcc;
vec3 dec_(vec3 c){ return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }`;

// 衣服和身体：按区域给颜色和质感，花纹按静止姿势下的位置画（不会跟着动作滑动）
const BODY_F = `
int R = int(vReg + 0.5);
vec3 C = vCol.rgb, p = vRest;
int pat = int(floor(vCol.w + 0.01));
float px_ = length(fwidth(p));                                  // 一个像素有多大（米）
float fine = clamp(1.4 - px_ / 0.0035, 0.0, 1.0);
bool sideF = abs(vRN.x) > 0.72;
float u_ = sideF ? p.z : p.x;
if (R == 0 || (R == 11 && pat == 0)) { ${SKIN_F} C *= 0.95 + 0.10 * vn(p.xy * 60.0 + p.z * 40.0); }
else if (R == 7) { metal_ = 0.9; rough_ = 0.32; }
else if (R == 3) { rough_ = 0.58; C *= 0.93 + 0.14 * vn(p.xz * 50.0); }
else if (R == 4) { rough_ = 0.82; C *= 0.80 + 0.2 * smoothstep(0.0, 0.012, p.y); }
else if (R == 6) { rough_ = 0.42; }
else {
  rough_ = 0.93;
  float slub = vn(vec2(u_ * 330.0, p.y * 330.0)) - 0.5;
  C *= 0.95 + 0.10 * vn(vec2(u_ * 9.0, p.y * 7.0));
  if (pat == 1) { float s_ = abs(fract(p.y / 0.052) - 0.5); C = mix(C, vAcc.rgb, 1.0 - smoothstep(0.13, 0.13 + px_ * 22.0 + 0.01, s_)); }
  else if (pat == 2) {
    vec2 q_ = abs(fract(vec2(u_, p.y) / 0.058) - 0.5), a_ = 1.0 - smoothstep(vec2(0.15), vec2(0.17) + px_ * 20.0, q_), t_ = 1.0 - smoothstep(vec2(0.02), vec2(0.03) + px_ * 20.0, abs(q_ - 0.33));
    C = mix(C, vAcc.rgb, 0.36 * (a_.x + a_.y) + 0.22 * max(t_.x, t_.y));
  }
  else if (pat == 3) { C *= 1.0 + 0.55 * (vn(vec2(u_ * 520.0, p.y * 190.0)) - 0.5) * fine; C = mix(C, vec3(dot(C, vec3(0.33))) * 1.15, 0.25); }
  else if (pat == 4) {
    // 胸前图案：一轮落在海面上的太阳（自己画的几何图形）
    vec2 q_ = vec2(p.x, p.y - vAcc.w + 0.265) / 0.078; float r_ = length(q_), e_ = px_ / 0.078 + 0.01;
    float cut_ = q_.y < 0.0 ? smoothstep(0.30 - e_, 0.30 + e_, abs(fract(q_.y * 4.2) - 0.5) + 0.02 - q_.y * 0.22) : 0.0;
    float d_ = (1.0 - smoothstep(1.0 - e_, 1.0 + e_, r_)) * (1.0 - cut_) * step(0.35, vRN.z);
    C = mix(C, vAcc.rgb, 0.9 * d_);
  }
  else if (pat == 5) { float s_ = abs(p.x) - 0.155 + (vAcc.w - p.y) * 0.18; C = mix(C, vAcc.rgb, smoothstep(-px_ * 0.7 - 0.001, px_ * 0.7 + 0.001, s_)); }
  else if (pat == 6) { float s_ = abs(fract(u_ / 0.017) - 0.5); C = mix(C, vAcc.rgb, 0.55 * (1.0 - smoothstep(0.06, 0.09 + px_ * 45.0, s_)) * clamp(1.0 - px_ * 90.0, 0.0, 1.0)); }
  else if (pat == 7) { vec2 q_ = vec2(u_, p.y) / 0.034; q_.x += 0.5 * mod(floor(q_.y), 2.0); float r_ = length(fract(q_) - 0.5); C = mix(C, vAcc.rgb, 0.85 * (1.0 - smoothstep(0.17, 0.20 + px_ * 25.0, r_))); }
  else if (pat == 8) {
    // 牛仔布：竖向的粗细纱，大腿前面和臀部洗得发白
    float v_ = vn(vec2(u_ * 420.0, p.y * 55.0)) * 0.6 + vn(vec2(u_ * 150.0, p.y * 16.0)) * 0.4;
    C *= 0.84 + 0.32 * v_ * mix(0.7, 1.0, fine);
    if (R == 2) { float leg_ = 1.0 - smoothstep(0.05, 0.085, abs(abs(p.x) - 0.10)); float f_ = smoothstep(0.35, 0.9, vRN.z) * leg_ * smoothstep(0.32, 0.55, p.y) * (1.0 - smoothstep(0.66, 0.88, p.y)); C = mix(C, C * 1.75 + 0.012, f_ * 0.55); }
    rough_ = 0.88;
  }
  if (R == 11) rough_ = 0.75;
  bumpW = (vec3(slub, vn(vec2(p.y * 330.0, u_ * 330.0)) - 0.5, 0.0)) * 0.22 * fine;
  // 布料边缘的绒感
  float rim_ = pow(1.0 - clamp(dot(normalize(vWN), normalize(uCam - vWP)), 0.0, 1.0), 3.0);
  glow += C * uSkyH * rim_ * 0.10 * vAO * (1.0 - uNight);
}
C *= vAO * (gl_FrontFacing ? 1.0 : 0.5);
diffuseColor.rgb = C;`;

const HEAD_F = `
if (vCut < 0.0) discard;
int R = int(vReg + 0.5);
vec3 X_ = dec_(texture2D(uTex, vUvP).rgb) * 1.25;
vec3 C = vCol.rgb * X_;
if (R == 0) { ${SKIN_F} rough_ = 0.46; }
else if (R == 10) { C = X_ * 0.92; rough_ = 0.10; }
else if (R == 8) { rough_ = 0.62; }
C *= vAO;
diffuseColor.rgb = C;`;

const HAIR_F = `
if (vCut < 0.0) discard;
vec4 X_ = texture2D(uTex, vUvP);
vec3 C = (int(vReg + 0.5) == 6 ? vec3(0.010, 0.008, 0.008) : vCol.rgb * (X_.r * 1.45)) * vAO;
float a_ = X_.a;
diffuseColor.a = clamp((a_ - 0.42) / max(fwidth(a_), 0.02) + 0.5, 0.0, 1.0);
if (diffuseColor.a < 0.02) discard;
// 发丝方向上拉长的高光：把法线沿着发片横向摆一点
vec3 tg_ = normalize(dFdx(vWP) * dFdy(vUvP.y) - dFdy(vWP) * dFdx(vUvP.y) + 1e-7);
bumpW = tg_ * (X_.g - 0.5) * 0.9;
rough_ = 0.46;
diffuseColor.rgb = C;`;

function skinned(key, frag, params, defs, tex, rows) {
  const m = charMat(Object.assign({ vertexColors: false, side: T.DoubleSide }, params)), base = m.onBeforeCompile;
  m.defines = Object.assign({}, m.defines, defs);
  m.onBeforeCompile = sh => {
    base(sh);
    sh.uniforms.uRows = rows; if (tex) sh.uniforms.uTex = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', `${SKIN_V}
varying vec3 vRest; varying vec3 vRN; varying float vAO; FLATV float vReg; FLATV vec4 vCol; FLATV vec4 vAcc;
void main() {`)
      .replace('#include <beginnormal_vertex>', `${SKIN_M}
vReg = aMisc.x; vAO = aMisc.y / 200.0; vRest = rest_; vRN = normal; vAcc = par2_;
vCol = ROW(${PAL} + int(aMisc.x + 0.5));
vec3 objectNormal = normalize(vec3(dot(k0_.xyz, rn_), dot(k1_.xyz, rn_), dot(k2_.xyz, rn_)));`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
${SKIN_P}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `${COMMON_F}
void main() {`)
      .replace('float lampK = 1.0;', `float lampK = 1.0;
{ ${frag} }`);
    // 头发：法线统一朝外，不按正反面翻
    if (defs.PHAIR) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('normal = normal * faceDirection;', ''));
  };
  m.customProgramCacheKey = () => key;
  // 影子：同样的蒙皮；头发按贴图的透明裁
  const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide });
  d.defines = Object.assign({}, d.defines, defs);
  d.onBeforeCompile = sh => {
    sh.uniforms.uRows = rows; if (tex) sh.uniforms.uTex = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('void main() {', `${SKIN_V}
void main() {`).replace('#include <begin_vertex>', `#include <begin_vertex>
${SKIN_M}
${SKIN_P}`);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform sampler2D uTex; varying float vCut; varying vec2 vUvP;
void main() {
if (vCut < 0.0) discard;
#ifdef PHAIR
if (texture2D(uTex, vUvP).a < 0.4) discard;
#endif`);
  };
  d.customProgramCacheKey = () => key + '-depth';
  m.userData.depth = d;
  return m;
}

// 接地阴影：每只脚底下一小块、身子底下一大块柔和的暗斑，人才"踩"在地上（低画质没有影子时也有）
function footShadow(max) {
  const g = new T.InstancedBufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  const a = new T.InstancedBufferAttribute(new Float32Array(max * 12), 4), b = new T.InstancedBufferAttribute(new Float32Array(max * 12), 4);
  a.setUsage(T.DynamicDrawUsage); b.setUsage(T.DynamicDrawUsage);
  g.setAttribute('iPos', a); g.setAttribute('iDir', b); g.instanceCount = 0;
  const m = new T.Mesh(g, new T.ShaderMaterial({
    uniforms: { fogNear: U.fogNear, fogFar: U.fogFar },
    vertexShader: `
attribute vec4 iPos; attribute vec4 iDir;
varying vec3 vQ; varying float vD;
void main(){
  vQ = vec3(position.xz, iPos.w);
  vec3 w = iPos.xyz + vec3(iDir.y, 0.0, -iDir.x) * position.x * iDir.z + vec3(iDir.x, 0.0, iDir.y) * position.z * iDir.w;
  vec4 mv = viewMatrix * vec4(w, 1.0);
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform float fogNear; uniform float fogFar;
varying vec3 vQ; varying float vD;
void main(){
  float r = dot(vQ.xy, vQ.xy);
  if (r > 1.0) discard;
  float a = (1.0 - r); a *= a * vQ.z * (1.0 - smoothstep(fogNear, fogFar, vD));
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`,
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  }));
  m.frustumCulled = false; m.renderOrder = 1; m.visible = false; m.matrixAutoUpdate = false;
  return m;
}
const lin = hex => new T.Color(hex).convertSRGBToLinear();
export class People {
  constructor(scene, max = 150) {
    this.max = max;
    const data = (this.data = new Float32Array(COLS * max * 4));
    const tex = (this.tex = new T.DataTexture(data, COLS, max, T.RGBAFormat, T.FloatType));
    tex.minFilter = tex.magFilter = T.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    const rows = { value: tex };
    const body = skinned('pbody', BODY_F, {}, {}, null, rows);
    const head = skinned('phead', HEAD_F, {}, { PHEAD: 1 }, faceTex, rows);
    const hair = skinned('phair', HAIR_F, { alphaToCoverage: true }, { PHEAD: 1, PHAIR: 1 }, hairTex, rows);
    const hatM = skinned('phat', BODY_F, {}, { PHEAD: 1 }, null, rows);
    this.meshes = [];
    const mk = (g, mat) => {
      const m = new T.Mesh(g, mat);
      m.rows = new Float32Array(max); m.n = 0;
      const a = new T.InstancedBufferAttribute(m.rows, 1); a.setUsage(T.DynamicDrawUsage);
      g.setAttribute('iRow', a); g.instanceCount = 0;
      m.customDepthMaterial = mat.userData.depth;
      m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; m.matrixAutoUpdate = false; m.renderOrder = 3;      // 在店里的房间之后画
      scene.add(m); this.meshes.push(m);
      return m;
    };
    this.bodies = {}; this.heads = {}; this.hats = { m: {}, f: {} };
    for (const [k, d] of Object.entries(BODIES)) this.bodies[k] = { rig: makeRig(d.j), lod: unpack(d, false).map(g => mk(g, body)) };
    for (const [k, d] of Object.entries(HEADS)) { const [f, h, m, r] = unpack(d, true); this.heads[k] = { j: d.j, near: [mk(f, head), mk(h, hair)], lod: [null, mk(m, head), mk(r, head)] }; }
    for (const s of ['m', 'f']) for (const k of ['cop', 'cap', 'beanie']) this.hats[s][k] = unpack(HATS[s][k], false).map(g => mk(g, hatM));
    this.blob = footShadow(max); scene.add(this.blob);
    this.free = [];
    for (let i = max - 1; i >= 0; i--) this.free.push(i);
    this.fr = new T.Frustum(); this.pm = new T.Matrix4(); this.sp = new T.Sphere(); this.t = 0;
  }
  // 载入时预热：头发、帽子这些材质连同投影用的先编译好
  warm(on) { for (const m of this.meshes) m.visible = on; }
  alloc(ch) {
    if (ch.slot >= 0) return true;
    if (!this.free.length) return false;
    ch.slot = this.free.pop();
    this.paint(ch);
    return true;
  }
  release(ch) {
    if (ch.slot < 0) return;
    this.free.push(ch.slot);
    ch.slot = -1;
  }
  ground(ch, n) {
    const g = this.blob.geometry.attributes, a = g.iPos.array, b = g.iDir.array, F = FEET, s = ch.hs, y = ch.y + 0.012;
    for (let k = 0; k < 2; k++) {
      const o = k * 6, up = 1 - F[o + 5] / 0.22;
      if (up <= 0) continue;
      const i = n++ * 4;
      a[i] = F[o]; a[i + 1] = y; a[i + 2] = F[o + 2]; a[i + 3] = 0.72 * up * up;
      b[i] = F[o + 3]; b[i + 1] = F[o + 4]; b[i + 2] = 0.105 * s; b[i + 3] = 0.21 * s;
    }
    const i = n++ * 4, l = Math.abs(ch.fall) > 0.8, hx = Math.sin(ch.h), hz = Math.cos(ch.h), q = l ? -0.85 * s : 0;
    a[i] = l ? ch.x + hx * q : (F[0] + F[6]) / 2; a[i + 1] = y; a[i + 2] = l ? ch.z + hz * q : (F[2] + F[8]) / 2; a[i + 3] = l ? 0.5 : 0.30;
    b[i] = hx; b[i + 1] = hz; b[i + 2] = (l ? 0.36 : 0.40) * s; b[i + 3] = (l ? 0.95 : 0.36) * s;
    return n;
  }
  // 换外观：把 12 种颜色、花纹、头和帽子的位置算好存在人身上，每帧直接抄进贴图
  paint(ch) {
    const L = (ch.look = fullLook(ch.look)), B = this.bodies[L.outfit] || this.bodies[L.female ? 'f_tee' : 'm_tee'], H = this.heads[L.head];
    const sx = L.head[0], q = (ch.ink = new Float32Array(16 * 4));
    const sole = L.shoes === 0x111113 || L.outfit === 'm_suit' ? 0x141312 : L.outfit === 'm_shirt' ? 0x2a211a : L.sole ?? (/m_|f_tee|f_shorts|f_jacket/.test(L.outfit) ? 0xdedcd4 : 0x3a2f28);
    const pal = [[L.skin], [L.shirt, L.pat], [L.pants, L.pat2], [L.shoes], [sole], [L.acc, L.pat3], [L.belt], [0xb4b2ac], [L.hair], [L.hatC], [0xffffff], L.tights ? [L.tights, 'heather'] : [L.skin]];
    pal.forEach(([c, p], i) => { const k = lin(c ?? 0x808080); q[i * 4] = k.r; q[i * 4 + 1] = k.g; q[i * 4 + 2] = k.b; q[i * 4 + 3] = PAT[p] || 0; });
    if (L.cop) q.set([0.52, 0.42, 0.16, 0], 7 * 4);
    // 头按脖子对齐到这套衣服的身体上；戴帽子时帽檐以上的头发不画
    const jb = B.rig.J, jh = H.j[4], o = 12 * 4;
    const dx = jb[12] - jh[0], dy = jb[13] - jh[1], dz = jb[14] - jh[2], line = HATS[sx].line;
    q[o] = dx; q[o + 1] = dy; q[o + 2] = dz; q[o + 3] = L.hat ? line[0] + dy - 0.24 * dz + 0.006 : 0;
    const a = lin(L.accent);
    q[o + 4] = a.r; q[o + 5] = a.g; q[o + 6] = a.b; q[o + 7] = jb[13];
    q[60] = jb[39]; q[61] = jb[40]; q[62] = jb[41]; q[63] = L.female ? 0.82 : 1;     // 右手腕的位置（左手镜像）、手的大小
    ch.body = B; ch.head = H; ch.hat = L.hat ? this.hats[sx][L.hat] : null;
    ch.hs = L.female ? L.height / 0.925 : L.height;
  }
  // 每帧：只算看得见的人；按离镜头的远近选精度
  render(chars, cam) {
    const now = performance.now() * 0.001, dt = Math.min(0.1, Math.max(0, now - this.t)); this.t = now;
    const fr = this.fr, bs = this.sp, D = this.data;
    for (const m of this.meshes) m.n = 0;
    let zoom = 1;
    if (cam) { fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); zoom = Math.tan(cam.fov * Math.PI / 360) / 0.6; }
    let n = 0, nb = 0;
    for (const ch of chars) {
      ch.gunOn = false;
      if (ch.slot < 0 || !ch.visible || ch.hideBody || n >= this.max) continue;
      const seated = ch.state === 'seated' && ch.car, o = seated ? ch.car : ch;
      let d = 5;
      if (cam) {
        bs.center.set(o.x, (o.y || 0) + 1, o.z); bs.radius = 5;
        // 大船的驾驶台离船的中心很远：按人坐的地方算
        if (seated && o.isBoat && o.t.seat) { const st = o.t.seat, s = Math.sin(o.h), c = Math.cos(o.h); bs.center.set(o.x + st.x * c + st.z * s, o.y + st.y + 0.4, o.z - st.x * s + st.z * c); bs.radius = 2.2; }
        d = cam.position.distanceTo(bs.center);
        if (d > 170 || !fr.intersectsSphere(bs)) continue;
        d *= zoom;
      }
      // 换精度时留一点余量，免得站在分界线上来回跳
      const was = ch.lod ?? 1;
      const lod = (ch.lod = d < (was === 0 ? 11 : 9.5) ? 0 : d < (was === 2 ? 30 : 33) ? 1 : 2);
      const row = n++, off = row * COLS * 4;
      poseChar(ch, ch.body, D, off, now, dt);
      D.set(ch.ink, off + PAL * 4);
      const A = ch.anim, h = off + 320; D[h] = A.gl; D[h + 1] = A.gr; D[h + 2] = A.fold;
      if (!seated && ch.grounded && d < 70) nb = this.ground(ch, nb);
      const add = m => { m.rows[m.n++] = row; };
      add(ch.body.lod[lod]);
      if (lod === 0) { add(ch.head.near[0]); add(ch.head.near[1]); } else add(ch.head.lod[lod]);
      if (ch.hat) add(ch.hat[lod]);
    }
    this.count = n;
    const B = this.blob, ga = B.geometry.attributes;
    B.visible = nb > 0; B.geometry.instanceCount = nb;
    if (nb) for (const a of [ga.iPos, ga.iDir]) { a.updateRange.count = nb * 4; a.needsUpdate = true; }
    if (n) this.tex.needsUpdate = true;
    for (const m of this.meshes) {
      const a = m.geometry.attributes.iRow;
      m.visible = m.n > 0; m.geometry.instanceCount = m.n;
      if (m.n) { a.updateRange.count = m.n; a.needsUpdate = true; }
    }
  }
}
