// 道路网：路口是节点，路段是边（带高度的折线，可以弯、可以上坡、可以是高架）。
// 车流、警察、导航、任务、小地图都在这张图上找路。
// 方向约定：dir = +1 表示从 a 开到 b，dir = -1 表示从 b 开到 a；u 是从 a 量起的路程，t 是按行驶方向量起的路程。
// 朝向 h = atan2(dx, dz)（和车的朝向一致），右转时 h 变小。
const CELL = 24;
// 断头路尽头的回车圆：车道中心绕着它转的半径
export const BULB_R = 7;
const TAU = Math.PI * 2;
const wrap = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

export let NET = null;
export function setNet(n) { NET = n; }

// 小顶堆（Dijkstra 用）
class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] <= key) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v, top = v[0], last = k.length - 1;
    const lk = k[last], lv = v[last];
    k.pop(); v.pop();
    if (last > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= last) break;
        if (c + 1 < last && k[c + 1] < k[c]) c++;
        if (k[c] >= lk) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

export class RoadNet {
  constructor() {
    this.nodes = []; this.edges = [];
    this.grid = new Map();
    this.fields = new Map();
    this.q = 0;
  }
  node(x, z, y = 0, o = {}) {
    const n = Object.assign({ id: this.nodes.length, x, y, z, edges: [] }, o);
    this.nodes.push(n);
    return n.id;
  }
  // prof：断面（city.js 的 PROFILE），o 里可以给 pts（折线，[[x, y, z], ...]，首尾要和两个节点重合）和别的标记
  edge(a, b, prof, o = {}) {
    const A = this.nodes[a], B = this.nodes[b];
    const e = Object.assign({ id: this.edges.length, a, b, oneway: false }, prof, o);
    e.pts = o.pts || [[A.x, A.y, A.z], [B.x, B.y, B.z]];
    this.edges.push(e);
    A.edges.push(e.id); B.edges.push(e.id);
    return e.id;
  }

  finalize() {
    for (const e of this.edges) {
      const p = e.pts, n = p.length;
      e.cum = new Float64Array(n);
      e.vmax = new Float32Array(n).fill(99);
      for (let k = 1; k < n; k++) e.cum[k] = e.cum[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][2] - p[k - 1][2]);
      e.len = e.cum[n - 1];
      // 每个折点的法线（a→b 方向的右侧，折点处取两段的平均）和弯道限速（按转角估算半径）
      e.nx = new Float32Array(n); e.nz = new Float32Array(n);
      for (let k = 0; k < n; k++) {
        const k0 = Math.max(0, k - 1), k1 = Math.min(n - 1, k + 1);
        let dx = p[k1][0] - p[k0][0], dz = p[k1][2] - p[k0][2];
        const L = Math.hypot(dx, dz) || 1;
        dx /= L; dz /= L;
        e.nx[k] = -dz; e.nz[k] = dx;
        if (k > 0 && k < n - 1) {
          const ax = p[k][0] - p[k - 1][0], az = p[k][2] - p[k - 1][2], bx = p[k + 1][0] - p[k][0], bz = p[k + 1][2] - p[k][2];
          const la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1;
          const ang = Math.acos(Math.max(-1, Math.min(1, (ax * bx + az * bz) / (la * lb))));
          const R = ang > 1e-3 ? (la + lb) * 0.5 / ang : 1e4;
          e.vmax[k] = Math.min(99, Math.sqrt(5.5 * R));
        }
      }
      // 节点处离开节点的方向（a 端沿 a→b，b 端沿 b→a）
      const d0x = p[1][0] - p[0][0], d0z = p[1][2] - p[0][2], l0 = Math.hypot(d0x, d0z) || 1;
      const d1x = p[n - 2][0] - p[n - 1][0], d1z = p[n - 2][2] - p[n - 1][2], l1 = Math.hypot(d1x, d1z) || 1;
      e.ua = [d0x / l0, d0z / l0]; e.ub = [d1x / l1, d1z / l1];
      e.ra = 0; e.rb = 0; e.ca = 0; e.cb = 0;
      // 找路的代价：河道维修通道算三倍（除非目的地就在河道里，没人愿意绕下去）
      e.cm = e.kind === 'channel' ? 3 : 1;
      e.w = e.len * e.cm;
      for (let k = 0; k < n - 1; k++) this.index(e, k);
    }
    // 路口：三条以上的路相交，或者两条路拐了个大弯，就要铺路口、画斑马线，进路口的车道线从路口外边开始
    for (const nd of this.nodes) {
      const ends = nd.edges.map(id => {
        const e = this.edges[id];
        return e.a === nd.id ? { e, end: 'a', u: e.ua } : { e, end: 'b', u: e.ub };
      });
      nd.deg = ends.length;
      nd.junc = false;
      // 快速路上匝道分流、合流的地方不是路口：路面连着铺，没有停止线
      if (nd.merge) continue;
      if (ends.length >= 3) nd.junc = true;
      else if (ends.length === 2) {
        const c = ends[0].u[0] * ends[1].u[0] + ends[0].u[1] * ends[1].u[1];
        nd.junc = c > -0.86;   // 两条路的夹角小于 150° 才算拐弯路口，接近一条直线就直接连上
      }
      // 路边开出去的车道口（河道维修坡道）：不算路口（路面、标线不断开），但拐进拐出的车照样按路口留出转弯的地方（ca / cb）
      const drive = !!nd.drive;
      if (drive) nd.junc = false;
      else if (!nd.junc) continue;
      for (const a of ends) {
        let r = 0;
        for (const b of ends) {
          if (a === b) continue;
          const c = Math.max(-1, Math.min(1, a.u[0] * b.u[0] + a.u[1] * b.u[1]));
          if (c < -0.94) continue;   // 正对面的路不挡
          const s = Math.sqrt(1 - c * c);
          const t = s < 0.17 ? 40 : (b.e.hw + a.e.hw * Math.abs(c)) / s;
          r = Math.max(r, Math.min(40, t));
        }
        const k = drive ? (a.end === 'a' ? 'ca' : 'cb') : (a.end === 'a' ? 'ra' : 'rb');
        a.e[k] = Math.min(r, a.e.len * 0.45);
      }
    }
    // 断头路：圆心在路尽头再往前一点，让靠右的车道正好切进这个圆，绕一圈从另一边开回来
    for (const nd of this.nodes) {
      if (nd.deg !== 1) continue;
      const e = this.edges[nd.edges[0]], u = e.a === nd.id ? e.ua : e.ub;
      const lo = e.lanes[0] || 0, c = Math.sqrt(BULB_R * BULB_R - lo * lo);
      nd.bulb = { x: nd.x - u[0] * c, z: nd.z - u[1] * c, r: BULB_R + 3.2, lo };
    }
  }

  index(e, k) {
    const p0 = e.pts[k], p1 = e.pts[k + 1], m = e.hw + 2;
    const x0 = Math.floor((Math.min(p0[0], p1[0]) - m) / CELL), x1 = Math.floor((Math.max(p0[0], p1[0]) + m) / CELL);
    const z0 = Math.floor((Math.min(p0[2], p1[2]) - m) / CELL), z1 = Math.floor((Math.max(p0[2], p1[2]) + m) / CELL);
    const seg = { e, k };
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const key = cx * 65536 + cz;
      let a = this.grid.get(key);
      if (!a) this.grid.set(key, (a = []));
      a.push(seg);
    }
  }

  // 一个点到某段路的投影
  project(e, k, x, z) {
    const p0 = e.pts[k], p1 = e.pts[k + 1];
    const dx = p1[0] - p0[0], dz = p1[2] - p0[2], L2 = dx * dx + dz * dz || 1;
    let t = ((x - p0[0]) * dx + (z - p0[2]) * dz) / L2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = p0[0] + dx * t, pz = p0[2] + dz * t, py = p0[1] + (p1[1] - p0[1]) * t;
    const L = Math.sqrt(L2);
    // 有符号的横向距离：a→b 方向右侧为正
    const lat = ((x - px) * -dz + (z - pz) * dx) / L;
    return { px, py, pz, t, lat, d: Math.hypot(x - px, z - pz), u: e.cum[k] + t * L };
  }

  // 离 (x, z) 最近的路。o.y：只找路面高度和它差不多的（高架上下分得开）；o.ok(e)：筛选
  nearest(x, z, maxD = 30, o = {}) {
    let best = null, bd = maxD;
    const test = seg => {
      const e = seg.e;
      if (o.ok && !o.ok(e)) return;
      const r = this.project(e, seg.k, x, z);
      if (r.d >= bd) return;
      // 高架桥面和匝道：点得就在桥面上（差 1.6 米以内），桥下的点不算在桥上
      if (o.y !== undefined && Math.abs(r.py - o.y) > (e.deck ? 1.6 : o.dy || 3.5)) return;
      bd = r.d;
      best = { e, k: seg.k, u: r.u, lat: r.lat, d: r.d, x: r.px, y: r.py, z: r.pz };
    };
    if (maxD <= 72) {
      const q = ++this.q;
      const c0 = Math.floor((x - maxD) / CELL), c1 = Math.floor((x + maxD) / CELL);
      const r0 = Math.floor((z - maxD) / CELL), r1 = Math.floor((z + maxD) / CELL);
      for (let cx = c0; cx <= c1; cx++) for (let cz = r0; cz <= r1; cz++) {
        const a = this.grid.get(cx * 65536 + cz);
        if (a) for (const s of a) if (s.q !== q) { s.q = q; test(s); }
      }
    } else {
      for (const e of this.edges) for (let k = 0; k < e.pts.length - 1; k++) test({ e, k });
    }
    return best;
  }

  // 路上 u 处的点：位置、高度、a→b 方向的单位切线
  pointAt(e, u) {
    const c = e.cum, p = e.pts, n = p.length;
    if (u <= 0) u = 0; else if (u >= e.len) u = e.len;
    let k = 0;
    if (n > 2) { let lo = 0, hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= u) lo = m; else hi = m; } k = lo; }
    const sl = c[k + 1] - c[k] || 1, f = (u - c[k]) / sl;
    const a = p[k], b = p[k + 1];
    return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, z: a[2] + (b[2] - a[2]) * f, tx: (b[0] - a[0]) / sl, tz: (b[2] - a[2]) / sl, k };
  }
  // 按行驶方向量的路程 t 处、右侧偏 lo 米的点（带朝向 h）
  lanePt(e, dir, t, lo) {
    const P = this.pointAt(e, dir > 0 ? t : e.len - t);
    const tx = P.tx * dir, tz = P.tz * dir;
    return { x: P.x - tz * lo, y: P.y, z: P.z + tx * lo, h: Math.atan2(tx, tz), tx, tz };
  }
  // 折点 k 处、行驶方向右侧偏 lo 米（用折点的平均法线）
  vertexLane(e, k, dir, lo) {
    const p = e.pts[k];
    return { x: p[0] + e.nx[k] * lo * dir, y: p[1], z: p[2] + e.nz[k] * lo * dir };
  }
  // 车道偏移：双向路是行驶方向右侧第 li 条车道；单行路按路自己的车道表
  laneOff(e, li) {
    const L = e.lanes;
    return L[Math.min(li, L.length - 1)];
  }
  // 路口处车道线离节点多远（停止线前）
  clear(e, atA) {
    const nd = this.nodes[atA ? e.a : e.b];
    if (nd.junc) return (atA ? e.ra : e.rb) + 1.5;
    if (nd.drive) return (atA ? e.ca : e.cb) + 1.5;
    return 0;
  }
  // 节点处离开这条路的方向（行驶方向）
  heading(e, dir, atStart) {
    // atStart：在这段行程的起点（离开节点）；否则在终点（到达节点）
    let ux, uz;
    if (atStart) [ux, uz] = dir > 0 ? e.ua : e.ub;
    else { const u = dir > 0 ? e.ub : e.ua; ux = -u[0]; uz = -u[1]; }
    return Math.atan2(ux, uz);
  }
  // 从 inE（方向 inDir）开到节点 nid 以后能走哪些路：{ e, dir, turn }（turn < 0 右转，> 0 左转）
  exits(nid, inE, inDir) {
    const out = [], nd = this.nodes[nid];
    const hIn = inE ? this.heading(inE, inDir, false) : null;
    for (const id of nd.edges) {
      const e = this.edges[id];
      const dir = e.a === nid ? 1 : -1;
      if (e.oneway && dir < 0) continue;
      if (inE && e === inE && dir === -inDir) continue;
      const turn = hIn === null ? 0 : wrap(this.heading(e, dir, true) - hIn);
      if (Math.abs(turn) > 2.62) continue;
      out.push({ e, dir, turn });
    }
    return out;
  }
  far(e, dir) { return dir > 0 ? e.b : e.a; }

  // 有向路段编号：e.id*2 是 a→b，e.id*2+1 是 b→a
  dirId(e, dir) { return e.id * 2 + (dir < 0 ? 1 : 0); }
  // 每条有向路段开完以后能接着开哪些（规则和 exits 一样：单行只能顺着、不原路掉头、不急转超过 150°，
  // 所以快速路汇合点上不会从匝道直接掉头到对面车道）
  turns() {
    if (this.succ) return;
    const n = this.edges.length * 2;
    this.succ = new Array(n).fill(null).map(() => []);
    this.pred = new Array(n).fill(null).map(() => []);
    for (const e of this.edges) for (const dir of [1, -1]) {
      if (e.oneway && dir < 0) continue;
      const d = this.dirId(e, dir);
      for (const o of this.exits(this.far(e, dir), e, dir)) {
        const z = this.dirId(o.e, o.dir);
        this.succ[d].push(z); this.pred[z].push(d);
      }
    }
  }
  // 去目标还要开多远的表（反向 Dijkstra，按有向路段算），结果缓存起来：
  // F[有向路段] = 从这段路的起点开进去，一直开到目标的路程（按代价算：河道维修通道一米算三米）。
  // target：节点编号；或者 { e, u, dirs }：某条路上 u 处的一点，dirs 是能从哪个方向开到它（快速路只算它所在的那半边）
  field(target) {
    const node = typeof target === 'number';
    const key = node ? target : 'e' + target.e.id + ':' + Math.round(target.u / 16) + ':' + target.dirs.join(',');
    let f = this.fields.get(key);
    if (f) { this.fields.delete(key); this.fields.set(key, f); return f; }
    this.turns();
    f = new Float64Array(this.edges.length * 2).fill(Infinity);
    const h = new Heap();
    const seed = (d, c) => { if (c < f[d]) { f[d] = c; h.push(c, d); } };
    if (node) {
      for (const id of this.nodes[target].edges) {
        const e = this.edges[id];
        if (e.b === target) seed(this.dirId(e, 1), e.w);
        if (e.a === target && !e.oneway) seed(this.dirId(e, -1), e.w);
      }
    } else {
      const { e, u, dirs } = target;
      for (const dir of dirs) seed(this.dirId(e, dir), (dir > 0 ? u : e.len - u) * e.cm);
    }
    while (h.size) {
      const d = h.pop(), c = f[d];
      for (const x of this.pred[d]) { const cx = c + this.edges[x >> 1].w; if (cx < f[x]) { f[x] = cx; h.push(cx, x); } }
    }
    this.fields.set(key, f);
    if (this.fields.size > 24) this.fields.delete(this.fields.keys().next().value);
    return f;
  }

  // 从某条路上 u 处出发的最短路（导航用），dirs：能往哪个方向开（单行只能 1；快速路按在哪半边）。
  // C[有向路段] = 开到这段路起点的路程，via[有向路段] = 从哪段开过来的（-2 / -3：出发时往 a→b / b→a 开）
  fromPoint(e, u, dirs = e.oneway ? [1] : [1, -1]) {
    this.turns();
    const n = this.edges.length * 2;
    const C = new Float64Array(n).fill(Infinity), via = new Int32Array(n).fill(-1);
    const h = new Heap();
    for (const dir of dirs) {
      const c0 = (dir > 0 ? e.len - u : u) * e.cm;
      for (const z of this.succ[this.dirId(e, dir)]) if (c0 < C[z]) { C[z] = c0; via[z] = dir > 0 ? -2 : -3; h.push(c0, z); }
    }
    while (h.size) {
      const d = h.pop(), c = C[d] + this.edges[d >> 1].w;
      for (const z of this.succ[d]) if (c < C[z]) { C[z] = c; via[z] = d; h.push(c, z); }
    }
    return { C, via };
  }

  // 一段路上从 u0 到 u1 的折线点（按 u0→u1 的顺序，含两端）
  slice(e, u0, u1, out = []) {
    const a = this.pointAt(e, u0);
    out.push([a.x, a.z]);
    const c = e.cum;
    if (u1 > u0) { for (let k = 1; k < e.pts.length - 1; k++) if (c[k] > u0 && c[k] < u1) out.push([e.pts[k][0], e.pts[k][2]]); }
    else { for (let k = e.pts.length - 2; k >= 1; k--) if (c[k] < u0 && c[k] > u1) out.push([e.pts[k][0], e.pts[k][2]]); }
    const b = this.pointAt(e, u1);
    out.push([b.x, b.z]);
    return out;
  }
}
