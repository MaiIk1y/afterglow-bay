// 材质与着色器：建筑立面、路面与标线、海面、天空、夜间光晕（全部程序化生成，写实风格）
// 颜色约定：代码里的十六进制颜色按 sRGB 写，进材质前用 lin() 转成线性；
// 着色器里的颜色常量直接按线性写（大约是 sRGB 数值的 2.2 次方）。
import { CITY, CHANNEL } from './city.js';
import { AIR, AIR_DIST, AIR_COLOR } from './air.js';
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
};

const HASH = `
float h21(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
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

// 室内贴图：窗玻璃后面"有"一间盒子形的房间（天花板、地板、两侧墙、后墙）。
// 顺着视线算出看到的是房间哪一面，白天按从窗户进来的天光上色，夜里按屋里的灯上色，换个角度看会有纵深。
// p：这点在房间正面上的位置（米，左下角为原点）；sz：房间正面的宽和高；D：进深
// V：视线方向；aT：墙面上 along 增大的方向；wn：墙面朝外的法线；amb：白天的天光
// kind：0 住宅，1 办公室，2 商店
const INTERIOR = `
vec3 interior(vec2 p, vec2 sz, float D, vec3 V, vec3 aT, vec3 wn, float seed, vec3 lc, float lit, vec3 amb, float kind){
  vec3 d = vec3(dot(V, aT), V.y, dot(V, -wn));
  d.z = max(d.z, 0.05);
  d.x = (d.x >= 0.0 ? 1.0 : -1.0) * max(abs(d.x), 1e-4);
  d.y = (d.y >= 0.0 ? 1.0 : -1.0) * max(abs(d.y), 1e-4);
  vec3 q = vec3(clamp(p, vec2(0.01), sz - 0.01), 0.0);
  vec3 b = vec3(d.x > 0.0 ? sz.x : 0.0, d.y > 0.0 ? sz.y : 0.0, D);
  vec3 tt = (b - q) / d;
  float t = min(min(tt.x, tt.y), tt.z);
  vec3 h = q + d * t;
  float isZ = step(tt.z, min(tt.x, tt.y));
  float isY = (1.0 - isZ) * step(tt.y, tt.x);
  float isX = 1.0 - isZ - isY;
  float up = step(0.0, d.y);
  float ceilM = isY * up, floorM = isY * (1.0 - up);
  float r1 = fract(seed * 13.71), r2 = fract(seed * 7.37), r3 = fract(seed * 3.91);
  vec3 wallA = mix(vec3(0.5, 0.46, 0.4), vec3(0.33, 0.37, 0.42), r1);
  vec3 floorA = mix(vec3(0.16, 0.09, 0.05), vec3(0.3, 0.27, 0.22), r2);
  if (kind > 0.5) floorA = vec3(0.2, 0.21, 0.23);
  if (kind > 1.5) wallA = vec3(0.62);
  vec3 alb = wallA * (isX + isZ) + floorA * floorM + vec3(0.72) * ceilM;
  float hx = h.x;
  if (kind < 0.5) {
    // 住宅：靠墙的柜子、沙发，墙上一幅画
    float fu = isZ * step(h.y, 0.55 + 0.55 * h21(vec2(floor(hx / 1.1), seed * 9.0))) * step(0.35, h21(vec2(floor(hx / 1.7), seed)));
    alb = mix(alb, pal(r3) * 0.12 + 0.03, fu);
    float pic = isZ * step(0.5, r3) * step(sz.x * 0.36, hx) * step(hx, sz.x * 0.64) * step(1.45, h.y) * step(h.y, 2.05);
    alb = mix(alb, pal(r3 + 0.2) * 0.35 + 0.05, pic);
  } else if (kind < 1.5) {
    // 办公室：齐腰高的隔断和桌子
    float part = (isZ + isX) * step(h.y, 1.15) * step(0.25, h21(vec2(floor((hx + h.z) / 1.6), seed * 3.0)));
    alb = mix(alb, vec3(0.1, 0.11, 0.12), part);
  } else {
    // 商店：金属货架一层层摆着商品，一半是白色、米色、牛皮纸色的包装，一半是带颜色的包装，商品之间有缝、高低不一
    float shelf = (isZ + isX * 0.7) * step(0.25, h.y) * step(h.y, 2.3);
    float fy = fract(h.y / 0.45), gx = fract((hx + h.z) / 0.3);
    float gid = h21(vec2(floor((hx + h.z) / 0.3), floor(h.y / 0.45)) + seed);
    vec3 goods = mix(pal(gid) * 0.32, mix(vec3(0.62, 0.6, 0.56), vec3(0.36, 0.25, 0.15), step(0.7, fract(gid * 11.0))) * (0.6 + 0.5 * fract(gid * 7.3)), step(0.45, fract(gid * 3.7))) + 0.02;
    float item = step(0.22, fy) * step(fy, 0.6 + 0.35 * fract(gid * 5.1)) * step(0.07, gx);
    alb = mix(alb, mix(mix(vec3(0.5), vec3(0.16), step(0.22, fy)), goods, item), shelf);
  }
  float depth = h.z / D;
  // 白天：只有从窗户进来的天光，越往里越暗
  vec3 dayC = alb * amb * mix(0.3, 0.05, depth);
  // 夜里开灯：天花板上的灯最亮，墙上越靠上越亮
  float lampM;
  if (kind > 0.5) lampM = (1.0 - smoothstep(0.05, 0.09, abs(fract(h.z / 1.8 + 0.3) - 0.5))) * step(0.1, hx / sz.x) * step(hx / sz.x, 0.9);
  else { vec2 lp = h.xz - vec2(sz.x * 0.5, D * 0.45); lampM = exp(-dot(lp, lp) * 2.5); }
  vec3 nightC = lc * (alb * (0.22 + 0.5 * h.y / sz.y) * mix(1.0, 0.6, depth) + ceilM * lampM * 2.2);
  return dayC + nightC * lit;
}
`;

// 给标准材质注入：世界坐标、法线、实例尺寸、种子；片元里可以改颜色、粗糙度、金属度、法线和自发光
// opt.vert：插在 begin_vertex 之后的顶点代码（可以改 transformed，比如树叶随风摆）
function injectWorld(sh, extraFrag, opt = {}) {
  Object.assign(sh.uniforms, {
    uNight: U.uNight, uTime: U.uTime, uCam: U.uCam, uWet: U.uWet, uSkyH: U.uSkyH,
    uLampMap: U.uLampMap, uLampBox: U.uLampBox, uSunDir: U.uSunDir, uSunC: U.uSunC, uQ: U.uQ,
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
${HASH}
// 路灯照到这里的光（夜里才有）；离地越高越暗
vec3 lampLight(vec3 wp){
  vec2 uv = (wp.xz - uLampBox.xy) / uLampBox.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return vec3(0.0);
  return texture2D(uLampMap, uv).rgb * (1.4 * uNight) * (1.0 - smoothstep(3.0, 13.0, wp.y));
}
${INTERIOR}`)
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

function patched(key, frag, params = {}, opt = {}) {
  const m = new T.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 0.85, metalness: 0 }, params));
  if (opt.defines) m.defines = Object.assign({}, m.defines, opt.defines);
  m.onBeforeCompile = sh => {
    injectWorld(sh, frag, opt);
    if (opt.post) opt.post(sh);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// 墙面通用：局部坐标（相对这栋楼的左下角，单位米），各面宽度
const WALL = `
vec3 ln = normalize(vLN);
float top = step(0.6, ln.y);
float wall = 1.0 - top - step(0.6, -ln.y);
bool fx = abs(ln.x) > 0.5;
float faceW = fx ? vSize.z : vSize.x;
float along = (fx ? vLoc.z * sign(ln.x) : -vLoc.x * sign(ln.z)) + faceW * 0.5;
vec3 wn = normalize(vWN);
vec3 tA = normalize(vec3(wn.z, 0.0, -wn.x) + 1e-5);
float y = vWP.y;
float baseY = vTop - vSize.y;
float s1 = fract(vSeed * 7.31), s2 = fract(vSeed * 3.17), s3 = fract(vSeed * 11.71), s4 = fract(vSeed * 23.3);
float dcam = distance(vWP, uCam);
// 屋顶：防水卷材 / 碎石，带些深浅
vec3 roofC = vec3(0.075, 0.075, 0.07) * (0.75 + 0.5 * vn(vWP.xz * 0.6)) * (0.9 + 0.2 * vn(vWP.xz * 4.0));
// 墙根更暗（地面反光少、溅上泥水）
float baseAO = mix(0.62, 1.0, smoothstep(0.0, 1.6, y - baseY + step(1.0, baseY) * 2.0));
`;

const BUILDING = {
  // 玻璃幕墙高楼：竖向铝框、楼层间的不透明窗槛板、底层大堂；每块玻璃略微不平，反射会碎开
  tower: `${WALL}
vec3 tint = diffuseColor.rgb;
float pwT = mix(1.4, 2.0, s1);
float npw = max(1.0, floor(faceW / pwT));
float pw = faceW / npw;
float fh = mix(3.7, 4.3, s2);
float lobbyH = 5.0;
vec2 c = vec2(along / pw, (y - lobbyH) / fh);
vec2 aa = fwidth(c) + 1e-4;
vec2 f = fract(c), id = floor(c);
float lod = clamp(1.8 - max(aa.x, aa.y) * 3.5, 0.0, 1.0);
float rnd = h21(id + vSeed * 31.7 + (fx ? 3.0 : 0.0));
float upper = wall * step(lobbyH, y) * step(y, vTop - 0.9);
float g0 = rect(f, vec2(0.035, 0.22), vec2(0.965, 0.985), aa);
float glass = mix(0.8, g0, lod) * upper;
float sp0 = rect(f, vec2(0.035, 0.0), vec2(0.965, 0.2), aa);
float spand = mix(0.15, sp0, lod) * upper;
// 大堂：通高玻璃和门
float lob = wall * step(y, lobbyH) * step(baseY, 0.5);
float lx = along / 3.0, laa = fwidth(lx) + 1e-4;
float lg = rect(vec2(fract(lx), y), vec2(0.06, 0.35), vec2(0.94, lobbyH - 0.7), vec2(laa, fwidth(y) + 1e-4)) * lob;
// 楼顶女儿墙
float cap = wall * step(vTop - 0.9, y);
vec3 frameC = vec3(0.13, 0.135, 0.14);
vec3 col = frameC;
col = mix(col, tint * 0.22 + 0.01, spand);
col = mix(col, tint * mix(0.2, 0.28, rnd * lod), glass);
col = mix(col, vec3(0.02, 0.022, 0.025), lg);
col = mix(col, vec3(0.1, 0.1, 0.1), lob * (1.0 - lg));
col = mix(col, vec3(0.22, 0.22, 0.21), cap);
col = mix(col, roofC, top);
diffuseColor.rgb = col;
rough_ = 0.3; metal_ = 0.85;
rough_ = mix(rough_, 0.25, spand); metal_ = mix(metal_, 0.45, spand);
rough_ = mix(rough_, 0.035 + 0.07 * rnd * lod, glass); metal_ = mix(metal_, 0.75, glass);
rough_ = mix(rough_, 0.06, lg); metal_ = mix(metal_, 0.3, lg);
rough_ = mix(rough_, 0.7, cap); metal_ = mix(metal_, 0.1, cap);
rough_ = mix(rough_, 0.95, top); metal_ = mix(metal_, 0.0, top);
bumpW = (tA * (h21(id + 1.3) - 0.5) + vec3(0.0, h21(id + 7.7) - 0.5, 0.0)) * 0.07 * glass * lod;
// 玻璃后面：四块玻璃一间办公室（夜里一间一间地亮着，冷暖不一），底层是通高的大堂
float zone = h21(floor(id / vec2(4.0, 1.0)) + vSeed * 5.3 + (fx ? 9.0 : 0.0));
vec3 V = normalize(vWP - uCam);
vec3 amb = uSkyH * (1.0 - uNight) * 1.3 + 0.01;
bool isLob = y < lobbyH;
vec2 rp = isLob ? vec2(mod(along, 12.0), y - baseY) : vec2(mod(along, pw * 4.0), (f.y - 0.2) * fh);
vec2 rs = isLob ? vec2(12.0, lobbyH) : vec2(pw * 4.0, fh * 0.8);
float rD = isLob ? 10.0 : mix(5.0, 9.0, fract(zone * 3.3));
vec3 lc = mix(vec3(1.0, 0.8, 0.56), vec3(0.8, 0.88, 1.0), step(0.55, fract(zone * 7.7)));
float floorOn = h21(vec2(id.y, vSeed * 7.0 + (fx ? 1.0 : 0.0)));
float on = isLob ? mix(0.55, 0.9, uNight) : step(0.62, floorOn * 0.65 + zone * 0.45) * uNight;
// 室内只在看得见玻璃、离得够近的像素上算（墙面和远处的窗直接跳过，省很多 GPU）
vec3 inter = vec3(0.0);
if ((glass + lg) * lod * uQ > 0.001) inter = interior(rp, rs, rD, V, -tA, wn, isLob ? vSeed : zone, lc, on, amb, 1.0);
// 百叶帘：有的办公室放下来一截
float bl = step(0.55, fract(zone * 5.1)) * fract(zone * 17.3) * 0.75;
float blind = glass * step(0.985 - bl * 0.765, f.y) * step(0.01, bl);
float slat = 0.8 + 0.2 * step(0.5, fract(y / 0.09)) * lod;
col = mix(col, vec3(0.42, 0.42, 0.4) * slat, blind * 0.85);
float cosT = clamp(dot(-V, wn), 0.0, 1.0);
float Fr = 0.12 + 0.88 * pow(1.0 - cosT, 5.0);
vec3 avgC = amb * 0.07 + lc * on * 0.25;
glow = mix(avgC, inter, lod * uQ) * (glass + lg) * (1.0 - Fr) * 0.75 * (1.0 - blind);
glow += blind * lc * on * 0.3 * slat;
lampK = 1.0 - glass;`,

  // 普通街区楼：砖墙或涂料墙、对齐的窗洞（窗框、窗台、窗帘）、底层商铺和遮阳篷
  normal: `${WALL}
vec3 wallC = diffuseColor.rgb;
float isBrick = step(0.52, s3);
float bayT = mix(2.9, 3.8, s1);
float mg_ = 0.7;
float nb = max(1.0, floor((faceW - 2.0 * mg_) / bayT));
float bay = (faceW - 2.0 * mg_) / nb;
float fh = mix(3.0, 3.45, s2);
float shops = step(baseY, 0.5) * step(0.25, s4);
float gf = shops > 0.5 ? 4.3 : 0.9;
vec2 c = vec2((along - mg_) / bay, (y - gf) / fh);
vec2 aa = fwidth(c) + 1e-4;
vec2 f = fract(c), id = floor(c);
float lod = clamp(1.8 - max(aa.x, aa.y) * 4.0, 0.0, 1.0);
float inX = step(0.0, c.x) * step(c.x, nb);
float upper = wall * inX * step(gf, y) * step(y, vTop - 1.4);
float hw = mix(0.2, 0.3, s4);
// 阳台：标志位低 4 位是哪几面有阳台，16 = 从第二个开间起隔一个一个，32 = 整面通长阳台。
// 规则和 details.js 里摆阳台的完全一样；有阳台的开间，窗户换成落到地面的阳台门，不画窗台
float fid = fx ? (ln.x > 0.0 ? 1.0 : 3.0) : (ln.z > 0.0 ? 2.0 : 0.0);
float fl_ = floor(vFlags + 0.5);
float balF = mod(floor(fl_ / exp2(fid) + 0.001), 2.0);
float balPar = mod(floor(fl_ / 16.0 + 0.001), 2.0);
float balAll = mod(floor(fl_ / 32.0 + 0.001), 2.0);
float isBal = balF * inX * step(shops > 0.5 ? -0.5 : 0.5, id.y) * step(gf + (id.y + 0.86) * fh, vTop - 1.4) * max(balAll, 1.0 - mod(id.x + balPar, 2.0));
hw = mix(hw, 0.3, isBal);
vec2 w0 = vec2(0.5 - hw, mix(0.27, 0.015, isBal)), w1 = vec2(0.5 + hw, 0.86);
float win0 = rect(f, w0, w1, aa);
float fr0 = rect(f, w0 - vec2(0.035, 0.03), w1 + vec2(0.035, 0.025), aa) - win0;
float sl0 = rect(f, vec2(w0.x - 0.05, w0.y - 0.075), vec2(w1.x + 0.05, w0.y - 0.03), aa) * (1.0 - isBal);
float win = mix(0.3, win0, lod) * upper;
float fr = fr0 * upper * lod;
float sill = sl0 * upper * lod;
// 墙面：涂料的斑驳或砖缝
vec3 wcol = wallC * (0.86 + 0.28 * vn(vec2(along, y) * 0.9)) * (0.95 + 0.1 * vn(vec2(along, y) * 7.0));
vec2 bc = vec2(along / 0.25 + step(1.0, mod(floor(y / 0.077), 2.0)) * 0.5, y / 0.077);
vec2 baa = fwidth(bc) + 1e-4;
float blod = clamp(1.0 - max(baa.x, baa.y) * 1.2, 0.0, 1.0);
float mortar = 1.0 - rect(fract(bc), vec2(0.05, 0.13), vec2(0.95, 0.87), baa);
vec3 brickC = wallC * (0.8 + 0.4 * h21(floor(bc)) * blod);
brickC = mix(brickC, vec3(0.28, 0.27, 0.25), mortar * blod * 0.8);
wcol = mix(wcol, mix(brickC, wcol * 0.97, 1.0 - blod), isBrick);
// 雨水流下的污渍（窗下面更明显）
float streak = vn(vec2(along * 1.6, y * 0.11 + s1 * 40.0));
wcol *= 1.0 - 0.2 * streak * smoothstep(0.2, 0.9, vn(vec2(along * 0.5, 3.0)));
wcol *= baseAO;
// 楼层间的腰线、楼顶檐口
float belt = wall * aline(fract((y - gf) / fh) - 0.02, 0.025) * step(gf, y) * step(y, vTop - 1.4) * step(0.6, s2) * lod;
float corn = wall * step(vTop - 0.75, y) * step(y, vTop - 0.45);
float wr = h21(id + vSeed * 17.3 + (fx ? 5.0 : 0.0));
vec3 inner = mix(vec3(0.012, 0.014, 0.016), vec3(0.16, 0.13, 0.09), step(0.62, wr) * 0.8);
vec3 frC = mix(vec3(0.72, 0.71, 0.66), vec3(0.04, 0.04, 0.045), step(0.55, s4));
vec3 col = wcol;
col = mix(col, wallC * 0.6, belt);
col = mix(col, wallC * 1.15 + 0.02, corn);
col = mix(col, frC, fr);
col = mix(col, vec3(0.42, 0.41, 0.38), sill);
// 窗帘：有的拉开一半，有的全拉上；玻璃本身很暗，屋里的样子靠后面的室内贴图
float wx = (f.x - w0.x) / (w1.x - w0.x);
float hasCur = step(0.35, fract(wr * 5.3));
float half_ = (1.0 - fract(wr * 11.7) * 0.9) * 0.5;
float curM = hasCur * clamp(step(wx, half_) + step(1.0 - half_, wx), 0.0, 1.0) * lod;
float fold = 0.85 + 0.15 * sin(wx * 50.0) * lod;
vec3 curC = mix(mix(vec3(0.55, 0.5, 0.42), vec3(0.62, 0.62, 0.6), step(0.5, fract(wr * 2.3))), pal(fract(wr * 3.7)) * 0.35 + 0.08, step(0.7, fract(wr * 8.9))) * fold;
col = mix(col, mix(inner * 0.4, curC, curM), win);
// 底层商铺：大玻璃、门、遮阳篷、招牌
float ground = wall * step(y, gf) * shops;
float sw = bay * 2.0;
float sx = (along - mg_) / sw, saa = fwidth(sx) + 1e-4;
float sid = floor(sx);
float sr = h21(vec2(sid, vSeed * 13.0 + (fx ? 2.0 : 0.0)));
float inS = step(0.0, sx) * step(sx, nb * 0.5);
float sg = rect(vec2(fract(sx), y), vec2(0.06, 0.4), vec2(0.94, 3.0), vec2(saa, fwidth(y) + 1e-4)) * ground * inS;
float awn = ground * inS * step(3.05, y) * step(y, 3.55) * step(0.35, sr);
float sign_ = ground * inS * step(3.6, y) * step(y, gf - 0.15);
// 遮阳篷：常见的几种布料颜色，一部分是和米白相间的条纹布
vec3 awnC = awnPal(sr * 3.1);
awnC = mix(awnC, vec3(0.55, 0.52, 0.45), step(0.5, fract(along * 1.4)) * step(0.78, sr));
awnC *= 0.8 + 0.2 * smoothstep(3.05, 3.55, y);
// 招牌：黑、白、墨绿、藏青、木色、红色底板，中间一行"字"（3x5 点阵随机字形，远了糊成平均色）
float sk = h21(vec2(sid, 3.0 + vSeed));
float hasSign = step(0.15, fract(sk * 5.3));
float sv = (y - 3.6) / max(gf - 3.75, 0.1);
float su = fract(sx) * sw;
float tl = sw * (0.3 + 0.35 * h21(vec2(sid, 7.0 + vSeed)));
float tx = su - (sw - tl) * 0.5;
float lc = tx / ((gf - 3.75) * 0.6);
vec2 gl = vec2(fract(lc) * 1.25, (sv - 0.2) / 0.6);
float inT = step(0.0, tx) * step(tx, tl) * step(gl.x, 1.0) * step(0.0, gl.y) * step(gl.y, 1.0);
float bit = step(0.42, h21(vec2(floor(lc) + vSeed * 31.0 + sid * 17.0, floor(gl.x * 3.0) + floor(gl.y * 5.0) * 3.0)));
float letters = inT * mix(0.4, bit, clamp(1.5 - fwidth(lc) * 6.0, 0.0, 1.0));
float pk = floor(sk * 6.0);
float lightbox = step(0.5, pk) * step(pk, 1.5);
vec3 panC = pk < 1.0 ? vec3(0.018) : pk < 2.0 ? vec3(0.62, 0.6, 0.56) : pk < 3.0 ? vec3(0.025, 0.06, 0.035)
          : pk < 4.0 ? vec3(0.02, 0.03, 0.07) : pk < 5.0 ? vec3(0.13, 0.065, 0.03) : vec3(0.3, 0.03, 0.025);
vec3 txtC = lightbox > 0.5 ? mix(vec3(0.02), vec3(0.35, 0.03, 0.03), step(0.5, fract(sk * 7.0)))
          : mix(vec3(0.75, 0.72, 0.64), vec3(0.6, 0.42, 0.12), step(0.5, fract(sk * 7.0)));
vec3 signC = mix(mix(col * 0.75, panC, hasSign), txtC, letters * hasSign);
col = mix(col, vec3(0.012, 0.013, 0.015), sg);
col = mix(col, awnC, awn);
col = mix(col, signC, sign_);
col = mix(col, roofC, top);
diffuseColor.rgb = col;
rough_ = mix(0.88, 0.9, isBrick);
rough_ = mix(rough_, 0.55, fr); metal_ = 0.0;
rough_ = mix(rough_, 0.06, win); metal_ = mix(metal_, 0.12, win);
rough_ = mix(rough_, 0.05, sg); metal_ = mix(metal_, 0.2, sg);
rough_ = mix(rough_, 0.95, top);
bumpW = (tA * (wr - 0.5) + vec3(0.0, h21(id + 4.0) - 0.5, 0.0)) * 0.05 * win * lod;
// 窗后的房间：住宅一个开间一间，夜里一半亮着灯（暖黄为主），个别在看电视（蓝光闪）；底层商铺是货架
vec3 V = normalize(vWP - uCam);
vec3 amb = uSkyH * (1.0 - uNight) * 1.3 + 0.01;
bool isShop = sg > 0.001;
float lit = isShop ? mix(0.6, 1.0, uNight) : step(0.5, wr) * uNight;
vec3 wl = isShop ? mix(vec3(1.0, 0.85, 0.66), vec3(0.85, 0.95, 1.0), step(0.6, sr)) : mix(vec3(1.0, 0.66, 0.36), vec3(1.0, 0.84, 0.64), step(0.75, wr));
vec2 rp = isShop ? vec2(fract(sx) * sw, y - baseY) : vec2(f.x * bay, f.y * fh);
vec2 rs = isShop ? vec2(sw, 3.4) : vec2(bay, fh);
float seeW = isShop ? sg : win * (1.0 - curM);
vec3 inter = vec3(0.0);
if (seeW * lod * uQ > 0.001) {
  inter = interior(rp, rs, isShop ? 6.0 : mix(3.5, 5.5, wr), V, -tA, wn, isShop ? sr : wr, wl, lit, amb, isShop ? 2.0 : 0.0);
  float tv = step(0.93, wr) * (0.6 + 0.4 * sin(uTime * 7.0 + wr * 40.0) * sin(uTime * 2.3 + wr * 11.0)) * uNight;
  inter += tv * vec3(0.12, 0.2, 0.55) * (1.0 - smoothstep(0.0, 4.0, distance(rp, vec2(bay * 0.5, 1.0))));
}
float Fr = 0.06 + 0.94 * pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 5.0);
vec3 avgC = amb * 0.06 + wl * lit * 0.22;
glow = mix(avgC, inter, lod * uQ) * seeW * (1.0 - Fr) * 0.9;
glow += win * curM * curC * wl * lit * 0.9;
// 夜里：白底灯箱整块亮、字是暗的；深色底板是字发光，其中一部分是彩色霓虹字
vec3 sGlow = mix(txtC * letters * 2.6, panC * (1.0 - letters) * 1.3, lightbox);
sGlow = mix(sGlow, pal(sr + 0.4) * letters * 2.4, step(0.65, fract(sk * 13.0)) * (1.0 - lightbox));
glow += sign_ * hasSign * uNight * sGlow;
lampK = 1.0 - win * 0.8 - sg * 0.8;`,

  // 山上的别墅：一层一个体块；每个开间按种子挑落地玻璃、实墙条窗或石材贴面，顶上一圈压顶
  villa: `${WALL}
vec3 wallC = diffuseColor.rgb;
float nb = max(1.0, floor(faceW / 4.0 + 0.5));
float bw = faceW / nb;
float fh = vSize.y;
vec2 c = vec2(along / bw, (y - baseY) / fh);
vec2 aa = fwidth(c) + 1e-4;
vec2 f = fract(c), id = floor(c);
float lod = clamp(1.8 - max(aa.x, aa.y) * 4.0, 0.0, 1.0);
float fid = fx ? (ln.x > 0.0 ? 1.0 : 3.0) : (ln.z > 0.0 ? 2.0 : 0.0);
float pick = h21(vec2(id.x, fid) + vSeed * 13.1);
// 朝马路的那一面（标志位）多是实墙，背面（看风景的一面）多是玻璃
float front = 1.0 - step(0.5, abs(fid - mod(floor(vFlags + 0.5), 4.0)));
pick = mix(pick, pick * 0.55, front);
float stone = step(0.86, pick);
float glassBay = step(0.3, pick) * (1.0 - stone);
float slotBay = 1.0 - step(0.3, pick);
float topBand = 0.45 / fh;
float g0 = rect(f, vec2(0.035, 0.0), vec2(0.965, 1.0 - topBand), aa) * glassBay;
float s0 = rect(f, vec2(0.12, 0.42), vec2(0.88, 0.76), aa) * slotBay;
float win = (g0 + s0) * wall * step(y, vTop - 0.3);
float frame = (rect(f, vec2(0.015, 0.0), vec2(0.985, 1.0 - topBand + 0.025), aa) - rect(f, vec2(0.035, 0.0), vec2(0.965, 1.0 - topBand), aa)) * glassBay * wall;
frame += aline(f.x - 0.5, 0.01) * g0 * wall * lod;
vec3 wcol = wallC * (0.9 + 0.12 * vn(vec2(along, y) * 1.3)) * (0.96 + 0.06 * vn(vec2(along, y) * 9.0));
vec2 sc = vec2(along / 0.9 + step(1.0, mod(floor((y - baseY) / 0.3), 2.0)) * 0.5, (y - baseY) / 0.3);
float sl = clamp(1.0 - max(fwidth(sc.x), fwidth(sc.y)) * 1.5, 0.0, 1.0);
vec3 stoneC = mix(vec3(0.3, 0.27, 0.23), vec3(0.46, 0.42, 0.36), h21(floor(sc) + vSeed)) * (0.85 + 0.25 * vn(sc * 3.0));
float joint = (aline(fract(sc.x) - 0.5, 0.03) + aline(fract(sc.y) - 0.5, 0.05)) * sl;
stoneC *= 1.0 - joint * 0.35;
wcol = mix(wcol, stoneC, stone * wall);
float coping = step(vTop - 0.32, y) * wall;
wcol = mix(wcol, min(wallC * 1.1, vec3(1.0)), coping);
wcol *= baseAO;
vec3 col = wcol;
col = mix(col, vec3(0.05, 0.055, 0.06), clamp(frame, 0.0, 1.0));
vec3 tint = mix(vec3(0.5, 0.6, 0.62), vec3(0.44, 0.5, 0.5), h21(vec2(vSeed, 3.3)));
col = mix(col, tint * 0.24, win);
col = mix(col, roofC, top);
diffuseColor.rgb = col;
rough_ = mix(0.8, 0.04 + 0.05 * h21(id + fid + 2.1), win);
metal_ = mix(mix(0.0, 0.5, clamp(frame, 0.0, 1.0)), 0.72, win);
bumpW = (tA * (h21(id + fid + 1.3) - 0.5) + vec3(0.0, h21(id + 7.7) - 0.5, 0.0)) * 0.05 * win * lod;
vec3 V = normalize(vWP - uCam);
vec3 amb = uSkyH * (1.0 - uNight) * 1.3 + 0.01;
float wr = h21(vec2(id.x + fid * 7.0, id.y) + vSeed * 5.3);
float lit = step(0.3, wr) * uNight;
vec3 wl = mix(vec3(1.0, 0.7, 0.42), vec3(1.0, 0.86, 0.66), step(0.6, fract(wr * 3.1)));
vec3 inter = vec3(0.0);
if (win * lod * uQ > 0.001) inter = interior(f * vec2(bw, fh), vec2(bw, fh), 5.0, V, -tA, wn, wr, wl, lit, amb, 0.0);
float Fr = 0.12 + 0.88 * pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 5.0);
glow = mix(amb * 0.06 + wl * lit * 0.25, inter, lod * uQ) * win * (1.0 - Fr) * 0.8;
lampK = 1.0 - win * 0.8;`,

  // 仓库 / 集装箱：瓦楞铁皮（法线起伏）、锈迹、仓库大门
  rib: `${WALL}
vec3 base = diffuseColor.rgb;
float k = along * 6.2831 / 0.32;
float clod = clamp(1.0 - fwidth(along / 0.32) * 2.5, 0.0, 1.0);
bumpW = tA * sin(k) * 0.35 * clod * wall;
float rust = smoothstep(0.55, 0.85, fbm(vec2(along * 0.35, y * 0.8) + s1 * 20.0));
float drip = smoothstep(0.6, 0.9, vn(vec2(along * 2.2, y * 0.15 + s2 * 30.0))) * smoothstep(vTop, vTop - 3.0, y);
vec3 col = base * (0.85 + 0.3 * vn(vec2(along, y) * 0.8));
col *= 0.9 + 0.12 * sin(k) * clod;
col = mix(col, vec3(0.2, 0.07, 0.025), rust * 0.55);
col *= 1.0 - drip * 0.25;
// 大仓库：卷帘大门和一圈采光窗
float big = step(6.0, vSize.y);
float dx = along / 14.0, daa = fwidth(dx) + 1e-4;
float doorM = big * wall * rect(vec2(fract(dx), y - baseY), vec2(0.3, 0.0), vec2(0.7, 5.0), vec2(daa, fwidth(y) + 1e-4));
col = mix(col, vec3(0.16, 0.17, 0.18) * (0.85 + 0.15 * step(0.5, fract(y * 3.0))), doorM);
float band = big * wall * step(vTop - 2.4, y) * step(y, vTop - 1.3) * aline(fract(along / 4.0) - 0.5, 0.36);
col = mix(col, vec3(0.04, 0.045, 0.05), band);
col *= baseAO;
col = mix(col, roofC * 1.3, top);
diffuseColor.rgb = col;
rough_ = mix(0.5, 0.85, rust); metal_ = mix(0.45, 0.1, rust);
rough_ = mix(rough_, 0.1, band); metal_ = mix(metal_, 0.2, band);
rough_ = mix(rough_, 0.8, top);
glow = band * uNight * vec3(0.8, 0.9, 1.0) * 0.5;`,
};

export function buildingMat(kind) {
  return patched('bld-' + kind, BUILDING[kind], {}, { defines: { USE_ISEED: '' } });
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
float sand = (1.0 - smoothstep(1.0, 3.2, hgt + rk * 3.0)) * (1.0 - smoothstep(-20.0, 20.0, p.x));
float wetS = 1.0 - smoothstep(0.0, 0.6, hgt);
vec3 sandC = mix(vec3(0.68, 0.56, 0.36), vec3(0.36, 0.3, 0.2), wetS) * (0.93 + 0.07 * vn(p * 5.0) + 0.05 * vn(p * 0.3));
col = mix(col, sandC, sand);
col *= 1.0 - uWet * 0.3;
diffuseColor.rgb = col;
rough_ = mix(mix(0.95, 0.82, rk), mix(0.95, 0.4, wetS), sand);
rough_ = mix(rough_, rough_ * 0.75, uWet);
metal_ = 0.0;
vec2 luv = (vWP.xz - uLampBox.xy) / uLampBox.zw;
if (luv.x > 0.0 && luv.y > 0.0 && luv.x < 1.0 && luv.y < 1.0) glow += col * texture2D(uLampMap, luv).rgb * 1.4 * uNight;
lampK = 0.0;`);
  m.polygonOffset = true; m.polygonOffsetFactor = 2; m.polygonOffsetUnits = 4;
  return m;
}
// 泳池水面：池底的光斑，夜里池灯亮着
export function poolMat() {
  return patched('pool', `
vec2 p = vWP.xz;
float t = uTime;
float caus = pow(abs(sin(p.x * 3.1 + sin(p.y * 2.3 + t * 1.3) * 1.5 + t) * sin(p.y * 2.7 + sin(p.x * 1.9 - t * 1.1) * 1.4 - t * 0.8)), 2.0);
vec3 col = mix(vec3(0.01, 0.2, 0.28), vec3(0.12, 0.48, 0.55), caus * 0.5);
diffuseColor.rgb = col;
rough_ = 0.03; metal_ = 0.0;
glow = vec3(0.04, 0.3, 0.42) * uNight * (0.55 + 0.45 * caus);
lampK = 0.0;`);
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

export function grassMat() {
  return patched('grass', `
vec3 n = normalize(vWN);
vec2 p = vWP.xz;
vec3 col = diffuseColor.rgb * (0.78 + 0.3 * vn(p * 0.35)) * (0.9 + 0.2 * vn(p * 3.0));
col = mix(col, col * vec3(1.25, 1.1, 0.55), smoothstep(0.6, 0.85, fbm(p * 0.15)) * 0.5);
diffuseColor.rgb = col * mix(0.7, 1.0, step(0.6, n.y));
rough_ = 0.95;
lampK = 1.4;`);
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

// 顶点色 + 自发光属性（车灯、霓虹）的通用材质；顶点色已经是线性值
export function vcMat(key = 'vc', params = {}) {
  const m = new T.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.75, metalness: 0 }, params));
  m.onBeforeCompile = sh => {
    sh.uniforms.uL = U.uLights;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float emit;\nvarying float vEmit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEmit = emit;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEmit;\nuniform float uL;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vEmit * uL * 2.0;');
  };
  m.customProgramCacheKey = () => key;
  return m;
}

// 人物用：顶点色 × 实例颜色，夜里也能被路灯照到
export function charMat(params = {}) {
  return patched('people', '', Object.assign({ vertexColors: true }, params));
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
        T.ShaderChunk.normal_fragment_begin.replace('normal = normal * faceDirection;', ''));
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
  gl_FragColor = vec4(uC * a, 1.0);
}`,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  });
}

// 天空：颜色是线性值，最后和场景其余部分一样做色调映射和 sRGB 编码，地平线和雾色才对得上
export function skyMat() {
  return new T.ShaderMaterial({
    uniforms: {
      uTop: { value: new T.Color() }, uHor: { value: new T.Color() }, uBot: { value: new T.Color() },
      uSun: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: new T.Color() },
      uNight: U.uNight, uTime: U.uTime, uCloud: U.uCloud, uEnv: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
uniform vec3 uTop, uHor, uBot, uSun, uSunCol; uniform float uNight, uTime, uCloud, uEnv;
varying vec3 vDir;
float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hh(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * n2(p); p *= 2.03; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 col = mix(uHor, uTop, pow(clamp(y, 0.0, 1.0), 0.5));
  col = mix(col, uBot, smoothstep(-0.08, -0.35, y));
  float sd = max(dot(d, uSun), 0.0);
  float day = 1.0 - uNight;
  float sv = 1.0 - uCloud * 0.9;
  // 太阳周围的光晕（大气散射）和日轮
  col += uSunCol * (pow(sd, 6.0) * 0.35 + pow(sd, 60.0) * 0.6) * (0.35 + 0.65 * day) * sv;
  // 画反射用的环境图时（uEnv = 1）不画日轮和星星：太小太亮的点模糊后会变成噪点，高光交给平行光
  col += vec3(1.0, 0.92, 0.8) * smoothstep(0.9988, 0.9994, sd) * 12.0 * step(-0.02, y) * (1.0 - uCloud) * (1.0 - uEnv);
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
    cc = mix(cc, uHor * 1.1, 0.25 + uCloud * 0.35);
    cc = mix(cc, vec3(0.01, 0.012, 0.025), uNight * 0.9);
    cc *= 1.0 - uCloud * 0.5;
    col = mix(col, cc, c * mix(0.88, 0.98, uCloud));
    float st = step(0.9965, h3(floor(d * 240.0))) * uNight * smoothstep(0.05, 0.35, y) * (1.0 - c) * (1.0 - uCloud);
    col += st * 0.6 * (1.0 - uEnv);
  }
  float md = max(dot(d, -uSun), 0.0);
  col += vec3(0.85, 0.88, 1.0) * smoothstep(0.9993, 0.9997, md) * uNight * (1.0 - uCloud) * 1.5 * (1.0 - uEnv);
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
export function waterMat() {
  return new T.ShaderMaterial({
    uniforms: {
      uTime: U.uTime, uNight: U.uNight,
      uSky: { value: new T.Color() }, uTop: { value: new T.Color() }, uSun: { value: new T.Vector3(0, 1, 0) }, uSunCol: { value: new T.Color() },
      uAir: { value: AIR }, fogNear: U.fogNear, fogFar: U.fogFar,
    },
    vertexShader: `varying vec3 vW; varying float vD;
void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
uniform float uTime, uNight, fogNear, fogFar; uniform vec3 uSky, uTop, uSun, uSunCol;${AIR_DIST}${AIR_COLOR}
varying vec3 vW; varying float vD;
void main(){
  vec2 p = vW.xz; float t = uTime;
  // 清水河渠底那一道水：浅、带点泥色、往南流
  float chan = step(${(CHANNEL.x0 - 2).toFixed(1)}, p.x) * step(p.x, ${(CHANNEL.x1 + 2).toFixed(1)}) * step(${(CHANNEL.z0 - 5).toFixed(1)}, p.y) * step(p.y, ${(CHANNEL.z1 + 5).toFixed(1)});
  p.y -= mod(t * 1.4, 4000.0) * chan;
  vec2 g = vec2(0.0);
  g += vec2(0.8, 0.3) * cos(dot(p, vec2(0.11, 0.04)) + t * 1.3);
  g += vec2(-0.3, 0.9) * cos(dot(p, vec2(-0.05, 0.13)) + t * 1.7);
  g += vec2(0.5, -0.6) * cos(dot(p, vec2(0.23, 0.19)) + t * 2.3) * 0.5;
  g += vec2(0.2, 0.7) * cos(dot(p, vec2(0.41, -0.33)) + t * 3.1) * 0.3;
  g += vec2(-0.6, 0.2) * cos(dot(p, vec2(0.83, 0.61)) + t * 4.3) * 0.18;
  g += vec2(0.3, -0.4) * cos(dot(p, vec2(-1.31, 1.07)) + t * 5.9) * 0.1;
  // 渠底浅水：流过混凝土的细碎波纹，太阳一照一闪一闪
  g += chan * vec2(0.7, 0.5) * cos(dot(p, vec2(2.9, 1.3)) + t * 6.5) * 0.45;
  g += chan * vec2(-0.5, 0.8) * cos(dot(p, vec2(-2.2, 3.4)) + t * 8.1) * 0.35;
  g += chan * vec2(0.6, -0.3) * cos(dot(p, vec2(5.3, -4.1)) + t * 11.0) * 0.25;
  float fd = smoothstep(60.0, 400.0, vD);
  vec3 n = normalize(vec3(g.x * mix(0.08, 0.03, fd) * (1.0 + chan * 0.5), 1.0, g.y * mix(0.08, 0.03, fd) * (1.0 + chan * 0.5)));
  vec3 v = normalize(cameraPosition - vW);
  float fr = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 r = reflect(-v, n);
  vec3 sky = mix(uSky, uTop, pow(clamp(r.y, 0.0, 1.0), 0.5));
  vec3 deep = mix(vec3(0.004, 0.035, 0.05), vec3(0.0015, 0.003, 0.008), uNight);
  vec3 shallow = vec3(0.02, 0.17, 0.17) * (1.0 - uNight * 0.85);
  float beach = 1.0 - smoothstep(${(CITY.portZ - 10).toFixed(1)}, ${(CITY.portZ + 10).toFixed(1)}, p.y);
  float west = smoothstep(-100.0, -66.0, p.x) * (1.0 - step(-65.0, p.x));
  vec3 body = mix(deep, shallow, west * (0.25 + 0.35 * beach) + smoothstep(${(CITY.quayZ + 30).toFixed(1)}, ${CITY.quayZ.toFixed(1)}, p.y) * step(-65.0, p.x) * 0.2);
  float ce = smoothstep(1.5, 2.3, abs(vW.x - ${CHANNEL.cx.toFixed(1)}));
  vec3 murk = mix(vec3(0.07, 0.082, 0.045), vec3(0.1, 0.1, 0.07), ce) * (1.0 - uNight * 0.88);
  body = mix(body, murk, chan);
  vec3 col = mix(body, sky, fr * (1.0 - chan * ce * 0.5));
  vec3 h = normalize(uSun + v);
  float sp = pow(max(dot(n, h), 0.0), 300.0);
  col += uSunCol * sp * 6.0 * step(0.0, uSun.y);
  col += vec3(0.6, 0.65, 0.8) * pow(max(dot(n, normalize(-uSun + v)), 0.0), 300.0) * uNight * 1.5;
  float foam = smoothstep(-70.5, -67.5, p.x) * (1.0 - step(-65.0, p.x)) * beach * (0.6 + 0.4 * sin(t * 1.5 + p.y * 0.25));
  col = mix(col, vec3(0.8, 0.83, 0.83) * (1.0 - uNight * 0.85), foam * 0.6);
  col = mix(col, airColor(-v), smoothstep(fogNear, fogFar, airDist(vW - cameraPosition, cameraPosition.y)));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <encodings_fragment>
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

// ---------- 房屋模型（tools/blender/houses 生成，houses.js 摆放） ----------
// 一个材质管整栋房子：每个面带材质编号（aM.x），每栋房子带自己的一套颜色（iA、iB，24 位颜色压成一个数）和伸缩量（iC.xy）。
// aM：x 材质编号（32 以上是玻璃，减 32 是窗号），其余三个：普通面 = 环境光遮蔽、门灯亮度、空；玻璃 = 窗半宽、离窗中心的距离、离室内地面的高度（2 厘米一格）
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
  vPat = m > 2.5 && m < 3.5 ? position : transformed;
  float pk = iC.w;
  float f1 = mod(pk, 8.0), f2 = mod(floor(pk / 8.0), 8.0), fr_ = mod(floor(pk / 64.0), 8.0), fm = mod(floor(pk / 512.0), 8.0);
  float id = m;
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
  else if (m < 14.5) b = vec3(0.36, 0.115, 0.055);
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
  vBase = b;
  vMt = vec4(m > 31.5 ? 32.0 : id, m - 32.0, iC.z, 0.0);
  vK = m > 31.5 ? vec4(aM.y * 0.02, (aM.z - 128.0) * 0.02, aM.w * 0.02, 1.0) : vec4(aM.y, aM.z, aM.w, 255.0) / 255.0;
}`;
const KIT_FRAG = `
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
    bumpW = (eW * (g1 - 0.5) + sW * (g2 - 0.5)) * 0.42 * nr + (eW * (w1 - 0.5) + sW * (w2 - 0.5)) * 0.1;
    col *= (0.88 + 0.2 * blot) * (0.96 + 0.08 * g1 * nr) * (1.0 - 0.14 * strk * smoothstep(0.35, 0.8, vn(vec2(p.x * 0.6, seed * 50.0))));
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
  } else if (mt > 105.5 && mt < 109.5) {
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
  if (mt > 6.0) {      // 陶砖地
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
  glow = vec3(1.0, 0.62, 0.28) * (0.06 + 3.2 * uNight * step(0.22, fract(seed * 17.7)));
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
} else if (mt < 21.5) { col *= 0.6 + 0.8 * vn(p * 30.0); rough_ = 1.0; }

// 淋雨：朝天的面和没有遮挡的墙颜色变深、变亮滑；廊檐底下是干的
float wet = isGl ? 0.0 : uWet * smoothstep(0.45, 0.95, ao) * mix(0.45, 1.0, up_);
col *= 1.0 - 0.38 * wet;
rough_ = mix(rough_, mix(0.42, 0.2, up_), wet * 0.8);

if (isGl) {
  // 窗后的房间：窗帘、百叶帘；夜里一半亮灯，个别在看电视
  float wid = floor(vMt.y + 0.5), hw = vK.x, u = vK.y, v = vK.z;
  float wr = h21(vec2(wid * 1.37 + 0.5, seed * 91.7)), wr2 = fract(wr * 7.31), wr3 = fract(wr * 23.7);
  vec3 V = normalize(vWP - uCam);
  vec3 amb = uSkyH * (1.0 - uNight) * 1.3 + 0.01;
  float lit = step(0.42, wr) * uNight * (0.65 + 0.5 * wr3);
  vec3 wl = mix(vec3(1.0, 0.62, 0.32), vec3(1.0, 0.8, 0.58), wr2);
  float near_ = (1.0 - smoothstep(45.0, 75.0, dcam)) * uQ;
  float wx = clamp(u / max(hw, 0.05) * 0.5 + 0.5, 0.0, 1.0);
  float open_ = 0.5 - 0.42 * fract(wr * 11.7);
  float cur = step(0.3, wr2) * step(0.5, hw) * max(step(wx, open_ * 0.75), step(1.0 - open_ * 0.75, wx));
  float bl = (1.0 - step(0.3, wr2)) * step(2.15 - 1.5 * wr3 * wr3, v);
  float fold = 0.8 + 0.2 * sin(u * 44.0) * near_;
  vec3 cc = mix(vec3(0.6, 0.56, 0.48), vec3(0.42, 0.45, 0.48), step(0.6, wr3)) * fold;
  vec3 bc = vec3(0.6, 0.58, 0.54) * (0.82 + 0.18 * step(0.4, fract(v / 0.05)) * clamp(1.5 - px * 60.0, 0.0, 1.0));
  float cover_ = max(cur, bl);
  vec3 cvC = mix(cc, bc, bl);
  vec3 inter = amb * 0.06 + wl * lit * 0.22;
  if (near_ > 0.001 && cover_ < 0.5) {
    float rw = max(hw * 2.0 + 1.5, 3.4);
    vec3 it = interior(vec2(u + rw * 0.5, v), vec2(rw, 2.6), mix(3.4, 5.0, wr3), V, eW, wn, wr, wl, lit, amb, 0.0);
    float tv = step(0.9, wr) * (0.6 + 0.4 * sin(uTime * 7.0 + wr * 40.0) * sin(uTime * 2.3 + wr * 11.0)) * uNight;
    it += tv * vec3(0.1, 0.17, 0.45) * 0.6;
    inter = mix(inter, it, near_);
  }
  float Fr = 0.05 + 0.95 * pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 5.0);
  glow = mix(inter, cvC * (amb * 0.3 + wl * lit * 0.62), cover_) * (1.0 - Fr) * 0.92;
  bumpW = (eW * (wr - 0.5) + sW * (wr2 - 0.5)) * 0.035 + (eW * (vn(p * 2.4) - 0.5) + sW * (vn(p * 2.4 + 8.0) - 0.5)) * 0.018;
  lampK = 0.1;
} else {
  glow += col * vec3(1.0, 0.6, 0.29) * lampB * 1.9 * uNight * step(0.22, fract(seed * 17.7));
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
  return patched('house-kit', KIT_FRAG, {}, { vert: KIT_WARP, post: kitPost });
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
