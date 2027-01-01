// 楼房立面的着色器：玻璃幕墙高楼、普通街区楼、山上别墅、铁皮仓库，以及窗玻璃后面的房间。
// 这里全是 GLSL 片段，由 materials.js 的 patched() 拼进标准材质；颜色直接按线性写。

// 窗玻璃后面的房间：一张用 Blender 渲好的内景图集（js/models/rooms.webp，做法见 tools/blender/rooms）。
// 顺着视线算出打在盒子形房间的哪一点，再按渲染时那台相机的投影反查贴图：换个角度看会有纵深。
// p：这点在房间正面上的位置（米，左下角为原点）；sz：房间正面的宽和高；V：视线方向；aT：墙面上 along 增大的方向；
// wn：墙面朝外的法线；lc、lit：灯的颜色和亮度；amb：白天的天光；id：0–11 店铺，12–15 办公室，16–17 大堂，18–25 住家，26 枪店，27 酒馆；seed 决定左右翻不翻
export const INTERIOR = `
uniform sampler2D uRooms; uniform sampler2D uShop; uniform sampler2D uSign; uniform float uKit;
// 和 js/shops.js 的 uh 一模一样
uint uh(uint a, uint b){ uint h = a * 0x9E3779B1u + b * 0x85EBCA77u; h = (h ^ (h >> 15u)) * 0x2C1B3C6Du; h = (h ^ (h >> 12u)) * 0x297A2D39u; return h ^ (h >> 15u); }
// 一块招牌：d_ 哪种店面，al 离招牌中线多远（往 along 增大的方向为正），v 离板子下沿多高，W 板宽；g 是夜里自己发的光
vec3 signPaint(int d_, float al, float v, float W, float dcam, out vec3 g){
  vec4 t0 = texelFetch(uShop, ivec2(d_, 0), 0), t1 = texelFetch(uShop, ivec2(d_, 1), 0), t2 = texelFetch(uShop, ivec2(d_, 2), 0);
  vec3 face = t0.rgb * t0.rgb, panel = t1.rgb * t1.rgb, txt = t2.rgb * t2.rgb;
  int sgn = int(t1.a * 255.0 + 0.5) / 16;
  float tw = min(5.97, W - 0.2), th = tw / 10.667, tx = 0.5 - al / tw, ty = (v - 0.35) / th + 0.5;
  float inT = step(0.0, tx) * step(tx, 1.0) * step(0.0, ty) * step(ty, 1.0), tl = log2(max(dcam * 1.23 / tw, 1.0));
  vec2 tuv = vec2(tx, (float(d_) + clamp(1.0 - ty, 0.01, 0.99)) / 34.0);
  float ink = textureLod(uSign, tuv, min(tl, 5.0)).r * inT, halo = textureLod(uSign, tuv, 4.2).r * inT;
  float px = dcam * 0.0012, edge = min(min(v, 0.7 - v), W * 0.5 - abs(al));
  vec3 col = panel * (sgn == 0 ? 0.88 + 0.2 * vn(vec2(al * 0.7, v * 22.0)) : 1.0);
  // 木板漆字：四周一圈细金边；灯箱：四周一圈金属框
  if (sgn == 0) col = mix(col, txt * 0.8, (1.0 - smoothstep(0.008, 0.008 + px, abs(edge - 0.05))) * clamp(1.4 - px * 40.0, 0.0, 1.0));
  if (sgn == 1) col = mix(col, vec3(0.3), 1.0 - smoothstep(0.03, 0.03 + px, edge));
  col = mix(col, txt, ink * (sgn == 3 ? 0.35 : 1.0));
  if (sgn == 2) col *= 1.0 - 0.35 * textureLod(uSign, tuv + vec2(-0.004, -0.0018), min(tl, 5.0) + 1.0).r * inT * (1.0 - ink);      // 立体字投在板上的影子
  g = sgn == 0 ? (panel * 0.55 + txt * ink * 0.6) * vec3(1.0, 0.82, 0.6) * (0.55 + 0.45 * cos((al / W * 3.0) * 6.2832)) * smoothstep(-0.3, 0.6, v)
    : sgn == 1 ? mix(panel * 1.25, txt * 0.9, ink) * smoothstep(0.02, 0.05, edge)
    : sgn == 2 ? txt * (ink * 1.9 + halo * 0.35) : txt * (ink * 3.2 + halo * 0.9);
  g *= uNight;
  if (sgn == 3) g += txt * ink * 0.6;
  return col;
}
float roomPx = 0.006;      // 这个像素盖住墙面多少米（决定用哪一级贴图），调用前设好
vec2 roomDoor = vec2(9.0);      // 店门在 p.x 的哪一段：门后面不摆橱窗陈列
vec3 interior(vec2 p, vec2 sz, float seed, vec3 V, vec3 aT, vec3 wn, vec3 lc, float lit, vec3 amb, float id){
  vec4 cell; vec3 cam; float D; bool shop_ = id < 11.5 || id > 25.5, flip_ = fract(seed * 5.71) > 0.5;
  if (id > 25.5) { cell = vec4((id - 26.0) * 1024.0, 3280.0, 1024.0, 512.0); cam = vec3(0.5, 0.456, 7.0); D = 5.5; }
  else if (id < 11.5) { cell = vec4(mod(id, 3.0) * 1024.0, floor(id / 3.0) * 512.0, 1024.0, 512.0); cam = vec3(0.5, 0.456, 7.0); D = 5.5; }
  else if (id < 17.5) { cell = vec4((id - 12.0) * 512.0, 2048.0, 512.0, 256.0); cam = id < 15.5 ? vec3(0.5, 0.233, 8.0) : vec3(0.5, 0.34, 10.0); D = id < 15.5 ? 7.0 : 9.0; }
  else { cell = vec4((id - 18.0) * 384.0, 2304.0, 384.0, 256.0); cam = vec3(0.5, 0.3, 5.0); D = 4.0; }
  vec3 d = vec3(dot(V, aT), V.y, max(dot(V, -wn), 0.05));
  vec2 g = step(vec2(0.0), d.xy);
  d.xy = (g * 2.0 - 1.0) * max(abs(d.xy), 1e-4);
  vec2 q = clamp(p, vec2(0.01), sz - 0.01), tt = (g * sz - q) / d.xy;
  float t = min(min(tt.x, tt.y), D / d.z);
  vec3 h = vec3(q, 0.0) + d * t;
  vec2 uv = cam.xy + (h.xy / sz - cam.xy) * cam.z / (cam.z + h.z);
  if (flip_) uv.x = 1.0 - uv.x;
  float lod = min(log2(max(roomPx * cell.z / sz.x, 1.0)), 6.0);
  vec2 m = (0.5 * exp2(lod) + 0.5) / cell.zw;
  uv = clamp(uv, m, 1.0 - m);
  vec3 c = textureLod(uRooms, (cell.xy + vec2(uv.x, 1.0 - uv.y) * cell.zw) / vec2(3072.0, 4032.0), lod).rgb;
  c *= c * (0.7 + 0.3 * c);
  float near_ = mix(0.6, 0.12, h.z / D);
  if (shop_ && 0.45 / d.z < t) {
    // 橱窗陈列：离玻璃 0.45 米的一张透明画
    vec2 e = (q + d.xy * 0.45 / d.z) * vec2(1.0 / sz.x, 3.4 / sz.y / 2.0625);
    float el = min(log2(max(roomPx * 768.0 / sz.x, 1.0)), 5.0), ex = e.x * sz.x;
    vec2 em = (0.5 * exp2(el) + 0.5) / vec2(768.0, 240.0);
    if (flip_) e.x = 1.0 - e.x;
    vec4 w = textureLod(uRooms, ((id > 25.5 ? vec2((id - 26.0) * 768.0, 3792.0) : vec2(mod(id, 4.0) * 768.0, 2560.0 + floor(id / 4.0) * 240.0)) + vec2(clamp(e.x, em.x, 1.0 - em.x), 1.0 - clamp(e.y, em.y, 1.0 - em.y)) * vec2(768.0, 240.0)) / vec2(3072.0, 4032.0), el);
    float wa_ = w.a;      // 贴图是预乘过透明度的
    w.a *= step(e.y, 1.0) * (1.0 - step(roomDoor.x, ex) * step(ex, roomDoor.y));
    vec3 wc = clamp(w.rgb / max(wa_, 0.02), 0.0, 1.0);
    c = mix(c, wc * wc * (0.7 + 0.3 * wc), min(w.a, 1.0)); near_ = mix(near_, 0.7, min(w.a, 1.0));
  }
  // 白天从窗户进来的天光，越往里越暗；灯和灯照亮的东西按图上的来，最亮的灯管再亮一些
  return c * amb * near_ + c * lc * lit * (1.0 + 1.5 * smoothstep(0.8, 1.0, min(c.r, min(c.g, c.b))));
}
`;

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

export const BUILDING = {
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
float lk = fract(zone * 7.7); vec3 lc = lk < 0.36 ? vec3(1.0, 0.77, 0.5) : lk < 0.74 ? vec3(1.0, 0.9, 0.76) : vec3(0.85, 0.93, 1.0);      // 暖、中性、冷三种灯
float floorOn = h21(vec2(id.y, vSeed * 7.0 + (fx ? 1.0 : 0.0)));
float on = isLob ? mix(0.55, 0.9, uNight) : step(0.62, floorOn * 0.65 + zone * 0.45) * uNight * mix(0.42, 1.0, fract(zone * 23.7));      // 有的只留几盏灯
// 室内只在看得见玻璃、离得够近的像素上算（墙面和远处的窗直接跳过，省很多 GPU）
vec3 inter = vec3(0.0);
roomPx = dcam * 0.0012;
if ((glass + lg) * lod > 0.001) inter = interior(rp, rs, zone, V, -tA, wn, lc, on, amb, isLob ? 16.0 + step(0.5, fract(vSeed * 9.1)) : 12.0 + floor(fract(zone * 3.3) * 4.0));
// 百叶帘：有的办公室放下来一截
float bl = step(0.55, fract(zone * 5.1)) * fract(zone * 17.3) * 0.75;
float blind = glass * step(0.985 - bl * 0.765, f.y) * step(0.01, bl);
float slat = 0.8 + 0.2 * step(0.5, fract(y / 0.09)) * lod;
col = mix(col, vec3(0.42, 0.42, 0.4) * slat, blind * 0.85);
float cosT = clamp(dot(-V, wn), 0.0, 1.0);
float Fr = 0.12 + 0.88 * pow(1.0 - cosT, 5.0);
vec3 avgC = amb * 0.07 + lc * on * 0.19;
glow = mix(avgC, inter, lod) * (glass + lg) * (1.0 - Fr) * 0.85 * (1.0 - blind);
glow += blind * lc * on * 0.3 * slat;
lampK = 1.0 - glass;`,

  // 普通街区楼：砖墙或涂料墙；窗洞凹进墙里（侧壁、窗台、过梁、窗框、窗帘、屋里）；临街的底层是店面和公寓大门，背街的底层是后墙和铁门。
  // 标志位由 details.js 算好：0–3 哪几面有阳台，4 从第二个开间起隔一个一个，5 整面通长阳台，6 底层有店，7 砖墙，8–9 窗型，10–11 窗框颜色，
  // 12–15 哪几面临街，16 单出来的那个开间（公寓大门）在开头还是末尾，17 公共建筑（底层是玻璃大堂）
  normal: `${WALL}
vec3 wallC = diffuseColor.rgb;
uint fl = uint(vFlags + 0.5), sd = uint(vSeed * 65536.0 + 0.5);
#define BIT(n) float((fl >> (n)) & 1u)
float isBrick = BIT(7u), shops = BIT(6u), civic = BIT(17u);
float bayT = mix(2.9, 3.8, s1);
float mg_ = 0.7;
float nb = max(1.0, floor((faceW - 2.0 * mg_) / bayT));
float bay = (faceW - 2.0 * mg_) / nb;
float fh = mix(3.0, 3.45, s2);
float gf = shops + civic > 0.5 ? 4.3 : 0.9;
vec2 c = vec2((along - mg_) / bay, (y - gf) / fh);
vec2 aa = fwidth(c) + 1e-4;
vec2 f = fract(c), id = floor(c);
float lod = clamp(1.8 - max(aa.x, aa.y) * 4.0, 0.0, 1.0);
float inX = step(0.0, c.x) * step(c.x, nb);
float upper = wall * inX * step(gf, y) * step(y, vTop - 1.4);
float hw = mix(0.2, 0.3, s4);
float fid = fx ? (ln.x > 0.0 ? 1.0 : 3.0) : (ln.z > 0.0 ? 2.0 : 0.0);
uint fu = uint(fid);
float street = BIT(12u + fu);
// 阳台：规则和 details.js 里摆阳台的完全一样；有阳台的开间，窗户换成落到地面的阳台门，不画窗台
float isBal = BIT(fu) * inX * step(shops + civic > 0.5 ? -0.5 : 0.5, id.y) * step(gf + (id.y + 0.86) * fh, vTop - 1.4) * max(BIT(5u), 1.0 - mod(id.x + BIT(4u), 2.0));
hw = mix(hw, 0.3, isBal);
vec2 cs = vec2(bay, fh);
vec2 w0 = vec2(0.5 - hw, mix(0.27, 0.015, isBal)), w1 = vec2(0.5 + hw, 0.86);
// 底层没有店的楼：临街那面中间的开间是大门
float homeDoor = (1.0 - shops) * (1.0 - civic) * street * step(abs(id.x - floor(nb * 0.5)), 0.1) * step(y, gf + fh * 0.75) * wall;
float upW = upper * (1.0 - homeDoor);
float win0 = rect(f, w0, w1, aa) * upW;
float sl0 = rect(f, vec2(w0.x - 0.03, w0.y - 0.05), vec2(w1.x + 0.03, w0.y - 0.005), aa) * (1.0 - isBal) * upW * lod;

// —— 墙面：涂料的斑驳或砖缝、雨水流下的污渍 ——
vec3 wcol = wallC * (0.86 + 0.28 * vn(vec2(along, y) * 0.9)) * (0.95 + 0.1 * vn(vec2(along, y) * 7.0));
vec2 bc = vec2(along / 0.225, y / 0.075), baa = fwidth(bc) + 1e-4;      // 导数要在错缝之前取，不然每排交界处会断一截
bc.x += step(1.0, mod(floor(bc.y), 2.0)) * 0.5;
float blod = clamp(1.25 - max(baa.x, baa.y) * 1.3, 0.0, 1.0);
float mortar = 1.0 - rect(fract(bc), vec2(0.022, 0.066), vec2(0.978, 0.934), baa);
float bt_ = h21(floor(bc) + floor(vSeed * 90.0));
vec3 brickC = wallC * (0.76 + 0.46 * bt_) * mix(vec3(1.0), vec3(0.62, 0.62, 0.68), step(0.9, fract(bt_ * 9.0)));
brickC = mix(brickC, mix(vec3(0.27, 0.26, 0.235), wallC, 0.2), mortar * 0.85);
// 远处分不清一块块砖：用砖和灰缝的平均色，和近处深浅一致
vec3 brickF = mix(wcol * 0.96, mix(vec3(0.27, 0.26, 0.235), wallC, 0.2), 0.15);
wcol = mix(wcol, mix(brickC, brickF, 1.0 - blod), isBrick);
float streak = vn(vec2(along * 1.6, y * 0.11 + s1 * 40.0));
wcol *= 1.0 - 0.2 * streak * smoothstep(0.2, 0.9, vn(vec2(along * 0.5, 3.0)));
wcol *= 1.0 - 0.22 * smoothstep(0.35, 0.8, vn(vec2(along * 5.0, y * 0.4))) * step(abs(f.x - 0.5), hw + 0.02) * smoothstep(w0.y - 0.3, w0.y - 0.05, f.y) * step(f.y, w0.y) * upW * lod;     // 窗台下面流下来的水迹
wcol *= baseAO;
// 砖楼：窗上一道立砌的过梁，窗台和过梁是浅色石头或砖
vec3 stoneC = mix(vec3(0.42, 0.41, 0.38), wallC * 0.5 + 0.2, step(0.5, s1));
float lint = rect(f, vec2(w0.x - 0.04, w1.y + 0.005), vec2(w1.x + 0.04, w1.y + 0.075), aa) * upW * lod * (1.0 - isBal * 0.0);
vec3 lintC = mix(stoneC, wallC * (0.78 + 0.4 * h21(vec2(floor(along / 0.08), id.y))), step(0.4, s4));
float isL = isBrick * lint;
// 楼层间的腰线、楼顶檐口（一排小齿）
float belt = wall * aline(fract((y - gf) / fh) - 0.02, 0.025) * step(gf, y) * step(y, vTop - 1.4) * step(0.6, s2) * lod;
float corn = wall * step(vTop - 0.75, y) * step(y, vTop - 0.35);
float dent = corn * step(y, vTop - 0.55) * step(0.5, fract(along / 0.36)) * lod;
vec3 col = wcol;
col = mix(col, lintC * baseAO, isL);
col = mix(col, wallC * 0.6, belt);
col = mix(col, wallC * 1.15 + 0.02, corn);
col *= 1.0 - 0.45 * dent;
col = mix(col, stoneC, sl0);
col *= 1.0 - 0.4 * rect(f, vec2(w0.x - 0.03, w0.y - 0.09), vec2(w1.x + 0.03, w0.y - 0.05), aa * 2.0) * (1.0 - isBal) * upW * lod;      // 窗台投下的影子

// —— 窗洞：玻璃面往里退 rd 米。视线穿过洞口落在玻璃面的 fo；落到洞外的看见的是侧壁、窗台面或过梁底 ——
vec3 V = normalize(vWP - uCam), aT = -tA;
vec3 vt = vec3(dot(V, aT), V.y, max(dot(V, -wn), 0.1));
float rd = mix(0.1, 0.17, isBrick) * smoothstep(110.0, 60.0, dcam);
vec2 fo = f + vt.xy / vt.z * rd / cs;
float pane = win0 * rect(fo, w0, w1, aa);
float rev = win0 - pane;
vec2 ws = (w1 - w0) * cs, g = (fo - w0) / (w1 - w0), gm = g * ws, ga = aa * cs;
// 太阳照进窗洞：洞口的边把影子投在窗上
vec3 ls = vec3(dot(uSunDir, aT), uSunDir.y, dot(uSunDir, wn));
vec2 fs = fo + ls.xy / max(ls.z, 0.12) * rd / cs;
float sun = mix(1.0, mix(0.42, 1.0, rect(fs, w0, w1, aa * 2.0 + 0.004)), step(0.0, ls.z) * step(0.001, rd));
// 窗型：0 上下推拉，1 对开带亮子，2 三扇，3 小格子；阳台门是两扇推拉
uint wt = (fl >> 8u) & 3u, tr = (fl >> 10u) & 3u;
float ft = 0.055;
vec2 fa = ga + 1e-4;
float fr = 1.0 - rect(gm, vec2(ft), ws - ft, fa);
if (isBal > 0.5) fr = max(fr, aline(gm.x - ws.x * 0.5, 0.035));
else if (wt == 0u) fr = max(fr, aline(gm.y - ws.y * 0.5, 0.03));
else if (wt == 1u) fr = max(fr, max(aline(gm.y - ws.y * 0.72, 0.028), aline(gm.x - ws.x * 0.5, 0.032) * step(gm.y, ws.y * 0.72)));
else if (wt == 2u) fr = max(fr, max(aline(gm.x - ws.x * 0.25, 0.028), aline(gm.x - ws.x * 0.75, 0.028)));
else fr = max(fr, max(aline(gm.y - ws.y * 0.5, 0.03), max(aline(abs(fract(g.x * 3.0) - 0.5) - 0.5, 0.012 * 3.0 / ws.x), aline(abs(fract(g.y * 4.0) - 0.5) - 0.5, 0.012 * 4.0 / ws.y))));
fr = mix(0.18, fr, lod) * pane;
float win = pane - fr;
vec3 frC = tr == 0u ? vec3(0.62, 0.61, 0.57) : tr == 1u ? vec3(0.035, 0.035, 0.04) : tr == 2u ? vec3(0.09, 0.05, 0.03) : vec3(0.05, 0.08, 0.065);
float wr = h21(id + vSeed * 17.3 + (fx ? 5.0 : 0.0));
// 窗帘或百叶：有的拉开一半，有的全拉上
float hasCur = step(0.35, fract(wr * 5.3));
float half_ = (1.0 - fract(wr * 11.7) * 0.9) * 0.5;
float curM = hasCur * clamp(step(g.x, half_) + step(1.0 - half_, g.x), 0.0, 1.0) * lod;
float blM = (1.0 - hasCur) * step(0.5, fract(wr * 31.3)) * step(1.0 - 0.75 * fract(wr * 47.1), g.y) * lod;
float fold = 0.8 + 0.2 * sin(g.x * 50.0 + sin(g.x * 13.0) * 2.0);
vec3 curC = mix(mix(vec3(0.5, 0.45, 0.37), vec3(0.58, 0.58, 0.56), step(0.5, fract(wr * 2.3))), mix(vec3(0.2, 0.08, 0.06), vec3(0.09, 0.13, 0.17), step(0.5, fract(wr * 3.7))), step(0.72, fract(wr * 8.9))) * fold;
curC = mix(curC, vec3(0.5, 0.49, 0.46) * (0.75 + 0.25 * step(0.35, fract(gm.y / 0.05)) * clamp(1.6 - ga.y * 40.0, 0.0, 1.0)), blM);
curM = max(curM, blM);
// 侧壁：上面的过梁底最暗，窗台面被天光照亮
vec2 ov = max(fo - w1, w0 - fo);
float isTop = step(ov.x * bay, ov.y * fh) * step(w1.y, fo.y), isSill = step(ov.x * bay, ov.y * fh) * step(fo.y, w0.y);
vec3 revC = mix(wallC * 0.55, stoneC * 0.9, isSill) * (1.0 - 0.45 * isTop) * (0.75 + 0.25 * sun);
col = mix(col, revC, rev);
col = mix(col, frC * sun, fr);
col = mix(col, mix(vec3(0.006), curC * sun * 0.55, curM), win);

// —— 底层 ——
float v = y - baseY, uaa = fwidth(along) + 1e-4, vaa = fwidth(v) + 1e-4;
float gz = wall * step(y, gf) * (shops + civic);
float ks = clamp(1.6 - uaa * 14.0, 0.0, 1.0);       // 细框远了就淡掉
float sg = 0.0, metalM = 0.0, signM = 0.0, roomId = 0.0, shopLit = 0.0, sr = 0.0;
vec2 rp = vec2(0.0), rs = vec2(1.0);
vec3 sGlow = vec3(0.0);
#define SPAN(x, a, b, e) (smoothstep((a) - (e), (a) + (e), x) * (1.0 - smoothstep((b) - (e), (b) + (e), x)))
if (gz > 0.5 && civic > 0.5) {
  // 公共建筑：通高的玻璃大堂
  float px_ = (along - 0.6) / 1.6, n_ = floor((faceW - 1.2) / 1.6);
  float in_ = step(0.0, px_) * step(px_, n_) * step(0.12, v) * step(v, 3.5);
  float bar = max(aline(abs(fract(px_) - 0.5) - 0.5, 0.022), aline(v - 2.5, 0.035));
  sg = in_ * (1.0 - bar * ks);
  col = mix(mix(wallC * 0.8, vec3(0.5, 0.49, 0.46), step(3.62, v)), vec3(0.05, 0.055, 0.06), in_) * baseAO;
  roomId = 16.0; rs = vec2(12.0, 4.0); rp = vec2(mod(along, 12.0), v); shopLit = mix(0.4, 1.0, uNight); sr = vSeed;
} else if (gz > 0.5 && street < 0.5) {
  // 背街：实墙、铁门、百叶风口、电表箱
  float k_ = along / 7.5, kid = floor(k_), ku = (k_ - kid) * 7.5, kr = h21(vec2(kid, vSeed * 71.0 + fid));
  float on_ = step(1.0, along - ku) * step(along - ku + 3.4, faceW);
  float dr = SPAN(ku, 1.4, 2.4, uaa) * step(v, 2.1) * on_, drf = SPAN(ku, 1.32, 2.48, uaa) * step(v, 2.18) * on_ - dr;
  col = mix(col, vec3(0.09, 0.09, 0.085), drf);
  col = mix(col, mix(vec3(0.11, 0.13, 0.14), vec3(0.1, 0.05, 0.035), step(0.6, kr)) * (0.8 + 0.3 * vn(vec2(along, v) * 3.0)) * (1.0 - 0.4 * aline(v - 1.0, 0.01) * ks), dr);
  float ven = SPAN(ku, 4.2, 4.95, uaa) * SPAN(v, 2.5, 2.95, vaa) * step(0.3, fract(kr * 7.0)) * on_;
  col = mix(col, vec3(0.16, 0.165, 0.16) * (0.35 + 0.65 * step(0.45, fract(v / 0.075))), ven);
  float ebx = SPAN(ku, 5.7, 6.15, uaa) * SPAN(v, 0.9, 1.6, vaa) * step(0.5, fract(kr * 3.0)) * on_;
  col = mix(col, vec3(0.2, 0.21, 0.2), ebx);
  col *= 1.0 - 0.35 * smoothstep(0.55, 0.85, fbm(vec2(along * 0.4, v * 0.8) + s2 * 30.0));
  metalM = max(dr, max(ven, ebx)) * 0.4;
} else if (gz > 0.5) {
  float odd = mod(nb, 2.0), eAt = odd * BIT(16u), sw = bay * 2.0, nS = floor(nb * 0.5);
  float sa = along - mg_ - eAt * bay, sid = floor(sa / sw), u = sa - sid * sw;
  if (sa > 0.0 && sid < nS) {
    // 一家店：柱子、橱窗、门、招牌板。尺寸和 js/shops.js 的 DIM 一致
    uint hh = uh(sd, fu);
    int d_ = int((hh + uint(sid) * (((hh >> 8u) & 15u) * 2u + 1u)) & 31u);
    if (d_ == 21 && ((hh >> 20u) & 7u) < 3u) d_ = 32 + int((hh >> 23u) & 1u);      // 几家洗衣店换成枪店
    vec4 t0 = texelFetch(uShop, ivec2(d_, 0), 0), t1 = texelFetch(uShop, ivec2(d_, 1), 0), t2 = texelFetch(uShop, ivec2(d_, 2), 0), t3 = texelFetch(uShop, ivec2(d_, 3), 0), t4 = texelFetch(uShop, ivec2(d_, 4), 0);
    int k1 = int(t1.a * 255.0 + 0.5), k2 = int(t2.a * 255.0 + 0.5), frm = k1 & 15, awn = k2 / 16, dor = k2 & 15;
    vec3 face = t0.rgb * t0.rgb;
    float hr = t3.a * 255.0 / 200.0, ua = 0.22, ub = sw - 0.22, d0 = dor == 0 ? ua + 0.05 : dor == 1 ? sw * 0.5 - 0.5 : ub - 1.05, d1 = d0 + 1.0;
    sr = dor == 2 || (dor == 1 && ((hh >> (uint(sid) + 12u)) & 1u) == 1u) ? 0.1 : 0.0;      // 屋里左右翻不翻：和 js/shops.js 的 shopFlip 一致
    vec3 frm_ = frm == 0 ? vec3(0.42, 0.43, 0.44) : frm == 1 ? vec3(0.03, 0.028, 0.026) : face * 0.9;
    float inD = SPAN(u, d0, d1, uaa), open_ = SPAN(u, ua, ub, uaa) * step(v, 3.0) * step(hr * (1.0 - inD), v);
    float L0 = d0 - ua, L1 = ub - d1, q0 = max(1.0, floor(L0 / 1.7 + 0.5)), q1 = max(1.0, floor(L1 / 1.7 + 0.5));
    float dm = min(min(abs(u - ua), abs(u - ub)), min(abs(u - d0), abs(u - d1)));
    if (u < d0 && L0 > 0.4) dm = min(dm, abs(fract((u - ua) / L0 * q0 + 0.5) - 0.5) * L0 / q0);
    if (u > d1 && L1 > 0.4) dm = min(dm, abs(fract((u - d1) / L1 * q1 + 0.5) - 0.5) * L1 / q1);
    float dh = min(abs(v - 3.0), abs(v - hr));
    dh = min(dh, abs(v - 2.2) + (inD > 0.5 || frm == 2 ? 0.0 : 9.0));
    float bars = max(1.0 - smoothstep(0.028 - uaa, 0.028 + uaa, dm), 1.0 - smoothstep(0.028 - vaa, 0.028 + vaa, dh));
    float du = min(u - d0, d1 - u);
    if (inD > 0.5 && v < 2.2) bars = max(bars, max(step(du, 0.11), max(step(v, 0.24), step(2.1, v))));
    sg = open_ * (1.0 - bars * ks);
    vec3 riser = frm == 2 ? face * (1.0 - 0.35 * aline(abs(fract(u / 0.9) - 0.5) - 0.38, 0.012) * ks) : mix(vec3(0.1, 0.1, 0.105), face, 0.35);
    col = mix(face, riser, SPAN(u, ua, ub, uaa) * step(v, hr)) * mix(0.6, 1.0, smoothstep(0.0, 0.5, v));
    col = mix(col, frm_, open_);
    float hd = inD * SPAN(u, d1 - 0.17, d1 - 0.135, uaa) * SPAN(v, 0.85, 1.35, vaa) * ks;
    col = mix(col, vec3(0.5), hd); sg *= 1.0 - hd;
    metalM = (frm < 2 ? 0.6 : 0.0) * open_ + hd * 0.6;
    // 招牌板和字
    signM = step(3.08, v) * step(v, 3.78) * SPAN(u, 0.06, sw - 0.06, uaa);
    vec3 sg_ = vec3(0.0);
    if (signM > 0.0) { col = mix(col, signPaint(d_, u - sw * 0.5, v - 3.08, sw - 0.12, dcam, sg_), signM); sGlow = sg_ * signM; }
    col = mix(col, face * 0.7 + 0.03, step(3.78, v) * step(v, 3.9));
    col = mix(col, wcol, step(3.9, v));
    // 遮阳篷：远处画在墙上，近处由立体的篷子接手
    float aw = (awn > 0 ? 1.0 : 0.0) * SPAN(v, 2.42, 3.06, vaa) * SPAN(u, 0.1, sw - 0.1, uaa) * smoothstep(uKit - 14.0, uKit - 4.0, dcam);
    vec3 awC = awn == 2 ? mix(t3.rgb * t3.rgb, t4.rgb * t4.rgb, mix(0.5, step(0.5, fract(u / 0.56)), ks)) : t3.rgb * t3.rgb;
    col = mix(col, awC * mix(0.7, 1.05, smoothstep(2.42, 3.06, v)), aw); sg *= 1.0 - aw; metalM *= 1.0 - aw;
    roomId = floor(t0.a * 255.0 + 0.5); rs = vec2(sw, 3.4); rp = vec2(u, v); roomDoor = vec2(d0 - 0.05, d1 + 0.05); shopLit = mix(0.42, 1.0, uNight);
    // 橱窗下沿到地面、招牌板下面的影子
    col *= 1.0 - 0.35 * SPAN(v, 2.9, 3.08, 0.02) * (1.0 - sg) * ks;
  } else if (odd > 0.5) {
    // 公寓大门：石头门套、木门（上半截玻璃）、门上的气窗、对讲机
    float eu = along - mg_ - (eAt > 0.5 ? 0.0 : (nb - 1.0) * bay) - bay * 0.5, au = abs(eu);
    float sur = step(au, 0.92) * step(v, 2.95), dz = step(au, 0.62) * step(v, 2.6);
    vec3 dC = tr == 3u ? vec3(0.03, 0.06, 0.05) : tr == 1u ? vec3(0.03, 0.03, 0.035) : vec3(0.1, 0.045, 0.025);
    float lite = step(au, 0.46) * step(0.95, v) * step(v, 2.05) * (1.0 - aline(eu, 0.045) * ks) + step(au, 0.52) * SPAN(v, 2.22, 2.52, vaa);
    col = mix(col, stoneC * (0.85 + 0.15 * vn(vec2(eu, v) * 4.0)) * (1.0 - 0.3 * aline(au - 0.77, 0.012) * ks), sur);
    col = mix(col, dC * (1.0 - 0.5 * aline(eu, 0.008) * step(v, 2.15)), dz);
    col = mix(col, vec3(0.03, 0.028, 0.025), lite * dz);
    sGlow = lite * dz * vec3(1.0, 0.72, 0.42) * mix(0.08, 0.75, uNight);
    float icm = SPAN(eu, 1.1, 1.3, uaa) * SPAN(v, 1.25, 1.6, vaa); col = mix(col, vec3(0.3, 0.3, 0.29), icm); metalM = icm * 0.6;
  }
}
if (homeDoor > 0.5) {
  float eu = (f.x - 0.5) * bay, au = abs(eu);
  float sur = step(au, 0.85) * step(v, 2.75), dz = step(au, 0.58) * step(v, 2.45), lite = step(au, 0.42) * step(1.0, v) * step(v, 2.0) + step(au, 0.5) * SPAN(v, 2.15, 2.38, vaa);
  col = mix(wcol, stoneC, sur); col = mix(col, tr == 3u ? vec3(0.03, 0.06, 0.05) : vec3(0.1, 0.045, 0.025), dz); col = mix(col, vec3(0.03, 0.028, 0.025), lite * dz);
  sGlow = lite * dz * vec3(1.0, 0.72, 0.42) * mix(0.08, 0.75, uNight);
}
col = mix(mix(col, vec3(0.006), sg), roofC, top);
diffuseColor.rgb = col;
rough_ = mix(0.88, 0.9, isBrick);
rough_ = mix(rough_, 0.5, max(fr, metalM)); metal_ = metalM;
rough_ = mix(rough_, 0.45, signM);
rough_ = mix(rough_, 0.05, max(win, sg)); metal_ = mix(metal_, 0.1, max(win, sg));
rough_ = mix(rough_, 0.95, top);
bumpW = (tA * (wr - 0.5) + vec3(0.0, h21(id + 4.0) - 0.5, 0.0)) * 0.05 * win * lod;
// 屋里：住宅一个开间一间，夜里一半亮着灯（暖黄为主），个别在看电视（蓝光闪）；店里白天也开着灯
vec3 amb = uSkyH * (1.0 - uNight) * 1.3 + 0.01;
bool isShop = sg > 0.001;
float lit = isShop ? shopLit : step(0.5, wr) * uNight;
vec3 wl = isShop ? vec3(1.0, 0.97, 0.92) : mix(vec3(1.0, 0.78, 0.52), vec3(1.0, 0.92, 0.8), step(0.75, wr));
float seeW = isShop ? sg : win * (1.0 - curM);
vec3 inter = vec3(0.0);
roomPx = dcam * 0.0012;
if (seeW * lod > 0.001) {
  inter = isShop ? interior(rp, rs, sr, V, aT, wn, wl, lit, amb, roomId) : interior(fo * cs, cs, wr, V, aT, wn, wl, lit, amb, 18.0 + floor(fract(wr * 9.7) * 8.0));
  float tv = isShop ? 0.0 : step(0.93, wr) * (0.6 + 0.4 * sin(uTime * 7.0 + wr * 40.0) * sin(uTime * 2.3 + wr * 11.0)) * uNight;
  inter += tv * vec3(0.06, 0.1, 0.26);
}
float Fr = 0.05 + 0.95 * pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 5.0);
vec3 avgC = amb * 0.05 + wl * lit * 0.2;
glow = mix(avgC, inter, lod) * seeW * (1.0 - Fr) * 0.95;
glow += win * curM * curC * wl * lit * 0.75;
glow += sGlow;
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
roomPx = dcam * 0.0012;
if (win * lod > 0.001) inter = interior(f * vec2(bw, fh), vec2(bw, fh), wr, V, -tA, wn, wl, lit, amb, 18.0 + floor(fract(wr * 9.7) * 8.0));
float Fr = 0.12 + 0.88 * pow(1.0 - clamp(dot(-V, wn), 0.0, 1.0), 5.0);
glow = mix(amb * 0.06 + wl * lit * 0.25, inter, lod) * win * (1.0 - Fr) * 0.85;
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
// 采光窗：铁窗格，玻璃脏脏的；夜里有的亮有的黑，灯吊在屋顶底下，越往上越亮
float wq = (fract(along / 4.0) - 0.5) / 0.72 + 0.5, wy = clamp((y - vTop + 2.4) / 1.1, 0.0, 1.0);
float wl = 1.0 - clamp(fwidth(along) * 4.0, 0.0, 1.0), bars = mix(0.86, aline(fract(wq * 4.0) - 0.5, 0.45) * aline(fract(wy * 2.0) - 0.5, 0.45), wl);
float wh = h21(vec2(floor(along / 4.0) + floor(s1 * 97.0), s2 * 61.0 + tA.x * 13.0 + tA.z * 7.0)), dirt = 0.72 + 0.4 * vn(vec2(along * 1.7, y * 2.3) + s1 * 9.0);
float won = step(0.4, wh) * mix(0.35, 1.0, fract(wh * 17.3)) * (0.5 + 0.5 * wy) * dirt;
col = mix(col, mix(vec3(0.03), vec3(0.045, 0.052, 0.058) * dirt, bars), band);
col *= baseAO;
col = mix(col, roofC * 1.3, top);
diffuseColor.rgb = col;
rough_ = mix(0.5, 0.85, rust); metal_ = mix(0.45, 0.1, rust);
rough_ = mix(rough_, 0.1, band); metal_ = mix(metal_, 0.2, band);
rough_ = mix(rough_, 0.8, top);
glow = band * bars * uNight * (won * mix(vec3(1.0, 0.72, 0.42), vec3(0.92, 0.95, 0.9), step(0.62, fract(wh * 5.9))) * 0.34 + 0.012);`,
};
