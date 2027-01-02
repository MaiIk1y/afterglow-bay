// 人物的动作：站、走、跑、跳、坐车、招手、倒地、爬起来。
// 每个人算出 22 根骨头的世界矩阵（3×4），写进骨骼贴图的一行里。
// 走路和跑步先算两只脚踩在哪（脚跟着地、放平、脚尖蹬地、摆回来），再反推膝盖和胯，所以脚不会在地上打滑。
// 坐标：人朝 +z，左手在 +x，y 向上；骨头在静止姿势下都没有旋转，只有关节位置。
export const BI = {
  pelvis: 0, spine1: 1, spine2: 2, spine3: 3, neck: 4, head: 5,
  clavL: 6, uarmL: 7, farmL: 8, handL: 9, clavR: 10, uarmR: 11, farmR: 12, handR: 13,
  thighL: 14, calfL: 15, footL: 16, ballL: 17, thighR: 18, calfR: 19, footR: 20, ballR: 21,
};
export const NB = 22;
const { sin, cos, PI, min, max, sqrt, abs } = Math;
const clamp = (x, a, b) => min(b, max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fr = x => x - Math.floor(x);

// ---------- 小矩阵（3×3，按行存在大数组里） ----------
const R = new Float64Array(NB * 9), P = new Float64Array(NB * 3);
const W = new Float64Array(NB).fill(1);               // 每根骨头的粗细（横向缩放）
const L = new Float64Array(9), L2 = new Float64Array(9), L3 = new Float64Array(9);
let J = null, rig = null;

function mul(o, oi, a, ai, b, bi) {
  const a0 = a[ai], a1 = a[ai + 1], a2 = a[ai + 2], a3 = a[ai + 3], a4 = a[ai + 4], a5 = a[ai + 5], a6 = a[ai + 6], a7 = a[ai + 7], a8 = a[ai + 8];
  const b0 = b[bi], b1 = b[bi + 1], b2 = b[bi + 2], b3 = b[bi + 3], b4 = b[bi + 4], b5 = b[bi + 5], b6 = b[bi + 6], b7 = b[bi + 7], b8 = b[bi + 8];
  o[oi] = a0 * b0 + a1 * b3 + a2 * b6; o[oi + 1] = a0 * b1 + a1 * b4 + a2 * b7; o[oi + 2] = a0 * b2 + a1 * b5 + a2 * b8;
  o[oi + 3] = a3 * b0 + a4 * b3 + a5 * b6; o[oi + 4] = a3 * b1 + a4 * b4 + a5 * b7; o[oi + 5] = a3 * b2 + a4 * b5 + a5 * b8;
  o[oi + 6] = a6 * b0 + a7 * b3 + a8 * b6; o[oi + 7] = a6 * b1 + a7 * b4 + a8 * b7; o[oi + 8] = a6 * b2 + a7 * b5 + a8 * b8;
}
// Ry(偏航) · Rx(俯仰，正 = 往前低头) · Rz(侧倾，正 = 左边抬高)
function eul(o, rx, ry, rz) {
  const cx = cos(rx), sx = sin(rx), cy = cos(ry), sy = sin(ry), cz = cos(rz), sz = sin(rz);
  o[0] = cy * cz + sy * sx * sz; o[1] = -cy * sz + sy * sx * cz; o[2] = sy * cx;
  o[3] = cx * sz; o[4] = cx * cz; o[5] = -sx;
  o[6] = -sy * cz + cy * sx * sz; o[7] = sy * sz + cy * sx * cz; o[8] = cy * cx;
  return o;
}
// 子骨头的位置：父骨头 + 转过的静止偏移（父骨头横向粗细一起带上）
function hang(i, p) {
  const w = W[p], x = (J[i * 3] - J[p * 3]) * w, y = J[i * 3 + 1] - J[p * 3 + 1], z = (J[i * 3 + 2] - J[p * 3 + 2]) * w, r = p * 9;
  P[i * 3] = P[p * 3] + R[r] * x + R[r + 1] * y + R[r + 2] * z;
  P[i * 3 + 1] = P[p * 3 + 1] + R[r + 3] * x + R[r + 4] * y + R[r + 5] * z;
  P[i * 3 + 2] = P[p * 3 + 2] + R[r + 6] * x + R[r + 7] * y + R[r + 8] * z;
}
// 相对父骨头转
function turn(i, p, rx = 0, ry = 0, rz = 0) { hang(i, p); mul(R, i * 9, R, p * 9, eul(L, rx, ry, rz), 0); }
// 直接给出（人的坐标系里的）朝向
function face(i, p, rx, ry, rz) { hang(i, p); eul(L, rx, ry, rz); for (let k = 0; k < 9; k++) R[i * 9 + k] = L[k]; }

// 让静止时方向 d0、转轴 h0 的骨头指向 d、转轴朝 h：R = [h d h×d]·[h0 d0 h0×d0]^T
function aim(i, f, dx, dy, dz, hx, hy, hz) {
  const kx = hy * dz - hz * dy, ky = hz * dx - hx * dz, kz = hx * dy - hy * dx, o = i * 9;
  R[o] = hx * f[0] + dx * f[3] + kx * f[6]; R[o + 1] = hx * f[1] + dx * f[4] + kx * f[7]; R[o + 2] = hx * f[2] + dx * f[5] + kx * f[8];
  R[o + 3] = hy * f[0] + dy * f[3] + ky * f[6]; R[o + 4] = hy * f[1] + dy * f[4] + ky * f[7]; R[o + 5] = hy * f[2] + dy * f[5] + ky * f[8];
  R[o + 6] = hz * f[0] + dz * f[3] + kz * f[6]; R[o + 7] = hz * f[1] + dz * f[4] + kz * f[7]; R[o + 8] = hz * f[2] + dz * f[5] + kz * f[8];
}
// 两节肢体反向求解：根关节 a（位置已知）→ 末端到 (tx,ty,tz)。(fx,fy,fz) 是肢体的正面方向，s = 1 膝盖往前弓，-1 手肘往后弓
function ik(a, b, c, tx, ty, tz, fx, fy, fz, s) {
  const la = rig.len[a], lb = rig.len[b];
  const px = P[a * 3], py = P[a * 3 + 1], pz = P[a * 3 + 2];
  let ux = tx - px, uy = ty - py, uz = tz - pz, d = sqrt(ux * ux + uy * uy + uz * uz) || 1e-6;
  ux /= d; uy /= d; uz /= d;
  d = clamp(d, abs(la - lb) + 0.02, (la + lb) * 0.9985);
  // 转轴 = 正面 × 肢体方向
  let hx = fy * uz - fz * uy, hy = fz * ux - fx * uz, hz = fx * uy - fy * ux;
  const hl = sqrt(hx * hx + hy * hy + hz * hz) || 1e-6;
  hx /= hl; hy /= hl; hz /= hl;
  // 正面去掉沿肢体方向的分量
  const gx = uy * hz - uz * hy, gy = uz * hx - ux * hz, gz = ux * hy - uy * hx;
  const x = (la * la + d * d - lb * lb) / (2 * d), y = sqrt(max(0, la * la - x * x)) * s;
  const mx = px + ux * x + gx * y, my = py + uy * x + gy * y, mz = pz + uz * x + gz * y;
  const ex = px + ux * d, ey = py + uy * d, ez = pz + uz * d;
  aim(a, rig.fr[a], (mx - px) / la, (my - py) / la, (mz - pz) / la, hx, hy, hz);
  aim(b, rig.fr[b], (ex - mx) / lb, (ey - my) / lb, (ez - mz) / lb, hx, hy, hz);
  P[b * 3] = mx; P[b * 3 + 1] = my; P[b * 3 + 2] = mz;
  P[c * 3] = ex; P[c * 3 + 1] = ey; P[c * 3 + 2] = ez;
}

// 一副骨架的固定数据：骨头长度、静止朝向、脚跟和前脚掌的支点
export function makeRig(j) {
  const J = new Float64Array(j.flat());
  const at = i => [J[i * 3], J[i * 3 + 1], J[i * 3 + 2]];
  const len = new Float64Array(NB), f = [];
  for (const [a, b] of [[7, 8], [8, 9], [11, 12], [12, 13], [14, 15], [15, 16], [18, 19], [19, 20]]) {
    const p = at(a), q = at(b), d = q.map((x, k) => x - p[k]), l = Math.hypot(...d);
    len[a] = l;
    const dx = d[0] / l, dy = d[1] / l, dz = d[2] / l;
    // 转轴：左右方向，和骨头垂直
    let hx = 1 - dx * dx, hy = -dx * dy, hz = -dx * dz;
    const hl = Math.hypot(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;
    f[a] = [hx, hy, hz, dx, dy, dz, hy * dz - hz * dy, hz * dx - hx * dz, hx * dy - hy * dx];
  }
  const [, ya, za] = at(BI.footL), b = at(BI.ballL);
  return { J, len, fr: f, hip: J[BI.thighL * 3 + 1], leg: len[14] + len[15], ankle: ya, za, heel: za - 0.062, ball: b[2], ballY: max(0.012, b[1]) };
}

// ---------- 走路、跑步：一只脚在一个步态周期里的位置 ----------
// u：0 = 脚跟着地；到 D 蹬离地面；之后往前摆。结果写进 F：前后位置、脚踝高度、脚的俯仰（正 = 脚跟抬起）
const F = { z: 0, y: 0, p: 0 };
function plant(g, u, v = u) {
  // 踩在地上的那段：脚跟着地时脚尖翘着，放平，然后以前脚掌为支点抬起脚跟
  const t = u / g.D;
  const up = g.strike * (1 - sm(0, 0.16, t)), off = g.push * Math.pow(clamp((t - g.lift0) / (1 - g.lift0), 0, 1), 1.55);
  const p = off - up, z = g.zc + g.S * (0.5 - t);
  const pivZ = p > 0 ? rig.ball : rig.heel, pivY = p > 0 ? rig.ballY : 0;
  const dy = rig.ankle - pivY, dz = rig.za - pivZ, c = cos(p), s = sin(p);
  F.y = pivY + dy * c - dz * s; F.z = z + pivZ - rig.za + dy * s + dz * c; F.p = p;
}
function stepFoot(g, u) {
  if (u <= g.D) return plant(g, u);
  const s = (u - g.D) / (1 - g.D);
  plant(g, g.D); const z1 = F.z, y1 = F.y, p1 = F.p;
  plant(g, 0); const z0 = F.z, y0 = F.y, p0 = F.p;
  const m = -g.S / g.D * (1 - g.D), m1 = m * g.follow, m0 = m * 0.65;   // 落地前脚已经开始往回收，不会一路蹭着地面
  const s2 = s * s, s3 = s2 * s;
  F.z = (2 * s3 - 3 * s2 + 1) * z1 + (s3 - 2 * s2 + s) * m1 + (-2 * s3 + 3 * s2) * z0 + (s3 - s2) * m0;
  const e = s2 * (3 - 2 * s);
  F.y = lerp(y1, y0, e) + g.lift * Math.pow(sin(PI * Math.pow(s, 0.8)), 1.25) - g.dip * sin(PI * s) + g.clear * sin(PI * Math.pow(s, 1.7));
  F.p = lerp(p1, p0, 1 - Math.pow(1 - s, g.tuck)) + g.curl * Math.pow(sin(PI * Math.pow(s, 0.75)), 2);
}
const g_ = {};
function gait(v) {
  // v：按身高折算后的速度（米/秒）。步频和 gaitStep 里的一致
  const g = g_, T = 2 / (1.55 + 0.21 * v), stride = max(v, 0.3) * T, run = sm(1.9, 3.6, v), k = rig.leg / 0.86;
  g.run = run; g.T = T;
  g.S = min(stride * 0.62, lerp(0.92, 0.93, run) * k);
  g.D = g.S / stride;
  g.zc = lerp(-0.05, -0.145, run) * k * sm(0.2, 1.2, v);
  g.strike = lerp(0.33 * sm(0.3, 1.3, v), 0.06, run);
  g.push = lerp(0.95 * sm(0.2, 1.4, v), 1.15, run);
  g.lift0 = lerp(0.5, 0.42, run);
  g.follow = lerp(0.45, 0.75, run);
  g.lift = lerp(0.03 * (1 - sm(0.8, 1.5, v)), 0.30 + 0.05 * clamp(v - 3.6, 0, 3), sm(1.7, 4.2, v)) * k;
  g.dip = lerp(0.008 * sm(0.9, 1.4, v), 0, run);
  g.clear = lerp(0.040 * sm(0.2, 1.0, v), 0.03, run) * k;
  g.tuck = lerp(2.2, 1.3, run);
  g.curl = lerp(0.12, 0.75, run);
  return g;
}

// ---------- 每个人记住的平滑量 ----------
const newAnim = () => ({ gl: 0, gr: 0, fold: 0, hold: 0, aimk: 0, fight: 0, relw: 0, v: 0, wave: 0, hands: 0, air: 0, grab: 0, down: 0, crouch: 0, seed: Math.random(), turn: 0, h: null, swim: 0, prone: 0, climb: 0, sos: 0, haul: 0, cuff: 0 });

// 静止站立的几种站法：身体重心偏向哪条腿、手怎么放
function spineTo(pitch, yaw, roll, chest) {
  // 骨盆已经摆好，腰背三节逐渐过渡到胸口的朝向
  const p = chest.p, y = chest.y, r = chest.r;
  face(BI.spine1, BI.pelvis, lerp(pitch, p, 0.3), lerp(yaw, y, 0.3), lerp(roll, r, 0.35));
  face(BI.spine2, BI.spine1, lerp(pitch, p, 0.65), lerp(yaw, y, 0.65), lerp(roll, r, 0.7));
  face(BI.spine3, BI.spine2, p, y, r);
}
const chest = { p: 0, y: 0, r: 0 };
// 自然下垂 / 摆动的手臂：前摆角、外展、往里拧、手肘弯曲、手腕
function arm(sd, flex, abd, twist, elbow, wrist = 0.12) {
  const o = sd > 0 ? BI.clavL : BI.clavR;
  eul(L, 0, 0, sd * abd); eul(L2, 0, -sd * twist, 0); mul(L3, 0, L, 0, L2, 0);
  eul(L, -flex, 0, 0); mul(L2, 0, L, 0, L3, 0);
  hang(o + 1, o); mul(R, (o + 1) * 9, R, o * 9, L2, 0);
  turn(o + 2, o + 1, -elbow, 0, 0);
  turn(o + 3, o + 2, -wrist, 0, -sd * 0.06);
}
function legTo(sd, x, y, z, pitch, toe, fx, yaw) {
  const o = sd > 0 ? BI.thighL : BI.thighR;
  ik(o, o + 1, o + 2, x, y, z, fx, 0.05, 1, 1);
  eul(L, pitch, yaw, 0);
  for (let k = 0; k < 9; k++) R[(o + 2) * 9 + k] = L[k];
  hang(o + 3, o + 2);
  eul(L, toe, yaw, 0);
  for (let k = 0; k < 9; k++) R[(o + 3) * 9 + k] = L[k];
}

// 算出姿势（人的坐标系，原点在脚底；坐着时原点在座椅参考点）
function solve(ch, A, t, seat) {
  const w = ch.look.build, female = ch.look.female, sd0 = A.seed;
  // 粗细：躯干按体型，四肢变化小一些
  const lw = 1 + (w - 1) * 0.75;
  for (let i = 0; i < NB; i++) W[i] = 1;
  W[0] = W[1] = W[2] = w; W[3] = 1 + (w - 1) * 0.8;
  for (const i of [7, 8, 11, 12, 14, 15, 18, 19]) W[i] = lw;
  const lx = J[BI.footL * 3], hx = J[BI.pelvis * 3 + 1];
  if (seat) return sit(ch, A, t, seat);
  const v = (A.v * (1 - A.swim)) / ch.hs, k = sm(0.04, 0.75, v), kf = sm(0.02, 0.3, v), g = gait(v), run = g.run * k;   // kf：脚更早进入步态，慢走时也不打滑
  const uL = fr(ch.phase / (2 * PI) - 0.25), uR = fr(uL + 0.5), a2 = 2 * PI * uL;
  const dn = A.down, air = A.air * (1 - A.swim), sw_ = A.swim, pr_ = A.prone, climb_ = A.climb;
  // 走路时骨盆最低点：两脚都着地那一刻，腿刚好够得着
  plant(g, 0); const y0 = F.y, z0 = F.z;
  const reach = y0 + sqrt(max(0.05, (rig.leg * 0.99) ** 2 - z0 * z0));
  const drop = clamp(rig.hip - reach, 0.006, 0.12);
  const yw = -0.006 - drop + min(drop, 0.048) * (0.5 - 0.5 * cos(2 * a2 - 0.5));   // 起伏约 5 厘米，多出来的靠膝盖弯一点
  const yr = -0.075 - 0.038 * cos(2 * (a2 - PI * g.D));
  const breathe = sin(t * 1.55 + sd0 * 40), slow = sin(t * 0.31 + sd0 * 17), slow2 = sin(t * 0.17 + sd0 * 31);
  const still = 1 - k;
  // 站姿：重心压在一条腿上，另一条腿放松
  const hero = ch.kind === 'player', lean1 = (sd0 < 0.5 ? 1 : -1) * (hero ? 0.6 : 0.45 + 0.55 * fr(sd0 * 7.3));
  const shift = lean1 * (0.75 + 0.25 * slow2);
  const mid = cos(a2 - 2 * PI * 0.31);
  const px = lerp(shift * 0.028, lerp(0.021, 0.009, run) * mid, k);
  const py = hx + lerp(-0.012, lerp(yw, yr, run), k);
  const pz = J[BI.pelvis * 3 + 2] + 0.01 * run;
  const pitch = lerp(0.0, lerp(0.05, 0.13 + 0.02 * clamp(v - 3.5, 0, 3), run), k);
  const pyaw = lerp(-shift * 0.04, -lerp(0.085, 0.12, run) * cos(a2), k);
  const roll = lerp(shift * 0.055, lerp(0.055, 0.05, run) * mid, k) * (female ? 1.25 : 1);
  const q_ = armPrep(ch, A), aw = q_.aim, py_ = pyaw * (1 - aw * 0.6) + aw * (q_.ay * 0.38 + q_.st * 0.4) + q_.tw * 0.35;
  P[0] = px; P[1] = py; P[2] = pz;
  eul(L, pitch * 0.6, py_, roll);
  // 爬起来、下蹲：胯往后往下坐
  const cr = A.crouch, hop = ch.climbH ? climb_ * sin(PI * clamp(ch.climbT, 0, 1)) : 0;      // hop：翻栏杆翻到一半，身子往前压、两条腿收起来
  if (cr > 0.001 || hop > 0.001) { P[1] -= 0.42 * cr; P[2] -= 0.18 * cr; eul(L, pitch * 0.6 + 0.35 * cr + 0.42 * hop, py_, roll); }
  for (let q = 0; q < 9; q++) R[q] = L[q];
  chest.p = pitch + still * (0.02 + 0.010 * breathe) + 0.75 * cr + 0.62 * hop;
  chest.y = lerp(shift * 0.03 + 0.03 * slow, lerp(0.10, 0.22, run) * cos(a2 - 0.25), k);
  chest.r = lerp(-shift * 0.03, -lerp(0.018, 0.03, run) * mid, k);
  chest.p = lerp(chest.p, pitch * 0.5 + 0.09 - q_.ap * 0.42, aw) + q_.lean;
  chest.y = lerp(chest.y, q_.ay + q_.st, aw) + q_.tw;
  chest.r = lerp(chest.r, chest.r * 0.4, aw);
  spineTo(pitch * 0.6 + 0.35 * cr + 0.42 * hop, py_, roll, chest);
  // 头：不跟着身体晃，偶尔转头看看
  const look = (still * (0.28 * sm(0.55, 0.95, abs(slow)) * Math.sign(slow)) + A.turn) * (1 - dn) + dn * (fr(sd0 * 11.3) < 0.5 ? -1 : 1) * (0.45 + 0.5 * fr(sd0 * 4.7));      // 躺着：头歪向一边
  // 趴着游的时候抬头看前面
  const hd = sw_ * pr_;
  const lk = (A.phk || 0) * (1 - aw), hy_ = lerp(lerp(look, -0.10, lk), q_.ay, max(aw, q_.fw)), hr_ = aw * q_.cheek;      // lk：低头看手机
  face(BI.neck, BI.spine3, lerp(lerp(chest.p * 0.6 - 0.02, -0.5, hd), 0.16 + q_.cheek * 0.9 - q_.ap * 0.7, aw) + 0.24 * lk, lerp(chest.y, hy_, 0.5), chest.r * 0.4 + hr_ * 0.6);
  face(BI.head, BI.neck, lerp(lerp(chest.p * 0.22 + 0.02 * slow2 * still, -0.85, hd), 0.10 * q_.cheek * 5 - q_.ap * 0.95, aw) + 0.50 * lk, hy_, hr_);

  // ---- 腿 ----
  for (const sd of [1, -1]) {
    const o = sd > 0 ? BI.thighL : BI.thighR;
    hang(o, BI.pelvis);
    stepFoot(g, sd > 0 ? uL : uR);
    // 站着时：承重腿直，放松腿往前外侧挪一点、膝盖微弯
    const free = max(0, -sd * shift);
    let x = lerp(sd * lx + sd * free * 0.018, sd * lx * lerp(0.72, 0.42, run) + px * 0.35, k);
    let y = lerp(rig.ankle, F.y, kf), z = rig.za + lerp(free * 0.05 + (sd > 0 ? 0.012 : -0.012), F.z - rig.za, kf);
    let p = F.p * kf, tx = 0.0, yaw = lerp(sd * free * 0.10, 0, k), ko = 0.5;
    let toe = p > 0 ? max(0, p - lerp(0.75, 0.55, run)) * (y > rig.ankle + 0.02 ? 1 : 0) : p;
    if (u_(g, sd > 0 ? uL : uR)) toe = p * 0.85;
    if (cr > 0.001) { z += sd * 0.10 * cr; }
    if (air > 0.001) {
      // 腾空：一条腿收起来，一条腿往后伸
      const ay = sd > 0 ? 0.42 : 0.16, az = sd > 0 ? 0.20 : -0.22, ap = sd > 0 ? 0.35 : 0.8;
      x = lerp(x, sd * 0.10, air); y = lerp(y, ay, air); z = lerp(z, az, air); p = lerp(p, ap, air); toe = lerp(toe, ap, air);
    }
    if (hop > 0.001) { const ap = sd > 0 ? 0.25 : 0.85; x = lerp(x, sd * 0.13, hop); y = lerp(y, sd > 0 ? 0.62 : 0.46, hop); z = lerp(z, sd > 0 ? 0.24 : -0.12, hop); p = lerp(p, ap, hop); toe = lerp(toe, ap, hop); }
    if (dn > 0.001) {
      // 仰面躺着：人放倒以后地面在 z = -0.13。腿差不多伸直，多半有一条往外弯着搁在地上，脚尖往外倒；每个人都不一样
      const r1 = fr(sd0 * 3.1 + 0.13), r2 = fr(sd0 * (sd > 0 ? 9.3 : 6.1) + 0.37), b = sd > 0 ? r1 > 0.66 : r1 < 0.34;
      x = lerp(x, sd * (b ? 0.05 + 0.10 * r2 : 0.10 + 0.15 * r2), dn); y = lerp(y, b ? 0.28 + 0.18 * r2 : 0.10 + 0.05 * r1, dn); z = lerp(z, -0.062, dn);
      p = lerp(p, b ? 0.75 : 0.45, dn); toe = lerp(toe, b ? 0.75 : 0.45, dn); yaw = lerp(yaw, sd * (b ? 1.2 : 0.55 + 0.4 * r2), dn); ko = b ? 3.4 : 0.9;
    }
    if (sw_ > 0.001) {
      // 游泳：趴着时两条腿上下打水；停下来时两条腿轮流画圈踩水
      const kp = ch.swimPh * 2.6 + (sd > 0 ? 0 : PI), tp = ch.swimPh * 2.4 + (sd > 0 ? 0 : PI), kick = sin(kp);
      const x1 = lerp(sd * (0.17 + 0.06 * cos(tp)), sd * 0.075, pr_), y1 = lerp(0.27 + 0.10 * sin(tp), rig.ankle + 0.035 + 0.02 * abs(kick), pr_), z1 = lerp(0.12 + 0.13 * sin(tp + 0.9), 0.02 + 0.17 * kick, pr_), p1 = lerp(0.55, 1.15, pr_);
      x = lerp(x, x1, sw_); y = lerp(y, y1, sw_); z = lerp(z, z1, sw_); p = lerp(p, p1, sw_); toe = lerp(toe, p1 + 0.1, sw_); yaw = lerp(yaw, sd * 0.12 * (1 - pr_), sw_);
    }
    legTo(sd, x, y, z, p, toe, sd * (tx + lerp(0.10 * still + 0.02, ko, dn)), yaw + sd * 0.02);
  }

  // ---- 手臂 ----
  const sw = lerp(0.12 + 0.20 * sm(0.4, 1.7, v), 0.62 + 0.06 * clamp(v - 3.5, 0, 3), run);
  for (const sd of [1, -1]) {
    const o = sd > 0 ? BI.clavL : BI.clavR;
    turn(o, BI.spine3, 0, 0, sd * (0.015 * breathe * still));
    // 左臂和左腿反着摆
    const c = -sd * cos(a2 - 0.12), fwd = max(0, c), vary = fr(sd0 * (sd > 0 ? 13.7 : 23.1));
    const flex = lerp(0.02 + 0.03 * slow * sd, lerp(-0.05, -0.22, run) + sw * c, k);
    const abd = lerp(-0.035 + 0.03 * vary, lerp(-0.05, 0.10, run), k);
    const tw = lerp(0.12, lerp(0.15, 0.42 + 0.25 * fwd, run), k);
    const el = lerp(0.22 + 0.12 * vary, lerp(0.26 + 0.24 * fwd, 1.62 + 0.28 * fwd - 0.25 * max(0, -c), run), k);
    arm(sd, flex + 0.5 * cr, abd + 0.25 * cr, tw, el + 0.4 * cr, 0.12);
    if (dn > 0.001) {
      // 躺着：上臂、小臂、手都摊在地上，张开多少、往上弯还是往下弯各不相同
      const a1 = lerp(0.42, 1.65, vary), a2_ = a1 + lerp(-0.45, 1.25, fr(sd0 * (sd > 0 ? 7.9 : 17.3) + 0.21)), sh = (o + 1) * 3 + 2;
      swingTo(sd, dn, sd * sin(a1), -cos(a1), (-0.082 - P[sh]) / rig.len[o + 1], sd * sin(a2_), -cos(a2_), -0.02);
    }
    if (air > 0.001) swingTo(sd, air, sd * 0.52, -0.62, sd > 0 ? -0.22 : 0.16, sd * 0.30, -0.10, 0.62);
    if (sw_ > 0.001) {
      if (pr_ < 0.999) {
        // 踩水：两只手在胸前左右拨
        const q = sin(ch.swimPh * 1.9) * 0.4;
        swingTo(sd, sw_ * (1 - pr_ * pr_), sd * 0.72, -0.55, 0.42, sd * (0.25 + q), 0.05, 0.9);
      }
      // 呼救：一只手高高举起来挥，另一只手往下压水，过一会儿换手
      if (A.sos > 0.001) { const g = sm(-0.35, 0.35, sin(t * 0.9 + sd0 * 9 + (sd > 0 ? 0 : PI))), q = sin(t * 8.5 + sd0 * 20) * 0.5; swingTo(sd, sw_ * A.sos * g, sd * 0.36, 0.9, 0.16, sd * 0.06 + q, 1.0, 0.1); }
      if (pr_ > 0.001) {
        // 自由泳：一只手在前面入水往后划，另一只手从水面上移回来。角度 0 是伸向头顶，往胸前转
        const u = fr(ch.swimPh / (2 * PI) + (sd > 0 ? 0 : 0.5)), a = u < 0.6 ? PI * sm(0, 0.6, u) * 1.02 : PI * (1.02 + 0.98 * sm(0.6, 1, u)), rec = u > 0.6 ? sin(((u - 0.6) / 0.4) * PI) : 0, pull = u < 0.6 ? sin((u / 0.6) * PI) : 0;
        const fa = a + 0.55 * pull - 1.25 * rec;
        swingTo(sd, sw_ * pr_, sd * (0.16 + 0.42 * rec), cos(a), sin(a), sd * (0.02 + 0.25 * rec) - sd * 0.10 * pull, cos(fa), sin(fa));
      }
    }
    if (climb_ > 0.001) {
      if (ch.climbH) { const q = sm(0.05, 0.4, ch.climbT); swingTo(sd, climb_, sd * 0.24, lerp(-0.1, -0.95, q), lerp(0.75, 0.42, q), sd * 0.02, lerp(0.35, -1, q), lerp(0.7, 0.3, q)); }      // 翻栏杆：两手往前一伸，撑在栏杆上
      else swingTo(sd, climb_, sd * 0.2, 0.35 - 1.1 * ch.climbT, 0.75, sd * 0.05, 0.75 - 1.6 * ch.climbT, 0.35);
    }
    // 双手抱着东西走（搬钱袋、搬箱子）
    if (A.cuff > 0.001) swingTo(sd, A.cuff, sd * 0.16, -0.93, -0.34, -sd * 0.72, -0.52, -0.46);
    if (A.haul > 0.001) swingTo(sd, A.haul, sd * 0.30, -0.90, 0.26, -sd * 0.34, 0.10 + 0.02 * sin(ch.phase * 2 || 0), 0.95);
    if (A.grab > 0.001) swingTo(sd, A.grab, sd * 0.05, -0.18, 0.95, -sd * 0.05, 0.10, 1.0);
    // 举手：手过头顶，一直在抖
    if (A.hands > 0.001) { const q = 0.03 * sin(t * 23 + sd); swingTo(sd, A.hands, sd * 0.80, 0.30, 0.34, sd * (0.02 + q), 1.0, 0.10 - q); }
    if (A.wave > 0.001 && sd < 0) {
      const q = sin((ch.wave || 0) * 9) * 0.45;
      swingTo(sd, A.wave, -0.62, 0.62, 0.28, -0.10 + q, 1.0, 0.18);
    }
  }
  if (q_.on) armed(ch, A, t, run, k);
}
const u_ = (g, u) => u > g.D;
// 把手臂从当前姿势扳到指定方向（上臂方向、前臂方向），a = 0..1 过渡
function swingTo(sd, a, ux, uy, uz, fx, fy, fz) {
  const o = (sd > 0 ? BI.clavL : BI.clavR) + 1, la = rig.len[o], lb = rig.len[o + 1];
  const n1 = Math.hypot(ux, uy, uz), n2 = Math.hypot(fx, fy, fz);
  // 目标手腕位置和现在的手腕位置之间插值，再反推手肘
  const q = o * 3, tx = P[q] + ux / n1 * la + fx / n2 * lb, ty = P[q + 1] + uy / n1 * la + fy / n2 * lb, tz = P[q + 2] + uz / n1 * la + fz / n2 * lb;
  const h = (o + 2) * 3, wx = lerp(P[h], tx, a), wy = lerp(P[h + 1], ty, a), wz = lerp(P[h + 2], tz, a);
  // 正面方向：手肘弓向上臂一侧的反面
  const ex = fx / n2 - ux / n1, ey = fy / n2 - uy / n1, ez = fz / n2 - uz / n1;
  ik(o, o + 1, o + 2, wx, wy, wz, lerp(0, ex, a), lerp(0, ey, a), lerp(1, ez, a), -1);
  turn(o + 2, o + 1, -0.1, 0, 0);
}

// ---------- 拿武器、瞄准、挥棍、出拳、投掷 ----------
// 先算右手（或者武器）该在哪、朝哪，反推手臂；武器永远贴在右手里，左手再去够武器上的位置。
// 静止姿势下手掌的三个方向（右手）：腕到指根、掌心朝向、拇指一侧；左手左右镜像
const HF = [0.197, -0.954, 0.2225], HP = [0.920, 0.102, -0.377], HT = [0.338, 0.279, 0.899], GF = 0.080, GP = 0.026;
const TG = new Float64Array(9);
export const GUN = new Float64Array(12);      // 武器在人的坐标系里：原点、左、上、前
const q_ = { on: false, aim: 0, ay: 0, ap: 0, st: 0, tw: 0, lean: 0, cheek: 0, fw: 0, key: null, kw: 0 };
// 关键帧：时刻、右手掌心位置、武器（拇指）方向、指根方向、胸口转多少
const KEYS = {
  bat: [[0, -0.12, 1.08, 0.30, 0.35, 0.80, 0.30, 0.2, -0.3, 0.9, 0], [0.30, -0.24, 1.44, 0.06, -0.30, 0.74, -0.60, -0.60, 0.35, 0.70, -0.85], [0.46, -0.10, 1.24, 0.46, -0.84, 0.10, 0.52, 0.52, -0.10, 0.84, -0.20],
    [0.56, 0.08, 1.20, 0.50, -0.12, 0.05, 0.99, 0.94, -0.10, 0.30, 0.30], [0.72, 0.28, 1.26, 0.30, 0.88, 0.30, -0.15, 0.25, -0.20, 0.94, 0.85], [1, -0.12, 1.08, 0.30, 0.35, 0.80, 0.30, 0.2, -0.3, 0.9, 0]],
  knife: [[0, -0.20, 1.16, 0.28, 0.10, 0.75, 0.65, 0.1, -0.6, 0.8, 0], [0.26, -0.36, 1.46, 0.10, -0.25, 0.92, 0.25, -0.2, -0.3, 0.92, -0.55], [0.46, -0.02, 1.32, 0.60, -0.45, 0.25, 0.86, 0.80, -0.2, 0.55, 0.25],
    [0.64, 0.24, 1.08, 0.38, 0.55, -0.10, 0.82, 0.60, -0.55, -0.50, 0.55], [1, -0.20, 1.16, 0.28, 0.10, 0.75, 0.65, 0.1, -0.6, 0.8, 0]],
  punch: [[0, -0.12, 1.36, 0.27, 0.45, 0.75, -0.40, 0.10, 0.45, 0.88, 0], [0.16, -0.17, 1.34, 0.20, 0.45, 0.75, -0.40, 0.10, 0.35, 0.92, -0.20], [0.38, -0.01, 1.45, 0.66, 0.98, 0.10, 0.0, 0.05, 0.0, 1.0, 0.62], [0.50, 0.0, 1.44, 0.64, 0.98, 0.10, 0.0, 0.05, 0.0, 1.0, 0.55], [1, -0.12, 1.36, 0.27, 0.45, 0.75, -0.40, 0.10, 0.45, 0.88, 0]],
  throw: [[0, -0.18, 1.10, 0.25, 0.3, 0.6, 0.6, 0.1, -0.4, 0.9, 0], [0.34, -0.34, 1.56, -0.22, 0.55, -0.45, -0.60, -0.3, 0.80, -0.50, -0.75], [0.52, -0.20, 1.80, 0.26, 0.80, 0.30, 0.10, 0.0, 0.55, 0.83, 0.10], [0.70, 0.04, 1.30, 0.55, 0.80, 0.30, 0.30, 0.1, -0.60, 0.80, 0.50], [1, -0.18, 1.10, 0.25, 0.3, 0.6, 0.6, 0.1, -0.4, 0.9, 0]],
};
const K_ = new Float64Array(11);
function keyAt(L, u) {
  let i = 0;
  while (i < L.length - 2 && L[i + 1][0] < u) i++;
  const a = L[i], b = L[i + 1], e = sm(a[0], b[0], u);
  for (let q = 0; q < 11; q++) K_[q] = lerp(a[q], b[q], e);
  return K_;
}
const wrap = a => a - 2 * PI * Math.round(a / (2 * PI));
// 躯干要怎么配合：瞄准方向（相对两脚的朝向）、侧身多少、挥击时胸口怎么转
function armPrep(ch, A) {
  const wp = ch.wp, H = wp && wp.hold, out = (1 - A.swim) * (1 - A.down) * (1 - A.climb);
  q_.wl = 0;
  q_.on = out > 0.01 && (A.hold > 0.01 || A.fight > 0.01 || ch.atk > 0);
  q_.aim = q_.on && H ? A.aimk * A.hold * out : 0;
  q_.ay = q_.on && (q_.aim > 0 || A.fight > 0.01) ? clamp(wrap((ch.aimH ?? ch.h) - ch.h), -1.7, 1.7) : 0; q_.ap = ch.aimP || 0;
  q_.st = H && H.cls === 'long' ? -0.60 : H && H.cls === 'launcher' ? -0.30 : 0; q_.cheek = H && H.cls === 'long' ? 0.20 : 0;
  q_.tw = 0; q_.lean = 0; q_.key = null; q_.kw = 0; q_.fw = A.fight * out;
  if (q_.on && ch.atk > 0) {
    const L = KEYS[ch.atkK];
    if (L) { const s = ch.atkHand > 0 ? -1 : 1, K = keyAt(L, ch.atk); q_.key = L; q_.kw = out * sm(0, 0.12, ch.atk) * (1 - sm(0.82, 1, ch.atk)); q_.tw = s * K[10] * q_.kw; q_.lean = 0.10 * q_.kw * sm(0.2, 0.5, ch.atk); }
  }
  if (q_.on) { q_.tw += q_.fw * (1 - q_.kw) * -0.28; q_.lean += q_.fw * 0.10; }
  return q_;
}
// 静止姿势里的一个点，跟着胸口走
const C_ = [0, 0, 0];
function onChest(x, y, z) {
  const s = J[22] / 1.425; x = x * s - J[9]; y = y * s - J[10]; z = z * s - J[11];
  C_[0] = P[9] + R[27] * x + R[28] * y + R[29] * z; C_[1] = P[10] + R[30] * x + R[31] * y + R[32] * z; C_[2] = P[11] + R[33] * x + R[34] * y + R[35] * z;
  return C_;
}
const chestDir = (x, y, z) => { C_[0] = R[27] * x + R[28] * y + R[29] * z; C_[1] = R[30] * x + R[31] * y + R[32] * z; C_[2] = R[33] * x + R[34] * y + R[35] * z; return C_; };
// 把一只手的掌心放到 c，指根朝 f，掌心朝 p；w 是从原来的姿势过渡多少；e 是手肘的反方向
function handAt(sd, c, f, p, w, ex, ey, ez) {
  let l = Math.hypot(f[0], f[1], f[2]) || 1; const f0 = f[0] / l, f1 = f[1] / l, f2 = f[2] / l;
  const d = p[0] * f0 + p[1] * f1 + p[2] * f2; let p0 = p[0] - d * f0, p1 = p[1] - d * f1, p2 = p[2] - d * f2; l = Math.hypot(p0, p1, p2) || 1; p0 /= l; p1 /= l; p2 /= l;
  const k = sd > 0 ? 1 : -1, t0 = k * (p1 * f2 - p2 * f1), t1 = k * (p2 * f0 - p0 * f2), t2 = k * (p0 * f1 - p1 * f0), m = sd > 0 ? -1 : 1;
  for (let q = 0; q < 3; q++) { const s = q ? 1 : m; TG[q] = f0 * HF[q] * s + p0 * HP[q] * s + t0 * HT[q] * s; TG[3 + q] = f1 * HF[q] * s + p1 * HP[q] * s + t1 * HT[q] * s; TG[6 + q] = f2 * HF[q] * s + p2 * HP[q] * s + t2 * HT[q] * s; }
  const o = sd > 0 ? BI.clavL : BI.clavR, h = o + 3, H = h * 3;
  ik(o + 1, o + 2, h, lerp(P[H], c[0] - f0 * GF - p0 * GP, w), lerp(P[H + 1], c[1] - f1 * GF - p1 * GP, w), lerp(P[H + 2], c[2] - f2 * GF - p2 * GP, w), ex * w, ey * w, lerp(1, ez, w), -1);
  turn(h, o + 2, -0.12, 0, -sd * 0.06);
  // 手的朝向：过渡后重新正交
  const r = h * 9; for (let q = 0; q < 9; q++) TG[q] = lerp(R[r + q], TG[q], w);
  let ax = TG[0], ay = TG[3], az = TG[6], bx = TG[1], by = TG[4], bz = TG[7]; l = Math.hypot(ax, ay, az) || 1; ax /= l; ay /= l; az /= l;
  const e = ax * bx + ay * by + az * bz; bx -= e * ax; by -= e * ay; bz -= e * az; l = Math.hypot(bx, by, bz) || 1; bx /= l; by /= l; bz /= l;
  R[r] = ax; R[r + 3] = ay; R[r + 6] = az; R[r + 1] = bx; R[r + 4] = by; R[r + 7] = bz; R[r + 2] = ay * bz - az * by; R[r + 5] = az * bx - ax * bz; R[r + 8] = ax * by - ay * bx;
}
// 武器跟着右手：握把的倾角是 tilt
function gunFrame(tilt) {
  const r = 13 * 9, c = cos(tilt), s = sin(tilt), v = (H, k) => R[r + k * 3] * H[0] + R[r + k * 3 + 1] * H[1] + R[r + k * 3 + 2] * H[2];
  for (let k = 0; k < 3; k++) {
    const f = v(HF, k), p = v(HP, k), t = v(HT, k);
    GUN[k] = P[39 + k] + f * GF + p * GP; GUN[3 + k] = p; GUN[6 + k] = c * t - s * f; GUN[9 + k] = s * t + c * f;
  }
}
const V1 = [0, 0, 0], V2 = [0, 0, 0], V3 = [0, 0, 0];
const gunPt = (v, x, y, z, hs, o) => { for (let k = 0; k < 3; k++) o[k] = GUN[k] + (GUN[3 + k] * v[0] + GUN[6 + k] * v[1] + GUN[9 + k] * v[2]) / hs + GUN[3 + k] * x + GUN[6 + k] * y + GUN[9 + k] * z; return o; };
const gunDir = (v, o) => { for (let k = 0; k < 3; k++) o[k] = GUN[3 + k] * v[0] + GUN[6 + k] * v[1] + GUN[9 + k] * v[2]; return o; };
const D_ = [0, 0, 0], U_ = [0, 0, 0], O_ = [0, 0, 0];
const mix3 = (a, b, t) => { a[0] = lerp(a[0], b[0], t); a[1] = lerp(a[1], b[1], t); a[2] = lerp(a[2], b[2], t); };
const set3 = (a, x, y, z) => { a[0] = x; a[1] = y; a[2] = z; return a; };

function armed(ch, A, t, run, k) {
  const wp = ch.wp, H = wp && wp.hold, hs = ch.hs, out = (1 - A.swim) * (1 - A.down) * (1 - A.climb), w = A.hold * out, aim = A.aimk, ay = q_.ay, ap = q_.ap, cls = H ? H.cls : 'fist';
  const kick = ch.kick || 0, rel = ch.rel > 0 && ch.rel < 1 ? ch.rel : 0, rw = A.relw;
  const ca = cos(ay), sa = sin(ay), hold2 = cls === 'long' || cls === 'launcher';
  // 瞄准方向
  const e = ap + 0.045 * kick, ce = cos(e); set3(D_, sa * ce, sin(e), ca * ce); set3(U_, -sin(e) * sa, ce, -sin(e) * ca);
  let wr = 0;            // 右手离开自然摆臂的程度
  if (cls === 'pistol') {
    wr = w * max(aim, rw * 0.8);
    // 举到眼前，两臂伸直
    const h = 15; O_[0] = P[h] + R[45] * -0.028 + R[46] * 0.075 + R[47] * 0.10; O_[1] = P[h + 1] + R[48] * -0.028 + R[49] * 0.075 + R[50] * 0.10; O_[2] = P[h + 2] + R[51] * -0.028 + R[52] * 0.075 + R[53] * 0.10;
    const fw = 0.375 - 0.03 * kick, sy = H.sight / hs; for (let q = 0; q < 3; q++) O_[q] += D_[q] * fw - U_[q] * sy;
    if (rw) { const c = onChest(-0.06, 1.30, 0.36); mix3(O_, c, rw * 0.8); const d = chestDir(0.35, 0.42, 0.84); mix3(D_, d, rw * 0.8); }
  } else if (hold2) {
    wr = w;
    const lo = cls === 'launcher';
    // 枪托抵肩（火箭筒是扛在肩上）
    let c = lo ? onChest(-0.150, 1.505, 0.035) : onChest(-0.112, 1.490, 0.098);
    for (let q = 0; q < 3; q++) O_[q] = c[q] - (U_[q] * H.butt[0] + D_[q] * H.butt[1]) / hs - D_[q] * 0.030 * kick;
    const rd = (1 - aim) * (1 - rw), rn = rd * run * 0.999;
    if (rd > 0.001) {
      // 没瞄准：枪口朝左下方斜端着；跑起来横在胸前
      c = lo ? chestDir(0.10, 0.26, 0.96) : chestDir(lerp(0.56, 0.66, run), lerp(-0.60, 0.50, run), lerp(0.57, 0.56, run)); set3(V1, c[0], c[1], c[2]);
      if (lo) { c = onChest(-0.150, 1.505, 0.035); const uy = 0.96; for (let q = 0; q < 3; q++) V2[q] = c[q] - (U_[q] * H.butt[0] * uy + V1[q] * H.butt[1]) / hs; } else { c = onChest(lerp(-0.17, -0.16, run), lerp(1.14, 1.10, run), lerp(0.20, 0.24, run)); set3(V2, c[0], c[1], c[2]); }
      mix3(D_, V1, rd); mix3(O_, V2, rd); mix3(U_, chestDir(lo ? 0 : 0.10, 1, 0.1), rd);
    }
    if (rw && !lo) { c = chestDir(0.42, 0.30, 0.86); mix3(D_, c, rw); c = onChest(-0.13, 1.20, 0.24); mix3(O_, c, rw); mix3(U_, chestDir(-0.45, 0.9, 0), rw); }
    if (rw && lo) { c = chestDir(0.30, -0.30, 0.9); mix3(D_, c, rw * 0.7); }
  }
  // 换武器：手到腰后面去一下
  const sp = ch.swap > 0 ? sin(PI * clamp(ch.swap, 0, 1)) : 0;
  // 近战、投掷、出拳
  const fw = q_.fw * (cls === 'pistol' || hold2 ? 0 : 1), kw = q_.kw, K = kw > 0 ? keyAt(q_.key, ch.atk) : null, mir = ch.atkHand > 0;
  const place = (sd, c, tx, ty, tz, fx, fy, fz, a) => {   // 按拇指方向、指根方向摆手（挥击用的坐标朝着目标）
    const s = sd > 0 ? -1 : 1, x = c[0] * s, X = x * ca + c[2] * sa, Z = -x * sa + c[2] * ca; set3(V1, X, c[1] * J[22] / 1.425, Z);
    set3(V2, s * fx * ca + fz * sa, fy, -s * fx * sa + fz * ca); const T0 = s * tx * ca + tz * sa, T1 = ty, T2 = -s * tx * sa + tz * ca;
    // 掌心 = 拇指 × 指根（左手反过来）
    const j = sd > 0 ? -1 : 1; set3(V3, j * (T1 * V2[2] - T2 * V2[1]), j * (T2 * V2[0] - T0 * V2[2]), j * (T0 * V2[1] - T1 * V2[0]));
    handAt(sd, V1, V2, V3, a, sd > 0 ? -0.45 : 0.45, 0.8, 0.2);
  };
  const c3 = [0, 0, 0];
  if (wr > 0.001) {
    // 右手握把：由武器的朝向倒推手的朝向
    const g = H.tilt, cg = cos(g), sg = sin(g); let l = Math.hypot(D_[0], D_[1], D_[2]) || 1; D_[0] /= l; D_[1] /= l; D_[2] /= l;
    set3(V1, U_[1] * D_[2] - U_[2] * D_[1], U_[2] * D_[0] - U_[0] * D_[2], U_[0] * D_[1] - U_[1] * D_[0]); l = Math.hypot(V1[0], V1[1], V1[2]) || 1; V1[0] /= l; V1[1] /= l; V1[2] /= l;
    set3(U_, D_[1] * V1[2] - D_[2] * V1[1], D_[2] * V1[0] - D_[0] * V1[2], D_[0] * V1[1] - D_[1] * V1[0]);
    set3(V2, cg * D_[0] - sg * U_[0], cg * D_[1] - sg * U_[1], cg * D_[2] - sg * U_[2]);
    if (sp) { const c = onChest(-0.22, 0.98, -0.06); mix3(O_, c, sp * 0.9); }
    handAt(-1, O_, V2, V1, wr, 0.62, 0.76, 0.15);
  } else if (cls === 'bat' && fw < 0.02 && !kw) {
    const a = w * (1 - 0.95 * sp); chestDir(-0.10, 0.80, -0.60); set3(U_, C_[0], C_[1], C_[2]); onChest(-0.235, 1.10, 0.235); set3(O_, C_[0], C_[1], C_[2]); const f = chestDir(0.30, 0.55, 0.78); set3(D_, f[0], f[1], f[2]);
    // 掌心 = 拇指 × 指根
    set3(V3, U_[1] * D_[2] - U_[2] * D_[1], U_[2] * D_[0] - U_[0] * D_[2], U_[0] * D_[1] - U_[1] * D_[0]); handAt(-1, O_, D_, V3, a, 0.5, 0.8, 0.5);
  } else if (cls === 'phone') {
    // 看手机：右手托在胸前，屏幕朝着脸，拇指偶尔划一下
    const a = w * (1 - 0.95 * sp), q = 0.004 * sin(t * 5.3 + A.seed * 9) * sm(0.2, 0.9, sin(t * 0.8 + A.seed * 5));
    let c = onChest(-0.075, 1.285 + q, 0.315 - q); set3(O_, c[0], c[1], c[2]); c = chestDir(0.95, -0.12, 0.10); set3(D_, c[0], c[1], c[2]); c = chestDir(0.16, 0.70, -0.70); set3(V3, c[0], c[1], c[2]);
    handAt(-1, O_, D_, V3, a, 0.42, 0.90, 0.10);
  } else if (fw * (1 - kw) > 0.001) {
    // 拳脚架势：两只手护在身前
    const b = sin(t * 5 + A.seed * 9) * 0.012, kn = cls === 'knife';
    if (kn) place(-1, set3(c3, -0.18, 1.18 + b, 0.32), 0.10, 0.70, 0.70, 0.1, -0.6, 0.8, fw * (1 - kw));
    else if (cls === 'bat') place(-1, set3(c3, -0.20, 1.34 + b, 0.18), -0.10, 0.92, -0.35, -0.2, 0.2, 0.95, fw * (1 - kw));
    else if (cls === 'fist') place(-1, set3(c3, -0.12, 1.36 + b, 0.27), 0.45, 0.75, -0.40, 0.10, 0.45, 0.88, fw * (1 - kw));
  } else if (sp) { const c = onChest(-0.20, 0.98, -0.10); handAt(-1, c, [0, -0.8, -0.6], [0.9, 0, 0.3], sp * 0.8 * out, 0.6, 0.3, 0.9); }
  if (K && !mir) place(-1, set3(c3, K[1], K[2], K[3]), K[4], K[5], K[6], K[7], K[8], K[9], kw);
  if (H) gunFrame(H.tilt); else GUN.fill(0);
  // ---- 左手 ----
  let wl = 0;
  if (cls === 'pistol') wl = w * sm(0.25, 0.9, max(aim, rw)) * (1 - sp);
  else if (hold2) wl = w * (1 - sp);
  else if (cls === 'bat') wl = w * max(fw, kw) * (1 - sp);
  q_.wl = wl;
  if (wl > 0.001) {
    if (cls === 'bat') { gunDir([0, 0, 1], V2); gunDir([-1, 0, 0], V3); handAt(1, gunPt([0, -0.088, 0], 0, 0, 0, hs, V1), V2, V3, wl, -0.4, 0.85, 0.2); }
    else {
      const Lh = H.left; gunPt(Lh.p, 0, 0, 0, hs, V1); gunDir(Lh.f, V2); gunDir(Lh.n, V3);
      if (rel || rw > 0.01) reload(ch, H, rel || 0.9999, rw, hs);
      handAt(1, V1, V2, V3, wl, -0.45, 0.88, 0.1);
    }
  } else if (fw * (1 - (mir ? kw : 0)) > 0.001 && (cls === 'fist' || cls === 'knife')) {
    const b = sin(t * 5 + 1.3 + A.seed * 9) * 0.012; place(1, set3(c3, cls === 'knife' ? -0.17 : -0.10, 1.38 + b, 0.36), 0.45, 0.75, -0.40, 0.10, 0.45, 0.88, fw * (1 - (mir ? kw : 0)));
  }
  if (K && mir) place(1, set3(c3, K[1], K[2], K[3]), K[4], K[5], K[6], K[7], K[8], K[9], kw);
  if (K && ch.atkK === 'throw') { const c = onChest(0.26, 1.36, 0.42); handAt(1, c, [0.3, 0.3, 0.9], [-0.4, -0.9, 0], kw * (1 - sm(0.5, 0.75, ch.atk)), -0.5, 0.8, 0.1); }
}
// 换弹：左手离开护木，拔下弹匣、到腰间拿新的、插回去、拉一下枪机。V1 V2 V3 是左手的位置和朝向
const RL = [[0, 0], [0.12, 1], [0.20, 1], [0.36, 2], [0.42, 2], [0.56, 1], [0.64, 1], [0.76, 3], [0.86, 4], [1, 0]], A0 = [0, 0, 0], A1 = [0, 0, 0];
function reload(ch, H, u, rw, hs) {
  const cyc = ch.relN || 0;
  const pt = (k, o) => {
    if (k === 0) return set3(o, V1[0], V1[1], V1[2]);
    if (k === 1) return gunPt(H.mag, 0, 0, 0, hs, o);
    if (k === 2) { const c = onChest(0.20, 0.98, 0.10); return set3(o, c[0], c[1], c[2]); }
    return gunPt(k === 3 ? H.bolt : [H.bolt[0], H.bolt[1], H.bolt[2] - 0.05], 0, 0, 0, hs, o);
  };
  if (cyc) {        // 一发一发往里塞
    const a = u * cyc, f = a - Math.floor(a), b = 0.5 - 0.5 * cos(2 * PI * f); pt(1, A0); pt(2, A1); mix3(A0, A1, b * 0.75); mix3(V1, A0, rw);
  } else {
    let i = 0; while (i < RL.length - 2 && RL[i + 1][0] < u) i++;
    pt(RL[i][1], A0); pt(RL[i + 1][1], A1); mix3(A0, A1, sm(RL[i][0], RL[i + 1][0], u)); set3(V1, A0[0], A0[1], A0[2]);
  }
}

// 坐在车里。s：{ hipY, rake, floor, wheel: [x, y, z, 倾角] | null, steer }，都换算到以座椅参考点为原点、除过身高比例
function sit(ch, A, t, s) {
  const br = sin(t * 1.5 + A.seed * 40), rk = s.rake;
  P[0] = 0; P[1] = s.hipY + (J[1] - rig.hip); P[2] = 0.02;
  // 骨盆比靠背更往后倒，腰再慢慢直起来
  const p0 = -rk - 0.12;
  eul(L, p0, 0, 0); for (let q = 0; q < 9; q++) R[q] = L[q];
  chest.p = -rk + 0.03 + 0.008 * br; chest.y = A.hold * A.aimk * clamp((s.ay || 0) * 0.3, -0.45, 0.45); chest.r = 0;
  spineTo(p0, 0, 0, chest);
  const st = s.steer || 0, sk = A.hold * A.aimk, look0 = s.wheel ? clamp(-st * 0.35, -0.4, 0.4) : 0.35 * sm(0.4, 0.9, abs(sin(t * 0.13 + A.seed * 9))) * Math.sign(sin(t * 0.13 + A.seed * 9));
  const look = lerp(look0, clamp(s.ay || 0, -1.25, 1.25), sk);
  face(BI.neck, BI.spine3, chest.p * 0.45, look * 0.4, 0);
  face(BI.head, BI.neck, 0.03, look, 0);
  for (const sd of [1, -1]) {
    const o = sd > 0 ? BI.thighL : BI.thighR;
    hang(o, BI.pelvis);
    const driver = !!s.wheel, fz = driver ? (sd > 0 ? s.reach - 0.07 : s.reach) : s.reach - 0.12, pit = driver ? (sd > 0 ? -0.35 : -0.62) : -0.12;
    const fy = s.floor + rig.ankle + (driver && sd < 0 && !s.ride ? 0.045 : 0.0) - 0.02;
    if (s.ride) { legTo(sd, sd * 0.345, fy, 0.16, -0.02, -0.02, sd * 1.5, sd * 0.12); continue; }      // 骑在水上摩托上：两腿分开跨着坐
    legTo(sd, sd * (driver ? 0.12 : 0.105) - (driver ? 0.02 : 0), fy, fz, pit, pit, sd * (sd > 0 ? 0.22 : 0.12), sd * 0.08);
  }
  arms(s, st);
}
// 两只手：握着方向盘；乘客放在腿上
function arms(s, st) {
  for (const sd of [1, -1]) {
    const o = sd > 0 ? BI.clavL : BI.clavR;
    turn(o, BI.spine3, 0, 0, 0); hang(o + 1, o);
    if (s.wheel) {
      const [wx, wy, wz, tl] = s.wheel, a0 = s.ride ? 0 : 0.32, a = (sd > 0 ? a0 : PI - a0) + (s.ride ? 0 : clamp(st * 1.15, -0.85, 0.85)), r = (s.r || 0.185) / s.hs;
      const cu = cos(tl), su = sin(tl), ca = cos(a) * r, sa = sin(a) * r;
      // 握的位置，再退到手腕
      const gx = wx + ca, gy = wy + sa * cu, gz = wz + sa * su;
      ik(o + 1, o + 2, o + 3, gx + sd * 0.012, gy - 0.030, gz - 0.082, -sd * 0.55, 0.9, 0.25, -1);
      turn(o + 3, o + 2, -0.30, 0, sd * 0.10);
    } else {
      ik(o + 1, o + 2, o + 3, sd * 0.115, s.hipY + 0.115, 0.235, -sd * 0.45, 0.7, 0.45, -1);
      turn(o + 3, o + 2, 0.32, sd * 1.15, 0);
    }
  }
}

// 坐在车里、船上开枪：靠窗的那只手拿枪伸到窗外（开车的是左手，副驾是右手）；往另一边打就隔着车里打。船和敞篷车没有车窗，直接指过去
const PV = [0, 0, 0];
function sideArm(ch, A, s, car, stx) {
  const H = ch.wp.hold, sd = ch.seatSide > 0 ? 1 : -1, kick = ch.kick || 0, e = (ch.aimP || 0) + 0.045 * kick, ce = cos(e), sa = sin(s.ay), ca = cos(s.ay), k = min(1, A.hold * A.aimk * 1.15);
  set3(D_, sa * ce, sin(e), ca * ce); set3(U_, -sin(e) * sa, ce, -sin(e) * ca);
  const o = sd > 0 ? BI.clavL : BI.clavR, q = (o + 1) * 3, sx = P[q], sy = P[q + 1], sz = P[q + 2], r = 0.45 - 0.03 * kick;
  const out = car.isBoat || (car.t && car.t.style === 'roadster') ? 0 : sm(-0.62, -0.12, sa * sd), hw = ((car.t.wid / 2 - stx) + 0.03) / s.hs;
  O_[0] = lerp(sx + D_[0] * r, sd * hw + D_[0] * 0.08, out); O_[1] = lerp(sy + 0.03 + D_[1] * r, sy + 0.15 + D_[1] * 0.2, out); O_[2] = lerp(sz + D_[2] * r, sz + 0.17 + 0.17 * ca, out) - D_[2] * 0.02 * kick * out;
  const g = H.tilt, cg = cos(g), sg = sin(g);
  set3(V1, U_[1] * D_[2] - U_[2] * D_[1], U_[2] * D_[0] - U_[0] * D_[2], U_[0] * D_[1] - U_[1] * D_[0]);      // 枪的左边
  set3(V2, cg * D_[0] - sg * U_[0], cg * D_[1] - sg * U_[1], cg * D_[2] - sg * U_[2]);
  set3(PV, V1[0] * -sd, V1[1] * -sd, V1[2] * -sd);
  handAt(sd, O_, V2, PV, k, sd > 0 ? -0.5 : 0.5, 0.8, 0.15);
  const h = (o + 3) * 3; for (let i = 0; i < 3; i++) { GUN[i] = P[h + i] + V2[i] * GF + PV[i] * GP; GUN[3 + i] = V1[i]; GUN[6 + i] = U_[i]; GUN[9 + i] = D_[i]; }
}
// 武器的世界矩阵（按列；武器不跟着身高缩放）
function gunWorld(ch, m, hs) {
  const g = ch.gunM || (ch.gunM = new Float32Array(16)); g[15] = 1; ch.gunOn = true;
  for (let r = 0; r < 3; r++) {
    const a = m[r * 4], b = m[r * 4 + 1], c = m[r * 4 + 2];
    for (let q = 0; q < 3; q++) g[q * 4 + r] = (a * GUN[3 + q * 3] + b * GUN[4 + q * 3] + c * GUN[5 + q * 3]) / hs;
    g[12 + r] = a * GUN[0] + b * GUN[1] + c * GUN[2] + m[r * 4 + 3];
  }
}

const M0 = new Float64Array(12);
// 把姿势写进骨骼贴图：data 从 off 开始，每根骨头 3 个像素（矩阵的 3 行）
function write(data, off, m) {
  for (let i = 0; i < NB; i++) {
    const r = i * 9, w = W[i], jx = J[i * 3], jy = J[i * 3 + 1], jz = J[i * 3 + 2], px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
    for (let k = 0; k < 3; k++) {
      const a = m[k * 4], b = m[k * 4 + 1], c = m[k * 4 + 2], q = off + (i * 3 + k) * 4;
      const x = (a * R[r] + b * R[r + 3] + c * R[r + 6]) * w, y = a * R[r + 1] + b * R[r + 4] + c * R[r + 7], z = (a * R[r + 2] + b * R[r + 5] + c * R[r + 8]) * w;
      data[q] = x; data[q + 1] = y; data[q + 2] = z;
      data[q + 3] = a * px + b * py + c * pz + m[k * 4 + 3] - x * jx - y * jy - z * jz;
    }
  }
}

// 每种车的驾驶姿势：方向盘中心、倾角、地板高、靠背倾角（和 tools/blender/cars 里的建模数据一致）
const DRIVE = {
  sedan: { c: [0.37, 0.87, 0.31], tilt: 0.433, floor: 0.335, rake: 0.24 }, hatch: { c: [0.34, 0.92, 0.39], tilt: 0.45, floor: 0.385, rake: 0.22 },
  suv: { c: [0.40, 1.08, 0.42], tilt: 0.5, floor: 0.58, rake: 0.2 }, muscle: { c: [0.40, 0.86, 0.12], tilt: 0.4, floor: 0.30, rake: 0.3 },
  pickup: { c: [0.42, 1.18, 0.40], tilt: 0.55, floor: 0.64, rake: 0.18 }, van: { c: [0.46, 1.38, 1.52], tilt: 0.7, floor: 0.74, rake: 0.14 },
  sports: { c: [0.38, 0.74, 0.02], tilt: 0.35, floor: 0.24, rake: 0.40 }, gt: { c: [0.38, 0.75, -0.04], tilt: 0.35, floor: 0.24, rake: 0.36 },
  super: { c: [0.40, 0.66, 0.28], tilt: 0.45, floor: 0.20, rake: 0.46 }, roadster: { c: [0.36, 0.68, -0.02], tilt: 0.42, floor: 0.256, rake: 0.32 },
};
// 座椅上方到车顶内侧有多高（敞篷车没有顶）：在头的位置附近从车身网格里量一次，记在车型上
function headroom(model, st, rake) {
  if (model.headroom) return model.headroom;
  const g = model.body, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, zh = st.z + 0.05 - 0.62 * sin(rake);
  // 先挑出头顶上方那一小块的三角形，再细算
  const x0 = st.x - 0.071, x1 = st.x + 0.071, z0 = zh - 0.101, z1 = zh + 0.101, T = [];
  for (let i = 0; i < n; i += 3) {
    const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2, ax = p.getX(a), bx = p.getX(b), cx = p.getX(c);
    if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1)) continue;
    const az = p.getZ(a), bz = p.getZ(b), cz = p.getZ(c);
    if ((az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1)) continue;
    T.push(ax, p.getY(a), az, bx, p.getY(b), bz, cx, p.getY(c), cz);
  }
  let best = 1e9;
  for (const dx of [-0.07, 0.07]) for (const dz of [-0.1, 0, 0.1]) {
    const x = st.x + dx, z = zh + dz;
    let top = 0;
    for (let i = 0; i < T.length; i += 9) {
      const ax = T[i] - x, az = T[i + 2] - z, bx = T[i + 3] - x, bz = T[i + 5] - z, cx = T[i + 6] - x, cz = T[i + 8] - z;
      const u = bx * cz - bz * cx, v = cx * az - cz * ax, w = ax * bz - az * bx, s = u + v + w;
      if (!s || u * s < 0 || v * s < 0 || w * s < 0) continue;
      top = max(top, (u * T[i + 1] + v * T[i + 4] + w * T[i + 7]) / s);
    }
    if (top - st.y > 0.6) best = min(best, top - st.y - 0.03);
  }
  return (model.headroom = best);
}
// 载入以后每种车先量好，免得第一次看到有人坐在里面时卡一下
export const prepSeat = (model, style) => { if (model.seat && style !== 'roadster') headroom(model, model.seat, DRIVE[style] ? DRIVE[style].rake : 0.26); };
const seat_ = { hipY: 0, rake: 0, floor: 0, reach: 0, wheel: null, steer: 0, hs: 1, r: 0.185, ride: false }, wheel_ = [0, 0, 0, 0];

// 两只脚踩在哪（接地阴影用）：每只脚 [x, y, z, 朝向 x, 朝向 z, 离地多高]
export const FEET = new Float64Array(12);
function feet(m) {
  for (let k = 0; k < 2; k++) {
    const f = (k ? BI.footR : BI.footL) * 3, b = f + 3, o = k * 6;
    const x = (P[f] + P[b]) / 2, z = (P[f + 2] + P[b + 2]) / 2, dx = P[b] - P[f], dz = P[b + 2] - P[f + 2], l = Math.hypot(dx, dz) || 1;
    FEET[o] = m[0] * x + m[2] * z + m[3]; FEET[o + 1] = m[7]; FEET[o + 2] = m[8] * x + m[10] * z + m[11];
    FEET[o + 3] = (m[0] * dx + m[2] * dz) / l; FEET[o + 4] = (m[8] * dx + m[10] * dz) / l;
    FEET[o + 5] = max(0, min(P[b + 1] - rig.ballY, P[f + 1] - rig.ankle + 0.02));
  }
}

// 入口：算一个人的姿势，写进 data（Float32Array）从 off 开始的 66 个像素
export function poseChar(ch, body, data, off, t, dt) {
  rig = body.rig; J = rig.J;
  const A = ch.anim || (ch.anim = newAnim()), m = M0;
  let hs = ch.hs;
  const damp = r => 1 - Math.exp(-r * dt);
  const seated = ch.state === 'seated' && ch.car;
  // 平滑：速度、招手、腾空、伸手抓人
  A.v += ((seated ? 0 : ch.speed) - A.v) * damp(12);
  A.wave += ((ch.state === 'wave' ? 1 : 0) - A.wave) * damp(9);
  A.hands += ((ch.state === 'handsup' ? 1 : 0) - A.hands) * damp(11);
  A.air += ((!seated && !ch.grounded && ch.state !== 'down' ? 1 : 0) - A.air) * damp(11);
  A.grab += ((ch.state === 'chase' && ch.speed < 1 ? 1 : 0) - A.grab) * damp(9);
  A.down += ((ch.state === 'down' ? 1 : 0) - A.down) * damp(ch.state === 'down' ? 12 : 4);
  A.swim += ((ch.swim && !seated && ch.state !== 'down' ? 1 : 0) - A.swim) * damp(7);
  A.prone += ((ch.swim ? sm(0.5, 1.5, ch.speed) : 0) - A.prone) * damp(4);
  A.climb += ((ch.climbT !== undefined && ch.climbT < 1 ? 1 : 0) - A.climb) * damp(12);
  A.sos += ((ch.sos && ch.swim ? 1 : 0) - A.sos) * damp(6);
  A.haul += ((ch.haul && !seated && ch.state !== 'down' ? 1 : 0) - A.haul) * damp(9);
  A.cuff = (A.cuff || 0) + ((ch.cuff && !seated ? 1 : 0) - (A.cuff || 0)) * damp(9);
  A.hold += ((ch.wp && (!seated || (ch.aiming && ch.wp.side)) ? 1 : 0) - A.hold) * damp(16);
  A.aimk += ((ch.aiming ? 1 : 0) - A.aimk) * damp(ch.aiming ? 15 : 8);
  A.phk = (A.phk || 0) + ((ch.wp && ch.wp.id === 'phone' && !seated && ch.state !== 'down' ? 1 : 0) - (A.phk || 0)) * damp(7);
  A.fight += ((ch.fightT > 0 ? 1 : 0) - A.fight) * damp(9);
  A.relw += ((ch.rel > 0 && (ch.relN || ch.rel < 0.86) ? 1 : 0) - A.relw) * damp(12);
  if (ch.kick) ch.kick = ch.kick < 0.01 ? 0 : ch.kick * Math.exp(-13 * dt);
  ch.gunOn = false;
  A.crouch = ch.state !== 'down' && ch.fall && !ch.stiff ? Math.pow(sin(min(PI / 2, abs(ch.fall)) * 2), 0.8) || 0 : 0;
  A.duck = (A.duck || 0) + ((ch.duck && ch.state !== 'down' ? 1 : 0) - (A.duck || 0)) * damp(8); if (A.duck > 0.01) A.crouch = max(A.crouch, A.duck);      // 躲在掩体后面蹲着
  if (seated) {
    const car = ch.car, cm = car.mesh;
    cm.updateMatrix();
    // seatAt：坐在船上别的座位（x、y、z 是座位，h 是朝哪边，floor 是脚下的甲板）
    const sA = ch.seatAt, e = cm.matrix.elements, st = sA || (car.model && car.model.seat) || { x: 0.4, y: 0.57, z: -0.12 }, sd = sA ? -1 : ch.seatSide;
    const bt = car.isBoat ? car.t.helm : null, D = bt || DRIVE[car.t && car.t.style], x = sA ? sA.x : st.x * sd, z = st.z, s = seat_;
    s.r = (bt && bt.r) || 0.185; s.ride = !sA && !!(bt && bt.ride);
    s.rake = sA ? 0.12 : D ? D.rake : 0.26;
    s.hipY = 0.055 - 0.05 * s.rake;
    // 坐着从座椅到头顶约 0.90 米；头顶离车顶留 6 厘米：车顶低就先往下坐一点，再不够才把人缩小一点点
    const room = car.model && !car.isBoat && car.t.style !== 'roadster' ? headroom(car.model, st, s.rake) - 0.065 : 9, need = (s.hipY + 0.845 * cos(s.rake * 0.8)) * hs, slump = clamp(need - room, 0, 0.1);
    if (need - slump > room) hs *= max(0.9, room / (need - slump));
    const y = st.y - slump;
    for (let k = 0; k < 3; k++) { m[k * 4] = e[k] * hs; m[k * 4 + 1] = e[4 + k] * hs; m[k * 4 + 2] = e[8 + k] * hs; m[k * 4 + 3] = e[k] * x + e[4 + k] * y + e[8 + k] * z + e[12 + k]; }
    if (sA && sA.h) { const ca = cos(sA.h), sa = sin(sA.h); for (let k = 0; k < 3; k++) { const X = m[k * 4], Z = m[k * 4 + 2]; m[k * 4] = X * ca - Z * sa; m[k * 4 + 2] = X * sa + Z * ca; } }
    s.floor = ((sA ? sA.floor : D ? D.floor : st.y - 0.2) - y) / hs;
    // 腿伸多远：座椅越低腿越直
    s.reach = clamp(0.80 + s.floor * 0.55, 0.52, 0.74);
    s.steer = car.steer || 0; s.hs = hs; s.ay = wrap((ch.aimH ?? car.h) - car.h);
    s.wheel = null;
    if (sd > 0) {
      const c = D ? D.c : [st.x, st.y + 0.38, st.z + 0.42];
      wheel_[0] = bt ? (c[0] - x) / hs : 0; wheel_[1] = (c[1] - y) / hs; wheel_[2] = (c[2] - (D && !bt ? body0(car).z : st.z)) / hs; wheel_[3] = D ? D.tilt : 0.44;
      s.wheel = wheel_;
    }
    if (bt && bt.stand && !sA) {
      // 站着掌舵（帆船）
      const fl = bt.floor; for (let k = 0; k < 3; k++) m[k * 4 + 3] = e[k] * x + e[4 + k] * fl + e[8 + k] * z + e[12 + k];
      wheel_[1] = (bt.c[1] - fl) / hs; solve(ch, A, t, null); arms(s, s.steer * 0.6);
    } else solve(ch, A, t, s);
    if (A.hold > 0.02 && ch.wp && ch.wp.side) { sideArm(ch, A, s, car, st.x); if (A.hold > 0.35) gunWorld(ch, m, hs); }
  } else {
    // 游泳：身体往前趴，绕着胯转，胯刚好在水面下一点
    const pr = A.swim * A.prone, sway = A.swim * (1 - A.prone) * 0.16;
    const c = cos(ch.h) * hs, s = sin(ch.h) * hs, f = (ch.fall || 0) + pr * 1.36 + sway, cf = cos(f), sf = sin(f);
    // 根：Ry(朝向)·Rx(摔倒)
    m[0] = c; m[1] = s * sf; m[2] = s * cf; m[3] = ch.x;
    m[4] = 0; m[5] = cf * hs; m[6] = -sf * hs; m[7] = ch.y + abs(sin(ch.fall || 0)) * 0.13;
    m[8] = -s; m[9] = c * sf; m[10] = c * cf; m[11] = ch.z;
    if (pr + sway > 0.001) { const b = 0.93 * sf * A.swim; m[3] -= s * b; m[11] -= c * b; m[7] += (lerp(0.93, 1.18, pr) - 0.93 * cf) * A.swim; }
    solve(ch, A, t, null);
    feet(m);
    if (ch.wp && ch.wp.hold && q_.on && A.hold * (1 - A.swim) * (1 - A.climb) > 0.35) gunWorld(ch, m, hs);
  }
  // 手握多紧：方向盘、枪、棍子、拳头；跑步时松松地握着
  const cls = ch.wp && ch.wp.hold ? ch.wp.hold.cls : '', fist = A.fight > 0.4 || (ch.atk > 0 && ch.atkK !== 'throw'), idle = seated ? (seat_.wheel ? 0.9 : 0.12) : A.swim > 0.5 ? 0 : 0.14 + 0.45 * sm(2, 4.2, A.v), free = cls === 'throw' && ch.atkK === 'throw' && ch.atk > 0.52;
  const gh = seated ? A.hold * A.aimk : 0, gr = seated ? max(idle, ch.seatSide < 0 ? gh : 0) : max(idle, free ? 0 : A.hold * (cls === 'phone' ? 0.50 : 1), fist ? 1 : 0), gl = seated ? max(idle, ch.seatSide > 0 ? gh : 0) : max(idle, q_.wl * 0.9, fist && !hold2_(cls) ? 1 : 0), kg = damp(16);
  A.gr += (gr - A.gr) * kg; A.gl += (gl - A.gl) * kg; A.fold += ((!seated && (cls === 'bat' || cls === 'knife' || (fist && !cls)) ? 1 : 0) - A.fold) * kg;
  write(data, off, m);
}
const hold2_ = c => c === 'long' || c === 'launcher' || c === 'pistol';
// 建模时座椅的参考位置（车按车型长宽缩放过，方向盘跟着座椅走）
const SEAT0 = { sedan: -0.12, hatch: -0.04, suv: -0.02, muscle: -0.3, pickup: 0, van: 1.0, sports: -0.42, gt: -0.5, super: -0.28, roadster: -0.36 };
const body0 = car => ({ z: SEAT0[car.t.style] });
