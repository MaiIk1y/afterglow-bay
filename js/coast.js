// 海岸：城市的地面平面、沙滩的斜坡、码头岸壁，还有整片会起伏的海面。
import { BOUNDS, PIER } from './const.js';
import { CITY, CHANNEL } from './city.js';
import { BEACH, SEA_Y, QUAY_D, beachH } from './sea.js';
import { GeoBuilder } from './geo.js';
import { U, groundMat, waterMat, wakeMat, vcMat } from './materials.js';
const T = window.THREE;

// 水深图：海面着色器查它，决定哪里透明、哪里有泡沫。盖住整座岛和外面几百米，再远都算深水
const DEP = { x0: -420, z0: -1180, w: 2560, d: 2400, n: 512 };
function depthMap(groundAt) {
  const { x0, z0, w, d, n } = DEP, data = new Uint8Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = x0 + ((i + 0.5) / n) * w, z = z0 + ((j + 0.5) / n) * d;
    // 岛的中间不用算
    if (x > -40 && x < 1700 && z > -780 && z < 985) continue;
    data[j * n + i] = Math.max(0, Math.min(255, ((SEA_Y - groundAt(x, z, false, -9)) / 10) * 255));
  }
  const tex = new T.DataTexture(data, n, n, T.LuminanceFormat, T.UnsignedByteType);
  tex.magFilter = tex.minFilter = T.LinearFilter;
  tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

// 海面网格：中间 320 米见方、2.5 米一格的细网格（跟着镜头走，按格子对齐，不会晃），外面一圈大片接到天边
const CELL = 2.5, NC = 128, FAR = 2600;
function seaGeometry() {
  const n = NC + 1, h = (NC * CELL) / 2, pos = [], idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.push(i * CELL - h, 0, j * CELL - h);
  for (let j = 0; j < NC; j++) for (let i = 0; i < NC; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
  const xs = [-FAR, -h, h, FAR];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    if (i === 1 && j === 1) continue;
    const k = pos.length / 3;
    pos.push(xs[i], 0, xs[j], xs[i + 1], 0, xs[j], xs[i], 0, xs[j + 1], xs[i + 1], 0, xs[j + 1]);
    idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

const vec6 = () => Array.from({ length: 6 }, () => new T.Vector4());
export function buildSea(scene, L, W, groundAt) {
  const gmat = groundMat();
  const plane = (x0, z0, x1, z1) => {
    const m = new T.Mesh(new T.PlaneGeometry(x1 - x0, z1 - z0), gmat);
    m.rotation.x = -Math.PI / 2;
    m.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    m.receiveShadow = true;
    scene.add(m);
  };
  // 城区的地面：清水河的河道挖下去了，在那里留个洞；西南角的码头伸到 CITY.seaX
  const gx0 = BEACH.x1, gx1 = 1310, gz0 = CITY.northZ, gz1 = CITY.quayZ;
  plane(gx0, gz0, CHANNEL.x0, gz1);
  plane(CHANNEL.x1, gz0, gx1, gz1);
  plane(CHANNEL.x0, gz0, CHANNEL.x1, CHANNEL.z0);
  plane(CHANNEL.x0, CHANNEL.z1, CHANNEL.x1, gz1);
  plane(CITY.seaX, BEACH.z1, gx0, gz1);

  // 沙滩的斜坡，一直伸到水下
  {
    const nx = Math.round((BEACH.x1 - BEACH.x0) / 5), nz = Math.round((BEACH.z1 - BEACH.z0) / 20), pos = [], nrm = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = BEACH.x0 + i * 5, s = (beachH(x + 5) - beachH(x - 5)) / 10, l = Math.hypot(s, 1);
      pos.push(x, beachH(x), BEACH.z0 + ((BEACH.z1 - BEACH.z0) * j) / nz);
      nrm.push(-s / l, 1 / l, 0);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3));
    g.setIndex(idx);
    const m = new T.Mesh(g, gmat);
    m.receiveShadow = true;
    scene.add(m);
  }

  // 岸壁：混凝土墙一直到水底，水线附近一道湿的、长了海藻的印子；橡胶护舷、爬梯
  const S = new GeoBuilder(), cyl = new T.CylinderGeometry(1, 1, 1, 10);
  const wallC = 0x8b867c, wet = 0x35392c, H = 0.1 - QUAY_D + 0.6;
  const wall = (x0, z0, x1, z1) => {
    const ax = x1 - x0 > z1 - z0, len = ax ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, tw = x1 - x0, td = z1 - z0, n = Math.max(1, Math.round(len / 24));
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n - 0.5, x = ax ? cx + f * len : cx, z = ax ? cz : cz + f * len, w = ax ? len / n - 0.04 : tw, d = ax ? td : len / n - 0.04;
      S.box(x, 0.1 - H / 2, z, w, H, d, wallC);
      S.box(x, SEA_Y - 0.55, z, w + (ax ? 0 : 0.05), 1.5, d + (ax ? 0.05 : 0), wet);
    }
    // 压顶
    S.box(cx, 0.06, cz, tw + 0.16, 0.12, td + 0.16, 0xa39c8e);
  };
  const xe = 1311.5, zq = CITY.quayZ, xs = CITY.seaX;
  wall(xs - 0.5, zq, xe, zq + 1);                    // 南岸
  wall(xs - 1, BEACH.z1 - 0.5, xs, zq + 1);          // 西南角
  wall(xs, BEACH.z1 - 1, BEACH.x1 + 1, BEACH.z1);    // 沙滩和码头之间的挡墙
  wall(xe - 1.5, zq, xe + 1.5, zq + 13);             // 东头，挡住山坡的断面
  L.ladders = [];
  for (let x = -30; x < 1300; x += 60) L.ladders.push([x, zq + 1.06, 0]);
  for (let z = 875; z < 985; z += 50) L.ladders.push([xs - 1.06, z, 1]);
  for (const [x, z, s] of L.ladders) {
    const lx = s ? 0 : 1, lz = s ? 1 : 0;
    for (const e of [-0.24, 0.24]) S.box(x + lx * e, -1.0, z + lz * e, 0.06, 2.6, 0.06, 0xc9a227);
    for (let k = 0; k < 8; k++) S.box(x, -2.1 + k * 0.3, z, lx * 0.46 + 0.05, 0.04, lz * 0.46 + 0.05, 0xc9a227);
  }
  for (let x = -52; x < 1300; x += 12) {
    if (L.ladders.some(l => !l[2] && Math.abs(l[0] - x) < 2)) continue;
    S.geo(cyl, x, -0.75, zq + 1.2, 0.36, 1.3, 0.36, 0x17181a);
    S.box(x, -0.05, zq + 1.05, 0.9, 0.14, 0.2, 0x3a3f46);
  }
  // 栈桥靠岸那一头：桥面底下用木板封起来（离沙子太近，钻不进去）
  for (const z of [PIER.z0 + 0.12, PIER.z1 - 0.12]) for (let k = 0; k < 5; k++) S.box(-57, PIER.h - 0.42 - k * 0.36, z, 10.2, 0.33, 0.12, k % 2 ? 0x6e5540 : 0x775d46);
  for (let k = 0; k < 5; k++) S.box(-62, PIER.h - 0.42 - k * 0.36, (PIER.z0 + PIER.z1) / 2, 0.14, 0.33, PIER.z1 - PIER.z0 - 0.2, k % 2 ? 0x6e5540 : 0x775d46);
  const q = new T.Mesh(S.build(), vcMat('static'));
  q.castShadow = true; q.receiveShadow = true;
  scene.add(q);

  // 海底：浅的地方透过水面能看见，深的地方只是垫一层暗色
  const bed = new T.Mesh(new T.PlaneGeometry(FAR * 2, FAR * 2), new T.MeshBasicMaterial({ color: new T.Color(0.012, 0.045, 0.05) }));
  bed.rotation.x = -Math.PI / 2; bed.position.y = QUAY_D - 0.55; bed.renderOrder = -1;
  scene.add(bed);

  // 水面：河道里的一块（channel.js 摆）和海共用天色、阳光这些参数
  const wm = (W.water = waterMat());
  const u = wm.uniforms;
  W.seaU = {
    uSwell: { value: 1 }, uRain: { value: 0 }, uCam: U.uCam, uDepth: { value: depthMap(groundAt) }, uDepthBox: { value: new T.Vector4(DEP.x0, DEP.z0, DEP.w, DEP.d) },
    uShark: { value: new T.Vector4(0, 0, 0, 0) }, uShark2: { value: new T.Vector4(0, 0, 0, 0) },
    uHullA: { value: vec6() }, uHullB: { value: vec6() }, uHullC: { value: vec6() }, uHullT: { value: new T.DataTexture(new Uint8Array(4), 1, 1) }, uHullN: { value: 8 }, uLampMap: U.uLampMap, uLampBox: U.uLampBox, uBeamP: U.uBeamP, uBeamD: U.uBeamD,
  };
  const sea = new T.Mesh(seaGeometry(), waterMat(Object.assign({ uSky: u.uSky, uTop: u.uTop, uSun: u.uSun, uSunCol: u.uSunCol }, W.seaU)));
  sea.frustumCulled = false;
  W.wakeM = wakeMat(u, W.seaU);
  sea.renderOrder = -1;      // 先画海，再画水花、光晕这些半透明的
  scene.add(sea);
  W.sea = sea;
  // 每帧：网格跟着镜头走（按格子对齐），海底也跟着
  W.moveSea = cp => {
    sea.position.set(Math.round(cp.x / CELL) * CELL, 0, Math.round(cp.z / CELL) * CELL);
    bed.position.x = cp.x; bed.position.z = cp.z;
  };
}

// 水面上的泡沫片：循环使用的一池子，emit 一片就不用管了
export class Wake {
  constructor(scene, mat, max = 1300) {
    const base = new T.PlaneGeometry(1, 1, 4, 4).rotateX(-Math.PI / 2), g = new T.InstancedBufferGeometry();
    g.index = base.index; g.attributes.position = base.attributes.position;
    const at = (n, k) => { const a = new T.InstancedBufferAttribute(new Float32Array(max * k), k); a.setUsage(T.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = at('aA', 4); this.B = at('aB', 4); this.R = at('aR', 1); this.V = at('aV', 2);
    for (let i = 0; i < max; i++) { this.A.array[i * 4 + 3] = -999; this.B.array[i * 4 + 2] = 1; }
    g.instanceCount = max;
    this.max = max; this.i = 0;
    const m = (this.mesh = new T.Mesh(g, mat));
    m.frustumCulled = false; m.renderOrder = 1;
    scene.add(m);
  }
  // 半径从 s0 散开到 s1 米，持续 life 秒，浓淡 a；ring = 1 是往外扩的圈；vx vz 慢慢往哪边漂
  emit(x, z, s0, s1, life, a, ring = 0, vx = 0, vz = 0) {
    const i = this.i, k = i * 4, A = this.A.array, B = this.B.array;
    this.i = (i + 1) % this.max;
    A[k] = x; A[k + 1] = z; A[k + 2] = Math.random() * 6.283; A[k + 3] = U.uTime.value;
    B[k] = s0; B[k + 1] = s1; B[k + 2] = life; B[k + 3] = a;
    this.R.array[i] = ring; this.V.array[i * 2] = vx; this.V.array[i * 2 + 1] = vz;
    this.A.needsUpdate = this.B.needsUpdate = this.R.needsUpdate = this.V.needsUpdate = true;
  }
}
