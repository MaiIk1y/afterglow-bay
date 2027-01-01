// 远海的鲨鱼：整张地图没有隐形墙，但离岸太远就会被盯上。先看到背鳍绕着你转圈，赶紧往回走就没事；
// 还往外走，它就潜下去、从水底冲上来。开船能走得远得多，可是再远也有一条大得多的在等着。
import { waterAt, offshore } from './sea.js';
import { patched, lin } from './materials.js';
import { clamp, damp, dampAngle, lerp, rand, wrapAngle } from './util.js';
const T = window.THREE;

// 离岸多远开始被盯上、多远一定会被攻击：游泳的人 / 开船的人
const SWIM_LIM = [190, 330], BOAT_LIM = [1050, 1400];

// ---------- 模型：沿身体放样的身子（嘴能张开），加上几片鳍 ----------
function sharkGeometry() {
  const P = [], C = [], J = [], I = [];
  const top = lin(0x434f59), mid = lin(0x5d6a73), belly = lin(0xdfe2df), red = lin(0x5a1518), tooth = lin(0xf1eee2), black = lin(0x0a0b0c), tip = lin(0x2f3840);
  const v = (x, y, z, c, j = 0) => { P.push(x, y, z); C.push(c.r, c.g, c.b); J.push(j); return P.length / 3 - 1; };
  const quad = (a, b, c, d) => I.push(a, b, c, a, c, d);
  // [z, 中心高, 半宽, 上半高, 下半高]，鼻尖朝 +z
  const S = [[2.62, 0.05, 0.03, 0.03, 0.03], [2.52, 0.04, 0.14, 0.09, 0.08], [2.34, 0.02, 0.25, 0.17, 0.15], [2.05, 0, 0.36, 0.27, 0.24], [1.7, 0, 0.45, 0.37, 0.34], [1.3, 0, 0.53, 0.47, 0.43], [0.85, 0, 0.58, 0.55, 0.5],
    [0.4, 0, 0.59, 0.58, 0.53], [0, 0, 0.56, 0.56, 0.51], [-0.5, 0.01, 0.48, 0.49, 0.44], [-1, 0.03, 0.36, 0.39, 0.34], [-1.45, 0.05, 0.245, 0.27, 0.24], [-1.85, 0.07, 0.155, 0.175, 0.16], [-2.2, 0.09, 0.095, 0.12, 0.11], [-2.42, 0.1, 0.05, 0.09, 0.09]];
  const HZ = 1.32, NU = 13, NL = 9, FI = 1.95;     // 嘴角的位置；上半圈、下半圈各几个点；嘴的分界线（离头顶的角度）
  const jaw = z => clamp((z - HZ) / 0.55, 0, 1);
  const ring = (s, a0, a1, n, sg) => {
    const [z, cy, w, ht, hb] = s, out = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / (n - 1), ca = Math.cos(a), sa = Math.sin(a);
      const x = w * Math.sign(sa) * Math.pow(Math.abs(sa), 0.92), y = cy + (ca > 0 ? ht : hb) * ca;
      const k = clamp((-ca + 0.12) * 4.5, 0, 1), c = ca > 0.2 ? top.clone().lerp(mid, clamp(1.25 - ca, 0, 1)) : mid.clone().lerp(belly, k);
      out.push(v(x, y, z, c, sg * jaw(z)));
    }
    return out;
  };
  let pu = null, pl = null, pr = null, pf = null;
  for (const s of S) {
    const u = ring(s, -FI, FI, NU, -1), l = ring(s, FI, 2 * Math.PI - FI, NL, 1);
    if (pu) { for (let i = 0; i < NU - 1; i++) quad(pu[i], pu[i + 1], u[i + 1], u[i]); for (let i = 0; i < NL - 1; i++) quad(pl[i], pl[i + 1], l[i + 1], l[i]); }
    // 口腔：上颚和下颚各一片，闭着的时候贴在一起藏在身子里
    if (s[0] >= HZ - 0.05) {
      const e = [P[u[0] * 3], P[u[0] * 3 + 1]], j = jaw(s[0]);
      const r = [v(e[0], e[1], s[0], red, -j), v(0, e[1] + 0.05, s[0], red, -j), v(-e[0], e[1], s[0], red, -j)], f = [v(e[0], e[1], s[0], red, j), v(0, e[1] - 0.03, s[0], red, j), v(-e[0], e[1], s[0], red, j)];
      if (pr) for (let i = 0; i < 2; i++) { quad(pr[i], r[i], r[i + 1], pr[i + 1]); quad(pf[i], pf[i + 1], f[i + 1], f[i]); }
      pr = r; pf = f;
    }
    pu = u; pl = l;
  }
  // 牙：上下两排三角
  for (let z = 1.5; z < 2.5; z += 0.062) {
    let k = 0; while (S[k + 1][0] > z) k++;
    const t = (S[k][0] - z) / (S[k][0] - S[k + 1][0]), w = lerp(S[k][2], S[k + 1][2], t) * Math.pow(Math.sin(FI), 0.92) - 0.035, y = lerp(S[k][1], S[k + 1][1], t) + lerp(S[k][4], S[k + 1][4], t) * Math.cos(FI), h = 0.05 + 0.045 * clamp((z - 1.5) * 2, 0, 1);
    if (w < 0.05) continue;
    for (const sd of [1, -1]) for (const up of [-1, 1]) {
      const j = up * jaw(z), a = v(sd * w, y, z - 0.027, tooth, j), b = v(sd * w, y, z + 0.027, tooth, j), c = v(sd * (w - 0.02), y + up * h, z, tooth, j), d = v(sd * (w - 0.03), y, z, tooth, j);
      I.push(a, b, c, b, a, c, a, d, c, b, c, d);
    }
  }
  // 鳍：几段扁平的截面放样。st：每段 [前缘 z, 后缘 z, 沿鳍伸出的位置 (x, y), 厚]
  const fin = (st, c0, c1, th = 0.035) => {
    let prev = null;
    st.forEach(([z0, z1, x, y, k = 1], i) => {
      const n = 8, r = [], c = c0.clone().lerp(c1, i / (st.length - 1));
      const nx = st[Math.min(i + 1, st.length - 1)][2] - st[Math.max(i - 1, 0)][2], ny = st[Math.min(i + 1, st.length - 1)][3] - st[Math.max(i - 1, 0)][3], l = Math.hypot(nx, ny) || 1;
      for (let q = 0; q < n; q++) {
        const a = (q / n) * 2 * Math.PI, u = 0.5 + 0.5 * Math.cos(a), t = Math.sin(a) * th * k * (0.35 + 0.65 * Math.sqrt(u));
        r.push(v(x + (-ny / l) * t, y + (nx / l) * t, lerp(z1, z0, u), c));
      }
      if (prev) for (let q = 0; q < n; q++) quad(prev[q], prev[(q + 1) % n], r[(q + 1) % n], r[q]);
      prev = r;
    });
  };
  fin([[0.62, -0.32, 0, 0.42, 1.6], [0.36, -0.34, 0, 0.66, 1.3], [0.08, -0.38, 0, 0.92], [-0.16, -0.44, 0, 1.12, 0.7], [-0.36, -0.5, 0, 1.24, 0.3]], top, tip);
  for (const s of [1, -1]) {
    fin([[1.0, 0.3, s * 0.42, -0.22, 1.7], [0.78, 0.16, s * 0.74, -0.36, 1.3], [0.46, -0.04, s * 1.06, -0.5], [0.12, -0.2, s * 1.34, -0.61, 0.6], [-0.18, -0.3, s * 1.5, -0.67, 0.25]], mid, tip);
    fin([[-0.72, -1.05, s * 0.2, -0.3], [-0.92, -1.14, s * 0.36, -0.42, 0.7], [-1.1, -1.2, s * 0.46, -0.49, 0.3]], mid, mid, 0.022);
  }
  fin([[-1.3, -1.5, 0, 0.28], [-1.42, -1.56, 0, 0.42, 0.4]], top, tip, 0.02);
  fin([[-2.12, -2.5, 0, 0.08, 1.4], [-2.34, -2.62, 0, 0.36, 1.1], [-2.62, -2.82, 0, 0.7, 0.8], [-2.92, -3.04, 0, 1.0, 0.3]], top, tip, 0.03);
  fin([[-2.12, -2.5, 0, 0.12, 1.4], [-2.3, -2.6, 0, -0.18, 1.1], [-2.52, -2.72, 0, -0.46, 0.8], [-2.74, -2.84, 0, -0.68, 0.3]], top, tip, 0.03);
  // 眼睛
  for (const s of [1, -1]) {
    const e = new T.SphereGeometry(0.05, 8, 6), p = e.attributes.position, b = P.length / 3;
    for (let i = 0; i < p.count; i++) v(p.getX(i) * 0.6 + s * 0.325, p.getY(i) + 0.1, p.getZ(i) + 2.06, black, -jaw(2.06));
    for (let i = 0; i < e.index.count; i++) I.push(b + e.index.getX(i));
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  g.setAttribute('aJaw', new T.Float32BufferAttribute(J, 1));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

export class Shark {
  constructor(G) {
    this.G = G;
    this.u = { uPh: { value: 0 }, uAmp: { value: 1 }, uJaw: { value: 0 } };
    const mat = patched('shark', `
diffuseColor.rgb *= 0.86 + 0.28 * vn(vLoc.zy * 5.0 + vLoc.x * 3.0);
// 鳃：胸鳍前面五道缝
float gz_ = vLoc.z - 1.0 + vLoc.y * 0.12, gk_ = gz_ / 0.075 + 0.5;
if (abs(vLoc.x) > 0.3 && gk_ > 0.0 && gk_ < 5.0 && abs(vLoc.y) < 0.24) diffuseColor.rgb *= 1.0 - 0.75 * (1.0 - smoothstep(0.06, 0.16, abs(fract(gk_) - 0.5))) * smoothstep(0.24, 0.16, abs(vLoc.y));
rough_ = 0.28; metal_ = 0.0;`, { vertexColors: true, side: T.DoubleSide }, {
      vert: `
{
  float jw_ = abs(aJaw);
  if (jw_ > 0.0 && uJaw > 0.0) {
    float an_ = (aJaw > 0.0 ? -0.9 : 0.42) * uJaw * jw_, cs_ = cos(an_), sn_ = sin(an_), yy_ = transformed.y + 0.08, zz_ = transformed.z - 1.32;
    transformed.y = yy_ * cs_ + zz_ * sn_ - 0.08; transformed.z = zz_ * cs_ - yy_ * sn_ + 1.32;
  }
  float q_ = max(0.0, 1.3 - transformed.z) / 4.0;
  transformed.x += uAmp * (0.42 * q_ * q_ + 0.03) * sin(uPh + transformed.z * 1.15);
}`,
      post: sh => { Object.assign(sh.uniforms, this.u); sh.vertexShader = 'attribute float aJaw; uniform float uPh, uAmp, uJaw;\n' + sh.vertexShader; },
    });
    this.mesh = new T.Mesh(sharkGeometry(), mat);
    this.mesh.castShadow = true;
    this.mesh.rotation.order = 'YXZ';
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    G.scene.add(this.mesh);
    this.st = 'gone'; this.x = this.z = 0; this.y = -9; this.h = 0; this.pitch = 0; this.v = 0; this.t = 0; this.a = 0; this.k = 1; this.jaw = 0; this.beat = 0; this.scare = 0; this.hp = 260; this.hits = 0; this.told = 0;
  }
  get active() { return this.st !== 'gone'; }
  // 挨了一枪：受惊逃走，过一阵才会再来
  hit(d) {
    if (this.st === 'gone' || this.st === 'bite') return;
    this.hp -= d;
    if (this.hp <= 0 || d > 60) { this.st = 'leave'; this.t = 0; this.scare = this.hp <= 0 ? 90 : 35; this.hp = 260; this.G.hud.toast('鲨鱼被打跑了'); }
  }
  reset() { this.st = 'gone'; this.mesh.visible = false; this.shade(0); }
  // 剧情里用：fn(dt, 鲨鱼) 每帧自己改 x、z、y、h、pitch（负的是头朝上）、jaw、bank；k 是多大
  play(fn, k = 2.3) { this.st = 'film'; this.fn = fn; this.k = k; this.t = 0; this.beat = 0; this.bank = 0; this.mesh.visible = true; }
  film(dt) {
    this.t += dt; this.fn(dt, this); if (this.st !== 'film') return; const m = this.mesh, w = waterAt(this.x, this.z);
    this.u.uPh.value += dt * (3.2 + this.v * 0.55) / Math.sqrt(this.k); this.u.uJaw.value = this.jaw; this.u.uAmp.value = 1.3;
    m.position.set(this.x, this.y, this.z); m.rotation.set(this.pitch, this.h, this.bank); m.scale.setScalar(this.k); this.shade(clamp(1.15 - (w - this.y) / (6 * this.k), 0, 1));
  }
  shade(s) { this.G.W.seaU.uShark.value.set(this.x, this.z, this.h, s); }
  update(dt) {
    if (this.st === 'film') { this.film(dt); return; }
    const G = this.G, p = G.playerPos, boat = G.playerCar && G.playerCar.isBoat ? G.playerCar : null;
    const inSea = boat || G.player.swim, off = offshore(p.x, p.z), lim = boat ? BOAT_LIM : SWIM_LIM;
    this.scare = Math.max(0, this.scare - dt);
    if (this.st === 'gone') {
      if (G.state !== 'play' || !inSea || off < lim[0] || this.scare > 0) return;
      // 从外海那一侧出现
      const a = Math.atan2(p.x - 620, p.z - 40) + rand(-0.7, 0.7), r = 46;
      this.x = p.x + Math.sin(a) * r; this.z = p.z + Math.cos(a) * r; this.h = a + Math.PI; this.y = waterAt(this.x, this.z) - 4;
      this.st = 'circle'; this.t = 0; this.a = a; this.v = 6; this.k = boat ? 2.3 : 1; this.hits = 0; this.jaw = 0; this.dirn = Math.random() < 0.5 ? 1 : -1;
      this.mesh.visible = true;
      G.hud.toast(boat ? '声呐上有个巨大的影子……再往外开太危险了，快掉头！' : '有鲨鱼！快往岸边游！', 'warn');
      G.sfx.fail();
    }
    this.t += dt;
    const w = waterAt(this.x, this.z), k = this.k, d = clamp((off - lim[0]) / (lim[1] - lim[0]), 0, 1), dx = p.x - this.x, dz = p.z - this.z, dd = Math.hypot(dx, dz) || 1e-3;
    const pv = boat ? boat.speed : 2.5;
    let tx = p.x, tz = p.z, tv = 6, ty = w - 0.72 * k, turn = 2.2, jaw = 0, pit = 0;
    switch (this.st) {
      case 'circle': {
        // 绕着圈慢慢靠近
        const R = lerp(24, 9, clamp(d + this.t / 60, 0, 1)) * (boat ? 1.6 : 1), sp = Math.max(5.5, pv * 1.15 + 2);
        this.a = Math.atan2(this.x - p.x, this.z - p.z);
        const a = this.a + this.dirn * 0.62;
        tx = p.x + Math.sin(a) * R; tz = p.z + Math.cos(a) * R; tv = dd > R * 1.8 ? sp * 1.5 : sp; turn = 2.6;
        if (!inSea || off < lim[0] - 45 || G.state !== 'play') { this.st = 'leave'; this.t = 0; }
        else if (off > lim[1] || (d > 0.35 && this.t > 22) || this.t > 55) { this.st = 'dive'; this.t = 0; this.a = this.h; }
        break;
      }
      case 'dive':
        // 背鳍沉下去，游开一段
        ty = w - 5 * k; tx = this.x + Math.sin(this.a) * 20; tz = this.z + Math.cos(this.a) * 20; tv = 9 + pv * 0.6;
        if (this.t > 1.7) { this.st = 'charge'; this.t = 0; }
        break;
      case 'charge': {
        // 从水底冲上来
        tv = Math.max(12.5, pv * 1.35 + 5); turn = 6; jaw = clamp((9 * k - dd) / (5 * k), 0, 1);
        ty = lerp(w - 0.5 * k, w - 4 * k, clamp((dd - 3) / (10 * k), 0, 1)); pit = -0.5 * jaw;
        if (!inSea || G.state !== 'play') { this.st = 'leave'; this.t = 0; break; }
        if (dd < (boat ? 2.4 + boat.t.wid * 0.5 : 2.3)) {
          G.shake = Math.min(1.8, G.shake + 1);
          G.onSplash(p.x, waterAt(p.x, p.z), p.z, boat ? 2.8 : 2.2);
          if (boat) {
            // 撞船：撞几下就翻了
            boat.damage(boat.t.hp * 0.36, G);
            boat.av += rand(1, 2) * (Math.random() < 0.5 ? -1 : 1); boat.vx *= 0.4; boat.vz *= 0.4;
            this.st = 'dive'; this.t = -1.5; this.a = this.h; this.hits++;
          } else { this.st = 'bite'; this.t = 0; this.by = this.y; G.eaten(); }
        } else if (this.t > 7) { this.st = 'dive'; this.t = 0; this.a = this.h; }
        break;
      }
      case 'bite': {
        // 叼着人跃出水面，再一头扎回去
        const t = this.t; jaw = t < 0.12 ? 1 : 0.32 + 0.12 * Math.sin(t * 16); tv = t < 1.1 ? 3.5 : 5; turn = 0.2;
        tx = this.x + Math.sin(this.h) * 9; tz = this.z + Math.cos(this.h) * 9;
        this.y = t < 1.25 ? w + 1.5 * k * Math.sin(clamp(t / 1.25, 0, 1) * Math.PI) - 0.55 : damp(this.y, w - 9, 0.75, dt);
        this.pitch = t < 1.25 ? lerp(-0.75, 0.8, t / 1.25) : damp(this.pitch, 0.35, 2, dt);
        if (t > 1.2 && !this.sp) { this.sp = true; G.onSplash(this.x, w, this.z, 2.6); }
        const c = G.player, f = 2.05 * k, cy = Math.cos(this.pitch);
        c.h = this.h + Math.PI / 2; c.x = this.x + Math.sin(this.h) * f * cy + Math.sin(c.h) * 0.9; c.z = this.z + Math.cos(this.h) * f * cy + Math.cos(c.h) * 0.9; c.y = this.y - Math.sin(this.pitch) * f - 0.3 * k; c.fall = -Math.PI / 2; c.swim = false; c.vx = c.vz = c.vy = 0; c.timer = 9;
        if (t > 1.3 && Math.random() < 0.5) G.wake.emit(this.x + rand(-1.5, 1.5), this.z + rand(-1.5, 1.5), 0.5, 2.6, 2.5, 0.7);
        if (t > 5.5 || G.state === 'play') { this.sp = false; this.reset(); this.scare = 5; return; }
        break;
      }
      case 'leave':
        ty = w - 7 * k; tx = this.x - dx * 3; tz = this.z - dz * 3; tv = 9;
        if (this.t > 5) { this.reset(); return; }
        break;
    }
    this.h = dampAngle(this.h, Math.atan2(tx - this.x, tz - this.z), turn, dt);
    this.v = damp(this.v, tv, 3, dt);
    this.x += Math.sin(this.h) * this.v * dt; this.z += Math.cos(this.h) * this.v * dt;
    if (this.st !== 'bite') { this.y = damp(this.y, ty, 2.4, dt); this.pitch = damp(this.pitch, pit, 5, dt); }
    this.jaw = damp(this.jaw, jaw, 12, dt);
    this.u.uPh.value += dt * (3.2 + this.v * 0.55) / Math.sqrt(k); this.u.uJaw.value = this.jaw; this.u.uAmp.value = this.st === 'bite' ? 1.8 : 1;
    const m = this.mesh, bank = clamp(wrapAngle(Math.atan2(tx - this.x, tz - this.z) - this.h), -0.6, 0.6);
    m.position.set(this.x, this.y, this.z); m.rotation.set(this.pitch, this.h, -bank * 0.5); m.scale.setScalar(k);
    // 水下的黑影：越深越淡；背鳍划开的水痕
    const dep = w - this.y;
    this.shade(clamp(1.15 - dep / (6 * k), 0, 1) * (this.st === 'bite' && this.t < 1.2 ? 0 : 1));
    if (this.st === 'circle' && dep < 1.1 * k && Math.random() < dt * 9) G.wake.emit(this.x, this.z, 0.2 * k, 1.1 * k, 2.2, 0.4);
    // 心跳声：越近越快
    if (G.state === 'play' && this.st !== 'leave') {
      this.beat -= dt;
      if (this.beat <= 0) { this.beat = lerp(1.15, 0.45, this.st === 'circle' ? d : 1); G.sfx.tone(56, 0.16, 0.32, 'sine', 0, 0.7); G.sfx.tone(50, 0.18, 0.26, 'sine', 0.17, 0.7); }
      if (this.st === 'charge' && this.told < G.clock - 8) { this.told = G.clock; }
    }
  }
}
