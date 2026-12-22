// 楼房立面的着色器：玻璃幕墙高楼、普通街区楼、山上别墅、铁皮仓库，以及窗玻璃后面的房间。
// 这里全是 GLSL 片段，由 materials.js 的 patched() 拼进标准材质；颜色直接按线性写。

// 室内贴图：窗玻璃后面"有"一间盒子形的房间（天花板、地板、两侧墙、后墙）。
// 顺着视线算出看到的是房间哪一面，白天按从窗户进来的天光上色，夜里按屋里的灯上色，换个角度看会有纵深。
// p：这点在房间正面上的位置（米，左下角为原点）；sz：房间正面的宽和高；D：进深
// V：视线方向；aT：墙面上 along 增大的方向；wn：墙面朝外的法线；amb：白天的天光
// kind：0 住宅，1 办公室，2 商店
export const INTERIOR = `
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
