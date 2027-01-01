// 路面网格：每条路一条带子（从这头路口外沿铺到那头路口外沿），每个路口铺一块凸多边形，断头路尽头铺一块圆形回车场。
// 标线都在 roadMat 的着色器里按每个点的横向位置、离路口的距离画，所以这里只管把这些数写进顶点。
import { CHUNKS } from './geo.js';
import { roadMat } from './materials.js';
import { hull, corners, PADS, fineAt, stations } from './hillroad.js';
const T = window.THREE;

const KIND = { street: 0, avenue: 1, freeway: 2, ramp: 3, hill: 4, rural: 5 };
const CROSS = new Set(['street', 'avenue', 'hill']);   // 这几种路在路口画斑马线
const CH = 192, LIFT = 0.02;

class Buf {
  constructor() { this.P = []; this.N = []; this.R = []; this.K = []; this.I = []; this.n = 0; }
  v(x, y, z, nx, ny, nz, r, k) {
    this.P.push(x, y, z); this.N.push(nx, ny, nz); this.R.push(r[0], r[1], r[2], r[3]); this.K.push(k[0], k[1], k[2], k[3]);
    return this.n++;
  }
  // 三角形一律朝上（从上往下看逆时针）
  tri(a, b, c) {
    const P = this.P;
    const ny = (P[b * 3 + 2] - P[a * 3 + 2]) * (P[c * 3] - P[a * 3]) - (P[b * 3] - P[a * 3]) * (P[c * 3 + 2] - P[a * 3 + 2]);
    if (ny >= 0) this.I.push(a, b, c); else this.I.push(a, c, b);
  }
  mesh(mat) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.N, 3));
    g.setAttribute('aRd', new T.Float32BufferAttribute(this.R, 4));
    g.setAttribute('aRk', new T.Float32BufferAttribute(this.K, 4));
    g.setIndex(this.I);
    g.computeBoundingSphere();
    const m = new T.Mesh(g, mat);
    m.receiveShadow = true;
    return m;
  }
}

export function buildRoadMeshes(scene, net) {
  const mat = roadMat();
  // 匝道和主线在分流、合流处叠在一起：匝道的路面往后推一点，让主线的路面和标线盖在上面
  const matR = roadMat();
  matR.polygonOffset = true; matR.polygonOffsetFactor = 1; matR.polygonOffsetUnits = 2;
  const chunks = new Map(), chunksR = new Map();
  const at = (x, z, ramp) => {
    const k = Math.floor(x / CH) + ',' + Math.floor(z / CH), M = ramp ? chunksR : chunks;
    let b = M.get(k);
    if (!b) M.set(k, (b = new Buf()));
    return b;
  };

  // ---- 路段（河道里的维修通道就是渠底和坡道的混凝土本身，channel.js 画，这里不画） ----
  for (const e of net.edges) {
    if (e.kind === 'channel') continue;
    const u0 = e.ra, u1 = e.len - e.rb;
    if (u1 - u0 < 0.3) continue;
    const mid = net.pointAt(e, (u0 + u1) / 2);
    const B = at(mid.x, mid.z, e.kind === 'ramp');
    const fl = (net.nodes[e.a].junc ? 1 : 0) | (net.nodes[e.b].junc ? 2 : 0) | (e.oneway ? 4 : 0) | (CROSS.has(e.kind) ? 8 : 0);
    // 快速路、匝道没有路边停车，那一位存路灯的相位（freeway.js 排的灯）；桥上也不画停车格
    const st = e.kind === 'ramp' ? 40 : 45;
    const ph = e.lampPh !== undefined ? ((((e.ra + e.lampPh) % st) + st) % st) : e.bridge ? 0 : e.park || 0;
    const K = [KIND[e.kind] ?? 0, fl, ph, e.edge || 0];
    // 山里的路（e.fine）：弯道上把带子切细
    const S = e.fine ? stations(u0, u1, 1.5).slice(0, -1).map(u => [u, -1]) : [[u0, -1]];
    if (!e.fine) for (let k = 1; k < e.pts.length - 1; k++) if (e.cum[k] > u0 + 0.05 && e.cum[k] < u1 - 0.05) S.push([e.cum[k], k]);
    S.push([u1, -1]);
    let pl = -1, pr = -1;
    for (const [u, kv] of S) {
      const P = e.fine ? fineAt(e, u) : net.pointAt(e, u);
      let nx = -P.tz, nz = P.tx;
      if (kv >= 0) { nx = e.nx[kv]; nz = e.nz[kv]; }
      // 坡道的法线：横向 × 切向
      const k = P.k, ty = e.fine ? P.ty : (e.pts[k + 1][1] - e.pts[k][1]) / (e.cum[k + 1] - e.cum[k] || 1);
      let gx = -nz * ty, gy = nz * P.tx - nx * P.tz, gz = nx * ty;
      const gl = Math.hypot(gx, gy, gz) || 1;
      gx /= gl; gy /= gl; gz /= gl;
      const r = [0, u - e.ra, e.len - e.rb - u, e.hw];
      r[0] = -e.hw;
      const l = B.v(P.x - nx * e.hw, P.y + LIFT, P.z - nz * e.hw, gx, gy, gz, r, K);
      r[0] = e.hw;
      const rr = B.v(P.x + nx * e.hw, P.y + LIFT, P.z + nz * e.hw, gx, gy, gz, r, K);
      if (pl >= 0) { B.tri(pl, pr, rr); B.tri(pl, rr, l); }
      pl = l; pr = rr;
    }
  }

  // ---- 路口铺面：各条路在路口外沿的两个角、在节点处的两个角，取凸包 ----
  const PAD = [6, 0, 0, 0], PR = [0, 100, 100, 100];
  // 山上的路口：几条路的坡度不一样，铺面切细了按 hillroad.js 算好的高度起伏
  const hillPad = (B, pad) => {
    const h = pad.h, put = (x, z) => { const a = (pad.y(x + 0.4, z) - pad.y(x - 0.4, z)) / 0.8, b = (pad.y(x, z + 0.4) - pad.y(x, z - 0.4)) / 0.8, l = Math.hypot(a, 1, b); return B.v(x, pad.y(x, z) + LIFT, z, -a / l, 1 / l, -b / l, PR, PAD); };
    let cx = 0, cz = 0; for (const q of h) { cx += q[0] / h.length; cz += q[1] / h.length; }
    for (let i = 0; i < h.length; i++) {
      const p = h[i], q = h[(i + 1) % h.length], n = Math.max(1, Math.ceil(Math.max(Math.hypot(p[0] - cx, p[1] - cz), Math.hypot(q[0] - cx, q[1] - cz), Math.hypot(p[0] - q[0], p[1] - q[1])) / 1.3)), row = [];
      for (let a = 0; a <= n; a++) { row.push([]); for (let b = 0; b <= a; b++) { const u = a / n, v = a ? b / a : 0; row[a].push(put(cx + ((p[0] + (q[0] - p[0]) * v) - cx) * u, cz + ((p[1] + (q[1] - p[1]) * v) - cz) * u)); } }
      for (let a = 0; a < n; a++) for (let b = 0; b <= a; b++) { B.tri(row[a][b], row[a + 1][b], row[a + 1][b + 1]); if (b < a) B.tri(row[a][b], row[a + 1][b + 1], row[a][b + 1]); }
    }
  };
  for (const nd of net.nodes) {
    if (!nd.junc) continue;
    const h = hull(corners(net, nd));
    if (h.length < 3) continue;
    const B = at(nd.x, nd.z), i0 = B.n;
    if (PADS.has(nd.id)) { hillPad(B, PADS.get(nd.id)); continue; }
    for (const q of h) B.v(q[0], nd.y + LIFT, q[1], 0, 1, 0, PR, PAD);
    for (let k = 1; k < h.length - 1; k++) B.tri(i0, i0 + k, i0 + k + 1);
  }

  for (const [M, mt] of [[chunks, mat], [chunksR, matR]]) for (const B of M.values()) {
    const m = B.mesh(mt);
    scene.add(m);
    CHUNKS.push(m);
  }

  // ---- 断头路的回车场（和路面重叠的地方让路面盖在上面） ----
  const matD = roadMat();
  matD.polygonOffset = true; matD.polygonOffsetFactor = 1; matD.polygonOffsetUnits = 2;
  for (const nd of net.nodes) {
    if (!nd.bulb) continue;
    const { x: cx, z: cz, r: rad } = nd.bulb, y = nd.y + LIFT;
    const B = new Buf(), i0 = B.v(cx, y, cz, 0, 1, 0, PR, PAD);
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      B.v(cx + Math.cos(a) * rad, y, cz + Math.sin(a) * rad, 0, 1, 0, PR, PAD);
    }
    for (let k = 0; k < 28; k++) B.tri(i0, i0 + 1 + k, i0 + 1 + ((k + 1) % 28));
    scene.add(B.mesh(matD));
  }
}
