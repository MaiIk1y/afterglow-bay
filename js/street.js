// 街道家具：垃圾桶、消防栓、长椅、停车计时器、信箱、报箱、配电箱、公交候车亭。
// 沿着路缘那一条（离路 0.75 米，和路灯、行道树一条线）摆，行人走的那条线不挡。
// 除了候车亭，车撞上都会被撞飞、翻滚着落地；消防栓撞断以后原地喷水。人离远了自己复原。
import { mulberry32 } from './util.js';
import { GeoBuilder, inst, BOX0 } from './geo.js';
import { vcMat, std, lin } from './materials.js';
import { groundAt } from './world.js';
const T = window.THREE;

const CYL = new T.CylinderGeometry(1, 1, 1, 14), CYL8 = new T.CylinderGeometry(1, 1, 1, 8), HOOP = new T.CylinderGeometry(1, 1, 1, 18, 1, true);
const DOME = new T.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), HALF = new T.CylinderGeometry(1, 1, 1, 14, 1, false, 0, Math.PI);

// ---------- 模型：底面在 y=0，+z 朝人行道里侧（背着马路） ----------
const MODELS = {
  // 钢条垃圾桶：一圈竖条、上下箍、拱形盖子，盖子下面一圈是黑的投口
  bin() {
    const g = new GeoBuilder(), c = 0x26352d;
    g.geo(CYL, 0, 0.04, 0, 0.27, 0.08, 0.27, 0x1c2622); g.geo(HOOP, 0, 0.45, 0, 0.235, 0.74, 0.235, 0x0c0d0c);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.2832; g.box(Math.sin(a) * 0.272, 0.45, Math.cos(a) * 0.272, 0.05, 0.76, 0.012, c, 0, a); }
    for (const y of [0.12, 0.8]) g.geo(HOOP, 0, y, 0, 0.286, 0.045, 0.286, c);
    g.geo(CYL, 0, 0.9, 0, 0.2, 0.16, 0.2, 0x0a0a0a);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.2832 + 0.78; g.box(Math.sin(a) * 0.25, 0.9, Math.cos(a) * 0.25, 0.04, 0.17, 0.02, c, 0, a); }
    g.geo(DOME, 0, 0.98, 0, 0.3, 0.13, 0.3, c); g.geo(CYL, 0, 0.98, 0, 0.3, 0.02, 0.3, c);
    return g.build();
  },
  hydrant() {
    const g = new GeoBuilder(), c = 0xffffff, k = 0xc8c8c4;
    g.geo(CYL, 0, 0.03, 0, 0.17, 0.06, 0.17, k); g.geo(CYL, 0, 0.3, 0, 0.1, 0.5, 0.1, c); g.geo(CYL, 0, 0.12, 0, 0.13, 0.05, 0.13, c); g.geo(CYL, 0, 0.56, 0, 0.145, 0.05, 0.145, c);
    g.geo(DOME, 0, 0.58, 0, 0.12, 0.13, 0.12, c); g.geo(CYL8, 0, 0.73, 0, 0.03, 0.06, 0.03, k);
    for (const s of [-1, 1]) { g.geo(CYL, s * 0.13, 0.42, 0, 0.055, 0.1, 0.055, c, 0, 0, 0, Math.PI / 2); g.geo(CYL8, s * 0.19, 0.42, 0, 0.065, 0.035, 0.065, k, 0, 0, 0, Math.PI / 2); }
    g.geo(CYL, 0, 0.4, -0.13, 0.075, 0.12, 0.075, c, 0, 0, Math.PI / 2); g.geo(CYL8, 0, 0.4, -0.2, 0.085, 0.04, 0.085, k, 0, 0, Math.PI / 2);
    return g.build();
  },
  bench() {
    const g = new GeoBuilder(), w = 0x8a6040, m = 0x202224;
    for (const x of [-0.78, 0, 0.78]) {
      g.box(x, 0.21, 0.2, 0.05, 0.42, 0.05, m); g.box(x, 0.21, -0.2, 0.05, 0.42, 0.05, m); g.box(x, 0.41, 0, 0.05, 0.04, 0.46, m); g.box(x, 0.62, -0.25, 0.05, 0.46, 0.04, m, 0, 0, -0.22);
      if (x) { g.box(x, 0.62, 0, 0.05, 0.035, 0.44, m); g.box(x, 0.52, 0.2, 0.04, 0.2, 0.04, m); }
    }
    for (let i = 0; i < 4; i++) g.box(0, 0.445, 0.18 - i * 0.115, 1.72, 0.03, 0.095, w);
    for (let i = 0; i < 3; i++) g.box(0, 0.56 + i * 0.125, -0.215 - i * 0.028, 1.72, 0.095, 0.028, w, 0, 0, -0.22);
    return g.build();
  },
  // 停车计时器：细杆、圆头的表头，朝人行道一面有小屏幕
  meter() {
    const g = new GeoBuilder(), c = 0x5a6066;
    g.geo(CYL8, 0, 0.56, 0, 0.028, 1.12, 0.028, 0x7c8286); g.geo(CYL8, 0, 0.02, 0, 0.07, 0.04, 0.07, 0x5a5e62);
    g.box(0, 1.25, 0, 0.17, 0.28, 0.11, c); g.geo(HALF, 0, 1.39, 0, 0.085, 0.11, 0.085, c, 0, 0, Math.PI / 2, Math.PI / 2);
    g.box(0, 1.33, 0.057, 0.11, 0.08, 0.006, 0x9ab89a, 0.35); g.box(0.03, 1.2, 0.058, 0.035, 0.05, 0.008, 0x1c1e20); g.box(-0.035, 1.2, 0.058, 0.03, 0.03, 0.01, 0xc8a040);
    return g.build();
  },
  // 信箱：四条短腿、圆拱顶、投信口
  mail() {
    const g = new GeoBuilder(), c = 0x1f4a44;
    for (const x of [-0.2, 0.2]) for (const z of [-0.18, 0.18]) g.box(x, 0.07, z, 0.06, 0.14, 0.06, 0x17302c);
    g.box(0, 0.6, 0, 0.52, 0.94, 0.46, c); g.geo(HALF, 0, 1.07, 0, 0.23, 0.52, 0.23, c, 0, Math.PI / 2, 0, Math.PI / 2);
    g.box(0, 1.08, 0.215, 0.34, 0.03, 0.03, 0x0c1614); g.box(0, 1.03, 0.235, 0.38, 0.05, 0.02, 0x2a5e56); g.box(0, 0.72, 0.233, 0.24, 0.16, 0.006, 0xe8e4d8); g.box(0, 0.4, 0.233, 0.4, 0.36, 0.008, 0x1a403a);
    return g.build();
  },
  // 三个报箱排成一排
  news() {
    const g = new GeoBuilder();
    [[-0.48, 0xa8322a, 0.02], [0, 0x24507e, -0.03], [0.48, 0xd8a62a, 0.04]].forEach(([x, c, a]) => {
      g.box(x, 0.24, 0, 0.12, 0.44, 0.12, 0x2a2c2e, 0, a); g.box(x, 0.03, 0, 0.36, 0.04, 0.34, 0x2a2c2e, 0, a); g.box(x, 0.76, 0, 0.42, 0.6, 0.38, c, 0, a); g.box(x, 1.1, -0.04, 0.4, 0.09, 0.28, c, 0, a);
      g.box(x + 0.19 * Math.sin(a), 0.82, 0.192, 0.32, 0.34, 0.01, 0xd8d8d0, 0, a); g.box(x, 0.88, 0.199, 0.27, 0.06, 0.004, 0x1c1c1c, 0, a); g.box(x, 0.77, 0.199, 0.27, 0.12, 0.004, 0x8a8a84, 0, a); g.box(x, 0.6, 0.2, 0.2, 0.03, 0.03, 0x909498, 0, a);
    });
    return g.build();
  },
  // 路边的配电箱
  cabinet() {
    const g = new GeoBuilder(), c = 0x7d857c;
    g.box(0, 0.06, 0, 1.0, 0.12, 0.52, 0x8e8c86); g.box(0, 0.72, 0, 0.92, 1.2, 0.44, c); g.box(0, 1.34, 0, 0.98, 0.05, 0.5, 0x6d756c);
    g.box(0, 0.72, 0.222, 0.008, 1.12, 0.006, 0x3a3e3a); for (const x of [-0.24, 0.24]) for (let i = 0; i < 5; i++) g.box(x, 1.06 + i * 0.04, 0.223, 0.28, 0.014, 0.008, 0x3e443e);
    g.box(0.05, 0.74, 0.23, 0.03, 0.14, 0.02, 0x2a2c2a); g.box(-0.28, 0.5, 0.223, 0.2, 0.16, 0.005, 0xd8b030);
    return g.build();
  },
  // 公交候车亭：朝马路（−z）敞开，背后和一侧是玻璃（另画），里面一条长凳，另一头是灯箱
  shelter() {
    const g = new GeoBuilder(), m = 0x3a3e42;
    for (const x of [-1.85, 1.85]) for (const z of [-0.45, 0.6]) g.box(x, 1.2, z, 0.08, 2.4, 0.08, m);
    g.box(0, 2.45, 0.02, 4.1, 0.1, 1.5, m); g.box(0, 2.39, 0.02, 3.6, 0.02, 0.2, 0xf4f8ff, 0.9);
    for (const y of [0.25, 2.2]) g.box(0, y, 0.6, 3.62, 0.05, 0.05, m); g.box(0, 1.22, 0.6, 0.05, 1.95, 0.05, m);
    g.box(-0.45, 0.46, 0.34, 2.3, 0.05, 0.36, 0x8a6040); for (const x of [-1.35, 0.45]) g.box(x, 0.23, 0.36, 0.06, 0.42, 0.3, m);
    g.box(1.85, 1.25, 0.07, 0.14, 1.9, 0.98, m); for (const s of [-1, 1]) { g.box(1.85 + s * 0.072, 1.28, 0.07, 0.006, 1.62, 0.84, 0xcfe0ec, 0.75); g.box(1.85 + s * 0.077, 1.55, 0.07, 0.004, 0.7, 0.7, 0xe08a4a, 0.7); g.box(1.85 + s * 0.077, 0.85, 0.07, 0.004, 0.1, 0.6, 0x24384a, 0.3); }
    g.box(-2.3, 1.35, -0.4, 0.06, 2.7, 0.06, m); g.box(-2.3, 2.45, -0.4, 0.05, 0.5, 0.42, 0x1f5a8a, 0.25); g.box(-2.3, 2.5, -0.4, 0.06, 0.22, 0.26, 0xf2f4f4, 0.3); g.box(-2.3, 1.5, -0.4, 0.03, 0.5, 0.3, 0xf0eee6);
    return g.build();
  },
};
// 碰撞用的半长、半宽、高；k：撞上以后车速还剩多少；w：翻得快慢；ax：最后朝哪几个方向倒平（瘦高的东西不会倒立着停住）
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const SPEC = {
  bin: { a: 0.3, b: 0.3, h: 1.1, k: 0.95, w: 1 }, hydrant: { a: 0.17, b: 0.17, h: 0.75, k: 0.82, w: 0.8 }, bench: { a: 0.88, b: 0.32, h: 0.9, k: 0.88, w: 0.7, ax: [Z, Y] },
  meter: { a: 0.09, b: 0.07, h: 1.45, k: 0.97, w: 1.2 }, mail: { a: 0.27, b: 0.25, h: 1.3, k: 0.86, w: 0.7 }, news: { a: 0.72, b: 0.21, h: 1.12, k: 0.9, w: 0.8, ax: [Z] },
  cabinet: { a: 0.5, b: 0.26, h: 1.35, k: 0.76, w: 0.5 }, shelter: { a: 2.3, b: 0.75, h: 2.5, fixed: true },
};

// ---------- 摆放：每条临街的边各摆几样，避开路灯、树和路口 ----------
export function planStreet(L) {
  const R = mulberry32(90210), out = [], occ = new Map(), key = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
  const mark = (x, z, r) => { const k = key(x, z); if (!occ.has(k)) occ.set(k, []); occ.get(k).push([x, z, r]); };
  const free = (x, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of occ.get(key(x + i * 8, z + j * 8)) || []) if (Math.hypot(o[0] - x, o[1] - z) < o[2] + r) return false; return true; };
  for (const l of L.lamps) mark(l.x, l.z, 0.7);
  for (const t of L.trees) mark(t.x, t.z, 0.8);
  for (const u of L.umbrellas) mark(u.x, u.z, 1.5);
  // 接任务的人、五金铺、报亭、警局和医院门口：跟前留空
  const P = L.places;
  for (const p of [...P.givers, P.start, P.hardware, P.paper, P.paper && P.paper.kiosk, P.police, P.hospital]) if (p) mark(p.x, p.z, 2.6);
  const TOWN = new Set(['downtown', 'mid', 'beach', 'police', 'hospital', 'plaza']);
  const push = (type, x, z, ry, c) => { out.push({ type, x, z, ry, c }); };
  // 候车亭先占位（大道上隔一段一个），再是计时器，剩下的见缝插针
  const order = L.kerbs.filter(k => TOWN.has(k.kind) || k.kind === 'park');
  const spot = (k, s, o) => [k.x0 + (k.x1 - k.x0) * (s / k.len) - k.dx * o, k.z0 + (k.z1 - k.z0) * (s / k.len) - k.dz * o];
  const tryPut = (k, type, s, o, r, c) => {
    if (s < 5.5 || s > k.len - 5.5) return false;
    const [x, z] = spot(k, s, o);
    if (!free(x, z, r)) return false;
    mark(x, z, r); push(type, x, z, Math.atan2(-k.dx, -k.dz), c);
    return true;
  };
  for (const k of order) if (k.len > 46 && R() < 0.17) for (let n = 0; n < 6; n++) if (tryPut(k, 'shelter', k.len * (0.3 + 0.4 * R()), 0.22, 2.7)) break;
  for (const e of L.net.edges) {
    if (!e.park || e.bridge) continue;
    for (let u = e.ra + 14 + 4.2; u < e.len - e.rb - 14; u += 12) for (const dir of [1, -1]) {
      const p = L.net.lanePt(e, dir, dir > 0 ? u : e.len - u, e.hw + 0.5);
      if (!order.some(k => k.kind !== 'park' && k.kind !== 'plaza' && p.x > Math.min(k.x0, k.x1) - 1 && p.x < Math.max(k.x0, k.x1) + 1 && p.z > Math.min(k.z0, k.z1) - 1 && p.z < Math.max(k.z0, k.z1) + 1)) continue;
      if (!free(p.x, p.z, 0.25)) continue;
      mark(p.x, p.z, 0.25);
      push('meter', p.x, p.z, Math.atan2(-Math.cos(p.h), Math.sin(p.h)));
    }
  }
  for (const k of order) {
    const some = (type, n, o, r, c) => { for (let i = 0; i < n; i++) for (let t = 0; t < 7; t++) if (tryPut(k, type, 5.5 + R() * (k.len - 11), o, r, c && c())) break; };
    const near = (type, o, r) => { for (let t = 0; t < 5; t++) if (tryPut(k, type, R() < 0.5 ? 5.6 + R() * 5 : k.len - 5.6 - R() * 5, o, r)) break; };
    const park = k.kind === 'park' || k.kind === 'plaza';
    if (R() < 0.62) some('hydrant', 1, -0.05, 0.4, () => (R() < 0.7 ? 0xb0281e : 0xd8a820));
    if (!park && R() < 0.34) near('news', 0.15, 0.9);
    if (!park && R() < 0.3) near('cabinet', 0.1, 0.7);
    if (!park && R() < 0.26) near('mail', 0.1, 0.5);
    some('bin', Math.max(1, Math.round(k.len / 42)), 0.05, 0.5);
    if (R() < (k.kind === 'beach' ? 0.9 : 0.55)) some('bench', k.kind === 'beach' ? 2 : 1, 0.2, 1.2);
  }
  return out;
}

// ---------- 画出来、被车撞飞 ----------
const _q = new T.Quaternion(), _p = new T.Vector3(), _s = new T.Vector3(1, 1, 1), _m = new T.Matrix4(), _a = new T.Vector3(), _v = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
export function buildStreet(scene, L, hi, addBox) {
  const list = planStreet(L), mat = vcMat('street', { roughness: 0.62 }), sets = {}, cells = new Map(), CELL = 12;
  const ck = (x, z) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL);
  for (const it of list) {
    const S = SPEC[it.type], s = Math.abs(Math.sin(it.ry)), c = Math.abs(Math.cos(it.ry)), ex = S.a * c + S.b * s, ez = S.a * s + S.b * c;
    it.S = S; it.y = 0.15; it.q = new T.Quaternion().setFromAxisAngle(UP, it.ry); it.home = [it.x, it.z]; it.fly = null; it.off = false; it.rgb = it.c ? lin(it.c) : null;
    it.box = { x0: it.x - ex, z0: it.z - ez, x1: it.x + ex, z1: it.z + ez, h: 0.15 + S.h, y0: 0, soft: !S.fixed };
    addBox(it.box);
    if (!S.fixed) { const k = ck(it.x, it.z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(it); }
    (sets[it.type] = sets[it.type] || { items: [] }).items.push(it);
  }
  for (const type in sets) {
    const s = sets[type], cap = Math.min(s.items.length, 160), m = new T.InstancedMesh(MODELS[type](), mat, cap);
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3).setUsage(T.DynamicDrawUsage);
    m.count = 0; m.frustumCulled = false; m.castShadow = hi; m.receiveShadow = true; m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.matrixAutoUpdate = false;
    scene.add(m); s.m = m; s.cap = cap;
  }
  // 候车亭的玻璃
  if (sets.shelter) {
    const P = [];
    for (const it of sets.shelter.items) for (const [x, y, z, w, d] of [[0, 0.28, 0.6, 3.6, 0.02], [-1.85, 0.28, 0.07, 0.02, 0.95]]) P.push({ it, x, y, z, w, d });
    inst(scene, BOX0, new T.MeshStandardMaterial({ color: lin(0x9fbcc4), transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, depthWrite: false }), P, (o, p) => {
      const s = Math.sin(p.it.ry), c = Math.cos(p.it.ry); o.position.set(p.it.x + p.x * c + p.z * s, 0.15 + p.y, p.it.z - p.x * s + p.z * c); o.rotation.y = p.it.ry; o.scale.set(p.w, 1.9, p.d);
    }, false, false);
  }
  const flying = [], jets = [];
  let lx = 1e9, lz = 1e9, dirty = true;
  const pick = cam => {
    const c = cam.position;
    if (!dirty && !flying.length && Math.hypot(c.x - lx, c.z - lz) < 4) return;
    lx = c.x; lz = c.z; dirty = false;
    for (const type in sets) {
      const s = sets[type], R = type === 'shelter' ? 260 : hi ? 120 : 70;
      let n = 0;
      for (const it of s.items) {
        if (n >= s.cap || Math.abs(it.x - c.x) > R || Math.abs(it.z - c.z) > R || c.y > 120) continue;
        _m.compose(_p.set(it.x, it.y, it.z), it.q, _s); _m.toArray(s.m.instanceMatrix.array, n * 16);
        if (it.rgb) it.rgb.toArray(s.m.instanceColor.array, n * 3);
        n++;
      }
      s.m.count = n; s.m.visible = n > 0; s.m.instanceMatrix.needsUpdate = true; if (s.items[0].rgb) s.m.instanceColor.needsUpdate = true;
    }
  };
  const prev = scene.onBeforeRender;
  scene.onBeforeRender = function (r, s, camera, t) { prev.call(this, r, s, camera, t); if (camera.isPerspectiveCamera) pick(camera); };

  const knock = (it, car, G) => {
    const v = Math.hypot(car.vx, car.vz), R = Math.random;
    it.off = it.box.off = true;
    it.fly = { vx: car.vx * (1.0 + R() * 0.25), vy: Math.min(1.6, v * 0.5) + v * (0.14 + R() * 0.1), vz: car.vz * (1.0 + R() * 0.25), ax: car.vz / v + (R() - 0.5) * 0.7, ay: (R() - 0.5) * 0.8, az: -car.vx / v + (R() - 0.5) * 0.7, w: (Math.min(2.5, 0.8 + v) + v * 0.45) * it.S.w, t: 0, rest: false };
    flying.push(it);
    car.vx *= it.S.k; car.vz *= it.S.k;
    if (it.type === 'hydrant') jets.push({ x: it.home[0], z: it.home[1], t: 24, a: 0 });
    const d = Math.hypot(it.x - G.playerPos.x, it.z - G.playerPos.z);
    if (d < 70) { G.sfx.thud(); if (v > 3 && it.type !== 'bench') { G.sfx.crash(Math.min(9, v * 0.5) * Math.max(0.15, 1 - d / 70)); G.fx.sparks(it.x, 0.5, it.z, 6, 4); } }
    if (car === G.playerCar) G.shake = Math.min(1.2, G.shake + (0.12 + (1 - it.S.k)) * Math.min(1, v / 8));
  };
  // 物体八个角里最低的那个离它原点多低（翻滚时贴着地面不陷进去）
  const lowest = it => { const S = it.S; let lo = 1e9; for (let i = 0; i < 8; i++) { _v.set(i & 1 ? S.a : -S.a, i & 2 ? S.h : 0, i & 4 ? S.b : -S.b).applyQuaternion(it.q); if (_v.y < lo) lo = _v.y; } return lo; };
  const update = (dt, G) => {
    const px = G.playerPos.x, pz = G.playerPos.z;
    for (const c of G.cars) {
      if (c.sleep || c.y > 1.5 || c.y < -0.6 || Math.abs(c.x - px) > 160 || Math.abs(c.z - pz) > 160) continue;
      const v2 = c.vx * c.vx + c.vz * c.vz;
      if (v2 < 0.36) continue;
      const s = Math.sin(c.h), o = Math.cos(c.h), hl = c.t.len / 2, hw = c.t.wid / 2, i0 = Math.floor((c.x - 3.6) / CELL), i1 = Math.floor((c.x + 3.6) / CELL), j0 = Math.floor((c.z - 3.6) / CELL), j1 = Math.floor((c.z + 3.6) / CELL);
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const it of cells.get(i * 65536 + j) || []) {
        if (it.off) continue;
        const dx = it.x - c.x, dz = it.z - c.z, f = dx * s + dz * o, l = dx * o - dz * s, r = Math.max(it.S.a, it.S.b) * 0.8;
        if (Math.abs(f) < hl + r && Math.abs(l) < hw + r) knock(it, c, G);
      }
    }
    for (let n = flying.length - 1; n >= 0; n--) {
      const it = flying[n], f = it.fly;
      f.t += dt;
      if (!f.rest) {
        const h = Math.min(dt, 0.04);
        f.vy -= 15 * h; it.x += f.vx * h; it.z += f.vz * h; it.y += f.vy * h;
        _a.set(f.ax, f.ay, f.az).normalize(); it.q.premultiply(_q.setFromAxisAngle(_a, f.w * h)).normalize();
        const g = groundAt(it.x, it.z, false, 0.3), lo = lowest(it);
        if (it.y + lo < g) {
          it.y = g - lo;
          if (f.vy < 0) { if (f.vy < -2.5 && Math.hypot(it.x - px, it.z - pz) < 50) G.sfx.thud(); f.vy *= -0.32; if (f.vy < 0.7) f.vy = 0; const k = Math.exp(-5.5 * h * (f.vy === 0 ? 1 : 6)); f.vx *= k; f.vz *= k; f.w *= Math.exp(-4.5 * h * (f.vy === 0 ? 1 : 3)); }
          // 快停下来时往最近的一个面倒平
          if (Math.hypot(f.vx, f.vz) < 1.6 && f.vy === 0) {
            let best = null, bd = 0;
            for (const e of it.S.ax || [X, Z]) { _v.set(...e).applyQuaternion(it.q); if (Math.abs(_v.y) > Math.abs(bd)) { bd = _v.y; best = _v.clone(); } }
            _q.setFromUnitVectors(best, _a.set(0, Math.sign(bd), 0)); const ang = 2 * Math.acos(Math.min(1, Math.abs(_q.w)));
            it.q.premultiply(new T.Quaternion().slerp(_q, Math.min(1, h * 7))).normalize(); it.y = g - lowest(it); f.w *= 0.9;
            if (ang < 0.01 && Math.hypot(f.vx, f.vz) < 0.15) f.rest = true;
          }
        }
        if (f.t > 9) f.rest = true;
        dirty = true;
      }
      // 人走远了再摆回原处
      if (f.t > 45 && Math.hypot(it.home[0] - px, it.home[1] - pz) > 150 && Math.hypot(it.x - px, it.z - pz) > 90) {
        it.x = it.home[0]; it.z = it.home[1]; it.y = 0.15; it.q.setFromAxisAngle(UP, it.ry); it.fly = null; it.off = it.box.off = false; dirty = true;
        flying.splice(n, 1);
      }
    }
    for (let n = jets.length - 1; n >= 0; n--) {
      const j = jets[n]; j.t -= dt;
      if (j.t <= 0) { jets.splice(n, 1); continue; }
      // 每秒喷 60 次，和屏幕刷新率无关
      for (j.a = Math.min(j.a + dt, 0.1); j.a >= 1 / 60; j.a -= 1 / 60) if (Math.hypot(j.x - px, j.z - pz) < 130) G.fx.jet(j.x, 0.2, j.z, 4 + 7 * Math.min(1, j.t / 6));
    }
  };
  return { list, update };
}
