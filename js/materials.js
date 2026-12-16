// 材质与着色器：建筑窗户、道路标线、海面、天空、夜间光晕
import { N, P, RH, SIZE } from './const.js';
const T = window.THREE;

// 所有材质共享的全局 uniform（昼夜、时间）
export const U = {
  uNight: { value: 0 },
  uTime: { value: 0 },
  uLights: { value: 0.3 },
  fogNear: { value: 80 },
  fogFar: { value: 420 },
  // r128 不会把 cameraPosition 传给 Lambert 材质，所以自己传
  uCam: { value: new T.Vector3() },
  // 天气：路面湿度（0 干 – 1 全湿）、地平线天色（湿路面反光用）、云量
  uWet: { value: 0 },
  uSkyH: { value: new T.Color(0.8, 0.7, 0.6) },
  uCloud: { value: 0 },
  // 地面光晕亮度：路灯光池、车灯照地（夜里和雨天更亮）
  uPool: { value: 0 },
  uHead: { value: 0 },
};

const HASH = `
float h21(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float lineAA(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, d); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
`;

// 给 Lambert 材质注入世界坐标、世界法线、实例顶部高度
function injectWorld(sh, extraFrag) {
  sh.uniforms.uNight = U.uNight;
  sh.uniforms.uTime = U.uTime;
  sh.uniforms.uCam = U.uCam;
  sh.uniforms.uWet = U.uWet;
  sh.uniforms.uSkyH = U.uSkyH;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN; varying float vTop; varying float vSeed;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec4 w_ = vec4(transformed, 1.0);
  vec3 n_ = objectNormal;
  #ifdef USE_INSTANCING
    w_ = instanceMatrix * w_;
    n_ = mat3(instanceMatrix) * n_;
    vTop = instanceMatrix[3].y + instanceMatrix[1].y;
    vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
  #else
    vTop = 1000.0; vSeed = 0.37;
  #endif
  w_ = modelMatrix * w_;
  vWP = w_.xyz;
  vWN = normalize(mat3(modelMatrix) * n_);
}`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
uniform float uNight; uniform float uTime; uniform vec3 uCam; uniform float uWet; uniform vec3 uSkyH;
varying vec3 vWP; varying vec3 vWN; varying float vTop; varying float vSeed;
${HASH}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
vec3 glow = vec3(0.0);
{ ${extraFrag} }`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += glow;`);
}

function patched(key, frag, params = {}) {
  const m = new T.MeshLambertMaterial(Object.assign({ color: 0xffffff }, params));
  m.onBeforeCompile = sh => injectWorld(sh, frag);
  m.customProgramCacheKey = () => key;
  return m;
}

const WALL = `
vec3 n = normalize(vWN);
float wall = 1.0 - step(0.6, abs(n.y));
float along = abs(n.x) > 0.5 ? vWP.z : vWP.x;
float y = vWP.y;
float dcam = distance(vWP, uCam);
float far = smoothstep(160.0, 420.0, dcam);
`;

const BUILDING = {
  // 玻璃幕墙高楼
  tower: `${WALL}
vec2 c = vec2(along / 2.8, y / 3.6); vec2 f = fract(c); vec2 id = floor(c);
float win = step(0.08, f.x) * step(f.x, 0.92) * step(0.2, f.y) * step(f.y, 0.92);
win *= wall * step(3.4, y) * step(y, vTop - 1.1);
float rnd = h21(id + vSeed * 31.7 + n.xz * 7.0);
win = mix(win, 0.7 * wall * step(3.4, y) * step(y, vTop - 1.1), far);
vec3 glass = mix(vec3(0.15, 0.22, 0.32), vec3(0.46, 0.58, 0.68), clamp(f.y * 0.5 + rnd * 0.35 + 0.1, 0.0, 1.0));
diffuseColor.rgb = mix(diffuseColor.rgb, glass * (0.55 + 0.6 * diffuseColor.rgb), win);
float lit = mix(step(0.55, rnd), 0.42, far) * win * uNight;
glow = lit * mix(vec3(1.0, 0.76, 0.42), vec3(0.72, 0.86, 1.0), step(0.87, rnd)) * 0.95;
float lob = wall * step(0.2, y) * step(y, 3.0) * step(0.08, fract(along / 4.0)) * step(fract(along / 4.0), 0.92);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.24, 0.28), lob);
glow += lob * uNight * vec3(1.0, 0.86, 0.62) * 0.9;
diffuseColor.rgb *= mix(1.0, 0.68, 1.0 - wall);`,
  // 普通街区楼：方窗 + 底层商铺
  normal: `${WALL}
vec2 c = vec2(along / 3.4, y / 3.4); vec2 f = fract(c); vec2 id = floor(c);
float upper = wall * step(3.4, y) * step(y, vTop - 0.9);
float win = step(0.26, f.x) * step(f.x, 0.74) * step(0.3, f.y) * step(f.y, 0.86) * upper;
float rnd = h21(id + vSeed * 17.3 + n.xz * 3.0);
win = mix(win, 0.32 * upper, far);
vec3 glass = mix(vec3(0.17, 0.21, 0.27), vec3(0.36, 0.43, 0.5), rnd);
diffuseColor.rgb = mix(diffuseColor.rgb, glass, win);
float sill = step(0.24, f.x) * step(f.x, 0.76) * step(0.22, f.y) * step(f.y, 0.3) * upper * (1.0 - far);
diffuseColor.rgb *= 1.0 - sill * 0.3;
glow = mix(step(0.45, rnd), 0.5, far) * win * uNight * vec3(1.0, 0.75, 0.4) * 0.9;
float shop = wall * step(0.4, y) * step(y, 2.8) * step(0.12, fract(along / 5.0)) * step(fract(along / 5.0), 0.88);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.26, 0.3), shop);
glow += shop * uNight * vec3(1.0, 0.88, 0.66);
float awn = wall * step(2.85, y) * step(y, 3.35);
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.62, awn);
diffuseColor.rgb *= mix(1.0, 0.74, 1.0 - wall);`,
  // 住宅：少量窗
  house: `${WALL}
vec2 c = vec2(along / 3.6, y / 3.0); vec2 f = fract(c); vec2 id = floor(c);
float rnd = h21(id + vSeed * 9.1 + n.xz * 5.0);
float win = step(0.3, f.x) * step(f.x, 0.7) * step(0.32, f.y) * step(f.y, 0.8) * wall * step(0.9, y) * step(y, vTop - 0.4) * step(0.22, rnd);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.26, 0.32), win);
glow = step(0.5, rnd) * win * uNight * vec3(1.0, 0.7, 0.36);
diffuseColor.rgb *= mix(1.0, 0.8, 1.0 - wall);`,
  // 仓库 / 集装箱：竖向瓦楞
  rib: `${WALL}
float rib = 0.5 + 0.5 * sin(along * 10.47);
diffuseColor.rgb *= mix(1.0, 0.84 + 0.16 * rib, wall * (1.0 - far));
float strip = wall * step(vTop - 2.4, y) * step(y, vTop - 1.2) * step(6.0, vTop) * step(0.2, fract(along / 4.0)) * step(fract(along / 4.0), 0.8);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.25, 0.3, 0.35), strip);
glow = strip * uNight * vec3(0.85, 0.92, 1.0) * 0.6;
diffuseColor.rgb *= mix(1.0, 0.8, 1.0 - wall);`,
};

export function buildingMat(kind) {
  return patched('bld-' + kind, BUILDING[kind]);
}

// 地面：道路、标线、斑马线、沙滩、码头、草地（全部程序化生成）
export function groundMat() {
  const S = SIZE.toFixed(1), Pf = P.toFixed(1), H = (P / 2).toFixed(1), R = RH.toFixed(1);
  return patched('ground', `
vec2 p = vWP.xz;
float dcam = distance(vWP, uCam);
float aa = 0.03 + dcam * 0.0028;
float fade = 1.0 - smoothstep(170.0, 330.0, dcam);
vec3 col;
float hard = 1.0;
if (p.x < -${R}) {
  if (p.y < 300.0) {
    vec2 g = abs(fract(p / 6.0) - 0.5) * 2.0;
    col = vec3(0.55, 0.55, 0.53) * (0.93 + 0.07 * h21(floor(p / 6.0)));
    col *= 1.0 - smoothstep(0.93, 0.99, max(g.x, g.y)) * 0.18 * fade;
    float ln = lineAA(abs(p.x + 44.0), 0.12, aa) + lineAA(abs(p.x + 28.0), 0.12, aa);
    col = mix(col, vec3(0.9, 0.72, 0.18), clamp(ln, 0.0, 1.0) * fade);
  } else {
    float wet = smoothstep(-56.0, -69.0, p.x);
    col = mix(vec3(0.9, 0.8, 0.61), vec3(0.66, 0.58, 0.45), wet);
    col *= 0.95 + 0.05 * h21(floor(p * 2.0));
    hard = 0.3;
  }
} else if (p.x > ${S} + ${R} || p.y < -${R} || p.y > ${S} + ${R}) {
  col = vec3(0.42, 0.55, 0.3) * (0.88 + 0.12 * h21(floor(p / 2.5)));
  hard = 0.0;
} else {
  vec2 l = mod(p, ${Pf});
  vec2 lc = l - step(${H}, l) * ${Pf};
  vec2 d = abs(lc);
  bool rx = d.x < ${R};
  bool rz = d.y < ${R};
  col = vec3(0.2, 0.205, 0.215) * (0.93 + 0.07 * h21(floor(p * 1.3)));
  if (rx != rz) {
    float lat = rx ? lc.x : lc.y;
    float along = rx ? p.y : p.x;
    float di = rx ? d.y : d.x;
    float side = rx ? lc.y : -lc.x;
    float yl = lineAA(abs(abs(lat) - 0.2), 0.08, aa) * step(14.0, di);
    float wl = lineAA(abs(abs(lat) - 5.2), 0.07, aa) * step(12.6, di);
    float tick = lineAA(abs(fract(along / 6.5) - 0.5) * 6.5, 0.06, aa) * step(5.2, abs(lat)) * step(abs(lat), 7.7) * step(16.0, di);
    float cw = step(9.6, di) * step(di, 12.6) * step(abs(lat), 7.3) * step(0.5, fract(lat / 1.1 + 0.25));
    float stp = step(13.0, di) * step(di, 13.5) * step(0.3, lat * sign(side)) * step(abs(lat), 5.2);
    col = mix(col, vec3(0.93, 0.74, 0.2), yl * fade);
    col = mix(col, vec3(0.88), clamp(max(max(wl, tick), max(cw, stp)), 0.0, 1.0) * fade * 0.92);
  }
}
// 下雨：路面变深，积水的地方映出天色
float pud = smoothstep(0.42, 0.66, vn(p * 0.11));
float wk = uWet * hard * (0.45 + 0.55 * pud);
col *= 1.0 - uWet * 0.12 - wk * 0.32;
diffuseColor.rgb = col;
vec3 vv = normalize(uCam - vWP);
float fr = pow(1.0 - clamp(vv.y, 0.0, 1.0), 4.0);
glow += uSkyH * fr * wk * 0.6;`);
}

// 人行道：方砖缝 + 路缘石
export function slabMat() {
  const Pf = P.toFixed(1), H = (P / 2).toFixed(1), R = RH.toFixed(1);
  return patched('slab', `
vec3 n = normalize(vWN);
float top = step(0.6, n.y);
vec2 p = vWP.xz;
float dcam = distance(vWP, uCam);
vec2 g = abs(fract(p / 2.0) - 0.5) * 2.0;
float seam = smoothstep(0.9, 0.97, max(g.x, g.y)) * (1.0 - smoothstep(50.0, 140.0, dcam));
diffuseColor.rgb *= 1.0 - seam * 0.14 * top;
vec2 l = mod(p, ${Pf}); vec2 lc = l - step(${H}, l) * ${Pf}; vec2 d = abs(lc);
float curb = 1.0 - step(0.4, min(d.x, d.y) - ${R});
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.74, 0.73, 0.7), curb * top * 0.7);
diffuseColor.rgb *= mix(0.78, 1.0, top) * (1.0 - uWet * 0.24 * top);`);
}

export function grassMat() {
  return patched('grass', `
vec3 n = normalize(vWN);
diffuseColor.rgb *= (0.86 + 0.2 * h21(floor(vWP.xz * 0.6))) * mix(0.75, 1.0, step(0.6, n.y));`);
}

export function pavingMat() {
  return patched('paving', `
vec3 n = normalize(vWN);
vec2 g = abs(fract(vWP.xz / 3.0) - 0.5) * 2.0;
float s = smoothstep(0.88, 0.96, max(g.x, g.y));
float ring = 0.5 + 0.5 * sin(length(vWP.xz - vec2(416.0, 416.0)) * 1.2);
diffuseColor.rgb *= (1.0 - s * 0.15) * (0.94 + 0.06 * ring) * mix(0.8, 1.0, step(0.6, n.y));`);
}

// 顶点色 + 自发光属性（车灯、霓虹）的通用材质
export function vcMat(key = 'vc') {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    sh.uniforms.uL = U.uLights;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float emit;\nvarying float vEmit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEmit = emit;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEmit;\nuniform float uL;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vEmit * uL;');
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// 地面光晕（路灯光池、车灯照地）：加色混合，手动雾
export function glowMat(intensity = U.uNight) {
  return new T.ShaderMaterial({
    uniforms: { uI: intensity, fogNear: U.fogNear, fogFar: U.fogFar },
    vertexShader: `
varying vec2 vUv; varying vec3 vCol; varying float vDepth;
void main(){
  vUv = uv;
  #ifdef USE_INSTANCING_COLOR
    vCol = instanceColor;
  #else
    vCol = vec3(1.0);
  #endif
  vec4 w = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    w = instanceMatrix * w;
  #endif
  vec4 mv = modelViewMatrix * w;
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform float uI; uniform float fogNear; uniform float fogFar;
varying vec2 vUv; varying vec3 vCol; varying float vDepth;
void main(){
  float d = length(vUv - 0.5) * 2.0;
  float a = pow(max(0.0, 1.0 - d), 2.2) * uI * (1.0 - smoothstep(fogNear, fogFar, vDepth));
  gl_FragColor = vec4(vCol * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

// 任务光柱
export function beamMat(color) {
  return new T.ShaderMaterial({
    uniforms: { uC: { value: new T.Color(color) }, uTime: U.uTime, uA: { value: 1 } },
    // 光柱：边缘亮、中间透（像玻璃管），镜头靠近时变淡，免得糊满屏幕
    vertexShader: `varying vec2 vUv; varying float vF; varying float vD;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
  vD = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform vec3 uC; uniform float uTime; uniform float uA; varying vec2 vUv; varying float vF; varying float vD;
void main(){
  float a = pow(1.0 - vUv.y, 1.6) * (0.8 + 0.2 * sin(uTime * 5.0 - vUv.y * 18.0));
  a += smoothstep(0.08, 0.0, vUv.y) * 0.6;
  a *= mix(1.0, 0.3, vF) * uA * mix(0.3, 1.0, smoothstep(5.0, 28.0, vD));
  gl_FragColor = vec4(uC * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  });
}

export function skyMat() {
  return new T.ShaderMaterial({
    uniforms: {
      uTop: { value: new T.Color() }, uHor: { value: new T.Color() }, uBot: { value: new T.Color() },
      uSun: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: new T.Color() },
      uNight: U.uNight, uTime: U.uTime, uCloud: U.uCloud,
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
uniform vec3 uTop, uHor, uBot, uSun, uSunCol; uniform float uNight, uTime, uCloud;
varying vec3 vDir;
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hh(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * n2(p); p *= 2.03; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 col = mix(uHor, uTop, pow(clamp(y, 0.0, 1.0), 0.55));
  col = mix(col, uBot, smoothstep(0.02, -0.25, y));
  float sd = max(dot(d, uSun), 0.0);
  float day = 1.0 - uNight;
  float sv = 1.0 - uCloud * 0.9;
  col += uSunCol * (pow(sd, 5.0) * 0.28 + pow(sd, 40.0) * 0.45) * (0.35 + 0.65 * day) * sv;
  col += vec3(1.0, 0.95, 0.85) * smoothstep(0.9986, 0.9994, sd) * 1.6 * step(-0.02, y) * (1.0 - uCloud);
  float c = 0.0;
  if (y > 0.0) {
    vec2 cp = d.xz / (y + 0.14) * 1.8 + vec2(uTime * 0.008, uTime * 0.003) * (1.0 + uCloud * 2.0);
    // 云量越大，云越多越厚，颜色越暗
    float cv = mix(0.52, 0.16, uCloud);
    c = smoothstep(cv, cv + 0.28, fbm(cp)) * smoothstep(0.0, 0.2, y);
    vec3 cc = mix(vec3(1.0), uSunCol, 0.6) * (0.65 + 0.7 * pow(sd, 2.5) * sv);
    cc = mix(cc, uHor, 0.3 + uCloud * 0.3);
    cc = mix(cc, vec3(0.1, 0.12, 0.2), uNight * 0.88);
    cc *= 1.0 - uCloud * 0.42;
    col = mix(col, cc, c * mix(0.85, 0.97, uCloud));
    float st = step(0.9965, h3(floor(d * 240.0))) * uNight * smoothstep(0.05, 0.35, y) * (1.0 - c) * (1.0 - uCloud);
    col += st * 0.85;
  }
  float md = max(dot(d, -uSun), 0.0);
  col += vec3(0.92, 0.94, 1.0) * smoothstep(0.9993, 0.9997, md) * uNight * (1.0 - uCloud);
  col += vec3(0.25, 0.3, 0.45) * pow(md, 30.0) * 0.35 * uNight * (1.0 - uCloud);
  gl_FragColor = vec4(col, 1.0);
}`,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
  });
}

export function waterMat() {
  return new T.ShaderMaterial({
    uniforms: {
      uTime: U.uTime, uNight: U.uNight,
      uSky: { value: new T.Color() }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: new T.Color() },
      uFog: { value: new T.Color() }, fogNear: U.fogNear, fogFar: U.fogFar,
    },
    vertexShader: `varying vec3 vW; varying float vD;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
uniform float uTime, uNight, fogNear, fogFar; uniform vec3 uSky, uSun, uSunCol, uFog;
varying vec3 vW; varying float vD;
void main(){
  vec2 p = vW.xz; float t = uTime;
  vec2 g = vec2(0.0);
  g += vec2(0.8, 0.3) * cos(dot(p, vec2(0.11, 0.04)) + t * 1.3);
  g += vec2(-0.3, 0.9) * cos(dot(p, vec2(-0.05, 0.13)) + t * 1.7);
  g += vec2(0.5, -0.6) * cos(dot(p, vec2(0.23, 0.19)) + t * 2.3) * 0.5;
  g += vec2(0.2, 0.7) * cos(dot(p, vec2(0.41, -0.33)) + t * 3.1) * 0.3;
  vec3 n = normalize(vec3(g.x * 0.09, 1.0, g.y * 0.09));
  vec3 v = normalize(cameraPosition - vW);
  float fr = pow(1.0 - max(dot(n, v), 0.0), 3.0);
  vec3 deep = mix(vec3(0.04, 0.27, 0.36), vec3(0.02, 0.05, 0.12), uNight);
  vec3 col = mix(deep, uSky, 0.12 + 0.75 * fr);
  col = mix(col, vec3(0.16, 0.55, 0.58) * (1.0 - uNight * 0.75), smoothstep(-95.0, -66.0, p.x) * 0.55);
  vec3 h = normalize(uSun + v);
  float sp = pow(max(dot(n, h), 0.0), 140.0);
  col += uSunCol * sp * 1.8 * step(0.0, uSun.y);
  col += vec3(0.8, 0.85, 1.0) * pow(max(dot(n, normalize(-uSun + v)), 0.0), 200.0) * uNight * 0.8;
  float foam = smoothstep(-70.5, -67.5, p.x) * (0.6 + 0.4 * sin(t * 1.5 + p.y * 0.25));
  col = mix(col, vec3(0.92, 0.95, 0.95) * (1.0 - uNight * 0.6), foam * 0.7);
  col = mix(col, uFog, smoothstep(fogNear, fogFar, vD));
  gl_FragColor = vec4(col, 1.0);
}`,
  });
}

// 粒子（烟、火、火花）
export function particleMat(additive) {
  return new T.ShaderMaterial({
    uniforms: { uScale: { value: 800 } },
    vertexShader: `
attribute vec4 aCol; attribute float aSize; varying vec4 vCol;
uniform float uScale;
void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(aSize * uScale / max(0.5, -mv.z), 1.0, 220.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
varying vec4 vCol;
void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; float a = smoothstep(0.5, 0.1, d);
  gl_FragColor = vec4(vCol.rgb, vCol.a * a); }`,
    transparent: true,
    depthWrite: false,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
  });
}

// 雨丝：每根雨丝两个顶点，在相机周围的一个盒子里循环下落（GPU 里算位置，不占 CPU）
// position 存随机种子（0–1），aD.x 决定这根雨丝在多大雨量时出现，aD.y 区分雨丝的头和尾
export function rainMat() {
  return new T.ShaderMaterial({
    uniforms: {
      uCam: U.uCam, uT: { value: 0 }, uRain: { value: 0 }, uWind: { value: new T.Vector2() },
      uCol: { value: new T.Color(0.75, 0.8, 0.86) }, uA: { value: 0.32 },
    },
    vertexShader: `
uniform vec3 uCam; uniform float uT, uRain; uniform vec2 uWind;
attribute vec2 aD;
varying float vA;
void main(){
  vec3 B = vec3(56.0, 34.0, 56.0);
  float sp = 21.0 + position.y * 9.0;
  vec3 v = vec3(uWind.x, -sp, uWind.y);
  vec3 o = uCam - B * 0.5;
  vec3 p = mod(position * B + v * uT - o, B) + o;
  p -= v * (aD.y * 0.042);
  float dc = distance(p, uCam);
  vA = step(aD.x, uRain) * (1.0 - smoothstep(12.0, 27.0, dc)) * smoothstep(0.8, 2.6, dc);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    fragmentShader: `
uniform vec3 uCol; uniform float uA; varying float vA;
void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(uCol, uA * vA); }`,
    transparent: true,
    depthWrite: false,
    fog: false,
  });
}
