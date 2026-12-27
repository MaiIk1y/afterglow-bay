// 能走进去的房间：碰撞、镜头和子弹的射线、视线、进出门的路线。纯数学，world.js 引用它；房间由 rooms.js 打开和关上。
// 每个房间是贴着外墙往里的一个长方体：局部坐标 X 沿着墙（屋里朝里看的左边是 0）、Y 往屋里（0 是玻璃）、Z 离地高。
// 房间记录的字段：ox oz 局部原点；ax az 是 X 方向，nx nz 是往屋里的方向；sw D H 宽、深、高；base 地面高；
//   d0 d1 门洞，w0 w1 hr 橱窗的左右和下沿；sol 家具 [{X0,X1,Y0,Y1,Z0,Z1}]；b 所在的那栋楼的碰撞盒（盒子的 rooms 里列着它）

export const ROOMS = [];
// 玩家正待着的家：不在街面上，摆在楼里真实的那一层。人在里面时，碰撞、镜头、子弹都只按这间屋子算
export const HOME = { o: null, rooms: [null], x0: 0, x1: 0, z0: 0, z1: 0, h: 0, y0: 0 };
export function inHome(x, z, y, pad = 0) {
  const m = HOME.o; if (!m || y < m.base - 1 || y > m.base + m.H + 0.2) return false;
  const dx = x - m.ox, dz = z - m.oz, X = dx * m.ax + dz * m.az, Y = dx * m.nx + dz * m.nz;
  return X > -pad && X < m.sw + pad && Y > -pad && Y < m.D + pad;
}
export const FLOOR = 0.02;       // 屋里的地板比人行道高这么多
const N = { nx: 0, nz: 0 };
export const NRM = N;

export function roomOf(x, z, pad = 0) {
  for (const m of ROOMS) {
    const dx = x - m.ox, dz = z - m.oz, X = dx * m.ax + dz * m.az, Y = dx * m.nx + dz * m.nz;
    if (X > -pad && X < m.sw + pad && Y > -pad && Y < m.D + pad) return m;
  }
  return null;
}
export const toLocal = (m, x, z) => { const dx = x - m.ox, dz = z - m.oz; return [dx * m.ax + dz * m.az, dx * m.nx + dz * m.nz]; };
export const toWorld = (m, X, Y) => [m.ox + m.ax * X + m.nx * Y, m.oz + m.az * X + m.nz * Y];

// 屋里的地面高度；不在屋里返回 0
export function roomFloor(x, z, y) {
  for (const m of ROOMS) {
    if (y > m.base + m.H || y < m.base - 1) continue;
    const dx = x - m.ox, dz = z - m.oz, X = dx * m.ax + dz * m.az, Y = dx * m.nx + dz * m.nz;
    if (X > 0 && X < m.sw && Y > 0 && Y < m.D) return m.base + FLOOR;
  }
  return 0;
}

// 人在屋里、门口：代替整栋楼的碰撞盒。返回推开的距离；跟房间没关系返回 −1
export function roomCircle(b, p, r, y) {
  for (const m of b.rooms) {
    if (y > m.base + m.H || y < m.base - 1) continue;
    const dx = p.x - m.ox, dz = p.z - m.oz;
    let X = dx * m.ax + dz * m.az, Y = dx * m.nx + dz * m.nz;
    if (X < 0 || X > m.sw || Y > m.D || Y < -r || (Y <= 0 && (X < m.d0 - 0.3 || X > m.d1 + 0.3))) continue;
    const X0 = X, Y0 = Y, q = Math.min(r, 0.3);
    for (const s of m.sol) {
      if (s.Z1 < 0.3 || s.Z0 > 1.7) continue;
      const cx = X < s.X0 ? s.X0 : X > s.X1 ? s.X1 : X, cy = Y < s.Y0 ? s.Y0 : Y > s.Y1 ? s.Y1 : Y, ex = X - cx, ey = Y - cy, d2 = ex * ex + ey * ey;
      if (d2 >= q * q) continue;
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (q - d) / d; X += ex * k; Y += ey * k; }
      else {
        // 圆心跑到家具里面了：从最近的一边出去（出去的那边得在屋里）
        const a = X - s.X0, c = s.X1 - X, e = Y - s.Y0, f = s.Y1 - Y;
        const A = s.X0 - q > 0 ? a : 9, C = s.X1 + q < m.sw ? c : 9, E = s.door || s.Y0 - q > 0.6 ? e : 9, F = s.Y1 + q < m.D ? f : 9, k = Math.min(A, C, E, F);
        if (k === 9) continue;
        if (k === E) Y = s.Y0 - q; else if (k === F) Y = s.Y1 + q; else if (k === A) X = s.X0 - q; else X = s.X1 + q;
      }
    }
    X = X < q ? q : X > m.sw - q ? m.sw - q : X; if (Y > m.D - q) Y = m.D - q;
    const ex = X - X0, ey = Y - Y0, pen = Math.hypot(ex, ey);
    if (pen < 1e-6) return 0;
    p.x += m.ax * ex + m.nx * ey; p.z += m.az * ex + m.nz * ey;
    N.nx = (m.ax * ex + m.nx * ey) / pen; N.nz = (m.az * ex + m.nz * ey) / pen;
    return pen;
  }
  return -1;
}

// 正面的墙在 (X, Z) 这里是不是洞：镜头只能从开着的门过，子弹玻璃也能过
const hole = (m, X, Z, cam) => cam ? X > m.d0 + 0.08 && X < m.d1 - 0.08 && Z < 2.12 && m.open > 0.5
  : X > m.w0 && X < m.w1 && Z < 3.0 && (Z > m.hr || (X > m.d0 && X < m.d1));

// 名车馆（hall）：整栋楼就是一间屋，正面、两边前半截（Y < GY）都是玻璃，镜头和子弹都能过。返回从外面碰到玻璃的距离，碰到别处返回 −1
function hallIn(m, X, Y, Z, u, v, w) {
  let t = 0, k = -1;
  for (const [o, d, hi, i] of [[X, u, m.sw, 0], [Y, v, m.D, 2], [Z, w, m.H, 1]]) {
    if (o >= 0 && o <= hi) continue;
    if (i === 1 && o < 0 && o > -1) continue;
    if (Math.abs(d) < 1e-9) return -1;
    const e = ((o < 0 ? 0 : hi) - o) / d; if (e < 0) return -1;
    if (e > t) { t = e; k = i; }
  }
  const x = X + u * t, y = Y + v * t, z = Z + w * t;
  return x < -1e-6 || x > m.sw + 1e-6 || y < -1e-6 || y > m.D + 1e-6 || z > m.H || !(k === 2 ? v > 0 : k === 0 && y < m.GY) ? -1 : t;
}
const doorway = (m, x, z) => x > m.d0 && x < m.d1 && z < (m.hall ? 2.8 : 2.2) && m.open > 0.5;

// 射线碰到有房间的楼：返回碰到东西的距离；直直穿出去、什么也没碰到返回 maxT；跟房间没关系返回 −1（按整栋楼算）
// out：nx ny nz 法线（可以不给）；out.glass 记下穿过玻璃的地方离起点多远
export function roomRay(b, ox, oy, oz, dx, dy, dz, maxT, cam, out) {
  for (const m of b.rooms) {
    const rx = ox - m.ox, rz = oz - m.oz, X = rx * m.ax + rz * m.az, Y = rx * m.nx + rz * m.nz, Z = oy - m.base;
    const u = dx * m.ax + dz * m.az, v = dx * m.nx + dz * m.nz;
    const inside = X > 0 && X < m.sw && Y > 0 && Y < m.D && Z > -0.3 && Z < m.H;
    let t0 = 0;
    if (!inside && m.hall) {
      t0 = hallIn(m, X, Y, Z, u, v, dy);
      if (t0 < 0 || t0 > maxT) continue;
      if (out && !(v > 0 && Y + v * t0 < 0.01 && doorway(m, X + u * t0, Z + dy * t0))) out.glass = t0;
    } else if (!inside) {
      if (Y > 0 || v < 1e-6) continue;
      t0 = -Y / v;
      if (t0 > maxT) continue;
      const hx = X + u * t0, hz = Z + dy * t0;
      if (hx < 0 || hx > m.sw || !hole(m, hx, hz, cam)) continue;
      if (out && !doorway(m, hx, hz)) out.glass = t0;
    }
    // 从里面碰到哪面墙
    const tx = u > 1e-9 ? (m.sw - X) / u : u < -1e-9 ? -X / u : 1e9, ty = v > 1e-9 ? (m.D - Y) / v : v < -1e-9 ? -Y / v : 1e9, tz = dy > 1e-9 ? (m.H - Z) / dy : dy < -1e-9 ? -Z / dy : 1e9;
    let te = Math.min(tx, ty, tz), k = te === tx ? 0 : te === ty ? 2 : 1, free = false, sg = k === 0 ? (u > 0 ? -1 : 1) : k === 2 ? (v > 0 ? -1 : 1) : dy > 0 ? -1 : 1;
    if (m.hall ? (k === 2 && v < 0) || (k === 0 && Y + v * te < m.GY) : k === 2 && v < 0) {
      const hx = X + u * te, hz = Z + dy * te;
      if (m.hall || hole(m, hx, hz, cam)) { free = true; if (out && te < maxT && !(k === 2 && doorway(m, hx, hz))) out.glass = te; }
    }
    let best = Math.min(te, maxT), hit = !free && te <= maxT;
    for (const s of m.sol) {
      if (cam ? s.Z1 < 1.3 || s.glass : s.door) continue;
      let a = t0, c = best, ax = -1, g = 0;
      const sl = (o, d, lo, hi, i) => {
        if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
        let e = (lo - o) / d, f = (hi - o) / d, q = -1;
        if (e > f) { const w = e; e = f; f = w; q = 1; }
        if (e > a) { a = e; ax = i; g = q; }
        if (f < c) c = f;
        return a <= c;
      };
      if (!sl(X, u, s.X0, s.X1, 0) || !sl(Y, v, s.Y0, s.Y1, 2) || !sl(Z, dy, s.Z0, s.Z1, 1) || ax < 0 || a >= best) continue;
      best = a; hit = true; k = ax; sg = g;
    }
    if (!hit) return maxT;
    if (out) {
      if (k === 1) { out.nx = out.nz = 0; out.ny = sg; }
      else if (k === 0) { out.nx = m.ax * sg; out.nz = m.az * sg; out.ny = 0; }
      else { out.nx = m.nx * sg; out.nz = m.nz * sg; out.ny = 0; }
    }
    return best;
  }
  return -1;
}

// 看不看得见：两头有一头在屋里时，要从橱窗或门看过去。返回 null 按平时算；false 挡住；true 看得见；数组是换过的两头
export function roomSight(x1, z1, x2, z2) {
  if (!ROOMS.length) return null;
  const a = roomOf(x1, z1), b = roomOf(x2, z2);
  if (!a && !b) return null;
  if ((a && a.home) || (b && b.home)) return a === b;      // 自己家里，外面的人看不见
  if (a === b) return true;
  const out = (m, x, z, tx, tz) => {
    const [X, Y] = toLocal(m, x, z), [U, V] = toLocal(m, tx, tz);
    if (m.hall) {
      // 从哪一面出去的：正面、两边前半截是玻璃
      const u = U - X, v = V - Y, f = Math.min(u > 0 ? (m.sw - X) / u : u < 0 ? -X / u : 9, v > 0 ? (m.D - Y) / v : v < 0 ? -Y / v : 9), g = f + 0.4 / (Math.hypot(u, v) || 1);
      return Y + v * f < m.GY ? toWorld(m, X + u * g, Y + v * g) : null;
    }
    if (V >= -0.05) return null;
    const f = Y / (Y - V), c = X + (U - X) * f;
    return c > m.w0 && c < m.w1 ? toWorld(m, c + (U - X) * 0.02, -0.4) : null;
  };
  let p = [x1, z1], q = [x2, z2];
  if (a) { p = out(a, x1, z1, x2, z2); if (!p) return false; }
  if (b) { q = out(b, x2, z2, x1, z1); if (!q) return false; }
  return [p[0], p[1], q[0], q[1]];
}

// 从 (x,z) 走到 (tx,tz)，一头在屋里一头在外面：先走到门口。返回眼下该往哪走，不用绕返回 null
export function roomRoute(x, z, tx, tz) {
  if (!ROOMS.length) return null;
  const a = roomOf(x, z), b = roomOf(tx, tz);
  if (a === b || (a && a.home) || (b && b.home)) return null;
  const m = a || b, c = (m.d0 + m.d1) / 2, [X, Y] = toLocal(m, x, z), off = Math.abs(X - c);
  if (m.hall) {
    // 中间有转盘：从旁边绕
    const s = c + (X > c ? 3.75 : -3.75);
    if (a) return toWorld(m, Y > 6.6 ? s : c, Y > 11.9 ? 11.5 : Y > 6.6 ? 6.2 : Y > 1.35 || (Y > 0.75 && off > 0.25) ? 1.15 : -1.3);
    return toWorld(m, c, Y < -1.6 || (Y < 0 && off > 0.3) ? -1.1 : 1.6);
  }
  if (a) return toWorld(m, c, Y > 1.35 || (Y > 0.75 && off > 0.25) ? 1.15 : -1.2);
  return toWorld(m, c, Y < -1.5 || (Y < 0 && off > 0.3) ? -1.0 : 1.4);
}
