// 材质与着色器：建筑立面、路面与标线、海面、天空、夜间光晕（全部程序化生成，写实风格）
// 颜色约定：代码里的十六进制颜色按 sRGB 写，进材质前用 lin() 转成线性；
// 着色器里的颜色常量直接按线性写（大约是 sRGB 数值的 2.2 次方）。
import { CITY, CHANNEL } from './city.js';
import { AIR, AIR_DIST, AIR_COLOR } from './air.js';
import { SEA_GLSL, SEA_Y } from './sea.js';
import { BUILDING, INTERIOR } from './facade.js';
const T = window.THREE;

export const lin = hex => new T.Color(hex).convertSRGBToLinear();

// 所有材质共享的全局 uniform（昼夜、时间、天气、路灯光照图）
export const U = {
  uNight: { value: 0 },
  uTime: { value: 0 },
  uLights: { value: 0.3 },
  fogNear: { value: 80 },
  fogFar: { value: 420 },
  uCam: { value: new T.Vector3() },
  // 天气：路面湿度（0 干 – 1 全湿）、地平线天色、云量
  uWet: { value: 0 },
  uSkyH: { value: new T.Color(0.6, 0.5, 0.4) },
  uCloud: { value: 0 },
  // 地面光晕亮度：路灯光池、车灯照地（夜里和雨天更亮）
  uPool: { value: 0 },
  uHead: { value: 0 },
  // 路灯光照图：俯视的一张图，记录每处地面被路灯照亮多少；uLampBox = (x0, z0, 宽, 深)
  uLampMap: { value: null },
  uLampBox: { value: new T.Vector4(0, 0, 1, 1) },
  // 阳光：照过来的方向（指向太阳）和颜色×强度（树叶逆光透亮用）
  uSunDir: { value: new T.Vector3(0, 1, 0) },
  uSunC: { value: new T.Color(1, 1, 1) },
  // 画质：1 高（窗后画出房间），0 低（窗户只用平均色，GPU 负担小很多）
  uQ: { value: 1 },
  // 广场喷泉的位置（广场地砖围着它铺一圈圈的花纹）
  uPlaza: { value: new T.Vector2(0, 0) },
  // 街面（js/shops.js 填）：内景图集、店面设计表、招牌的字、立体店面摆到多远（米）
  uRooms: { value: null }, uShop: { value: null }, uSign: { value: null }, uKit: { value: 0 },
  // 玩家待着的家占的那一块（窗墙一角 x z、沿墙方向；宽、深、地面高、层高；往窗外再让出几米）：房子模型落在里面的部分不画
  uHomeP: { value: new T.Vector4() }, uHomeQ: { value: new T.Vector4() }, uHomeE: { value: 0 },
  // 打开着的店（js/rooms.js 填）：每间三个 vec4——原点 xz 和 1/宽、1/深；X 轴、往里的轴；地面高、灯多亮、是不是名车馆、开没开。uRoomP 是屋里各处的光
  // 一共五间：街边的店四间，最后一间是名车馆（js/dealer.js 填）
  uRoom: { value: new Float32Array(60) }, uRoomP: { value: null },
  // 名车馆的大厅：原点 xz、地面高、灯多亮（0 = 离得远，不算）；uHallN：外面照进来多少天光
  uHall: { value: new T.Vector4() },
  // 玩家船上的探照灯：位置和亮度（0 = 关着）；方向和照多宽（夹角的余弦）
  uBeamP: { value: new T.Vector4() }, uBeamD: { value: new T.Vector4(0, 0, 1, 0.953) },
};
const BEAM = `// 船头的探照灯照到这里有多亮
uniform vec4 uBeamP, uBeamD;
vec3 beamLight(vec3 wp){
  if (uBeamP.w <= 0.0) return vec3(0.0);
  vec3 d = wp - uBeamP.xyz; float l = length(d), c = dot(d, uBeamD.xyz) / max(l, 0.01);
  return vec3(1.0, 0.94, 0.80) * uBeamP.w * (smoothstep(uBeamD.w, uBeamD.w + 0.042, c) * (1.0 - smoothstep(70.0, 130.0, l)) / (1.0 + l * l * 0.0016) + 0.13 * (1.0 - smoothstep(0.6, 5.0, l)));
}
`;

const HASH = `
const mat2 ROT1 = mat2(0.80, -0.60, 0.60, 0.80), ROT2 = mat2(0.36, 0.93, -0.93, 0.36);   // 细的那几层噪声转个角度，免得叠出横平竖直的格子
float h21(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
// 坐标很大（离原点一千多米）、花纹又很细的时候用这一套：h21 在单精度下会退化成条纹和网点，海面的泡沫就是这样
float hb(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vb(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hb(i), hb(i + vec2(1.0, 0.0)), f.x), mix(hb(i + vec2(0.0, 1.0)), hb(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
// 每一层转个角度的 fbm：大块的斑块不会顺着网格方向长成方块
float fbmR(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vn(p); p = mat2(1.6, -1.2, 1.2, 1.6) * p + vec2(1.7, 9.2); a *= 0.5; } return s; }
// 抗锯齿的矩形遮罩：f 是格子里的坐标，a、b 是矩形两个角，aa 是这个像素的坐标变化量
float rect(vec2 f, vec2 a, vec2 b, vec2 aa){
  vec2 s = smoothstep(a - aa, a + aa, f) * (1.0 - smoothstep(b - aa, b + aa, f));
  return s.x * s.y;
}
// 抗锯齿的线：d 到线中心的距离，w 半宽
float aline(float d, float w){ d = abs(d); float aa = fwidth(d) + 1e-4; return 1.0 - smoothstep(w - aa, w + aa, d); }
// 简单的色板（余弦调色），给招牌、遮阳篷挑颜色
vec3 pal(float t){ return pow(0.5 + 0.5 * cos(6.2831 * (t + vec3(0.0, 0.33, 0.67))), vec3(2.2)); }
// 真实街面常见的遮阳篷颜色：墨绿、酒红、藏青、炭灰、米色、陶土
vec3 awnPal(float t){
  float k = floor(fract(t) * 6.0);
  return k < 1.0 ? vec3(0.03, 0.07, 0.04) : k < 2.0 ? vec3(0.12, 0.022, 0.028) : k < 3.0 ? vec3(0.022, 0.032, 0.075)
       : k < 4.0 ? vec3(0.03, 0.03, 0.033) : k < 5.0 ? vec3(0.4, 0.34, 0.25) : vec3(0.22, 0.08, 0.04);
}
`;

export const NOISE = HASH;

// 名车馆的大厅（js/dealersite.js 的 HALL、tools/blender/rooms/dealer.py）：车漆、车窗、地板的倒影都按这个盒子算，灯带一条一条映得清楚。
// 局部坐标：x 沿正面玻璃（往南）、y 往屋里（往东）、z 离地高。要先声明 uNight、uSkyH
export const HALL_GLSL = `
uniform vec4 uHall;
vec3 hallPos(vec3 w){ return vec3(w.z - uHall.y, w.x - uHall.x, w.y - uHall.z); }
bool inHall(vec3 q){ return uHall.w > 0.0 && q.x > -0.12 && q.x < 30.12 && q.y > -0.12 && q.y < 20.0 && q.z > -0.4 && q.z < 6.0; }
// 从 p 往 d 走，碰到盒子的哪一点
vec3 hallHit(vec3 p, inout vec3 d, out vec3 t3, out float t){
  d = (step(vec3(0.0), d) * 2.0 - 1.0) * max(abs(d), 1e-4);
  t3 = (step(vec3(0.0), d) * vec3(30.0, 20.0, 5.9) - p) / d; t = max(min(t3.x, min(t3.y, t3.z)), 0.0);
  return p + d * t;
}
// 太阳照不照得到 p：往太阳那边走，得从玻璃出去才算
float hallSun(vec3 p, vec3 s){
  vec3 t3; float t; vec3 h = hallHit(p, s, t3, t);
  return (t >= t3.y && s.y < 0.0) || (t >= t3.x && t3.x < t3.y && h.y < 12.5) ? 1.0 - smoothstep(5.7, 5.9, h.z) : 0.0;
}
// 外面：天空、地平线、门前的地
vec3 hallOut(float up, float a){
  float day = 1.0 - uNight; vec3 sky = uSkyH * day * 1.15 + vec3(0.010, 0.013, 0.022), gnd = uSkyH * day * 0.34 + vec3(0.035, 0.030, 0.024) * uNight;
  return mix(gnd, sky, smoothstep(-0.02 - a, 0.05 + a, up));
}
// 从 p 朝 d 看到什么。a：模糊程度（粗糙度的平方）
vec3 hallEnv(vec3 p, vec3 d, float a){
  vec3 t3; float t; vec3 h = hallHit(p, d, t3, t);
  float aa = min(fwidth(h.y), 0.6), b = a * t * 1.6, L = uHall.w, day = 1.0 - uNight;
  if (t >= t3.z) {
    if (d.z > 0.0) {
      // 天花板：深色的，七条灯带
      float w = 0.055 + b + aa * 0.8, k = clamp(floor((h.y - 1.3) / 1.9 + 0.5), 0.0, 6.0), q = abs(h.y - 1.3 - 1.9 * k);
      float ex = smoothstep(1.2 - w, 1.2 + w, h.x) * (1.0 - smoothstep(28.8 - w, 28.8 + w, h.x)), s = (0.055 / w) * (1.0 - smoothstep(w * 0.55, w * 1.25, q)) * 1.1;
      return vec3(0.016, 0.0165, 0.018) * L + uSkyH * day * 0.02 + vec3(1.0, 0.965, 0.90) * (s * ex * 7.5 * L);
    }
    float win = exp(-h.y * 0.28);
    return vec3(0.40, 0.392, 0.37) * L * 0.85 + uSkyH * day * (0.05 + 0.22 * win);
  }
  if (t >= t3.y) {
    if (d.y < 0.0) return hallOut(d.z, a);
    // 最里面：胡桃木背景墙、两边的浅色墙
    float wd = smoothstep(8.9 - b, 9.1 + b, h.x) * (1.0 - smoothstep(20.9 - b, 21.1 + b, h.x)), up = smoothstep(0.0, 5.8, h.z);
    return mix(vec3(0.30, 0.285, 0.26) * (0.75 + 0.35 * up), vec3(0.125, 0.066, 0.034) * (0.7 + 1.1 * up), wd) * L;
  }
  float g = 1.0 - smoothstep(12.6 - b, 12.6 + b, h.y);
  return mix(vec3(0.27, 0.258, 0.238) * L, hallOut(d.z, a), g);
}
// 漫反射：朝 n 的面在 p 这里受到多少光（白色的面看起来多亮）
vec3 hallDif(vec3 p, vec3 n){
  float win = exp(-max(p.y, 0.0) * 0.16), day = 1.0 - uNight;
  vec3 e = mix(vec3(0.27, 0.262, 0.243), vec3(0.90, 0.865, 0.80), n.z * 0.5 + 0.5) * mix(1.0, 0.62, clamp(-n.z, 0.0, 1.0));
  return e * uHall.w + uSkyH * day * (0.10 + 0.42 * win * clamp(-n.y * 0.6 + 0.4, 0.0, 1.0));
}
`;
// 接在 lights_fragment_maps 后面（环境光已经取好、还没乘到材质上）
const HALL_CAR = `#include <lights_fragment_maps>
{
  vec3 hq = hallPos(vHP);
  if (inHall(hq)) {
    vec3 hn = inverseTransformDirection(geometry.normal, viewMatrix), hr = inverseTransformDirection(reflect(-geometry.viewDir, geometry.normal), viewMatrix);
    float ha = material.specularRoughness * material.specularRoughness;
    irradiance = vec3(0.0); iblIrradiance = hallDif(hq, vec3(hn.z, hn.x, hn.y)) * PI;
    radiance = hallEnv(hq, vec3(hr.z, hr.x, hr.y), ha);
    #ifdef CLEARCOAT
      vec3 hc = inverseTransformDirection(reflect(-geometry.viewDir, geometry.clearcoatNormal), viewMatrix);
      clearcoatRadiance = hallEnv(hq, vec3(hc.z, hc.x, hc.y), 0.009);      // 灯带映在漆面上柔一点，曲面上的线条才顺
    #endif
    float hs = hallSun(hq, vec3(uSunDir.z, uSunDir.x, uSunDir.y));
    reflectedLight.directDiffuse *= hs; reflectedLight.directSpecular *= hs;
  }
}`;
// 给标准、物理材质加上大厅的光（车身、车窗、车轮共用）
export function hallLit(sh) {
  for (const k of ['uHall', 'uNight', 'uSkyH', 'uSunDir']) sh.uniforms[k] = U[k];
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHP;')
    .replace('#include <project_vertex>', `#include <project_vertex>
{ vec4 h_ = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  h_ = instanceMatrix * h_;
#endif
  vHP = (modelMatrix * h_).xyz; }`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vHP; uniform float uNight; uniform vec3 uSkyH; uniform vec3 uSunDir;
${HALL_GLSL}`).replace('#include <lights_fragment_maps>', HALL_CAR);
}

// 走进店里的人、手里的枪：不吃太阳和天光，改用那间屋子里烘焙好的光（3×3 个点，六个方向）
export function roomLit(sh) {
  sh.uniforms.uRoom = U.uRoom; sh.uniforms.uRoomP = U.uRoomP; sh.uniforms.uHall = U.uHall;
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform vec4 uRoom[15]; uniform sampler2D uRoomP;
${HALL_GLSL}
vec3 roomTap(float s, vec2 q, float d){ vec3 t = texture2D(uRoomP, vec2(d * 3.0 + q.x, s * 3.0 + q.y) / vec2(18.0, 15.0)).rgb; return t * t * t * 16.0; }
vec3 roomProbe(float s, vec2 k, vec3 n){
  vec3 w = n * n; vec2 q = clamp(k * 3.0, 0.5, 2.5);
  return w.x * roomTap(s, q, n.x > 0.0 ? 0.0 : 1.0) + w.y * roomTap(s, q, n.y > 0.0 ? 2.0 : 3.0) + w.z * roomTap(s, q, n.z > 0.0 ? 4.0 : 5.0);
}
void main() {`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
for (int s_ = 0; s_ < 5; s_++) {
  vec4 A_ = uRoom[s_ * 3], B_ = uRoom[s_ * 3 + 1], C_ = uRoom[s_ * 3 + 2];
  if (C_.w < 0.5) continue;
  vec2 q_ = vWP.xz - A_.xy, k_ = vec2(dot(q_, B_.xy), dot(q_, B_.zw)) * A_.zw;
  if (k_.x < 0.0 || k_.x > 1.0 || k_.y < -0.03 || k_.y > 1.0 || vWP.y < C_.x - 0.1 || vWP.y > C_.x + 3.4) continue;
  float e_ = smoothstep(-0.03, 0.12, k_.y);
  vec3 nw_ = inverseTransformDirection(normal, viewMatrix), rw_ = inverseTransformDirection(reflect(-geometry.viewDir, normal), viewMatrix);
  vec3 n_ = vec3(dot(nw_.xz, B_.xy), dot(nw_.xz, B_.zw), nw_.y), r_ = vec3(dot(rw_.xz, B_.xy), dot(rw_.xz, B_.zw), rw_.y);
  vec3 K_ = C_.z > 0.5 ? vec3(1.0) : (uSkyH * (1.0 - uNight) * 1.3 + 0.01) * mix(0.6, 0.12, clamp(k_.y, 0.0, 1.0)) + vec3(1.0, 0.97, 0.92) * C_.y;
  // 街边的店里照不到太阳；名车馆三面玻璃，照得到的地方留着
  float sn_ = C_.z > 0.5 ? mix(1.0, hallSun(hallPos(vWP), vec3(uSunDir.z, uSunDir.x, uSunDir.y)), e_) : 1.0 - e_;
  reflectedLight.directDiffuse *= sn_; reflectedLight.directSpecular *= sn_; totalEmissiveRadiance *= 1.0 - e_;
  reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, material.diffuseColor * roomProbe(float(s_), k_, n_) * K_, e_);
  reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, roomProbe(float(s_), k_, r_) * K_ * BRDF_Specular_GGX_Environment(geometry.viewDir, normal, material.specularColor, material.specularRoughness), e_);
  break;
}`);
}

// 给标准材质注入：世界坐标、法线、实例尺寸、种子；片元里可以改颜色、粗糙度、金属度、法线和自发光
// opt.vert：插在 begin_vertex 之后的顶点代码（可以改 transformed，比如树叶随风摆）；opt.pre：片元着色器里先声明的函数
function injectWorld(sh, extraFrag, opt = {}) {
  Object.assign(sh.uniforms, {
    uNight: U.uNight, uTime: U.uTime, uCam: U.uCam, uWet: U.uWet, uSkyH: U.uSkyH,
    uLampMap: U.uLampMap, uLampBox: U.uLampBox, uSunDir: U.uSunDir, uSunC: U.uSunC, uQ: U.uQ, uBeamP: U.uBeamP, uBeamD: U.uBeamD,
    uRooms: U.uRooms, uShop: U.uShop, uSign: U.uSign, uKit: U.uKit, uHomeP: U.uHomeP, uHomeQ: U.uHomeQ, uHomeE: U.uHomeE,
  });
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
#if __VERSION__ >= 300
#define FLATV flat varying
#else
#define FLATV varying
#endif
// 建筑：每栋楼的种子和标志位（阳台朝向、门朝向……）从 JS 传进来，和 JS 摆放的几何细节对得上
#ifdef USE_ISEED
attribute vec2 iSeed;
#endif
uniform float uTime;
varying vec3 vWP; varying vec3 vWN; FLATV float vTop; FLATV float vSeed; FLATV float vFlags; varying vec3 vLoc; FLATV vec3 vSize; varying vec3 vLN;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
${opt.vert || ''}
{
  vec4 w_ = vec4(transformed, 1.0);
  vec3 n_ = objectNormal;
  vLN = objectNormal;
  #ifdef USE_INSTANCING
    vec3 sz_ = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vSize = sz_;
    vLoc = transformed * sz_;
    w_ = instanceMatrix * w_;
    n_ = mat3(instanceMatrix) * n_;
    vTop = instanceMatrix[3].y + instanceMatrix[1].y;
    vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
  #else
    vSize = vec3(1.0); vLoc = transformed; vTop = 1000.0; vSeed = 0.37;
  #endif
  vFlags = 0.0;
  #ifdef USE_ISEED
    vSeed = iSeed.x; vFlags = iSeed.y;
  #endif
  w_ = modelMatrix * w_;
  vWP = w_.xyz;
  vWN = normalize(mat3(modelMatrix) * n_);
}`);
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>
uniform float uNight; uniform float uTime; uniform vec3 uCam; uniform float uWet; uniform vec3 uSkyH; uniform float uQ;
uniform sampler2D uLampMap; uniform vec4 uLampBox; uniform vec3 uSunDir; uniform vec3 uSunC;
#if __VERSION__ >= 300
#define FLATV flat varying
#else
#define FLATV varying
#endif
varying vec3 vWP; varying vec3 vWN; FLATV float vTop; FLATV float vSeed; FLATV float vFlags; varying vec3 vLoc; FLATV vec3 vSize; varying vec3 vLN;
${HASH}${BEAM}
// 路灯照到这里的光（夜里才有）；离地越高越暗
vec3 lampLight(vec3 wp){
  vec2 uv = (wp.xz - uLampBox.xy) / uLampBox.zw; vec3 b = beamLight(wp);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return b;
  return b + texture2D(uLampMap, uv).rgb * (1.4 * uNight) * (1.0 - smoothstep(3.0, 13.0, wp.y));
}
${opt.pre || ''}`)
    .replace('#include <color_fragment>', `#include <color_fragment>
vec3 glow = vec3(0.0); float rough_ = -1.0; float metal_ = -1.0; vec3 bumpW = vec3(0.0); float lampK = 1.0;
{ ${extraFrag} }
glow += diffuseColor.rgb * lampLight(vWP) * lampK;`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
if (rough_ >= 0.0) roughnessFactor = rough_;`)
    .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
if (metal_ >= 0.0) metalnessFactor = metal_;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
normal = normalize(normal + (viewMatrix * vec4(bumpW, 0.0)).xyz);`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += glow;`);
}

export function patched(key, frag, params = {}, opt = {}) {
  const m = new T.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 0.85, metalness: 0 }, params));
  if (opt.defines) m.defines = Object.assign({}, m.defines, opt.defines);
  m.onBeforeCompile = sh => {
    injectWorld(sh, frag, opt);
    if (opt.post) opt.post(sh);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

export function buildingMat(kind) {
  return patched('bld-' + kind, BUILDING[kind], {}, { defines: { USE_ISEED: '' }, pre: INTERIOR });
}

// 立体店面的小方块（柱子、窗框、门框、檐口……）：iSeed 里放的是粗糙度和金属度
export function shopMat() {
  return patched('shop-kit', `
diffuseColor.rgb *= (0.9 + 0.2 * vn(vWP.xz * 1.7 + vWP.y * 1.3)) * mix(0.62, 1.0, smoothstep(0.0, 0.5, vWP.y - 0.15));
rough_ = vSeed; metal_ = vFlags;`, {}, { defines: { USE_ISEED: '' } });
}
// 招牌板：iSeed 里是哪一种店面、朝哪一面；正面画字，侧面是板的颜色
export function signMat() {
  return patched('shop-sign', `
int d_ = int(vSeed + 0.5), fid = int(vFlags + 0.5);
vec3 ln = normalize(vLN);
vec3 on = fid == 0 ? vec3(0.0, 0.0, -1.0) : fid == 1 ? vec3(1.0, 0.0, 0.0) : fid == 2 ? vec3(0.0, 0.0, 1.0) : vec3(-1.0, 0.0, 0.0);
float al = fid == 0 ? vLoc.x : fid == 1 ? vLoc.z : fid == 2 ? -vLoc.x : -vLoc.z, W = (fid & 1) == 1 ? vSize.z : vSize.x;
vec3 g = vec3(0.0);
vec3 c = signPaint(d_, al, vLoc.y, W, distance(vWP, uCam), g);
float fr = step(0.5, dot(ln, on));
diffuseColor.rgb = mix(c * 0.0 + texelFetch(uShop, ivec2(d_, 1), 0).rgb * texelFetch(uShop, ivec2(d_, 1), 0).rgb * 0.7, c, fr);
glow = g * fr; rough_ = 0.45; lampK = 1.0 - 0.6 * uNight;`, {}, { defines: { USE_ISEED: '' }, pre: INTERIOR });
}
// 遮阳篷：iSeed.x 是哪一种店面；条纹、下沿一道包边、积灰；太阳从上面照透篷布，站在底下看是亮的
export function awningMat() {
  return patched('shop-awning', `
int d_ = int(vSeed + 0.5);
vec4 t2 = texelFetch(uShop, ivec2(d_, 2), 0), t3 = texelFetch(uShop, ivec2(d_, 3), 0), t4 = texelFetch(uShop, ivec2(d_, 4), 0);
float a_ = vLoc.x + vSize.x * 0.5, ks = clamp(1.6 - fwidth(a_) * 6.0, 0.0, 1.0);
vec3 A = t3.rgb * t3.rgb, B = t4.rgb * t4.rgb;
float n_ = max(1.0, floor(vSize.x / 0.56 + 0.5)), st = step(0.5, fract(a_ / vSize.x * n_ + 0.25));
diffuseColor.rgb = (int(t2.a * 255.0 + 0.5) / 16 == 2 ? mix(A, B, mix(0.5, st, ks)) : A) * (0.86 + 0.24 * vn(vWP.xz * 1.9 + vWP.y)) * (1.0 - 0.25 * smoothstep(0.35, 0.8, vn(vec2(a_ * 3.0, vLoc.z * 0.7))));
glow = gl_FrontFacing ? vec3(0.0) : diffuseColor.rgb * uSunC * 0.1 * max(uSunDir.y, 0.0);
rough_ = 0.92;`, { side: T.DoubleSide }, { defines: { USE_ISEED: '' }, pre: INTERIOR });
}

// 地面：沙滩、码头混凝土、城外草地；城里路面下面垫一层沥青色（路面、人行道各有自己的网格盖在上面）
export function groundMat() {
  const f = v => v.toFixed(1);
  const m = patched('ground', `
vec2 p = vWP.xz;
float dcam = distance(vWP, uCam);
vec2 paa = fwidth(p) + 1e-4;
float fade = 1.0 - smoothstep(150.0, 320.0, dcam);
vec3 col;
float hard = 1.0;
float rg_ = 0.9;
if ((p.y > ${f(CITY.portZ)} && p.x < ${f(CITY.eastX + 4)}) || (p.x < ${f(CITY.beachX)} && p.y > ${f(CITY.portZ - 5)})) {
  // 码头：大块混凝土板、油渍、岸边的黄色安全线
  vec2 g = fract(p / 6.0);
  float seam = 1.0 - rect(g, vec2(0.01), vec2(0.99), paa / 6.0);
  col = vec3(0.21, 0.205, 0.19) * (0.9 + 0.2 * h21(floor(p / 6.0))) * (0.88 + 0.24 * vn(p * 0.4));
  col *= 1.0 - seam * 0.25 * fade;
  col *= 1.0 - 0.35 * smoothstep(0.62, 0.8, fbm(p * 0.12));
  float ln = (aline(p.y - ${f(CITY.quayZ - 3)}, 0.12) + aline(p.y - ${f(CITY.quayZ - 25)}, 0.1)) * step(${f(CITY.quayZ - 26)}, p.y);
  col = mix(col, vec3(0.62, 0.42, 0.04), clamp(ln, 0.0, 1.0) * (0.6 + 0.4 * vn(p * 2.0)));
  rg_ = 0.88;
} else if (p.x < ${f(CITY.beachX)}) {
  // 沙滩：干沙到湿沙，细小沙纹
  float wet = smoothstep(-56.0, -69.0, p.x);
  col = mix(vec3(0.68, 0.56, 0.36), vec3(0.36, 0.3, 0.2), wet);
  col *= 0.93 + 0.07 * vn(p * 5.0) + 0.05 * vn(p * 0.3);
  float rip = sin(p.x * 3.1 + vn(p * 0.5) * 6.0);
  bumpW = vec3(rip * 0.08 * (1.0 - wet), 0.0, 0.0) * fade;
  rg_ = mix(0.95, 0.35, wet);
  hard = 0.3;
} else if (p.x > ${f(CITY.eastX)} || p.y < ${f(CITY.northZ)}) {
  // 城外草地，夹着一片片枯黄
  col = vec3(0.12, 0.2, 0.05) * (0.8 + 0.3 * vn(p * 0.2)) * (0.9 + 0.2 * vn(p * 2.0));
  col = mix(col, vec3(0.2, 0.17, 0.08), smoothstep(0.55, 0.8, fbm(p * 0.05)) * 0.6);
  rg_ = 0.95;
  hard = 0.0;
} else {
  col = vec3(0.034, 0.035, 0.037) * (0.85 + 0.3 * vn(p * 0.06));
  rg_ = 0.92;
}
float pud = smoothstep(0.45, 0.68, vn(p * 0.11) * 0.7 + vn(p * 0.5) * 0.3);
float wk = uWet * hard * (0.4 + 0.6 * pud);
col *= 1.0 - uWet * hard * 0.35 - wk * 0.25;
diffuseColor.rgb = col;
rough_ = mix(rg_, 0.04 + 0.12 * (1.0 - pud), wk);
metal_ = 0.0;
lampK = 1.6;`);
  // 地面在最底下：往后推一点，路面、院子贴在它上面也不会闪
  m.polygonOffset = true; m.polygonOffsetFactor = 2; m.polygonOffsetUnits = 4;
  return m;
}

// 山地：草坡（山上更干、更黄）、成片的灌木、陡坡露出岩石、海边的沙子；路灯光照不按高度衰减（地形就是地面）
export function terrainMat() {
  const m = patched('terrain', `
vec2 p = vWP.xz;
float hgt = vWP.y;
float slope = 1.0 - normalize(vWN).y;
float dcam = distance(vWP, uCam);
vec2 wq = p + 46.0 * vec2(vn(p * 0.009) - 0.5, vn(p * 0.009 + 17.0) - 0.5);
vec3 grass = vec3(0.082, 0.112, 0.036) * (0.72 + 0.5 * vn(p * 0.2)) * (0.8 + 0.4 * vn(p * 2.0));
grass = mix(grass, vec3(0.165, 0.138, 0.066) * (0.8 + 0.4 * vn(p * 1.3 + 5.0)), smoothstep(0.42, 0.72, fbmR(wq * 0.05)) * 0.7);
float dry = smoothstep(14.0, 60.0, hgt) * smoothstep(0.32, 0.68, fbmR(wq * 0.012 + 3.0));
grass = mix(grass, vec3(0.215, 0.168, 0.082) * (0.8 + 0.4 * vn(p * 0.7)), dry * 0.75);
float shrub = smoothstep(0.47, 0.66, fbmR(wq * 0.03 + 7.0)) * (1.0 - smoothstep(0.3, 0.55, slope)) * smoothstep(1.5, 4.0, hgt);
shrub *= 0.45 + 0.55 * smoothstep(0.3, 0.7, vn(p * 0.32));
grass = mix(grass, vec3(0.036, 0.052, 0.023) * (0.6 + 0.8 * vn(p * 1.1)), shrub * 0.75);
vec3 rock = vec3(0.16, 0.15, 0.135) * (0.7 + 0.5 * vn(p * 0.8 + hgt * 0.3)) * (0.85 + 0.3 * vn(vec2(p.x + p.y, hgt) * 2.5));
rock = mix(rock, vec3(0.2, 0.17, 0.13), smoothstep(0.4, 0.8, vn(vec2(p.x - p.y, hgt * 2.0) * 0.3)) * 0.5);
float rk = smoothstep(0.26, 0.45, slope + (vn(p * 0.15) - 0.5) * 0.2);
vec3 col = mix(grass, rock, rk);
float sand = (1.0 - smoothstep(1.0, 3.2, hgt + rk * 3.0)) * max(1.0 - smoothstep(-20.0, 20.0, p.x), max(smoothstep(-800.0, -860.0, p.y), max(smoothstep(1700.0, 1760.0, p.x), smoothstep(985.0, 996.0, p.y))));
float wetS = 1.0 - smoothstep(-1.1, -0.45, hgt);
vec3 sandC = mix(vec3(0.68, 0.56, 0.36), vec3(0.36, 0.3, 0.2), wetS) * (0.93 + 0.07 * vn(p * 5.0) + 0.05 * vn(p * 0.3));
col = mix(col, sandC, sand);
col *= 1.0 - uWet * 0.3;
diffuseColor.rgb = col;
rough_ = mix(mix(0.95, 0.82, rk), mix(0.95, 0.4, wetS), sand);
rough_ = mix(rough_, rough_ * 0.75, uWet);
metal_ = 0.0;
vec2 luv = (vWP.xz - uLampBox.xy) / uLampBox.zw;
if (luv.x > 0.0 && luv.y > 0.0 && luv.x < 1.0 && luv.y < 1.0) glow += col * texture2D(uLampMap, luv).rgb * 1.4 * uNight;
glow += col * beamLight(vWP); lampK = 0.0;`);
  m.polygonOffset = true; m.polygonOffsetFactor = 2; m.polygonOffsetUnits = 4;
  return m;
}
// 泳池水面：池底的光斑，夜里池灯亮着
// 泳池、按摩池的水面（houses.js 摆放，一池一个实例）：水面以下是按折射光线现算出来的池壁、池底，太阳照着是一片晃动的光网，夜里池壁上的灯亮起来
// iSeed：x 水深，y 是不是按摩池（水面翻泡）
export function poolMat() {
  return patched('pool', `
vec3 V = normalize(vWP - uCam);
vec2 hs = vSize.xz * 0.5, q = vLoc.xz, p = vWP.xz, g;
float t = uTime, px = max(fwidth(p.x), fwidth(p.y)) + 1e-4, nr = clamp(1.3 - px * 7.0, 0.0, 1.0);
g = (vec2(vn(p * 1.9 + vec2(t * 0.35, t * 0.2)), vn(p * 1.9 + vec2(7.0 - t * 0.3, 3.0 + t * 0.24))) - 0.5) * 0.09;
g += (vec2(vn(p * 5.3 + vec2(-t * 0.8, t * 0.5)), vn(p * 5.3 + vec2(11.0 + t * 0.7, 5.0 - t * 0.6))) - 0.5) * 0.08 * nr;
if (vFlags > 0.5) g += (vec2(vn(p * 12.0 + vec2(t * 2.6, -t * 2.1)), vn(p * 12.0 + vec2(5.0 - t * 2.4, t * 2.2))) - 0.5) * 0.55 * nr;
bumpW = vec3(g.x, 0.0, g.y);
vec3 N = normalize(vec3(g.x, 1.0, g.y)), r = refract(V, N, 0.75);
vec2 s = vec2(r.x > 0.0 ? 1.0 : -1.0, r.z > 0.0 ? 1.0 : -1.0), tt = (s * hs - q) / max(abs(r.xz), vec2(1e-3)) * s;
float tb = vSeed / max(-r.y, 0.05), tw = min(tt.x, tt.y), tm = max(min(tb, tw), 0.0);
vec3 h = vec3(q.x, 0.0, q.y) + r * tm;           // 折射光线打到池底、池壁的位置
bool bot = tb < tw;
vec2 cp = p - q + h.xz + (bot ? vec2(0.0) : vec2(h.y * 0.7));
vec2 wq = cp * 2.3 + 0.8 * vec2(vn(cp * 1.3 + t * 0.31), vn(cp * 1.3 + 9.0 - t * 0.27)) + vec2(t * 0.13, -t * 0.1);
float ca = pow(1.0 - 0.55 * abs(2.0 * vn(wq) - 1.0) - 0.45 * abs(2.0 * vn(wq * 1.8 + vec2(5.2, 1.3)) - 1.0), 5.0);
vec3 al = vec3(0.4, 0.53, 0.54) * (0.92 + 0.14 * vn(cp * 11.0) * nr);
if (!bot) {
  // 水线一圈马赛克
  float a = tt.x < tt.y ? h.z : h.x;
  vec2 c = vec2(a, h.y) / 0.05;
  float aa = clamp(1.4 - px * 18.0, 0.0, 1.0), k = h21(floor(c));
  if (h.y > -0.2) al = mix(vec3(0.045, 0.17, 0.24), mix(vec3(0.02, 0.09, 0.15), vec3(0.09, 0.28, 0.34), k), aa);
}
vec3 tr = exp(-tm * vec3(0.5, 0.085, 0.06));
vec3 un = al * tr + vec3(0.004, 0.05, 0.065) * (1.0 - tr.x);
float Fr = 0.02 + 0.98 * pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 5.0);
diffuseColor.rgb = un * (0.78 + 0.75 * ca * clamp(uSunDir.y * 3.0, 0.0, 1.0)) * (1.0 - Fr);
// 夜里：长边的池壁上三盏水下灯
float lb = 0.0;
for (int i = -1; i < 2; i++) { float o_ = float(i) * 0.66; vec3 l = hs.x > hs.y ? vec3(o_ * hs.x, -0.45 * vSeed, hs.y) : vec3(hs.x, -0.45 * vSeed, o_ * hs.y), d = h - l; lb += 1.0 / (0.55 + dot(d, d)) + 5.0 * exp(-dot(d, d) * 90.0); }
glow = un * vec3(0.5, 0.95, 1.0) * uNight * (0.22 + lb * (0.65 + 0.6 * ca)) * 1.15 * (1.0 - Fr);
if (vFlags > 0.5) { float fo = smoothstep(0.58, 0.8, vn(p * 9.0 + vec2(t * 1.7, -t * 1.3)) * 0.6 + vn(p * 21.0 - t * 2.0) * 0.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6), fo * 0.5); }
rough_ = 0.04; metal_ = 0.0;
lampK = 0.0;`, {}, { defines: { USE_ISEED: '' } });
}

// 玻璃栏板、按摩池漫出来的水帘（houses.js 合成一张网格）：斜着看映出天空，正着看几乎透明。iSeed.y = 1 是水帘
export function railGlassMat() {
  return patched('rail-glass', `
vec3 V = normalize(vWP - uCam), N = normalize(vWN);
N *= dot(V, N) > 0.0 ? -1.0 : 1.0;
float Fr = 0.07 + 0.93 * pow(1.0 - clamp(dot(-V, N), 0.0, 1.0), 5.0), a = 0.1;
vec3 tint = vec3(0.05, 0.085, 0.075) * uSkyH, sky = uSkyH;
#ifdef USE_FOG
sky = airColor(reflect(V, N));
#endif
if (vFlags > 0.5) {
  float w = vn(vec2(vWP.x * 23.0 + vWP.z * 23.0, vWP.y * 2.0 + uTime * 5.0));
  a = 0.28 + 0.45 * w * w; tint = (uSkyH * 0.45 + vec3(0.05, 0.2, 0.24) * uNight) * (0.5 + 0.6 * w); Fr *= 0.5;
}
diffuseColor.a = a + Fr - a * Fr;
diffuseColor.rgb = vec3(0.0);
glow = (tint * a * (1.0 - Fr) + sky * Fr) / diffuseColor.a;
rough_ = 0.06; lampK = 0.0;`, { transparent: true, depthWrite: false, side: T.DoubleSide }, { defines: { USE_ISEED: '' } });
}

// 碎石的贴图（现算，四边能接上）：一颗颗石子，R 深浅，G 颜色偏冷偏暖，BA 朝向
let gravelT = null;
function gravelTex() {
  if (gravelT) return gravelT;
  const N = 512, C = 84, d = new Uint8Array(N * N * 4), cells = [];
  let s = 77003;
  const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let k = 0; k < C * C; k++) { const a = R() * 3.1416, q = 0.62 + 0.38 * R(); cells.push([R(), R(), Math.cos(a), Math.sin(a), q, R(), R()]); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) * C / N, v = (y + 0.5) * C / N, iu = Math.floor(u), iv = Math.floor(v);
    let f1 = 9, f2 = 9, b = null, bx = 0, by = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const c = cells[((iv + j + C) % C) * C + (iu + i + C) % C], dx = u - iu - i - c[0], dy = v - iv - j - c[1];
      const e = Math.hypot(dx * c[2] + dy * c[3], (dy * c[2] - dx * c[3]) / c[4]);
      if (e < f1) { f2 = f1; f1 = e; b = c; bx = dx; by = dy; } else if (e < f2) f2 = e;
    }
    const e = Math.min(1, (f2 - f1) * 3.2), i = (y * N + x) * 4;       // 离石子边缘多远
    d[i] = 255 * (0.18 + 0.82 * e) * (0.52 + 0.48 * b[5]); d[i + 1] = 255 * b[6];
    d[i + 2] = 128 + 150 * bx * (1.3 - e); d[i + 3] = 128 + 150 * by * (1.3 - e);
  }
  const t = gravelT = new T.DataTexture(d, N, N, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
// 别墅的车道、步道：一块块铺在地面上的水泥板，拉毛的细纹、水渍；iSeed：x 种子，y = 1 是碎石地
export function padMat() {
  return patched('hill-pad', `
vec2 p = vWP.xz;
float px = max(fwidth(p.x), fwidth(p.y)) + 1e-4, up = smoothstep(0.4, 0.8, normalize(vWN).y);
vec3 col = diffuseColor.rgb;
if (vFlags > 0.5) {
  vec4 g = mix(texture2D(uGravel, p / 1.9), texture2D(uGravel, mat2(0.8, -0.6, 0.6, 0.8) * p / 2.35 + 0.37), smoothstep(0.4, 0.6, vn(p * 0.9)));
  col *= (0.3 + 1.25 * g.r) * (0.84 + 0.3 * vn(p * 0.7)) * (0.93 + 0.14 * vn(p * 3.7)) * mix(vec3(0.94, 0.99, 1.05), vec3(1.08, 0.99, 0.88), g.g);
  bumpW = vec3(g.b - 0.502, 0.0, g.a - 0.502) * 1.7;
  rough_ = 0.94;
} else {
  // 细纹用 8 米一循环的坐标算：数太大哈希会乱
  vec2 q = mod(p, 8.0);
  float nr = clamp(1.3 - px * 45.0, 0.0, 1.0);
  col *= (0.9 + 0.16 * vSeed) * (0.84 + 0.3 * vn(p * 0.9 + vSeed * 40.0)) * (0.93 + 0.14 * vn(q * 14.0) * nr) * (1.0 - 0.2 * smoothstep(0.55, 0.8, vn(p * 2.1 + vSeed * 9.0)));
  bumpW = vec3(vn(q * vec2(9.0, 130.0)) - 0.5, 0.0, vn(q * vec2(9.0, 130.0) + 7.0) - 0.5) * 0.35 * nr;
  rough_ = 0.88;
}
col *= mix(0.7, 1.0, up) * (1.0 - 0.36 * uWet);
diffuseColor.rgb = col;
rough_ = mix(rough_, 0.3, uWet * up * 0.8);`, { vertexColors: true }, { defines: { USE_ISEED: '' }, post: sh => {
    sh.uniforms.uGravel = { value: gravelTex() };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGravel;');
  } });
}

// 人行道：方砖缝、每块砖深浅不同；每块人行道四边一圈路缘石
export function slabMat() {
  return patched('slab', `
vec3 n = normalize(vWN);
float topF = step(0.6, n.y);
vec2 p = vWP.xz;
vec2 g = p / 1.5;
vec2 aa = fwidth(g) + 1e-4;
float seam = 1.0 - rect(fract(g), vec2(0.02), vec2(0.98), aa);
vec3 col = diffuseColor.rgb * (0.9 + 0.16 * h21(floor(g))) * (0.92 + 0.16 * vn(p * 0.5));
col *= 1.0 - seam * 0.3 * clamp(1.0 - max(aa.x, aa.y) * 2.0, 0.0, 1.0);
col *= 1.0 - 0.3 * smoothstep(0.7, 0.85, fbm(p * 0.6));
float de = min(vSize.x * 0.5 - abs(vLoc.x), vSize.z * 0.5 - abs(vLoc.z));
float curb = 1.0 - step(0.35, de);
col = mix(col, vec3(0.3, 0.295, 0.28), curb * topF * 0.8);
col *= mix(0.7, 1.0, topF);
float wk = uWet * (0.5 + 0.5 * smoothstep(0.5, 0.7, vn(p * 0.3)));
col *= 1.0 - wk * 0.3;
diffuseColor.rgb = col;
rough_ = mix(0.88, 0.15, wk * topF);
lampK = 1.6;`);
}

// 港口堆场、工厂院子：大块水泥地，油渍、轮胎印、褪色的黄色停车线
export function yardMat() {
  return patched('yard', `
vec2 p = vWP.xz;
vec2 paa = fwidth(p) + 1e-4;
float fade = 1.0 - smoothstep(120.0, 300.0, distance(vWP, uCam));
vec2 g = fract(p / 5.0);
float seam = 1.0 - rect(g, vec2(0.012), vec2(0.988), paa / 5.0);
vec3 col = vec3(0.2, 0.196, 0.185) * (0.9 + 0.2 * h21(floor(p / 5.0))) * (0.86 + 0.28 * vn(p * 0.35));
col *= 1.0 - seam * 0.3 * fade;
col *= 1.0 - 0.4 * smoothstep(0.6, 0.82, fbm(p * 0.15 + 3.0));
col *= 1.0 - 0.25 * smoothstep(0.55, 0.75, vn(p * vec2(0.08, 1.3))) * fade;
float ln = aline(fract(p.x / 15.5) * 15.5 - 1.5, 0.08) * step(0.3, fract(p.y / 15.0)) * fade;
col = mix(col, vec3(0.5, 0.36, 0.05), ln * 0.6 * (0.5 + 0.5 * vn(p * 1.7)));
float pud = smoothstep(0.45, 0.68, vn(p * 0.11) * 0.7 + vn(p * 0.5) * 0.3);
float wk = uWet * (0.4 + 0.6 * pud);
col *= 1.0 - uWet * 0.3 - wk * 0.2;
diffuseColor.rgb = col;
rough_ = mix(0.9, 0.06 + 0.12 * (1.0 - pud), wk);
lampK = 1.6;`);
}

// 路面：按这条路自己的断面画标线。vRd = (横向位置, 离 a 端路口外沿, 离 b 端路口外沿, 半宽)；
// vRk = (路的种类, 标志位, 停车位位置, 边线位置)。种类：0 街道 1 大道 2 快速路 3 匝道 4 山路 5 郊外公路 6 路口铺面。
// 标志位：1 a 端是路口，2 b 端是路口，4 单行，8 路口画斑马线
export function roadMat() {
  return patched('road', `
vec2 p = vWP.xz;
float dcam = distance(vWP, uCam);
float fade = 1.0 - smoothstep(150.0, 320.0, dcam);
vec2 paa = fwidth(p) + 1e-4;
float kind = floor(vRk.x + 0.5);
float fl = floor(vRk.y + 0.5);
float jA = mod(fl, 2.0), jB = mod(floor(fl * 0.5), 2.0), one = mod(floor(fl * 0.25), 2.0), cwk = mod(floor(fl * 0.125), 2.0);
float lat = vRd.x, al = abs(lat), hw = vRd.w, edgeL = vRk.w, park = vRk.z;
float dA = jA > 0.5 ? vRd.y : 1e4, dB = jB > 0.5 ? vRd.z : 1e4;
float de = min(dA, dB);
// 开往最近那个路口的半边（停止线画在这边）
float side = dA < dB ? -lat : lat;
float along = vRd.y;
bool pad = kind > 5.5;
bool conc = kind > 1.5 && kind < 3.5;
// 沥青（快速路是浅色的水泥路面）：大块色差、补丁、细颗粒、裂缝
vec3 col = conc ? vec3(0.085, 0.085, 0.082) : vec3(0.034, 0.035, 0.037);
col *= 0.82 + 0.36 * vn(p * 0.06);
col *= 0.9 + 0.2 * vn(p * 0.9);
col *= 0.92 + 0.16 * vn(p * 9.0) * fade;
vec2 pc = floor(p / vec2(7.0, 5.0));
float patchM = step(0.86, h21(pc)) * rect(fract(p / vec2(7.0, 5.0)), vec2(0.15), vec2(0.8, 0.75), paa / vec2(7.0, 5.0));
col = mix(col, col * 0.7, patchM * (conc ? 0.4 : 1.0));
float crack = smoothstep(0.035, 0.0, abs(fbm(p * 0.35) - 0.5)) * fade;
col *= 1.0 - crack * 0.45;
float paint = 0.0;
if (!pad) {
  vec2 rc = vec2(along, lat);
  if (conc) col *= 1.0 - aline((fract(along / 4.5) - 0.5) * 4.5, 0.025) * 0.3 * fade;
  // 车道中间的油渍
  float l1 = kind < 0.5 ? 3.0 : kind < 1.5 ? 2.0 : kind < 2.5 ? 2.6 : kind < 3.5 ? 0.0 : kind < 4.5 ? 1.8 : 2.0;
  float l2 = kind > 0.5 && kind < 1.5 ? 5.4 : kind > 1.5 && kind < 2.5 ? 6.0 : -99.0;
  float oil = (1.0 - smoothstep(0.0, 0.7, abs(al - l1))) + (1.0 - smoothstep(0.0, 0.7, abs(al - l2)));
  col *= 1.0 - oil * 0.22 * step(8.0, de);
  float worn = 0.7 + 0.3 * vn(rc * vec2(0.7, 3.0));
  float dash9 = aline(abs(fract(along / 9.0) - 0.5) * 9.0, 1.5);
  // 中线：街道、大道、山路、快速路是双黄线；郊外公路是黄色虚线（可以超车）；单行路左边是黄色边线
  float yl;
  if (one < 0.5) {
    // 快速路中间是隔离墩，内侧路肩上一条黄色实线
    yl = kind > 4.5 ? aline(lat, 0.07) * aline(abs(fract(along / 9.0) - 0.5) * 9.0, 1.8) : kind > 1.5 && kind < 2.5 ? aline(al - 0.95, 0.08) : aline(al - 0.2, 0.075);
    yl *= step(6.0, de);
  } else yl = aline(lat + edgeL, 0.08) * step(4.6, de);
  // 白色边线、车道分隔虚线（3 米线 6 米空）
  float wl = aline(al - edgeL, 0.07) * step(4.6, de) * (one > 0.5 ? step(0.0, lat) : 1.0);
  float lw = kind > 0.5 && kind < 1.5 ? 3.7 : kind > 1.5 && kind < 2.5 ? 4.3 : -99.0;
  float dash = aline(al - lw, 0.06) * dash9 * step(6.0, de);
  // 路边停车格
  float tick = park > 0.5 && kind < 1.5 ? aline((fract(along / 6.5) - 0.5) * 6.5, 0.06) * step(edgeL, al) * step(al, hw - 0.4) * step(8.0, de) : 0.0;
  // 斑马线、停止线（单行路只在出口那头画，横跨整条路）
  float cw = cwk * step(1.6, de) * step(de, 4.6) * step(al, hw - 0.7) * aline(fract(lat / 1.1 + 0.25) - 0.5, 0.25);
  float stp = step(5.0, de) * step(de, 5.5) * step(one > 0.5 ? -edgeL : 0.3, side) * step(side, edgeL) * (one > 0.5 ? step(dB, dA) : 1.0);
  float white = clamp(max(max(wl, tick), max(cw, stp)) + dash, 0.0, 1.0) * worn;
  col = mix(col, vec3(0.6, 0.38, 0.03), yl * worn);
  col = mix(col, vec3(0.5), white);
  paint = clamp(yl * worn + white, 0.0, 1.0);
  // 路边排水沟：靠近路缘更暗
  if (kind < 1.5) col *= 1.0 - (1.0 - smoothstep(0.0, 0.8, hw - al)) * 0.25;
}
// 快速路、匝道的路灯（不在路灯光照图里，按离灯多远直接算）：主线中间每 45 米一根双臂灯，灯头在两边车道上方；
// 匝道右侧每 40 米一根。park 这一位存的是灯的相位（这一段的 along 加上它，整倍数处有灯）
float fwl = 0.0;
if (kind > 1.5 && kind < 3.5 && !pad) {
  float st = kind < 2.5 ? 45.0 : 40.0;
  float q = mod(along + park, st);
  float dq = min(q, st - q);
  float lx = kind < 2.5 ? abs(al - 2.6) : abs(lat - 2.65);
  float r2 = dq * dq + lx * lx;
  fwl = 1123.0 / pow(108.0 + r2, 1.5) * step(6.0, de);
  lampK = 0.0;
}
glow += col * vec3(1.0, 0.9, 0.76) * fwl * 2.2 * uNight;
// 下雨：路面变深、变光滑，积水的地方像镜子一样映出天空
float pud = smoothstep(0.45, 0.68, vn(p * 0.11) * 0.7 + vn(p * 0.5) * 0.3);
float wk = uWet * (0.4 + 0.6 * pud);
col *= 1.0 - uWet * 0.35 - wk * 0.25;
diffuseColor.rgb = col;
rough_ = mix(mix(0.92, 0.7, paint), 0.04 + 0.12 * (1.0 - pud), wk);
metal_ = 0.0;
if (lampK > 0.5) lampK = 1.6;`, {}, { post: sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aRd; attribute vec4 aRk; varying vec4 vRd; varying vec4 vRk;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRd = aRd; vRk = aRk;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRd; varying vec4 vRk;');
  } });
}

// 草叶贴图（1.6 米见方、四方连续）：一片片草叶画出来。R 明暗，G 枯黄的程度，B、A 叶面朝哪边歪（当法线用）
let grassT = null;
function grassTex() {
  if (grassT) return grassT;
  const N = 512, d = new Uint8Array(N * N * 4);
  let s = 20240611;
  const R = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < d.length; i += 4) { d[i] = 26; d[i + 1] = 90; d[i + 2] = d[i + 3] = 128; }
  const n = 15000;
  for (let k = 0; k < n; k++) {
    // 先画的在底下，暗；后画的在上面，亮
    const up = k / n, len = 14 + R() * 24, w = 1 + R() * 1.1, dry = R() < 0.1 ? 150 + R() * 105 : R() * 70, l = 44 + up * 92 + R() * 46;
    let x = R() * N, y = R() * N, a = R() * 6.2832;
    const bend = (R() - 0.5) * 0.07, lean = 60 * (R() - 0.5);
    for (let t = 0; t < len; t += 0.8) {
      const c = Math.cos(a), q = Math.sin(a), f = t / len, h = w * (1 - f * f * 0.85);
      for (let e = -2; e <= 2; e++) {
        if (Math.abs(e) > h) continue;
        const i = ((Math.round(y + c * e) & 511) * N + (Math.round(x - q * e) & 511)) * 4;
        d[i] = l * (0.62 + 0.5 * f); d[i + 1] = dry;
        d[i + 2] = 128 - q * (lean + e * 40) + c * 26; d[i + 3] = 128 + c * (lean + e * 40) + q * 26;
      }
      x += c * 0.8; y += q * 0.8; a += bend;
    }
  }
  const t = grassT = new T.DataTexture(d, N, N, T.RGBAFormat);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
// 草坪：近处看得见草叶，远处是割草机来回走的条纹、长得好和发黄的地方。每块草坪（实例）条纹方向、长势各不相同
// drape：铺在山坡上的草坪（hills.js），颜色在顶点色里，种子在 iSeed 里
export function grassMat(drape) {
  return patched(drape ? 'grass-d' : 'grass', `
vec3 n = normalize(vWN);
vec2 p = vWP.xz;
float dc = distance(vWP, uCam), sd = fract(vSeed * 17.3);
// 同一张贴图转个角度、放大一点再叠一层，看不出重复
vec4 g = mix(texture2D(uGrass, p / 1.6), texture2D(uGrass, mat2(0.8, -0.6, 0.6, 0.8) * p / 2.17 + 0.37), smoothstep(0.38, 0.62, vn(p * 0.8)));
float big = fbmR(p * 0.09 + sd * 40.0), mid = vn(p * 0.7) * 0.6 + vn(p * 2.3 + 7.0) * 0.4;
float dry = clamp((big - 0.47) * 2.6 + (mid - 0.5) * 0.9 + (sd - 0.5) * 0.7, 0.0, 1.0);
vec3 col = diffuseColor.rgb;
col = mix(col * vec3(0.86, 0.95, 0.92), col * vec3(1.42, 1.13, 0.98), dry * 0.75);
col = mix(col, col * vec3(0.72, 0.9, 0.85), smoothstep(0.62, 0.8, fbmR(p * 0.33 + 31.0)) * 0.6);      // 三叶草
// 单片的枯叶
col = mix(col, vec3(dot(col, vec3(0.4, 0.55, 0.05))) * vec3(1.45, 1.2, 0.72), g.g * g.g * (0.35 + 0.5 * dry));
col *= (0.24 + 1.75 * g.r) * (0.86 + 0.28 * mid);
// 割草条纹：叶子朝里倒的一道亮、朝外倒的一道暗，顺着看最明显
bool alt = vSeed > 0.5;
float sx = (alt ? p.x : p.y) / 1.12, aa = fwidth(sx);
float st = smoothstep(-0.12 - aa, 0.12 + aa, sin(sx * 6.2832) * 0.5) * 2.0 - 1.0;
vec3 V_ = normalize(vWP - uCam);
st *= clamp(1.3 - aa * 2.2, 0.0, 1.0) * step(0.3, sd) * (1.0 - 0.6 * dry);
col *= 1.0 + st * (0.035 + 0.1 * abs(alt ? V_.z : V_.x));
float near = 1.0 - smoothstep(8.0, 34.0, dc);
bumpW = vec3(g.b - 0.5, 0.0, g.a - 0.5) * 1.9 * near;
diffuseColor.rgb = col * mix(0.55, 1.0, step(0.6, n.y));
// 逆着光看，草叶透亮
glow += diffuseColor.rgb * vec3(1.0, 1.05, 0.5) * uSunC * pow(clamp(dot(V_, uSunDir), 0.0, 1.0), 3.0) * 0.16;
rough_ = 0.92;
lampK = 1.3;`, drape ? { vertexColors: true } : {}, { defines: drape ? { USE_ISEED: '' } : undefined, post: sh => {
    sh.uniforms.uGrass = { value: grassTex() };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uGrass;');
  } });
}

// 高架桥的水泥：桥面板侧面、桥底、防撞墙、桥墩。顶点色 × 世界坐标的深浅，竖面上一道道水渍，桥底更暗
export function concreteMat() {
  return patched('concrete', `
vec3 n_ = normalize(vWN);
vec3 an = abs(n_);
vec2 q = an.y > 0.6 ? vWP.xz : (an.x > an.z ? vWP.zy : vWP.xy);
float lod_ = 1.0 - smoothstep(60.0, 220.0, distance(vWP, uCam));
vec3 col = diffuseColor.rgb * (0.84 + 0.26 * vn(q * 0.35)) * (0.94 + 0.1 * vn(q * 2.7) * lod_);
float side_ = 1.0 - step(0.6, an.y);
float streak = smoothstep(0.5, 0.9, vn(vec2((an.x > an.z ? vWP.z : vWP.x) * 1.3, vWP.y * 0.12))) * side_;
col *= 1.0 - 0.22 * streak;
col *= mix(1.0, 0.72, step(0.6, -n_.y));
float wk = uWet * (0.6 + 0.4 * step(0.6, n_.y));
col *= 1.0 - wk * 0.28;
diffuseColor.rgb = col;
rough_ = mix(0.92, 0.45, wk * step(0.6, n_.y));
lampK = 1.0;`, { vertexColors: true });
}

// 清水河河道的混凝土：伸缩缝、岸坡上顺坡流下的水渍、坡脚常年潮湿的深色、低水槽两边的青苔
export function channelMat() {
  const CX = CHANNEL.cx.toFixed(2), CY = CHANNEL.y.toFixed(2);
  return patched('channel', `
vec3 n_ = normalize(vWN);
vec3 an = abs(n_);
vec2 q = an.y > 0.6 ? vWP.xz : (an.x > an.z ? vWP.zy : vWP.xy);
float lod_ = 1.0 - smoothstep(60.0, 220.0, distance(vWP, uCam));
vec3 col = diffuseColor.rgb * (0.84 + 0.26 * vn(q * 0.35)) * (0.94 + 0.1 * vn(q * 2.7) * lod_);
float below = 1.0 - smoothstep(-1.2, -0.2, vWP.y);
float ax = abs(vWP.x - ${CX});
float jz = aline((fract(vWP.z / 6.0) - 0.5) * 6.0, 0.035);
float jx = aline((fract((vWP.x - ${CX}) / 3.125) - 0.5) * 3.125, 0.03) * step(0.9, an.y) * step(vWP.y, ${CY} + 0.05);
col *= 1.0 - max(jz, jx) * 0.35 * below * lod_;
col *= 0.86 + 0.24 * vn(q * 0.045);
float bank = step(0.6, an.y) * (1.0 - step(0.95, an.y));
// 斜坡上顺着坡往下流的雨水印、坡顶压顶下面的滴水黑道、洪水退了留下的一道泥线
float stain = smoothstep(0.45, 0.85, vn(vec2(vWP.z * 0.9, vWP.y * 0.25))) * bank;
col = mix(col, col * vec3(0.74, 0.7, 0.62), stain * 0.6);
float drip = smoothstep(0.55, 0.9, vn(vec2(vWP.z * 2.3, 3.7))) * smoothstep(-2.8, -0.3, vWP.y) * (bank + (1.0 - step(0.6, an.y)) * below);
col *= 1.0 - 0.22 * drip;
float hwl = ${CY} + 2.0 + 0.35 * vn(vec2(vWP.z * 0.15, 9.1));
float silt = (1.0 - smoothstep(hwl - 0.25, hwl, vWP.y)) * below;
col = mix(col, col * vec3(0.8, 0.76, 0.66), silt * 0.75);
float moist = (1.0 - smoothstep(${CY}, ${CY} + 1.6, vWP.y)) * below;
col *= 1.0 - 0.2 * moist;
float algae = (1.0 - smoothstep(2.2, 5.5, ax)) * step(vWP.y, ${CY} + 0.05) * (0.6 + 0.4 * vn(vWP.xz * 0.7));
col = mix(col, vec3(0.045, 0.06, 0.03), algae * 0.65);
float wetE = (1.0 - smoothstep(2.3, 3.6, ax)) * step(vWP.y, ${CY} + 0.05);
col = mix(col, col * vec3(0.5, 0.56, 0.46), wetE);
float side_ = 1.0 - step(0.6, an.y);
float streak = smoothstep(0.5, 0.9, vn(vec2((an.x > an.z ? vWP.z : vWP.x) * 1.3, vWP.y * 0.12))) * side_;
col *= 1.0 - 0.22 * streak;
col *= mix(1.0, 0.72, step(0.6, -n_.y));
float wk = uWet * (0.6 + 0.4 * step(0.6, n_.y));
col *= 1.0 - wk * 0.28;
diffuseColor.rgb = col;
rough_ = mix(mix(0.92, 0.55, max(algae, wetE)), 0.4, wk * step(0.6, n_.y));
lampK = 1.0 - below * 0.7;`, { vertexColors: true });
}

export function pavingMat() {
  return patched('paving', `
vec3 n = normalize(vWN);
vec2 p = vWP.xz;
vec2 g = p / vec2(0.9, 0.6) + vec2(step(1.0, mod(floor(p.y / 0.6), 2.0)) * 0.5, 0.0);
vec2 aa = fwidth(g) + 1e-4;
float s = 1.0 - rect(fract(g), vec2(0.04), vec2(0.96), aa);
float lod = clamp(1.0 - max(aa.x, aa.y) * 1.5, 0.0, 1.0);
vec3 col = diffuseColor.rgb * (0.86 + 0.24 * h21(floor(g)) * lod);
col *= 1.0 - s * 0.3 * lod;
float ring = 0.5 + 0.5 * sin(length(vWP.xz - uPlaza) * 1.2);
col *= (0.95 + 0.05 * ring) * mix(0.75, 1.0, step(0.6, n.y));
col *= 1.0 - uWet * 0.3;
diffuseColor.rgb = col;
rough_ = mix(0.8, 0.2, uWet);
lampK = 1.6;`, {}, { post: sh => {
    sh.uniforms.uPlaza = U.uPlaza;
    sh.fragmentShader = 'uniform vec2 uPlaza;\n' + sh.fragmentShader;
  } });
}

// 踩实的泥地、碎石地：rects 是 [x0, z0, x1, z1, 圆角]，边上参差不齐地和草地混在一起
export function dirtMat(rects, key) {
  const f = v => v.toFixed(3);
  return patched('dirt-' + key, `
vec2 p = vWP.xz; float d = 1e3; vec2 q_;
${rects.map(([a, b, c, e, r = 1]) => `q_ = abs(p - vec2(${f((a + c) / 2)}, ${f((b + e) / 2)})) - vec2(${f((c - a) / 2 - r)}, ${f((e - b) / 2 - r)}); d = min(d, length(max(q_, 0.0)) + min(max(q_.x, q_.y), 0.0) - ${f(r)});`).join('\n')}
float fd = 1.0 - smoothstep(35.0, 120.0, distance(vWP, uCam)), e_ = d + (fbm(p * 0.6) - 0.5) * 2.2 + (vn(p * 3.7) - 0.5) * 0.7;
vec2 pr = mat2(0.8, -0.6, 0.6, 0.8) * p; vec3 c_ = mix(vec3(0.118, 0.086, 0.052), vec3(0.205, 0.156, 0.10), fbmR(pr * 0.27 + 7.0));
c_ *= 0.84 + 0.30 * fbmR(pr * 1.9); c_ *= 1.0 + (vn(pr * 9.0 + 1.5 * vn(p * 5.0)) - 0.5) * 0.38 * (1.0 - smoothstep(14.0, 46.0, distance(vWP, uCam)));
c_ *= 1.0 - 0.20 * smoothstep(0.50, 0.70, fbmR(p * vec2(0.22, 0.9) + 3.0));
vec2 pp = mat2(0.8, -0.6, 0.6, 0.8) * p * 5.3 + 1.3 * vec2(vn(p * 1.7), vn(p * 1.7 + 9.0)), g_ = floor(pp), o_ = fract(pp) - 0.5; float h_ = h21(g_), s_ = step(0.80, h_) * (1.0 - smoothstep(0.05, 0.10 + 0.16 * fract(h_ * 51.0), length(o_ + 0.62 * (vec2(fract(h_ * 171.0), fract(h_ * 293.0)) - 0.5))));
c_ = mix(c_, vec3(0.27, 0.25, 0.215) * (0.5 + 0.8 * fract(h_ * 91.0)), s_ * 0.8 * (1.0 - smoothstep(10.0, 38.0, distance(vWP, uCam))));
c_ *= 1.0 - 0.45 * uWet;
diffuseColor = vec4(c_, 1.0 - smoothstep(-0.9, 0.25, e_)); rough_ = mix(0.97, 0.6, uWet);`, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
}

// 顶点色 + 自发光属性（车灯、霓虹）的通用材质；顶点色已经是线性值
export function vcMat(key = 'vc', params = {}) {
  const m = new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.75, metalness: 0 }, params));
  m.onBeforeCompile = sh => {
    sh.uniforms.uL = U.uLights; for (const k of ['uLampMap', 'uLampBox', 'uNight', 'uBeamP', 'uBeamD']) sh.uniforms[k] = U[k];
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float emit;\nvarying float vEmit; varying vec3 vPW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vEmit = emit;
{ vec4 w_ = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  w_ = instanceMatrix * w_;
#endif
  vPW = (modelMatrix * w_).xyz; }`);
    // 夜里路灯也照得到（跟 lampLight 一样）
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEmit; varying vec3 vPW;\nuniform float uL; uniform sampler2D uLampMap; uniform vec4 uLampBox; uniform float uNight;\n' + BEAM)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += vColor * vEmit * uL * 2.0 + diffuseColor.rgb * beamLight(vPW);
{ vec2 lu = (vPW.xz - uLampBox.xy) / uLampBox.zw;
  if (lu.x > 0.0 && lu.y > 0.0 && lu.x < 1.0 && lu.y < 1.0) totalEmissiveRadiance += diffuseColor.rgb * texture2D(uLampMap, lu).rgb * (1.4 * uNight) * (1.0 - smoothstep(3.0, 13.0, vPW.y)); }`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// 人物用：顶点色 × 实例颜色，夜里也能被路灯照到
export function charMat(params = {}) {
  return patched('people', '', Object.assign({ vertexColors: true }, params), { post: roomLit });
}

// 普通标准材质（颜色按 sRGB 写）
// ---------- 植物 ----------
// 树叶随风轻轻摆：每棵树相位不同，越高摆得越多（只在顶点里挪一点，不影响影子）
const SWAY_TREE = `
#ifdef USE_INSTANCING
{ float ph_ = dot(instanceMatrix[3].xz, vec2(0.37, 0.23));
  float k_ = max(transformed.y - 1.8, 0.0);
  transformed.x += sin(uTime * 1.3 + ph_) * k_ * 0.011 + sin(uTime * 4.1 + ph_ + transformed.y) * 0.012;
  transformed.z += sin(uTime * 1.07 + ph_ * 1.7) * k_ * 0.008; }
#endif`;
const SWAY_PALM = `
#ifdef USE_INSTANCING
{ float ph_ = dot(instanceMatrix[3].xz, vec2(0.37, 0.23));
  float k_ = length(transformed.xz);
  transformed.y += sin(uTime * 1.9 + ph_ + k_ * 0.9) * k_ * 0.022;
  transformed.x += sin(uTime * 1.2 + ph_) * k_ * 0.012; }
#endif`;
// 插片式树叶：贴图带透明（按 alpha 裁掉）× 顶点色（树冠里面、下面暗）× 实例色调。
// 两面都画，法线统一朝树冠外面（不按正反面翻），整团树冠的明暗才像一个球；背光的一面透一点光
// 叶片是侧着看的薄片，掠射角的高光会让树冠边上一圈发白：压低
const LEAF_DULL = `#include <lights_fragment_end>
reflectedLight.directSpecular *= 0.25; reflectedLight.indirectSpecular *= 0.35;`;
export function foliageMat(tex, key, palm = false) {
  const m = patched(key, `
vec3 V_ = normalize(vWP - uCam);
${palm ? '' : `// 侧对着镜头的叶片会变成一条细长的怪形状：这种角度的叶片（贴图左半）直接不画，由后面的叶片和芯补上
{ vec3 fn_ = normalize(cross(dFdx(vWP), dFdy(vWP)));
  float face_ = abs(dot(fn_, V_));
  float th_ = 0.1 + 0.16 * h21(floor(gl_FragCoord.xy));
  diffuseColor.a *= mix(1.0, step(th_, face_), step(vUv.x, 0.5)); }`}
float back_ = pow(clamp(dot(V_, uSunDir), 0.0, 1.0), 4.0);
glow += diffuseColor.rgb * vec3(1.0, 1.1, 0.5) * uSunC * (back_ * 0.22 + 0.035);   // 逆光透亮，加上树冠里来回散射的一点光
rough_ = 0.9;
lampK = 0.7;`, { map: tex, alphaTest: 0.5, side: T.DoubleSide, vertexColors: true }, {
    vert: palm ? SWAY_PALM : SWAY_TREE,
    post: sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>',
        T.ShaderChunk.normal_fragment_begin.replace('normal = normal * faceDirection;', '')).replace('#include <lights_fragment_end>', LEAF_DULL);
    },
  });
  // 影子也要按叶片的形状裁（r128 的阴影不会自动用主材质的贴图）
  m.userData.depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: tex, alphaTest: 0.5, side: T.DoubleSide });
  return m;
}
// 远处的树：贴片绕竖直轴转向镜头，从高处看时跟着仰起来一些；法线在贴片坐标里（x 右、y 上、z 朝镜头），这里转到世界坐标
export function farTreeMat(tex) {
  return patched('leaf-far', `
vec3 V_ = normalize(vWP - uCam);
float back_ = pow(clamp(dot(V_, uSunDir), 0.0, 1.0), 4.0);
glow += diffuseColor.rgb * vec3(1.0, 1.1, 0.5) * uSunC * (back_ * 0.22 + 0.035);
rough_ = 0.9;
lampK = 0.7;`, { map: tex, alphaTest: 0.4, vertexColors: true }, {
    vert: `
#ifdef USE_INSTANCING
{ vec3 f_ = cameraPosition - instanceMatrix[3].xyz;
  float l_ = max(length(f_.xz), 0.01), e_ = clamp(f_.y / l_, -0.3, 0.8);
  vec3 z_ = vec3(f_.x / l_, 0.0, f_.z / l_), r_ = vec3(z_.z, 0.0, -z_.x), u_ = normalize(vec3(0.0, 1.0, 0.0) - z_ * e_);
  transformed = r_ * position.x + u_ * position.y;
  objectNormal = normalize(r_ * normal.x + vec3(0.0, normal.y, 0.0) + z_ * normal.z);
  vNormal = normalize((viewMatrix * vec4(objectNormal, 0.0)).xyz); }
#endif`,
    post: sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', LEAF_DULL); },
  });
}
// 树皮：竖向的裂纹和斑驳
export function barkMat() {
  return patched('bark', `
float ang_ = atan(vLoc.z, vLoc.x);
float bk = vn(vec2(ang_ * 2.5, vLoc.y * 1.3)) * 0.6 + vn(vec2(ang_ * 8.0, vLoc.y * 4.5)) * 0.4;
diffuseColor.rgb *= 0.55 + 0.75 * bk;
rough_ = 0.95;`, { color: lin(0x7a6a59) });
}
// 棕榈树干：一圈一圈的叶痕
export function palmBarkMat() {
  return patched('palmbark', `
float yy = vLoc.y / 0.26;
float aa_ = fwidth(yy) + 1e-4;
float lod_ = clamp(1.0 - aa_ * 2.0, 0.0, 1.0);
float rg = fract(yy);
float ridge = smoothstep(0.0, 0.3, rg) * (1.0 - smoothstep(0.55, 1.0, rg));
float ang_ = atan(vLoc.z, vLoc.x);
diffuseColor.rgb *= mix(0.85, 0.6 + 0.5 * ridge, lod_) * (0.85 + 0.3 * vn(vec2(ang_ * 3.0, vLoc.y * 0.7)));
bumpW = vec3(0.0, (ridge - 0.5) * 0.45 * lod_, 0.0);
rough_ = 0.95;`, { color: lin(0x8f806c) });
}

// ---------- 建筑细节 ----------
// 阳台、空调外机、屋顶设备：顶点色 × 实例颜色，带一点脏旧的深浅
export function detailMat(params = {}) {
  return patched('detail', `
diffuseColor.rgb *= 0.9 + 0.2 * vn(vWP.xz * 0.9 + vWP.y * 0.7);
rough_ = 0.8;`, Object.assign({ vertexColors: true }, params));
}
// 女儿墙：墙色，顶上一道浅灰的压顶
export function parapetMat() {
  return patched('parapet', `
float cop_ = step(vTop - 0.08, vWP.y);
diffuseColor.rgb *= 0.9 + 0.18 * vn(vWP.xz * 1.1 + vWP.y);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.4, 0.39, 0.37), cop_);
rough_ = 0.88;`);
}
// 屋顶机房：横向百叶的金属墙
export function louverMat() {
  return patched('louver', `
vec3 n_ = normalize(vLN);
float side_ = 1.0 - step(0.6, abs(n_.y));
float lv = vLoc.y / 0.14;
float aa_ = fwidth(lv) + 1e-4;
float lod_ = clamp(1.0 - aa_ * 2.0, 0.0, 1.0);
float sl = smoothstep(0.35 - aa_, 0.35 + aa_, fract(lv));
diffuseColor.rgb *= mix(1.0, mix(0.8, 0.55 + 0.45 * sl, lod_), side_);
bumpW = vec3(0.0, (sl - 0.5) * 0.6, 0.0) * side_ * lod_;
rough_ = 0.55; metal_ = 0.45;`);
}
export function std(hex, rough = 0.8, metal = 0, extra = {}) {
  return new T.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: rough, metalness: metal }, extra));
}

// 地面光晕（路灯光池、车灯照地）：加色混合，手动雾
export function glowMat(intensity = U.uNight) {
  return new T.ShaderMaterial({
    uniforms: { uI: intensity, fogNear: U.fogNear, fogFar: U.fogFar },
    vertexShader: `
varying vec2 vUv; varying vec3 vCol; varying float vDepth;${AIR_DIST}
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
  vDepth = airDist((vec4(mv.xyz, 0.0) * viewMatrix).xyz, cameraPosition.y);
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

// 灯的光晕：正对镜头的小方片，夜里才亮；远处稍微放大，远远看去还是一个个光点
export function haloMat(intensity = U.uNight) {
  return new T.ShaderMaterial({
    uniforms: { uI: intensity, fogNear: U.fogNear, fogFar: U.fogFar },
    vertexShader: `
uniform float fogNear; uniform float fogFar;${AIR_DIST}
varying vec2 vUv; varying vec3 vCol; varying float vFade;
void main(){
  vUv = uv;
  #ifdef USE_INSTANCING_COLOR
    vCol = instanceColor;
  #else
    vCol = vec3(1.0);
  #endif
  vec3 c = vec3(0.0); float s = 1.0;
  #ifdef USE_INSTANCING
    c = instanceMatrix[3].xyz; s = length(instanceMatrix[0].xyz);
  #endif
  vec4 mv = modelViewMatrix * vec4(c, 1.0);
  float dist = -mv.z;
  vFade = 1.0 - smoothstep(fogNear, fogFar * 1.3, airDist((vec4(mv.xyz, 0.0) * viewMatrix).xyz, cameraPosition.y));
  mv.xy += position.xy * s * (1.0 + dist * 0.006);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `
uniform float uI;
varying vec2 vUv; varying vec3 vCol; varying float vFade;
void main(){
  float d = length(vUv - 0.5) * 2.0;
  float a = (exp(-d * d * 22.0) * 1.2 + pow(max(0.0, 1.0 - d), 3.0) * 0.28) * uI * vFade;
  gl_FragColor = vec4(vCol * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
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
  a = min(a * mix(0.85, 1.15, smoothstep(30.0, 120.0, vD)), 0.85);
  gl_FragColor = vec4(uC * a, a);
}`,
    transparent: true,
    depthWrite: false,
    // 盖在后面的颜色上，而不是一味加亮：白天不会糊成死白，夜里背景黑，看上去还是在发光
    blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
    side: T.DoubleSide,
  });
}

// 天空：颜色是线性值，最后和场景其余部分一样做色调映射和 sRGB 编码，地平线和雾色才对得上
export function skyMat() {
  return new T.ShaderMaterial({
    uniforms: {
      uTop: { value: new T.Color() }, uHor: { value: new T.Color() }, uBot: { value: new T.Color() },
      uSun: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: new T.Color() }, uAir: { value: AIR },
      uNight: U.uNight, uTime: U.uTime, uCloud: U.uCloud, uEnv: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
uniform vec3 uTop, uHor, uBot, uSun, uSunCol; uniform float uNight, uTime, uCloud, uEnv;
varying vec3 vDir;${AIR_COLOR}
float hh(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * n2(p); p *= 2.03; a *= 0.5; } return s; }
// 星星：天空按立方体的六个面分格（约一度一格），每格最多一颗；大小跟着像素走，多数很暗、少数很亮，颜色有冷有暖，轻轻闪烁
vec3 stars(vec3 d, float px){
  vec3 a = abs(d); vec2 p; float m, f;
  if (a.x > a.y && a.x > a.z) { p = d.yz; m = a.x; f = d.x > 0.0 ? 1.0 : 2.0; }
  else if (a.y > a.z) { p = d.xz; m = a.y; f = 3.0; }
  else { p = d.xy; m = a.z; f = d.z > 0.0 ? 4.0 : 5.0; }
  p = p / m * 46.0 + 50.0;
  vec2 i = floor(p), g = (i + f * vec2(131.0, 57.0)) * 0.0137;
  float r = hh(g + 0.31), b = hh(g + 0.73), k = hh(g + 0.11);
  if (r > 0.17) return vec3(0.0);
  vec2 q = fract(p) - 0.5 - (vec2(hh(g + 0.47), hh(g + 0.59)) - 0.5) * 0.66;
  b = 0.05 + 0.95 * pow(b, 7.0);
  float w = max(px * 46.0 / m * 0.72, 0.026) * (0.85 + 0.75 * b);
  float tw = 0.82 + 0.18 * sin(uTime * (2.5 + 5.0 * k) + k * 90.0);
  return mix(vec3(1.0, 0.8, 0.6), vec3(0.7, 0.82, 1.0), smoothstep(0.05, 0.6, k)) * exp(-dot(q, q) / (w * w)) * b * tw;
}
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 col = airSky(d);
  col = mix(col, uBot, smoothstep(-0.08, -0.35, y));
  float sd = max(dot(d, uSun), 0.0);
  float day = 1.0 - uNight;
  float sv = 1.0 - uCloud * 0.9;
  // 太阳周围的光晕（大气散射）和日轮
  col += uSunCol * (pow(sd, 6.0) * 0.35 + pow(sd, 60.0) * 0.6) * (0.35 + 0.65 * day) * sv;
  // 画反射用的环境图时（uEnv = 1）不画日轮和星星：太小太亮的点模糊后会变成噪点，高光交给平行光
  // 日轮：高的时候小而白得刺眼；快落山时大一点、上黄下橙，外面一圈光晕
  float px = max(length(dFdx(d)), length(dFdy(d))), sa = length(cross(d, uSun)), low = 1.0 - smoothstep(0.03, 0.42, uSun.y), Rs = mix(0.016, 0.027, low);
  vec3 dc = mix(vec3(1.0, 0.93, 0.82) * 12.0, mix(vec3(1.0, 0.33, 0.08) * 2.6, vec3(1.0, 0.62, 0.24) * 5.0, smoothstep(-1.0, 0.8, (y - uSun.y) / Rs)), low);
  float on = step(0.5, sd) * step(-0.02, y) * (1.0 - uCloud) * (1.0 - uEnv);
  col += uSunCol * (exp(-sa / 0.022) * 1.5 + exp(-sa / 0.075) * 0.45) * on;
  col = mix(col, dc, (1.0 - smoothstep(Rs - px * 0.8, Rs + px * 0.8, sa)) * on);
  col += uSunCol * pow(sd, 400.0) * 1.5 * uEnv * step(-0.02, y) * (1.0 - uCloud);
  float c = 0.0;
  if (y > 0.0) {
    vec2 cp = d.xz / (y + 0.12) * 1.6 + vec2(uTime * 0.008, uTime * 0.003) * (1.0 + uCloud * 2.0);
    float cv = mix(0.54, 0.16, uCloud);
    float fb = fbm(cp);
    c = smoothstep(cv, cv + 0.3, fb) * smoothstep(0.0, 0.18, y);
    // 云：向阳一面亮，背阴和厚的地方暗
    float thick = smoothstep(cv, cv + 0.5, fbm(cp + vec2(0.05, 0.02)));
    vec3 cc = mix(vec3(1.0), uSunCol, 0.55) * (0.7 + 0.9 * pow(sd, 3.0) * sv) * (1.0 - thick * 0.45);
    cc = mix(cc, airHor(d) * 1.1, 0.25 + uCloud * 0.35);
    cc = mix(cc, vec3(0.01, 0.012, 0.025), uNight * 0.9);
    cc *= 1.0 - uCloud * 0.5;
    col = mix(col, cc, c * mix(0.88, 0.98, uCloud));
  }
  // 月亮在太阳对面，所以总是满月：深色的月海、边缘略暗；星星被月亮和云挡住
  float md = max(dot(d, -uSun), 0.0);
  if (uNight > 0.01 && uEnv < 0.5 && y > -0.05) {
    vec3 t = normalize(cross(vec3(0.0, 1.0, 0.001), -uSun));
    vec2 q = vec2(dot(d, t), dot(d, cross(-uSun, t))) / 0.03;
    float r = length(q), e = px / 0.03, disc = (1.0 - smoothstep(1.0 - e * 1.6, 1.0, r)) * step(0.5, md);
    float sea = smoothstep(0.42, 0.68, n2(q * 1.7 + 5.3) * 0.7 + n2(q * 4.6 + 1.7) * 0.3) * smoothstep(1.05, 0.7, r + 0.15);
    vec3 moon = vec3(0.92, 0.93, 1.0) * (1.0 - 0.62 * sea) * (0.9 + 0.16 * n2(q * 9.0)) * (0.72 + 0.28 * sqrt(max(1.0 - r * r, 0.0)));
    float clear = uNight * (1.0 - uCloud);
    col += stars(d, px) * 1.5 * clear * smoothstep(0.45, 0.95, uNight) * smoothstep(0.02, 0.3, y) * (1.0 - c) * (1.0 - disc);      // 天黑透了星星才多
    col = mix(col, moon * 0.62, disc * clear * (1.0 - 0.75 * c));
    col += vec3(0.16, 0.19, 0.28) * pow(md, 900.0) * clear * (1.0 - 0.5 * c);
  }
  col += vec3(0.05, 0.07, 0.15) * pow(md, 30.0) * 0.35 * uNight * (1.0 - uCloud);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
    side: T.BackSide,
    depthWrite: false,
    fog: false,
  });
}

// 海面：几层波浪合成法线，菲涅尔反射天色，阳光闪烁，岸边泛白；同样走色调映射
// 水面。sea = null：清水河渠底那一道浅水；sea = { …uniforms }：海（coast.js 建网格）：镜头周围的网格随浪起伏，
// 岸边水浅能看见沙子，水边、岸壁有泡沫，浪大的时候浪尖发白；鲨鱼在水下是一道黑影
export function waterMat(sea = null) {
  const m = new T.ShaderMaterial({
    uniforms: Object.assign({
      uTime: U.uTime, uNight: U.uNight,
      uSky: { value: new T.Color() }, uTop: { value: new T.Color() }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: new T.Color() },
      uAir: { value: AIR }, fogNear: U.fogNear, fogFar: U.fogFar,
    }, sea || {}),
    defines: sea ? { SEA: '' } : {},
    transparent: !!sea,
    vertexShader: `varying vec3 vW; varying float vD;
#ifdef SEA
uniform float uTime, uSwell; uniform vec3 uCam;
${SEA_GLSL}
#endif
void main(){ vec4 w = modelMatrix * vec4(position, 1.0);
#ifdef SEA
  w.y = ${SEA_Y.toFixed(2)} + seaTide(uTime);
  float a_ = seaFade(w.xz, uCam.xz);
  if (a_ > 0.0) w.y += seaWave(w.xz, uTime).x * seaAmp(w.xz, uSwell) * a_;
#endif
  vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
uniform float uTime, uNight, fogNear, fogFar; uniform vec3 uSky, uTop, uSun, uSunCol;${AIR_DIST}${AIR_COLOR}
varying vec3 vW; varying float vD;
#ifdef SEA
uniform float uSwell, uRain; uniform vec3 uCam; uniform sampler2D uDepth; uniform vec4 uDepthBox, uShark, uShark2;
// 镜头附近的船：A 位置和朝向，B 半长、速度、半宽、吃水，C 高度、俯仰、侧倾、第几种船；uHullT 是船壳在各个高度的宽度
uniform vec4 uHullA[6], uHullB[6], uHullC[6]; uniform sampler2D uHullT, uLampMap; uniform float uHullN; uniform vec4 uLampBox;
${HASH}${BEAM}${SEA_GLSL}
// 水底下的鲨鱼：一道前宽后窄、尾巴摆来摆去的影子
float sharkShade(vec2 p, vec4 s, float t){
  if (s.w <= 0.0) return 0.0;
  vec2 d = p - s.xy; float c = cos(s.z), n = sin(s.z), u = d.x * n + d.y * c, v = d.x * c - d.y * n;
  v -= 0.28 * smoothstep(1.0, -2.6, u) * sin(u * 1.4 + t * 6.0);
  float w = 0.55 * sqrt(max(0.0, 1.0 - pow(u / 2.7, 2.0))) * smoothstep(-2.9, 0.4, u);
  w = max(w, (0.95 - abs(u - 0.55) * 1.3) * step(abs(u - 0.55), 0.7));
  w = max(w, 0.62 * smoothstep(0.42, 0.0, abs(u + 2.55)));
  return s.w * (1.0 - smoothstep(w * 0.7, w + 0.32, abs(v)));
}
#else
${HASH}
#endif
void main(){
  vec2 p = vW.xz; float t = uTime;
#ifdef SEA
  float chan = 0.0;
  // 海面网格是一整块，盖住了全岛：岛中间的在地面以下，本来就看不见；只有河道（渠底比海面低）要让开
  if (p.x > ${(CHANNEL.x0 - 4).toFixed(1)} && p.x < ${(CHANNEL.x1 + 4).toFixed(1)} && p.y > ${(CHANNEL.z0 - 10).toFixed(1)} && p.y < ${(CHANNEL.z1 + 10).toFixed(1)}) discard;
  // 船壳里面不画水（敞篷的船舱里才不会有海水）；hd 离船壳多远，hs 那条船多快
  float hd = 9.0, hs = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 B = uHullB[i]; if (B.x <= 0.0) continue;
    vec4 A = uHullA[i], C = uHullC[i]; vec2 d = p - A.xy; float lx = d.x * A.w - d.y * A.z, lz = d.x * A.z + d.y * A.w;
    if (abs(lz) > B.x + 2.0 || abs(lx) > B.z + 2.0) continue;
    float hv = ((vW.y + C.x + lz * C.y - lx * C.z) / B.w + 1.0) / 2.5; if (hv < 0.0) continue;
    float w = texture2D(uHullT, vec2((0.5 + clamp(lz / B.x * 0.5 + 0.5, 0.0, 1.0) * 16.0) / 17.0, (C.w * 8.0 + 0.5 + clamp(hv, 0.0, 1.0) * 7.0) / uHullN)).r, q = max(abs(lx) - w * B.z, abs(lz) - B.x) + 2.0 * (1.0 - smoothstep(0.0, 0.05, w)); // 宽度是 0 的地方（船头往前探，水面上没有船壳）不算船边
    if (q < -0.02) discard;
    if (q < hd) { hd = q; hs = B.y; }
  }
#else
  // 清水河渠底那一道水：浅、带点泥色、往南流
  float chan = 1.0;
  p.y -= mod(t * 1.4, 4000.0);
#endif
  vec2 g = vec2(0.0);
#ifndef SEA
  g += vec2(0.8, 0.3) * cos(dot(p, vec2(0.11, 0.04)) + t * 1.3);
  g += vec2(-0.3, 0.9) * cos(dot(p, vec2(-0.05, 0.13)) + t * 1.7);
#endif
  g += vec2(0.5, -0.6) * cos(dot(p, vec2(0.23, 0.19)) + t * 2.3) * 0.5;
  g += vec2(0.2, 0.7) * cos(dot(p, vec2(0.41, -0.33)) + t * 3.1) * 0.3;
  g += vec2(-0.6, 0.2) * cos(dot(p, vec2(0.83, 0.61)) + t * 4.3) * 0.18;
  g += vec2(0.3, -0.4) * cos(dot(p, vec2(-1.31, 1.07)) + t * 5.9) * 0.1;
  // 渠底浅水：流过混凝土的细碎波纹，太阳一照一闪一闪
  g += chan * vec2(0.7, 0.5) * cos(dot(p, vec2(2.9, 1.3)) + t * 6.5) * 0.45;
  g += chan * vec2(-0.5, 0.8) * cos(dot(p, vec2(-2.2, 3.4)) + t * 8.1) * 0.35;
  g += chan * vec2(0.6, -0.3) * cos(dot(p, vec2(5.3, -4.1)) + t * 11.0) * 0.25;
  float fd = smoothstep(60.0, 400.0, vD);
#ifdef SEA
  // 近处加一层细碎的风纹，远处看不清就淡掉
  float nr = 1.0 - smoothstep(18.0, 70.0, vD);
  if (nr > 0.0) {
    vec2 q1 = p * 1.15 + vec2(t * 0.55, t * 0.32), q2 = p * 2.7 + vec2(-t * 0.7, t * 0.62);
    g += (vec2(vn(q1), vn(q1 + 17.3)) - 0.5) * 1.15 * nr + (vec2(vn(q2 + 5.1), vn(q2 + 31.7)) - 0.5) * 0.9 * nr;
  }
  float amp = seaAmp(p, uSwell);
  vec3 wv = seaWave(p, t) * amp;
  vec3 n = normalize(vec3(-wv.y * (1.0 - 0.6 * fd) - g.x * mix(0.09, 0.03, fd) * (0.55 + 0.45 * amp), 1.0, -wv.z * (1.0 - 0.6 * fd) - g.y * mix(0.09, 0.03, fd) * (0.55 + 0.45 * amp)));
#else
  vec3 n = normalize(vec3(g.x * mix(0.08, 0.03, fd) * 1.5, 1.0, g.y * mix(0.08, 0.03, fd) * 1.5));
#endif
  vec3 v = normalize(cameraPosition - vW);
  float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 r = reflect(-v, n);
  vec3 sky = airSky(r);
  vec3 deep = mix(vec3(0.004, 0.035, 0.05), vec3(0.0015, 0.003, 0.008), uNight);
  vec3 shallow = vec3(0.02, 0.17, 0.17) * (1.0 - uNight * 0.85);
#ifdef SEA
  vec2 duv = (p - uDepthBox.xy) / uDepthBox.zw;
  float dm = duv.x > 0.0 && duv.y > 0.0 && duv.x < 1.0 && duv.y < 1.0 ? texture2D(uDepth, duv).r * 10.0 : 10.0;     // 水深（米）
  vec3 body = mix(deep, shallow, 0.62 * exp(-dm * 0.42) + 0.10 * clamp(wv.x * 1.6, 0.0, 1.0));
  body = mix(body, body * 0.22, 0.85 * max(sharkShade(p, uShark, t), sharkShade(p, uShark2, t + 2.0)));
  float ce = 0.0;
#else
  vec3 body = deep;
  float ce = smoothstep(1.5, 2.3, abs(vW.x - ${CHANNEL.cx.toFixed(1)}));
  body = mix(vec3(0.07, 0.082, 0.045), vec3(0.1, 0.1, 0.07), ce) * (1.0 - uNight * 0.88);
#endif
  vec3 col = mix(body, sky, fr * (1.0 - chan * ce * 0.5));
  vec3 h = normalize(uSun + v);
  // 太阳、月亮的反光：近处被细碎的水皮打散成一片闪点，不会糊成一整块白
  vec3 ng = n; float ns = 1.0 - smoothstep(8.0, 60.0, vD);
  if (ns > 0.0) {
    vec2 q3 = p * 5.7 + vec2(t * 1.3, -t * 0.9), q4 = p * 14.0 + vec2(-t * 1.9, t * 1.6);
    vec2 f = (vec2(vb(q3), vb(q3 + 41.7)) - 0.5) * 0.34 + (vec2(vb(q4 + 3.3), vb(q4 + 23.9)) - 0.5) * 0.30;
    ng = normalize(n - vec3(f.x, 0.0, f.y) * ns);
  }
  float sp = pow(max(dot(ng, h), 0.0), 300.0 + 260.0 * ns);
  col += uSunCol * sp * 6.0 * step(0.0, uSun.y);
  col += vec3(0.6, 0.65, 0.8) * pow(max(dot(ng, normalize(-uSun + v)), 0.0), 300.0) * uNight * 1.5;
  float alpha = 1.0;
#ifdef SEA
  // 泡沫：水边一圈、沙滩外一道道推过来的碎浪、浪大时的白头
  float far = 1.0 - smoothstep(120.0, 420.0, vD), fn = 0.55 * vb(p * 1.3 + vec2(t * 0.23, -t * 0.17)) + 0.45 * vb(p * 4.1 + vec2(-t * 0.35, t * 0.28));
  // 泡沫都是带窟窿的网状：th 越高窟窿越多
  float lace = 0.62 * fn + 0.38 * (1.0 - abs(2.0 * vb(p * 2.3 + vec2(-t * 0.12, t * 0.15)) - 1.0));
  // 近看还有更细的泡
  if (nr > 0.0) lace += nr * (0.34 * (0.5 - abs(vb(ROT1 * p * 6.1 + vec2(t * 0.3, 0.0)) - 0.5)) + 0.22 * vb(ROT2 * p * 13.0) - 0.26);
  float edge = 0.34 + 0.16 * sin(t * 0.8 + vb(p * 0.05) * 9.0), th = mix(0.42, 0.86, clamp(dm / edge, 0.0, 1.0)), foam = smoothstep(th, th + 0.1, lace) * (1.0 - smoothstep(edge * 0.8, edge * 1.3, dm)) * 0.9;
  float o = ${CITY.seaX.toFixed(1)} - p.x;
  if (o > -4.0 && o < 46.0 && p.y > -40.0 && p.y < 846.0) {
    float brk = 0.0;
    for (int i = 0; i < 2; i++) {
      float ph = t * 0.055 + float(i) * 0.5, k = fract(ph), id = floor(ph) * 7.3 + float(i) * 3.1;
      float c = mix(36.0, -1.5, pow(k, 0.85)) + 5.0 * (vb(vec2(p.y * 0.022, id)) - 0.5) + 1.6 * (vb(vec2(p.y * 0.11, id + 4.0)) - 0.5), q = o - c;
      float w = 1.4 + 6.5 * k, on = smoothstep(-0.6, 0.0, q) * (1.0 - smoothstep(w * 0.6, w, q)) * smoothstep(0.1, 0.4, k) * (1.0 - smoothstep(0.92, 1.0, k)) * smoothstep(0.42 - 0.3 * k, 0.62 - 0.2 * k, vb(vec2(p.y * 0.05, id + 9.0)) * 0.75 + vb(vec2(p.y * 0.3, id)) * 0.25);
      float h1 = mix(0.36, 0.84, clamp(q / w, 0.0, 1.0));
      brk = max(brk, on * smoothstep(h1, h1 + 0.12, lace));
    }
    foam = max(foam, brk);
  }
  foam = max(foam, smoothstep(0.30, 0.52, wv.x + (fn - 0.5) * 0.5) * smoothstep(0.75, 1.7, amp) * smoothstep(0.42, 0.72, fn) * 0.85);
  // 雨点打在海面上的小圈
  if (uRain > 0.01 && vD < 45.0) { vec2 rc = floor(p * 2.2), rf = fract(p * 2.2) - 0.5; float rt = fract(t * 1.7 + h21(rc)), rr = length(rf - (vec2(h21(rc + 3.3), h21(rc + 8.1)) - 0.5) * 0.5); col += (1.0 - smoothstep(0.0, 0.05, abs(rr - rt * 0.4))) * (1.0 - rt) * uRain * 0.10 * (1.0 - vD / 45.0) * uSky; }
  // 船边：贴着船壳的水暗一些；开起来的船身边一圈白沫
  if (hd < 2.0) {
    float hq = max(hd, 0.0), hk = clamp(hs / 7.0, 0.0, 1.0);
    col *= 1.0 - 0.45 * exp(-hq * 2.2);
    foam = max(foam, max(0.5 * smoothstep(0.12, 0.0, hq) * smoothstep(0.34, 0.5, lace), hk * exp(-hq * (3.4 - 2.0 * hk)) * smoothstep(0.62 - 0.42 * hk * exp(-hq * 2.0), 0.72, lace)));
  }
  // 灯光在水里的倒影：沿反射方向看灯光那张图，最亮的地方留下一道道亮条
  if (uNight > 0.02) {
    vec2 lq = p + r.xz / max(r.y, 0.10) * 3.6, lu = (lq - uLampBox.xy) / uLampBox.zw;
    if (lu.x > 0.0 && lu.y > 0.0 && lu.x < 1.0 && lu.y < 1.0) { vec3 ll = texture2D(uLampMap, lu).rgb; col += ll * ll * ll * uNight * (0.25 + 1.4 * fr) * 1.5; }
  }
  foam *= mix(0.55, 1.0, far);
  col = mix(col, (uSky * 0.55 + vec3(0.30) * (1.0 - uNight) + uSunCol * 0.22 * (1.0 - uNight)) , clamp(foam, 0.0, 1.0) * 0.86);
  // 探照灯扫过水面：水里透出一点蓝绿，浪尖反光，泡沫最亮
  if (uBeamP.w > 0.0) { vec3 bl = beamLight(vW); col += bl * (vec3(0.012, 0.05, 0.055) + 0.10 * max(0.0, dot(n, normalize(uBeamP.xyz - vW)) * 1.4 - 0.12) * vec3(0.7, 0.9, 1.0) + 0.42 * clamp(foam, 0.0, 1.0)); }
  alpha = clamp(max(1.0 - exp(-max(dm, 0.0) * 1.15), max(fr * smoothstep(0.0, 0.25, dm), foam * 0.9)), 0.0, 1.0);
#endif
  col = mix(col, airColor(-v), smoothstep(fogNear, fogFar, airDist(vW - cameraPosition, cameraPosition.y)));
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
  });
  return m;
}

// 水面上的泡沫（船尾的航迹、划水的圈、落水的一大圈）：一片片贴着起伏的水面，慢慢散开、碎掉、变淡
export function wakeMat(water, sea) {
  return new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uNight: U.uNight, uSky: water.uSky, uSunCol: water.uSunCol, uSwell: sea.uSwell, uCam: U.uCam, uAir: { value: AIR }, fogNear: U.fogNear, fogFar: U.fogFar },
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
    vertexShader: `attribute vec4 aA, aB; attribute float aR; attribute vec2 aV; uniform float uTime, uSwell; uniform vec3 uCam; varying vec3 vW; varying vec2 vQ; varying vec3 vT; varying float vD;
${SEA_GLSL}
void main(){
  float t = (uTime - aA.w) / aB.z;
  if (t < 0.0 || t >= 1.0) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float s = mix(aB.x, aB.y, sqrt(t)), c = cos(aA.z), n = sin(aA.z);
  vec2 q = position.xz * 2.0; vQ = q; vT = vec3(t, aB.w, aR);
  vec2 dr = aV * (1.0 - exp(-0.6 * t * aB.z)) / 0.6;
  vec3 w = vec3(aA.x + dr.x, 0.0, aA.y + dr.y) + vec3(q.x * c + q.y * n, 0.0, q.y * c - q.x * n) * s;
  w.y = ${SEA_Y.toFixed(2)} + seaTide(uTime) + 0.015 + seaWave(w.xz, uTime).x * seaAmp(w.xz, uSwell) * seaFade(w.xz, uCam.xz);
  vW = w; vec4 mv = viewMatrix * vec4(w, 1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uNight, fogNear, fogFar; uniform vec3 uSky, uSunCol;${AIR_DIST}${AIR_COLOR}
varying vec3 vW; varying vec2 vQ; varying vec3 vT; varying float vD;
${HASH}
void main(){
  float r = length(vQ), t = vT.x;
  if (r > 1.0) discard;
  vec2 p = vW.xz;
  float nr = 1.0 - smoothstep(12.0, 60.0, vD), lace = 0.42 * vb(p * 1.9) + 0.3 * vb(ROT2 * p * 4.7 + 3.7) + 0.28 * (1.0 - abs(2.0 * vb(ROT1 * p * 3.1 + 9.1) - 1.0)) + nr * (0.32 * (0.5 - abs(vb(ROT1 * p * 7.3) - 0.5)) + 0.24 * vb(ROT2 * p * 16.0) - 0.26);
  float ring = smoothstep(0.55, 0.8, r) * (1.0 - smoothstep(0.86, 1.0, r)), blob = 1.0 - smoothstep(0.25, 1.0, r);
  float d = mix(blob, max(ring, blob * 0.45 * (1.0 - t)), vT.z), th = mix(0.22 + 0.11 * nr, 0.66, t) + 0.35 * (1.0 - d);
  // 凑近看：泡沫是一层层的碎花，有厚有薄，不是一整块白
  float bub = 0.55 * vb(ROT2 * p * 3.3 + 5.1) + 0.45 * vb(ROT1 * p * 9.5 + uTime * 0.25), thick = smoothstep(0.30, 0.68, bub);
  float a = 0.8 * vT.y * smoothstep(th, th + 0.22, lace) * d * pow(1.0 - t, 0.8) * mix(1.0, 0.30 + 0.70 * thick, nr);
  if (a < 0.004) discard;
  vec3 col = (uSky * 0.6 + vec3(0.34) * (1.0 - uNight) + uSunCol * 0.24 * (1.0 - uNight)) * mix(1.0, 0.74 + 0.34 * bub, nr);
  vec3 v = normalize(cameraPosition - vW);
  col = mix(col, airColor(-v), smoothstep(fogNear, fogFar, airDist(vW - cameraPosition, cameraPosition.y)));
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
}`,
  });
}

// 粒子（烟、火、火花）
// 烟团、碎水珠的样子：2×2 四种，只用透明度
function puffTex(wet) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S * 2; const g = c.getContext('2d'); let q = wet ? 7 : 3; const R = () => ((q = (q * 16807) % 2147483647) / 2147483647), PI2 = Math.PI * 2;
  const blob = (x, y, r, a) => { const d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, `rgba(255,255,255,${a})`); d.addColorStop(0.45, `rgba(255,255,255,${a * 0.55})`); d.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = d; g.beginPath(); g.arc(x, y, r, 0, PI2); g.fill(); };
  for (let k = 0; k < 4; k++) {
    const X = (k % 2 + 0.5) * S, Y = ((k >> 1) + 0.5) * S;
    if (!wet) { for (let i = 0; i < 74; i++) { const a = R() * PI2, r = Math.pow(R(), 0.7) * 0.29 * S, s = (0.07 + 0.13 * R()) * S; blob(X + Math.cos(a) * r, Y + Math.sin(a) * r, s, 0.10 + 0.12 * R()); } continue; }
    // 几小撮不规则的碎沫：每撮中间一团雾，周围散着大大小小的水珠
    const G2 = () => (R() + R() + R() - 1.5) / 1.5, n = 5 + Math.floor(R() * 3);
    for (let j = 0; j < n; j++) {
      const a = R() * PI2, r = Math.sqrt(R()) * 0.24 * S, x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r, w = (0.10 + 0.12 * R()) * S, e = R() * PI2, ce = Math.cos(e), se = Math.sin(e); blob(x, y, w * 1.05, 0.34); blob(x + G2() * w * 0.5, y + G2() * w * 0.5, w * 0.6, 0.38);
      for (let i = 0; i < 46; i++) { const u = G2() * w * 1.7, v = G2() * w * 0.8, px = x + u * ce - v * se, py = y + u * se + v * ce, d = Math.hypot(px - X, py - Y) / (0.47 * S); if (d > 0.96) continue; g.fillStyle = `rgba(255,255,255,${(0.35 + 0.6 * R()) * (1 - 0.4 * d)})`; g.beginPath(); g.ellipse(px, py, 0.9 + 4.2 * Math.pow(R(), 4), 0.9 + 3.4 * Math.pow(R(), 4), R() * 3, 0, PI2); g.fill(); }
    }
  }
  const t = new T.CanvasTexture(c); t.anisotropy = 2; return t;
}
// kind：'glow' 发光的（火、火花）、'soft' 烟和尘土、'wet' 水花；烟和水花自己不发光，夜里会暗下去，探照灯照到才亮
export function particleMat(kind) {
  const additive = kind === 'glow', wet = kind === 'wet';
  if (!additive) return new T.ShaderMaterial({
    uniforms: { uScale: { value: 800 }, uNight: U.uNight, uBeamP: U.uBeamP, uBeamD: U.uBeamD, tP: { value: puffTex(wet) } },
    vertexShader: `
attribute vec4 aCol; attribute float aSize; attribute vec2 aSeed; varying vec4 vCol; varying vec4 vR; varying vec2 vT;
uniform float uScale, uNight;
${BEAM}
void main(){
  float a = aSeed.x * 40.0 + aSeed.y * (aSeed.x - 0.5) * 1.6, k = floor(fract(aSeed.x * 7.31) * 4.0); vR = vec4(cos(a), sin(a), mod(k, 2.0), floor(k / 2.0)); vT = vec2(aSeed.y, smoothstep(0.10, 0.24, aSize));
  vCol = vec4(aCol.rgb * (mix(vec3(1.0), ${wet ? 'vec3(0.13, 0.17, 0.27)' : 'vec3(0.30, 0.33, 0.42)'}, uNight) + beamLight((modelMatrix * vec4(position, 1.0)).xyz) * 0.7), aCol.a);
  vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(aSize * uScale / max(0.5, -mv.z), 1.0, 260.0); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
varying vec4 vCol; varying vec4 vR; varying vec2 vT; uniform sampler2D tP;
void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; float a = smoothstep(0.5, 0.1, d);
  float p = texture2D(tP, (vec2(c.x * vR.x - c.y * vR.y, c.x * vR.y + c.y * vR.x) + 0.5 + vR.zw) * 0.5).a;
  ${wet ? 'p = clamp(p * (1.1 + 0.5 * vT.x) - 0.42 * vT.x * vT.x, 0.0, 1.0);' : ''}
  gl_FragColor = vec4(vCol.rgb, vCol.a * mix(a, p * ${wet ? '1.25' : 'smoothstep(0.5, 0.42, d) * 1.1'}, vT.y)); }`,
    transparent: true, depthWrite: false,
  });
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
    blending: T.AdditiveBlending,
  });
}

// 雨丝：每根雨丝两个顶点，在相机周围的一个盒子里循环下落（GPU 里算位置，不占 CPU）
// position 存随机种子（0–1），aD.x 决定这根雨丝在多大雨量时出现，aD.y 区分雨丝的头和尾
export function rainMat() {
  return new T.ShaderMaterial({
    uniforms: {
      uCam: U.uCam, uT: { value: 0 }, uRain: { value: 0 }, uWind: { value: new T.Vector2() },
      uCol: { value: new T.Color(0.75, 0.8, 0.86) }, uA: { value: 0.32 }, uRoom: U.uRoom,
    },
    vertexShader: `
uniform vec3 uCam; uniform float uT, uRain; uniform vec2 uWind; uniform vec4 uRoom[15];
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
  // 店里不下雨
  for (int i = 0; i < 5; i++) {
    vec4 A = uRoom[i * 3], C = uRoom[i * 3 + 1]; vec2 q = p.xz - A.xy, k = vec2(dot(q, C.xy), dot(q, C.zw)) * A.zw;
    if (uRoom[i * 3 + 2].w > 0.5 && k.x > 0.0 && k.x < 1.0 && k.y > -0.01 && k.y < 1.0) vA = 0.0;
  }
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

// ---------- 房屋模型（tools/blender/houses 生成，houses.js 摆放） ----------
// 一个材质管整栋房子：每个面带材质编号（aM.x），每栋房子带自己的一套颜色（iA、iB，24 位颜色压成一个数）和伸缩量（iC.xy）。
// aM：x 材质编号（32 以上是玻璃，减 32 是窗号），其余三个：普通面 = 环境光遮蔽、门灯亮度、空；玻璃 = 窗半宽、离窗中心的距离、离室内地面的高度（2 厘米一格，别墅 4 厘米）
// aA：锚点（毫米），x += ax * (sx - 1)，z += az * (sz - 1)，见 kit.py 开头
const KIT_DECL = `
attribute vec4 aM; attribute vec2 aA;
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;`;
const KIT_WARP = `transformed.xz += aA * 0.001 * iC.xy;
float kOpt = floor(iC.w / 4096.0 + 0.0001);
if ((aM.x > 15.5 && aM.x < 17.5 && mod(kOpt, 2.0) < 0.5) || ((aM.x > 14.5 && aM.x < 15.5 || aM.x > 21.5 && aM.x < 22.5) && mod(floor(kOpt * 0.5), 2.0) < 0.5)) transformed = vec3(0.0);`;
const KIT_VERT = `
varying vec3 vPat; varying vec4 vK; FLATV vec3 vBase; FLATV vec4 vAx; FLATV vec4 vMt;
vec3 up3(float c){ return pow(floor(mod(vec3(c / 65536.0, c / 256.0, c), 256.0)) / 255.0, vec3(2.2)); }`;
const KIT_MAIN = `{
  float m = aM.x;
  vec3 X_ = mat3(modelMatrix) * instanceMatrix[0].xyz, Z_ = mat3(modelMatrix) * instanceMatrix[2].xyz;
  vAx = vec4(X_.x, X_.z, Z_.x, Z_.z);
  // 屋面花纹按没伸缩的坐标画，和檐口的真瓦片对齐；别的按实际尺寸
  vPat = m > 2.5 && m < 3.5 || m > 25.5 ? position : transformed;
  float pk = iC.w;
  float f1 = mod(pk, 8.0), f2 = mod(floor(pk / 8.0), 8.0), fr_ = mod(floor(pk / 64.0), 8.0), fm = mod(floor(pk / 512.0), 8.0);
  float id = m;
  // 是不是山上别墅（大玻璃的窗内坐标 4 厘米一格，灯一直亮，陶砖的编号当户外家具的布料用）
  float vil = mod(floor(kOpt * 0.25), 2.0), gu = 0.02 + 0.02 * vil;
  vec3 b = vec3(0.5);
  if (m < 0.5) { b = up3(iA.x); id = 100.0 + f1; }
  else if (m < 1.5) { b = up3(iA.y); id = 100.0 + f2; }
  else if (m < 2.5) b = up3(iA.w);
  else if (m < 3.5) { b = up3(iA.z); id = 110.0 + fr_; }
  else if (m < 4.5) b = up3(iA.w) * 0.92;
  else if (m < 5.5) b = vec3(0.34, 0.325, 0.295);
  else if (m < 6.5) { b = up3(iB.w); id = 104.0 + fm; }
  else if (m < 7.5 || (m > 14.5 && m < 15.5)) b = up3(iB.x);
  else if (m < 8.5) b = up3(iB.y);
  else if (m < 9.5) b = vec3(0.018, 0.018, 0.02);
  else if (m < 10.5) b = vec3(0.75, 0.6, 0.4);
  else if (m < 11.5) b = vec3(0.23, 0.165, 0.115);
  else if (m < 12.5) b = vec3(0.012);
  else if (m < 13.5) b = up3(iA.w) * 0.86;
  else if (m < 14.5) b = vil < 0.5 ? vec3(0.36, 0.115, 0.055) : mix(vec3(0.74, 0.71, 0.65), fract(iC.z * 31.3) < 0.6 ? vec3(0.4, 0.4, 0.39) : vec3(0.52, 0.42, 0.3), step(0.62, fract(iC.z * 13.7)));
  else if (m < 16.5) b = vec3(0.008, 0.012, 0.024);
  else if (m < 17.5) b = vec3(0.45);
  else if (m < 18.5) b = vec3(0.27, 0.285, 0.3);
  else if (m < 19.5) b = up3(iB.z);
  else if (m < 20.5) b = vec3(0.05, 0.095, 0.022);
  else if (m < 21.5) b = vec3(0.045, 0.028, 0.017);
  // 中远档：窗板叶片、车库门横缝、窗棂、通风百叶，颜色是和缝隙、玻璃混合以后的样子
  else if (m < 22.5) b = up3(iB.x) * 0.62;
  else if (m < 23.5) b = up3(iB.y) * 0.5;
  else if (m < 24.5) b = up3(iB.z) * 0.42 + 0.004;
  else if (m < 25.5) b = up3(iA.w) * 0.42;
  else if (m < 28.5) b = up3(iA.x);
  else if (m < 30.5) b = up3(iB.x);          // 雪松木板
  else if (m < 31.5) b = vec3(0.4, 0.375, 0.33);
  vBase = b;
  vMt = vec4(m > 31.5 ? 32.0 : id, m - 32.0, iC.z, vil);
  vK = m > 31.5 ? vec4(aM.y * gu, (aM.z - 128.0) * gu, aM.w * gu, 1.0) : vec4(aM.y, aM.z, aM.w, 255.0) / 255.0;
}`;
const HOME_CUT = `
if (uHomeQ.x > 0.0) {
  vec2 hq_ = vWP.xz - uHomeP.xy; float hx_ = dot(hq_, uHomeP.zw), hy_ = dot(hq_, vec2(uHomeP.w, -uHomeP.z));
  if (hx_ > -0.35 && hx_ < uHomeQ.x + 0.35 && hy_ > -uHomeE && hy_ < uHomeQ.y + 0.35 && vWP.y > uHomeQ.z - 0.35 && vWP.y < uHomeQ.z + uHomeQ.w + 0.6) discard;
}
`;
const KIT_FRAG = HOME_CUT + `
float mt = floor(vMt.x + 0.5), seed = vMt.z;
bool isGl = mt > 31.5 && mt < 32.5;
float ao = isGl ? 1.0 : vK.x, lampB = isGl ? 0.0 : vK.y * vK.y;
vec3 ln = normalize(vLN), wn = normalize(vWN);
// 面内坐标：p.x 沿水平方向，p.y 沿墙向上（屋面顺坡向上）；eW、sW 是这两个方向在世界里的朝向
vec3 el = abs(ln.y) > 0.999 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(ln.z, 0.0, -ln.x));
vec3 sl = cross(ln, el);
vec2 p = vec2(dot(vPat, el), dot(vPat, sl));
#define TOW(a) vec3(vAx.x * a.x + vAx.z * a.z, a.y, vAx.y * a.x + vAx.w * a.z)
vec3 eW = TOW(el), sW = TOW(sl);
float y = vLoc.y;
vec2 pw_ = fwidth(p);
float px = max(pw_.x, pw_.y) + 1e-5;          // 一个像素盖住多少米
float dcam = distance(vWP, uCam);
float up_ = smoothstep(0.35, 0.8, wn.y);
vec3 col = vBase;
rough_ = 0.62; metal_ = 0.0;
// 大块的深浅、雨水往下流的痕迹
float blot = vn(p * 0.8 + seed * 31.0), strk = vn(vec2(p.x * 2.3 + seed * 9.0, y * 0.18));
if (mt > 99.5) {
  if (mt < 100.5) {
    // 横向挂板：每块板下沿凸出、压着一道影子
    float q = y / 0.168, f = fract(q), aa = fwidth(q) + 1e-4, L = clamp(1.7 - aa * 3.2, 0.0, 1.0);
    float r = floor(q);
    float sh = smoothstep(0.86 - aa, 0.97, f), bt = 1.0 - smoothstep(0.05, 0.07 + aa, f);
    float jx = p.x / 3.66 + h21(vec2(r, seed * 71.0)) * 5.0;
    float jt = aline(fract(jx) - 0.5, 0.0009) * clamp(1.4 - px * 90.0, 0.0, 1.0);
    col *= mix(1.0, 0.95 + 0.1 * h21(vec2(r + floor(jx + 0.5) * 7.0, seed * 5.0)), L);
    col *= 1.0 - L * (0.5 * sh + 0.35 * jt);
    bumpW = sW * (0.07 - 0.75 * bt * (1.0 - aa)) * L;
    col *= (0.93 + 0.12 * blot) * (1.0 - 0.1 * strk);
  } else if (mt < 101.5) {
    // 抹灰墙：细颗粒、手抹的起伏
    float nr = clamp(1.35 - px * 110.0, 0.0, 1.0);
    float g1 = vn(p * 34.0), g2 = vn(p * 34.0 + 17.3), w1 = vn(p * 3.1 + 5.0), w2 = vn(p * 3.1 + 21.0);
    // 别墅的墙抹得平整得多
    float fl = 1.0 - 0.75 * vMt.w;
    bumpW = ((eW * (g1 - 0.5) + sW * (g2 - 0.5)) * 0.42 * nr + (eW * (w1 - 0.5) + sW * (w2 - 0.5)) * 0.1) * fl;
    col *= (0.88 + 0.2 * blot) * (1.0 + (g1 - 0.5) * 0.08 * nr * fl) * (1.0 - 0.14 * strk * smoothstep(0.35, 0.8, vn(vec2(p.x * 0.6, seed * 50.0))));
    rough_ = 0.88;
  } else if (mt < 102.5) {
    // 木瓦墙：一排排宽窄不一的木片，下沿参差
    float q = y / 0.17, r = floor(q), aa = fwidth(q) + 1e-4, L = clamp(1.7 - aa * 3.0, 0.0, 1.0);
    // 每 0.34 米一格，格子里再随机切成两片
    float u = p.x / 0.34 + h21(vec2(r, 3.7)) * 9.0, i = floor(u), fx = fract(u), cut = 0.22 + 0.56 * h21(vec2(i, r + 0.5));
    float ax_ = fwidth(u) + 1e-4, L3 = clamp(1.6 - ax_ * 3.0, 0.0, 1.0);
    float gap = max(aline(fx - cut, 0.006), max(aline(fx, 0.006), aline(fx - 1.0, 0.006))) * L3;
    float t = h21(vec2(i * 2.0 + step(cut, fx) + 0.3, r + seed * 40.0));
    float lo = 0.03 + 0.07 * fract(t * 7.1), f = fract(q);
    float sh = smoothstep(0.86 - aa, 0.99, f), bt = 1.0 - smoothstep(lo, lo + 0.02 + aa, f);
    col *= mix(1.0, 0.86 + 0.28 * t, L * L3) * (0.95 + 0.1 * vn(vec2(p.x * 60.0, p.y * 3.0)));
    col *= 1.0 - L * (0.42 * sh + 0.34 * gap + 0.3 * bt);
    bumpW = (sW * (0.09 - 0.5 * bt) + eW * (fract(t * 13.0) - 0.5) * 0.1) * L;
    rough_ = 0.85;
  } else if (mt < 103.5) {
    // 竖板压条
    float q = p.x / 0.34, f = fract(q) - 0.5, aa = fwidth(q) + 1e-4, L = clamp(1.7 - aa * 3.0, 0.0, 1.0);
    float bat = 1.0 - smoothstep(0.075, 0.075 + aa, abs(f));
    float sd = (smoothstep(0.07, 0.085, abs(f)) - smoothstep(0.085, 0.13 + aa, abs(f)));
    col *= 1.0 - 0.42 * sd * L;
    col *= mix(1.0, 0.96 + 0.08 * h21(vec2(floor(q), seed * 9.0)), L) * (0.95 + 0.1 * blot);
    bumpW = eW * sign(f) * smoothstep(0.06, 0.075, abs(f)) * bat * 0.6 * L;
  } else if (mt < 104.5) {
    // 红砖：错缝，砖面略有深浅，灰缝凹进去
    vec2 b = vec2(p.x / 0.225, p.y / 0.076);
    b.x += 0.5 * step(1.0, mod(floor(b.y), 2.0));
    vec2 aa = fwidth(b) + 1e-4, f = fract(b);
    float L = clamp(1.5 - max(aa.x, aa.y) * 1.3, 0.0, 1.0);
    float br = rect(f, vec2(0.028, 0.08), vec2(0.972, 0.92), aa);
    float t = h21(floor(b) + floor(seed * 90.0));
    vec3 bc = col * (0.72 + 0.55 * t) * mix(vec3(1.0), vec3(0.72, 0.74, 0.82), step(0.86, fract(t * 9.0)));
    vec3 mc = mix(vec3(0.33, 0.31, 0.28), col, 0.15);
    col = mix(col * 0.98 + 0.012, mix(mc, bc, br), L) * (0.9 + 0.18 * blot);
    vec2 e = (f - 0.5) * vec2(2.0, 2.0);
    bumpW = (eW * sign(e.x) * smoothstep(0.9, 1.0, abs(e.x)) + sW * sign(e.y) * smoothstep(0.8, 1.0, abs(e.y))) * 0.5 * L;
    rough_ = 0.9;
  } else if (mt > 106.5 && mt < 107.5) {
    // 大块外墙板：2.4 × 1.17 米一块，板缝细而深
    vec2 c = vec2(p.x / 2.4 + 0.31, (y - 0.15) / 1.17), f = fract(c), d = min(f, 1.0 - f) * vec2(2.4, 1.17);
    float t = h21(floor(c) + floor(seed * 50.0)), j = (1.0 - smoothstep(0.004, 0.006 + px, min(d.x, d.y))) * clamp(0.012 / px, 0.0, 1.0);
    col *= (0.93 + 0.13 * t) * (0.95 + 0.1 * blot) * (1.0 - 0.08 * strk) * (1.0 - 0.75 * j);
    bumpW = (eW * (t - 0.5) + sW * (fract(t * 9.0) - 0.5)) * 0.02;
    rough_ = 0.5;
  } else if (mt > 107.5 && mt < 108.5) {
    // 叠石墙：每 15 厘米里两三层薄石条，长短、深浅、进出都不一样，上面一条的影子压在下面一条的上沿
    float q = p.y / 0.15, rb = floor(q), f0 = fract(q), s1 = 0.26 + 0.16 * h21(vec2(rb, 1.0)), s2 = 0.62 + 0.14 * h21(vec2(rb, 2.0));
    float a = f0 < s1 ? 0.0 : f0 < s2 ? 1.0 : 2.0, lo = a < 0.5 ? 0.0 : a < 1.5 ? s1 : s2, hi = a < 0.5 ? s1 : a < 1.5 ? s2 : 1.0;
    float r = rb * 3.0 + a, vy = (f0 - lo) / (hi - lo), hh = (hi - lo) * 0.15, ws = 0.3 + 0.36 * h21(vec2(r, 5.0));
    float u = p.x / ws + h21(vec2(r, 2.0)) * 7.0, i = floor(u), fx = fract(u), sp = 0.3 + 0.4 * h21(vec2(i, r));
    float i2 = i * 2.0 + step(sp, fx), wx_ = fx < sp ? sp : 1.0 - sp, vx = fx < sp ? fx / sp : (fx - sp) / (1.0 - sp);
    float t = h21(vec2(i2, r + seed * 30.0)), dp = fract(t * 7.7), L = clamp(1.4 - px * 24.0, 0.0, 1.0);
    vec2 d = min(vec2(vx, vy), 1.0 - vec2(vx, vy)) * vec2(ws * wx_, hh);
    float st = smoothstep(0.0, 0.004 + px, min(d.x, d.y)), gr = vn(p * vec2(30.0, 70.0)) * 0.6 + vn(p * vec2(9.0, 24.0) + t * 30.0) * 0.4;
    vec3 sc = col * (0.62 + 0.72 * t) * mix(vec3(1.1, 1.0, 0.88), vec3(0.9, 0.97, 1.05), fract(t * 5.3)) * (0.78 + 0.44 * gr);
    sc *= 1.0 - 0.5 * smoothstep(0.5, 1.0, vy) * (1.0 - dp);
    col = mix(col * 0.86, mix(col * 0.2, sc, st), L);
    bumpW = (eW * (fract(t * 11.0) - 0.5) * 0.3 + sW * ((vy - 0.5) * 0.45 + (fract(t * 17.0) - 0.5) * 0.3) + (eW * (vn(p * 23.0) - 0.5) + sW * (vn(p * 23.0 + 9.0) - 0.5)) * 0.8) * L * st;
    rough_ = 0.9;
  } else if (mt > 108.5 && mt < 109.5) {
    // 清水混凝土：一条条木模板的印子、板缝挤出来的浆线、对拉螺栓孔
    float q = y / 0.143, r = floor(q), f = fract(q), t = h21(vec2(r, 3.0 + floor(seed * 40.0))), nr = clamp(1.3 - px * 90.0, 0.0, 1.0);
    float wg = vn(vec2(p.x * 1.6 + t * 40.0, y * 85.0)), ln_ = (1.0 - smoothstep(0.002, 0.003 + px, min(f, 1.0 - f) * 0.143)) * clamp(0.006 / px, 0.0, 1.0);
    col *= mix(1.0, 0.9 + 0.2 * t, clamp(1.5 - px * 9.0, 0.0, 1.0)) * (0.82 + 0.3 * vn(p * vec2(0.9, 0.7) + seed * 9.0)) * (0.95 + 0.1 * vn(p * 13.0)) * (1.0 + (wg - 0.5) * 0.14 * nr) * (1.0 - 0.2 * strk);
    vec2 hf = (fract(vec2(p.x / 1.2, y / 0.858 + 0.5)) - 0.5) * vec2(1.2, 0.858);
    float hl = (1.0 - smoothstep(0.013 - px, 0.013 + px, length(hf))) * clamp(0.02 / px, 0.0, 1.0);
    col *= (1.0 - 0.3 * ln_) * (1.0 - 0.7 * hl);
    bumpW = sW * (sign(f - 0.5) * ln_ * 0.5 + (wg - 0.5) * 0.3 * nr);
    rough_ = 0.8;
  } else if (mt > 105.5 && mt < 106.5) {
    // 鱼鳞木瓦：下沿是圆的，一排排错开
    float q = y / 0.13, r = floor(q), f = fract(q), aa = fwidth(q) + 1e-4, L = clamp(1.6 - aa * 2.4, 0.0, 1.0);
    float u = p.x / 0.15 + 0.5 * mod(r, 2.0), fx = fract(u) - 0.5;
    float ed = 0.5 - sqrt(max(0.0, 0.25 - fx * fx));      // 圆弧下沿离这一排底边的高度
    float d = f - ed;
    float own = step(0.0, d);
    vec2 id = own > 0.5 ? vec2(floor(u), r) : vec2(floor(u + 0.5) + 0.37, r - 1.0);
    float t = h21(id + seed * 20.0);
    col *= mix(1.0, 0.84 + 0.3 * t, L);
    col *= 1.0 - 0.55 * L * (1.0 - own) * smoothstep(-0.34, 0.0, d) - 0.2 * L * own * (1.0 - smoothstep(0.0, 0.05 + aa, d));
    bumpW = sW * (0.1 - 0.4 * own * (1.0 - smoothstep(0.0, 0.08 + aa, d))) * L;
    rough_ = 0.7;
  } else if (mt < 109.5) {
    // 毛石：每排高低不同，石块长短不一
    float k = p.y / 0.34, kr = floor(k), kf = fract(k), sp = 0.36 + 0.28 * h21(vec2(kr, seed * 3.0 + 1.0));
    float r = kr * 2.0 + step(sp, kf);
    float hv = kf < sp ? sp : 1.0 - sp, vy = kf < sp ? kf / sp : (kf - sp) / (1.0 - sp);
    float ws = 0.3 + 0.2 * h21(vec2(r, 5.0));
    float u = p.x / ws + h21(vec2(r, 2.0)) * 7.0, i = floor(u), fx = fract(u);
    float sp2 = 0.35 + 0.3 * h21(vec2(i, r));
    float i2 = i * 2.0 + step(sp2, fx), wx_ = fx < sp2 ? sp2 : 1.0 - sp2, vx = fx < sp2 ? fx / sp2 : (fx - sp2) / (1.0 - sp2);
    vec2 d = min(vec2(vx, vy), 1.0 - vec2(vx, vy)) * vec2(ws * wx_, 0.34 * hv);
    float e = min(d.x, d.y), L = clamp(1.4 - px * 22.0, 0.0, 1.0);
    float st = smoothstep(0.004, 0.012 + px, e), t = h21(vec2(i2, r + seed * 30.0));
    float gr = vn(p * 26.0) * 0.6 + vn(p * 9.0 + t * 30.0) * 0.4;
    vec3 sc = col * (0.62 + 0.7 * t) * mix(vec3(1.08, 1.0, 0.9), vec3(0.88, 0.96, 1.05), fract(t * 5.3)) * (0.8 + 0.4 * gr);
    col = mix(col * 0.92, mix(col * 0.32, sc, st), L);
    vec2 g = vec2(vx, vy) - 0.5;
    bumpW = ((eW * g.x + sW * g.y) * 0.5 + (eW * (vn(p * 21.0) - 0.5) + sW * (vn(p * 21.0 + 9.0) - 0.5)) * 0.9) * L * st;
    rough_ = 0.92;
  } else if (mt < 110.5) {
    // 油毡瓦：一排排，瓦片深浅交错，下沿有影子
    float q = p.y / 0.142, r = floor(q), f = fract(q), aa = fwidth(q) + 1e-4, L = clamp(1.6 - aa * 2.2, 0.0, 1.0);
    float u = p.x / 0.21 + h21(vec2(r, 11.0)) * 13.0, i = floor(u), t = h21(vec2(i, r)), t2 = h21(vec2(floor(u * 0.37), r * 1.3 + 4.0));
    float L2 = clamp(1.6 - fwidth(u) * 2.2, 0.0, 1.0);
    float thick = step(0.55, t);
    float sh = 1.0 - smoothstep(0.02, 0.1 + aa, f), sh2 = smoothstep(0.9 - aa, 1.0, f) * thick;
    float big = vn(p * 0.55 + seed * 13.0);
    col *= mix(1.0, 0.72 + 0.34 * t + 0.24 * t2, min(L, L2) * 0.9) * (0.66 + 0.3 * big);
    col *= 1.0 - L * (0.38 * sh + 0.3 * sh2) * 0.9;
    float gn = vn(p * 95.0) * clamp(1.2 - px * 160.0, 0.0, 1.0);
    col *= 0.94 + 0.16 * gn;
    bumpW = sW * (0.05 - 0.35 * sh) * L;
    rough_ = 0.95;
  } else if (mt < 111.5) {
    // 陶土筒瓦：盖瓦一道道鼓起，仰瓦凹下去，每排压一道影子；列宽 0.24、行长 0.40 和模型里檐口的真瓦一致
    float cx = p.x / 0.24, w = fract(cx) - 0.5, ax_ = fwidth(cx) + 1e-4, L = clamp(1.5 - ax_ * 1.6, 0.0, 1.0);
    float cv = 1.0 - smoothstep(0.32, 0.35, abs(w));
    float q = p.y / 0.4 + (1.0 - cv) * 0.5, f = fract(q), aa = fwidth(q) + 1e-4, L2 = clamp(1.6 - aa * 2.0, 0.0, 1.0);
    vec2 id = vec2(floor(cx) + 0.5 * (1.0 - cv) * (w > 0.0 ? 1.0 : -1.0), floor(q));
    float t = h21(id + 3.3), t2 = fract(t * 7.7);
    vec3 tc = col * (0.7 + 0.5 * t);
    tc = mix(tc, col * vec3(0.62, 0.52, 0.5), step(0.82, t2)); tc = mix(tc, col * vec3(1.35, 1.4, 1.35), step(t2, 0.14));
    col = mix(col, tc, 0.85 * min(L, L2));
    float sx = clamp(w / 0.34, -1.0, 1.0);
    float slope = cv > 0.5 ? sx / sqrt(max(1.0 - sx * sx, 0.12)) : (0.5 * sign(w) - w) * 5.0;
    bumpW = eW * clamp(slope, -1.6, 1.6) * 0.62 * L;
    float occ = mix(0.42, 1.0, smoothstep(0.5, 0.24, abs(w)));
    col *= mix(0.78, occ, L);
    float ed = smoothstep(0.88 - aa, 1.0, f) + 0.6 * (1.0 - smoothstep(0.0, 0.05 + aa, f));
    col *= 1.0 - 0.45 * ed * L2;
    col *= 0.86 + 0.28 * vn(p * 0.7 + seed * 11.0);
    rough_ = 0.82;
  } else if (mt > 112.5) {
    // 平屋顶：防水层上压着碎石，有几摊积水晒干的印子
    float g = vn(p * 38.0) * 0.6 + vn(p * 71.0 + 3.0) * 0.4, nr = clamp(1.3 - px * 24.0, 0.0, 1.0);
    col *= mix(1.0, 0.5 + 1.0 * g, nr) * (0.8 + 0.34 * blot) * (1.0 - 0.22 * smoothstep(0.55, 0.75, vn(p * 0.45 + seed * 20.0)));
    bumpW = (eW * (vn(p * 38.0 + 1.7) - 0.5) + sW * (vn(p * 38.0 + 9.1) - 0.5)) * 0.9 * nr;
    rough_ = 0.95;
  } else {
    // 立边咬口的金属屋面
    float q = p.x / 0.42, f = fract(q) - 0.5, aa = fwidth(q) + 1e-4, L = clamp(1.7 - aa * 3.0, 0.0, 1.0);
    float rb = 1.0 - smoothstep(0.028, 0.028 + aa, abs(f));
    float sd = (1.0 - smoothstep(0.03, 0.075 + aa, abs(f))) * (1.0 - rb);
    col *= (1.0 - 0.4 * sd * L) * (0.95 + 0.1 * h21(vec2(floor(q), 2.0)));
    bumpW = eW * sign(f) * rb * 0.7 * L;
    rough_ = 0.42; metal_ = 0.35;
  }
  // 墙根溅上的泥水、朝天面积的灰
  col *= mix(0.8, 1.0, smoothstep(0.25, 1.1, y + 0.25 * blot));
} else if (isGl) {
  col = vec3(0.012, 0.014, 0.016);
  rough_ = 0.045; metal_ = 0.1;
} else if (mt < 4.5) {
  // 油漆木件：很淡的木纹和积灰
  col *= 0.94 + 0.09 * blot;
  col *= 1.0 - 0.1 * strk;
  rough_ = mt > 3.5 ? 0.42 : 0.55;
} else if (mt < 5.5 || mt > 13.5 && mt < 14.5) {
  if (mt > 6.0 && vMt.w > 0.5) {      // 户外家具的布料、遮阳伞
    col *= 0.94 + 0.12 * vn(p * 4.0) + 0.1 * (vn(p * 260.0) - 0.5) * clamp(1.3 - px * 400.0, 0.0, 1.0);
    rough_ = 0.95;
  } else if (mt > 6.0) {      // 陶砖地
    vec2 c = p / 0.3, aa = fwidth(c) + 1e-4;
    float L = clamp(1.5 - max(aa.x, aa.y) * 1.6, 0.0, 1.0), t = h21(floor(c) + seed * 7.0);
    float g = rect(fract(c), vec2(0.03), vec2(0.97), aa);
    col = mix(col, mix(vec3(0.3, 0.26, 0.21), col * (0.7 + 0.6 * t), g), L);
    rough_ = 0.7;
  } else {             // 水泥
    col *= (0.8 + 0.34 * vn(p * 1.4 + seed * 7.0)) * (0.92 + 0.16 * vn(p * 17.0));
    bumpW = (eW * (vn(p * 60.0) - 0.5) + sW * (vn(p * 60.0 + 7.0) - 0.5)) * 0.25 * clamp(1.2 - px * 120.0, 0.0, 1.0);
    rough_ = 0.9;
    if (abs(wn.y) < 0.5) col *= mix(0.72, 1.0, smoothstep(0.0, 0.35, y + 0.1 * blot));
  }
} else if (mt < 8.5 || mt > 14.5 && mt < 15.5) {
  float gr = vn(vec2(p.x * 55.0, p.y * 2.5)) * clamp(1.2 - px * 120.0, 0.0, 1.0);
  col *= 0.92 + 0.14 * gr;
  rough_ = 0.4;
} else if (mt < 9.5) { rough_ = 0.45; metal_ = 0.5; }
else if (mt < 10.5) {  // 灯罩
  rough_ = 0.3;
  glow = mix(vec3(1.0, 0.62, 0.28), vec3(1.0, 0.72, 0.42), vMt.w) * (0.06 + 3.2 * uNight * max(vMt.w, step(0.22, fract(seed * 17.7))));
} else if (mt < 11.5) {  // 木地板
  float q = p.x / 0.135, aa = fwidth(q) + 1e-4, L = clamp(1.6 - aa * 2.4, 0.0, 1.0);
  col *= mix(1.0, 0.82 + 0.36 * h21(vec2(floor(q), seed * 6.0)), L) * (0.9 + 0.2 * vn(vec2(p.x * 60.0, p.y * 3.0)));
  col *= 1.0 - 0.6 * aline(fract(q) - 0.5, 0.03) * L;
  rough_ = 0.62;
} else if (mt < 13.5) {
  col *= 0.95 + 0.08 * blot;
  rough_ = 0.75;
} else if (mt < 16.5) {  // 太阳能板
  vec2 c = p / 0.156, aa = fwidth(c) + 1e-4;
  float g = 1.0 - rect(fract(c), vec2(0.03), vec2(0.97), aa);
  col += vec3(0.05, 0.055, 0.06) * g * clamp(1.5 - max(aa.x, aa.y) * 2.0, 0.0, 1.0);
  rough_ = 0.12; metal_ = 0.35;
} else if (mt < 18.5) { rough_ = 0.4; metal_ = 0.55; col *= 0.85 + 0.25 * vn(p * 6.0); }
else if (mt < 19.5) { rough_ = 0.45; }
else if (mt < 20.5) {  // 灌木、花草
  float a = vn(p * 21.0), b = vn(p * 47.0 + 5.0), nr = clamp(1.4 - px * 26.0, 0.0, 1.0);
  col *= mix(0.9, 0.35 + 1.3 * a * b * 1.6, nr) * (0.8 + 0.5 * h21(floor(vPat.xz * 1.7)));
  bumpW = (eW * (a - 0.5) + sW * (b - 0.5)) * 1.4 * nr;
  rough_ = 0.85;
} else if (mt < 21.5) {  // 覆土：碎树皮
  float a = vn(p * 26.0), b = vn(p * vec2(60.0, 34.0) + 3.0), nr = clamp(1.4 - px * 40.0, 0.0, 1.0);
  col *= mix(1.0, 0.45 + 1.5 * a * b * 1.5 + 0.25 * step(0.72, b), nr);
  bumpW = (eW * (a - 0.5) + sW * (b - 0.5)) * 1.1 * nr;
  rough_ = 1.0;
} else if (mt > 25.5 && mt < 27.5) {  // 栅栏的木头：26 竖着的木纹（一块板 0.141 米），27 横着的
  bool up = mt < 26.5;
  vec2 q = up ? p : p.yx;
  float bd = up ? h21(vec2(floor((q.x + 1.2) / 0.141176), 3.0 + floor(seed * 50.0))) : h21(vec2(floor(y * 3.3), floor(seed * 50.0))), nr = clamp(1.3 - px * 60.0, 0.0, 1.0);
  float gr = vn(vec2(q.x * 95.0, q.y * 2.2 + bd * 30.0)) * 0.6 + vn(vec2(q.x * 38.0, q.y * 0.9 + bd * 17.0)) * 0.4;
  col *= (0.78 + 0.4 * bd) * mix(1.0, 0.66 + 0.68 * gr, nr) * (0.9 + 0.2 * blot);
  // 日晒雨淋：上端发灰，靠近地面发黑
  col = mix(col, vec3(dot(col, vec3(0.35, 0.5, 0.15))) * vec3(1.02, 1.0, 0.95), 0.3 * vn(vec2(q.x * 7.0, y * 1.3 + bd * 5.0)));
  col *= mix(0.62, 1.0, smoothstep(0.0, 0.3, y + 0.12 * blot));
  bumpW = (up ? eW : sW) * (gr - 0.5) * 0.5 * nr;
  rough_ = 0.88;
} else if (mt > 28.5 && mt < 30.5) {  // 雪松木板：29 竖拼（檐底顺着进深），30 横拼；企口缝，每块板深浅不同，接头错开
  vec2 q = mt < 29.5 ? p : p.yx;
  float u = q.x / 0.092, b = floor(u), f = fract(u), len = 2.4 + 1.2 * h21(vec2(b, 1.0)), k = q.y / len + h21(vec2(b, 2.0)) * 7.0;
  float t = h21(vec2(b, floor(k) + floor(seed * 60.0))), nr = clamp(1.3 - px * 70.0, 0.0, 1.0), L = clamp(1.5 - px * 14.0, 0.0, 1.0);
  float gr = vn(vec2(q.x * 120.0 + t * 50.0, q.y * 2.0 + t * 30.0)) * 0.55 + vn(vec2(q.x * 46.0, q.y * 0.8 + t * 17.0)) * 0.45;
  col *= mix(1.0, 0.68 + 0.64 * t, L) * mix(1.0, 0.7 + 0.6 * gr, nr);
  col *= mix(vec3(1.0), vec3(1.18, 0.98, 0.78), (fract(t * 7.3) - 0.35) * 0.8 * L);
  float g = (1.0 - smoothstep(0.002, 0.003 + px, min(f, 1.0 - f) * 0.092)) * clamp(0.007 / px, 0.0, 1.0);
  g = max(g, 0.7 * (1.0 - smoothstep(0.001, 0.0015 + px, min(fract(k), 1.0 - fract(k)) * len)) * clamp(0.003 / px, 0.0, 1.0));
  col *= 1.0 - 0.75 * g;
  bumpW = (mt < 29.5 ? eW : sW) * (sign(f - 0.5) * g * 0.6 + (gr - 0.5) * 0.18 * nr);
  rough_ = 0.52;
} else if (mt > 30.5 && mt < 31.5) {  // 大块石材地砖，0.9 米见方
  vec2 c = p / 0.9, f = fract(c), d = min(f, 1.0 - f) * 0.9;
  float t = h21(floor(c) + floor(seed * 30.0)), j = (1.0 - smoothstep(0.002, 0.004 + px, min(d.x, d.y))) * clamp(0.008 / px, 0.0, 1.0);
  col *= (0.9 + 0.18 * t) * (0.84 + 0.28 * vn(p * 2.3 + t * 20.0)) * (0.92 + 0.16 * vn(p * 27.0) * clamp(1.3 - px * 30.0, 0.0, 1.0)) * (1.0 - 0.6 * j) * mix(0.8, 1.0, up_);
  bumpW = (eW * (t - 0.5) + sW * (fract(t * 9.0) - 0.5)) * 0.025;
  rough_ = 0.72;
}

// 淋雨：朝天的面和没有遮挡的墙颜色变深、变亮滑；廊檐底下是干的
float wet = isGl ? 0.0 : uWet * smoothstep(0.45, 0.95, ao) * mix(0.45, 1.0, up_);
col *= 1.0 - 0.38 * wet;
rough_ = mix(rough_, mix(0.42, 0.2, up_), wet * 0.8);

if (isGl) {
  // 窗后的房间：窗帘、百叶帘；夜里一半亮灯，个别在看电视。别墅的落地玻璃：只在两边拉一点窗帘，多半亮着灯
  bool vil = vMt.w > 0.5;
  float wid = floor(vMt.y + 0.5), hw = vK.x, u = vK.y, v = vK.z;
  float wr = h21(vec2(wid * 1.37 + 0.5, seed * 91.7)), wr2 = fract(wr * 7.31), wr3 = fract(wr * 23.7);
  vec3 V = normalize(vWP - uCam);
  vec3 amb = uSkyH * (1.0 - uNight) * 1.3 + 0.01;
  float lit = step(vil ? 0.16 : 0.42, wr) * uNight * (0.65 + 0.5 * wr3);
  vec3 wl = mix(vec3(1.0, 0.62, 0.32), vec3(1.0, 0.8, 0.58), wr2);
  float near_ = (1.0 - smoothstep(45.0, 75.0, dcam)) * uQ;
  float wx = clamp(u / max(hw, 0.05) * 0.5 + 0.5, 0.0, 1.0);
  float open_ = vil ? 0.2 - 0.18 * fract(wr * 11.7) : 0.5 - 0.42 * fract(wr * 11.7);
  float cur = step(0.3, wr2) * step(0.5, hw) * max(step(wx, open_ * 0.75), step(1.0 - open_ * 0.75, wx));
  float bl = vil ? 0.0 : (1.0 - step(0.3, wr2)) * step(2.15 - 1.5 * wr3 * wr3, v);
  float fold = 0.8 + 0.2 * sin(u * 44.0) * near_;
  vec3 cc = mix(vec3(0.6, 0.56, 0.48), vec3(0.42, 0.45, 0.48), step(0.6, wr3)) * fold;
  vec3 bc = vec3(0.6, 0.58, 0.54) * (0.82 + 0.18 * step(0.4, fract(v / 0.05)) * clamp(1.5 - px * 60.0, 0.0, 1.0));
  float cover_ = max(cur, bl);
  vec3 cvC = mix(cc, bc, bl);
  vec3 inter = amb * 0.06 + wl * lit * 0.22;
  if (near_ > 0.001 && cover_ < 0.5) {
    float rw = max(hw * 2.0 + 1.5, 3.4), ru = u + rw * 0.5, rs = wr, room = 18.0 + floor(wr3 * 7.99);
    roomPx = px;
    if (vil) {       // 大玻璃后面：一间宽敞的起居室，太宽就隔成两间
      float n = max(1.0, floor(hw / 2.4 + 0.5));
      rw = max(hw * 2.0 / n, 3.6);
      ru = n > 1.5 ? u + hw : u + rw * 0.5;
      float ri = floor(ru / rw);
      ru -= ri * rw; rs = fract(wr + ri * 0.37);
      room = rw > 4.2 && fract(rs * 5.3) < 0.6 ? 15.0 : 18.0 + mod(floor(fract(rs * 9.1) * 7.0) + 2.0, 8.0);
    }
    vec3 it = interior(vec2(ru, v), vec2(rw, vil ? 2.85 : 2.6), rs, V, eW, wn, wl, lit, amb, room);
    float tv = step(0.9, wr) * (0.6 + 0.4 * sin(uTime * 7.0 + wr * 40.0) * sin(uTime * 2.3 + wr * 11.0)) * uNight;
    it += tv * vec3(0.1, 0.17, 0.45) * 0.6;
    inter = mix(inter, it, near_);
  }
  float Fr = 0.05 + 0.95 * pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 5.0);
  glow = mix(inter, cvC * (amb * 0.3 + wl * lit * 0.62), cover_) * (1.0 - Fr) * (vil ? vec3(0.8, 0.86, 0.84) : vec3(0.92));
  bumpW = (eW * (wr - 0.5) + sW * (wr2 - 0.5)) * 0.035 + (eW * (vn(p * 2.4) - 0.5) + sW * (vn(p * 2.4 + 8.0) - 0.5)) * 0.018;
  lampK = 0.1;
  if (vil && wid > 199.5) {      // 磨砂玻璃：白天奶白色，夜里被里面的灯照得一片柔光
    float on = step(0.3, fract(seed * 7.7 + wid * 0.13)), f_ = vn(vec2(u * 1.3 + wr * 9.0, v * 0.8));
    col = vec3(0.26, 0.3, 0.295) * (0.92 + 0.12 * f_);
    glow = vec3(1.0, 0.78, 0.52) * on * uNight * (0.5 + 0.5 * f_) * (1.0 - 0.4 * smoothstep(0.4, 1.0, abs(u) / max(hw, 0.05))) * 0.85 + amb * 0.03;
    rough_ = 0.38; metal_ = 0.0; bumpW = vec3(0.0); lampK = 1.0;
  }
} else {
  glow += col * mix(vec3(1.0, 0.6, 0.29), vec3(1.0, 0.7, 0.4), vMt.w) * lampB * 1.9 * uNight * max(vMt.w, step(0.22, fract(seed * 17.7)));
  lampK = mix(0.35, 1.0, ao);
}
diffuseColor.rgb = col * mix(1.0, ao, 0.18);
kAO = mix(0.34, 1.0, ao);
// 太阳几乎贴着墙面照的时候，阴影贴图的一格会在墙上拉成长长的台阶：这时把直射光收掉
kGz = mt > 19.5 && mt < 20.5 ? 1.0 : smoothstep(0.02, 0.28, dot(wn, uSunDir));`;
const kitPost = sh => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <uv_pars_vertex>', KIT_DECL + KIT_VERT + '\n#include <uv_pars_vertex>')
    .replace('#include <project_vertex>', KIT_MAIN + '\n#include <project_vertex>');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <uv_pars_fragment>', 'varying vec3 vPat; varying vec4 vK; FLATV vec3 vBase; FLATV vec4 vAx; FLATV vec4 vMt; float kAO = 1.0; float kGz = 1.0;\n#include <uv_pars_fragment>')
    .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace(
      'getDirectionalDirectLightIrradiance( directionalLight, geometry, directLight );', '$& directLight.color *= kGz;'))
    // 遮蔽主要压环境光，直射的阳光交给阴影贴图
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= kAO; reflectedLight.indirectSpecular *= kAO;');
};
export function houseMat() {
  return patched('house-kit', KIT_FRAG, {}, { vert: KIT_WARP, post: kitPost, pre: 'uniform vec4 uHomeP; uniform vec4 uHomeQ; uniform float uHomeE;\n' + INTERIOR });
}
// 阴影贴图也要按同样的办法伸缩
export function houseDepthMat() {
  const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + KIT_DECL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + KIT_WARP);
  };
  m.customProgramCacheKey = () => 'house-kit-depth';
  return m;
}

// ---------- 院子（houses.js 摆放） ----------
// 植物和合并后的小件共用一张贴图（houses.js 现画）：品红色的部分是花瓣或单色的小件，按 vT 重新上色，其余是叶子。
// aT：花色 / 小件颜色（开方存放）、遮蔽；aL：低画质不画的标 1、是不是硬的小件、是不是单张叶片、叶色深浅；aC：所属那件东西的中心（0.1 米）
const YARD = { hi: [26, 64], lo: [0, 38] };
export const yardBand = () => (U.uQ.value > 0.5 ? YARD.hi : YARD.lo);      // 近处的实例画到多远、中景画到多远
const YARD_FRAG = `
vec3 V_ = normalize(vWP - uCam), c0_ = diffuseColor.rgb;
float pet_ = clamp((c0_.b - c0_.g) / max(c0_.b, 0.003) * 1.7, 0.0, 1.0);
// 侧对着镜头的叶片会变成一条细长的怪形状，不画
if (vS.y > 0.5) { vec3 fn_ = normalize(cross(dFdx(vWP), dFdy(vWP))); diffuseColor.a *= step(0.1 + 0.16 * h21(floor(gl_FragCoord.xy)), abs(dot(fn_, V_))); }
diffuseColor.rgb = mix(c0_ * vLf, c0_.b * vT.rgb, pet_) * mix(vT.a, 1.0, 0.12) * (1.0 - 0.28 * uWet);
glow += diffuseColor.rgb * vec3(1.0, 1.05, 0.5) * uSunC * pow(clamp(dot(V_, uSunDir), 0.0, 1.0), 4.0) * 0.22 * (1.0 - vS.x);
rough_ = mix(0.8, mix(0.68, 0.45, vS.x), uWet);
lampK = 0.8;`;
const yardPart = (key, tex, vert, attr) => patched(key, YARD_FRAG, { map: tex, alphaTest: 0.5, side: T.DoubleSide }, {
  vert: `{ float tn_ = 0.5;
${vert}
vS = aL.yz; vLf = vec3(mix(0.8, 1.22, tn_), mix(0.86, 1.1, tn_), mix(0.65, 1.1, fract(tn_ * 57.31))); }`,
  post: sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute vec4 aT; attribute vec4 aL; ${attr}
uniform vec3 uCam; uniform float uQ; varying vec4 vT; varying vec3 vLf; varying vec2 vS;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vT; varying vec3 vLf; varying vec2 vS;')
      // 叶片的法线统一朝外，不按正反面翻；薄板的小件要翻
      .replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('normal = normal * faceDirection;', 'normal = normal * (vS.x > 0.5 ? faceDirection : 1.0);'));
  },
});
// 近处一株株的植物（实例化）：花色和深浅在 iT 里，随风轻轻晃
export const plantMat = tex => yardPart('plant', tex, `
#ifdef USE_INSTANCING
vT = vec4(iT.rgb * iT.rgb, aT.a); tn_ = iT.a;
float ph_ = dot(instanceMatrix[3].xz, vec2(0.71, 0.53));
transformed.xz += vec2(sin(uTime * 1.9 + ph_ + position.x * 3.0) + sin(uTime * 0.7 + ph_), cos(uTime * 1.5 + ph_ * 1.3 + position.z * 3.0)) * 0.012 * position.y * step(0.5, aL.z);
#endif`, 'attribute vec4 iT;');
// 中景、远景合并的网格：按所属那件东西到镜头的距离决定画不画，和近处的实例互补
export const yardMeshMat = (tex, far) => yardPart(far ? 'yardfar' : 'yardmid', tex, `
vT = vec4(aT.rgb * aT.rgb, aT.a); tn_ = aL.w / 255.0;
{ float d_ = distance(aC * 0.1, uCam.xz); vec2 r_ = uQ > 0.5 ? vec2(${YARD.hi.map(v => v.toFixed(1)).join(', ')}) : vec2(${YARD.lo.map(v => v.toFixed(1)).join(', ')});
  if ((aL.x > 0.5 && uQ < 0.5) || ${far ? 'd_ < r_.y' : 'd_ < r_.x || d_ >= r_.y'}) transformed = vec3(0.0); }`, 'attribute vec2 aC;');
export const yardDepthMat = tex => new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, map: tex, alphaTest: 0.5, side: T.DoubleSide });
