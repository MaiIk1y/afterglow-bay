// 海和海岸：海面高度、沙滩的斜坡、岸壁外的水深、海浪（JS 和着色器用同一套公式）。只有数据和公式，不碰 THREE。
// 整张地图是一座岛：西边是沙滩，南边和西南角是港口岸壁，北边、东边的山一直落到海里。
// 没有隐形墙：人可以下海游泳，船可以开出去；离岸太远会碰到鲨鱼（shark.js）。
import { CITY } from './city.js';

export const SEA_Y = -1.2;                // 平均海面（码头地面是 0，比海面高 1.2 米）
export const QUAY_D = -7, DEEP = -16;     // 港池底、外海海底（只给物理用）
export const QZ = CITY.quayZ + 1, QX = CITY.seaX - 1;   // 岸壁的外沿（墙有 1 米厚）
export const BEACH = { x0: -130, x1: -45, z0: -15, z1: 845 };   // 沙滩网格盖住的范围；x1 往东是平的
const TAU = Math.PI * 2;
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// 沙滩：从 x = -45 往西慢慢变低，到 CITY.seaX（-66）正好是海面。和网格一样按 5 米一格的折线算，脚不会陷进沙子里
const bh = x => { const t = BEACH.x1 - x; return t <= 0 ? 0 : Math.max(DEEP, (-0.0735 * t * t) / (t + 6)); };
export function beachH(x) { const i = Math.floor(x / 5), a = bh(i * 5); return a + (bh(i * 5 + 5) - a) * (x / 5 - i); }

// 在不在岛的边上或者海里（岛的中间不用管海面；清水河的渠底比海面低，但不是海）
export const overSea = (x, z) => x < BEACH.x1 || z > QZ || z < -850 || x > 1750;
// 离岸多远（米，按岛的大致轮廓；岛里面是 0）
export const offshore = (x, z) => {
  const dx = Math.max(CITY.seaX - x, x - 1850, 0), dz = Math.max(z - CITY.quayZ, -915 - z, 0);
  return dx && dz ? Math.hypot(dx, dz) : dx || dz;
};

// ---------- 海浪 ----------
// 几道正弦波叠起来：方向、波长、振幅；波速按深水波的规律（波长越长走得越快）。岸边浪小，外海浪大，刮风下雨更大
export const WAVES = [[0.86, 0.51, 47, 0.27], [0.36, 0.93, 29, 0.17], [-0.45, 0.89, 17.5, 0.085], [0.97, -0.24, 10.5, 0.045]].map(([x, z, len, a]) => {
  const l = Math.hypot(x, z), k = TAU / len;
  return { x: (x / l) * k, z: (z / l) * k, w: Math.sqrt(9.81 * k), a };
});
// 每帧由 main.js 写：时间、浪有多大、镜头的位置（只有镜头周围这一圈海面网格真的起伏，远处是平的）
export const SEA = { t: 0, swell: 1, cx: 0, cz: 0 };
export const FADE = [105, 150];
const tide = t => 0.045 * Math.sin(t * 0.55);
export function waveAmp(x, z) {
  const f = 1 - ss(FADE[0], FADE[1], Math.hypot(x - SEA.cx, z - SEA.cz));
  return f > 0 ? SEA.swell * f * (0.1 + 0.9 * ss(12, 230, offshore(x, z))) : 0;
}
// 这一点的海面高度
export function seaY(x, z) {
  const a = waveAmp(x, z), t = SEA.t;
  let y = SEA_Y + tide(t);
  if (a > 0.001) for (const w of WAVES) y += a * w.a * Math.sin(w.x * x + w.z * z - w.w * t);
  return y;
}
// 水面；不在海边返回 -99（比任何地面都低，拿来比较很方便）
export const waterAt = (x, z) => (overSea(x, z) ? seaY(x, z) : -99);

const f3 = v => { const s = v.toFixed(5); return s; };
export const SEA_GLSL = `
float seaOff(vec2 p){ return length(max(max(vec2(${f3(CITY.seaX)}, ${f3(-915)}) - p, p - vec2(${f3(1850)}, ${f3(CITY.quayZ)})), vec2(0.0))); }
float seaAmp(vec2 p, float swell){ return swell * (0.1 + 0.9 * smoothstep(12.0, 230.0, seaOff(p))); }
// (高度, 沿 x 的坡度, 沿 z 的坡度)，振幅按 1 算
vec3 seaWave(vec2 p, float t){
  vec3 r = vec3(0.0); float a;
${WAVES.map(w => `  a = dot(p, vec2(${f3(w.x)}, ${f3(w.z)})) - t * ${f3(w.w)}; r += ${f3(w.a)} * vec3(sin(a), cos(a) * vec2(${f3(w.x)}, ${f3(w.z)}));`).join('\n')}
  return r;
}
float seaTide(float t){ return 0.045 * sin(t * 0.55); }
float seaFade(vec2 p, vec2 c){ return 1.0 - smoothstep(${f3(FADE[0])}, ${f3(FADE[1])}, distance(p, c)); }`;
