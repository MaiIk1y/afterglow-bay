// 空气：远处的东西慢慢融进天色里。
// three.js r128 自带的雾是在色调映射、sRGB 编码之后才混进去的，雾色和天空对不上：远处的东西比天空暗一截，像剪影贴在天上。
// 这里换掉全局的雾着色器：
//   1. 在线性光照里、色调映射之前混；
//   2. 雾色就是那个方向的天空颜色（带太阳周围的光晕），公式和 materials.js 的 skyMat 一样，到头正好融进天空；
//   3. 雾贴着地面，越高越薄：在街上能远远看到高楼的上半截和北边的山，站到山上能看见整座城。
// 要在编译任何材质之前引入（geo.js 引用它，所有模块都经过 geo.js）。
const T = window.THREE;
const H = 22, MIN = 0.2;   // 浓度随高度按 exp(-y / H) 变薄，最薄剩 MIN

// 所有材质共用的数值：天顶色、太阳那边的地平线色、太阳方向、太阳光晕色、云底的平均颜色、（云量, 太阳方位 x, z）、
// 背对太阳那边的地平线色、半空的过渡色。材质克隆 uniform 时 Float32Array 按引用传，所以这里改一次，全部材质都跟着变
export const AIR = new Float32Array(24);

// 半空的过渡色：白天就是天顶和地平线的平均（和直接混一样）；太阳低的时候（w → 1）按颜料那样混，
// 橙和蓝中间是灰白，不会混出一大片紫粉色。返回二次曲线的中间控制点
export function airMid(top, hor, ant, w, out, o) {
  for (let i = 0; i < 3; i++) {
    const t = top[i], h = (hor[i] + ant[i]) / 2, lin = (t + h) / 2, geo = Math.sqrt(Math.max(t, 1e-5) * Math.max(h, 1e-5)) * 1.22;
    out[o + i] = Math.max(0, 2 * (lin + (Math.min(geo, lin * 1.15) - lin) * w) - lin);
  }
}

// 从高度 y0 看到高度 y1，一路上空气的平均浓度（地面上是 1）。实际距离 × 浓度 = 雾里走过的“等效距离”
export function airDensity(y0, y1) {
  y0 = Math.max(0, y0); y1 = Math.max(0, y1);
  const a = Math.exp(-y0 / H), k = (y1 - y0) / H;
  return MIN + (1 - MIN) * a * (Math.abs(k) < 0.02 ? 1 - k * 0.5 : (1 - Math.exp(-k)) / k);
}

// v：从镜头到这一点的世界坐标向量，y0：镜头高度
export const AIR_DIST = `
float airDist(vec3 v, float y0){
  float a = max(y0, 0.0), k = (max(y0 + v.y, 0.0) - a) / ${H.toFixed(1)};
  float e = abs(k) < 0.02 ? 1.0 - k * 0.5 : (1.0 - exp(-k)) / k;
  return length(v) * (${MIN.toFixed(2)} + ${(1 - MIN).toFixed(2)} * exp(-a / ${H.toFixed(1)}) * e);
}`;
export const AIR_COLOR = `
uniform vec3 uAir[8];
vec3 airHor(vec3 d){ return mix(uAir[6], uAir[1], smoothstep(-0.4, 1.0, dot(d.xz, uAir[5].yz))); }
// k：仰角换成渐变的位置，大致是开平方；贴着地平线时起步要平，不然天边会有一道横线
vec3 airSky(vec3 d){ float y = clamp(d.y, 0.0, 1.0), e = y + 0.016, k = y * y / (e * sqrt(e)) * 1.024, j = 1.0 - k; return airHor(d) * j * j + uAir[7] * (2.0 * j * k) + uAir[0] * k * k; }
vec3 airColor(vec3 d){
  vec3 c = airSky(d);
  c = mix(c, uAir[4], uAir[5].x * smoothstep(0.0, 0.18, d.y));
  float s = max(dot(d, uAir[2]), 0.0);
  return c + uAir[3] * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.6);
}`;

const C = T.ShaderChunk;
C.fog_pars_vertex = `
#ifdef USE_FOG
  varying vec3 vAir;
#endif`;
C.fog_vertex = `
#ifdef USE_FOG
  vAir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
#endif`;
C.fog_pars_fragment = `
#ifdef USE_FOG
  varying vec3 vAir; uniform float fogNear; uniform float fogFar;
  ${AIR_DIST}${AIR_COLOR}
#endif`;
C.fog_fragment = '';
C.tonemapping_fragment = `
#ifdef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, airColor(normalize(vAir)), smoothstep(fogNear, fogFar, airDist(vAir, cameraPosition.y)));
#endif
` + C.tonemapping_fragment;
for (const k in T.ShaderLib) { const u = T.ShaderLib[k].uniforms; if (u && u.fogNear) u.uAir = { value: AIR }; }
