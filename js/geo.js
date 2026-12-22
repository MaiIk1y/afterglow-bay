// 几何体拼装器：把很多方块/棱柱合并成一个带顶点色的网格，减少 draw call
// 颜色按 sRGB 十六进制传入，存进顶点色前转成线性（渲染器输出 sRGB）
import { airDensity } from './air.js';
const T = window.THREE;
const _m = new T.Matrix4();
const _q = new T.Quaternion();
const _s = new T.Vector3();
const _p = new T.Vector3();
const _e = new T.Euler();
const _v = new T.Vector3();
const _n3 = new T.Matrix3();
const _c = new T.Color();
export const UNIT_BOX = new T.BoxGeometry(1, 1, 1).toNonIndexed();

export class GeoBuilder {
  constructor() {
    this.P = [];
    this.N = [];
    this.C = [];
    this.E = [];
  }
  push(x, y, z, nx, ny, nz, r, g, b, e) {
    this.P.push(x, y, z);
    this.N.push(nx, ny, nz);
    this.C.push(r, g, b);
    this.E.push(e);
  }
  // 合并任意 three.js 几何体（按矩阵变换，整体着色）
  add(geo, m, color, emit = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    _n3.getNormalMatrix(m);
    _c.set(color).convertSRGBToLinear();
    for (let i = 0; i < pos.count; i++) {
      _v.fromBufferAttribute(pos, i).applyMatrix4(m);
      const x = _v.x, y = _v.y, z = _v.z;
      _v.fromBufferAttribute(nrm, i).applyMatrix3(_n3).normalize();
      this.push(x, y, z, _v.x, _v.y, _v.z, _c.r, _c.g, _c.b, emit);
    }
    return this;
  }
  geo(geo, x, y, z, sx, sy, sz, color, emit = 0, ry = 0, rx = 0, rz = 0) {
    _e.set(rx, ry, rz, 'YXZ');
    _q.setFromEuler(_e);
    _p.set(x, y, z);
    _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s);
    return this.add(geo, _m, color, emit);
  }
  box(x, y, z, sx, sy, sz, color, emit = 0, ry = 0, rx = 0, rz = 0) {
    return this.geo(UNIT_BOX, x, y, z, sx, sy, sz, color, emit, ry, rx, rz);
  }
  // 侧面轮廓为凸多边形 [[z,y],...]，沿 x 方向从 x0 挤出到 x1
  prism(prof, x0, x1, color, emit = 0, capColor = null) {
    _c.set(color).convertSRGBToLinear();
    const r = _c.r, g = _c.g, b = _c.b;
    let cr = r, cg = g, cb = b;
    if (capColor != null) {
      _c.set(capColor).convertSRGBToLinear();
      cr = _c.r; cg = _c.g; cb = _c.b;
    }
    const n = prof.length;
    let mz = 0, my = 0;
    for (const p of prof) { mz += p[0] / n; my += p[1] / n; }
    for (let i = 1; i < n - 1; i++) {
      const a = prof[0], q = prof[i], c = prof[i + 1];
      this.tri([x1, a[1], a[0]], [x1, q[1], q[0]], [x1, c[1], c[0]], 1, 0, 0, cr, cg, cb, emit);
      this.tri([x0, a[1], a[0]], [x0, q[1], q[0]], [x0, c[1], c[0]], -1, 0, 0, cr, cg, cb, emit);
    }
    for (let i = 0; i < n; i++) {
      const a = prof[i], q = prof[(i + 1) % n];
      const ez = q[0] - a[0], ey = q[1] - a[1];
      let nz = ey, ny = -ez;
      const L = Math.hypot(nz, ny) || 1;
      nz /= L; ny /= L;
      const oz = (a[0] + q[0]) / 2 - mz, oy = (a[1] + q[1]) / 2 - my;
      if (nz * oz + ny * oy < 0) { nz = -nz; ny = -ny; }
      const A = [x0, a[1], a[0]], B = [x1, a[1], a[0]], C = [x1, q[1], q[0]], D = [x0, q[1], q[0]];
      this.tri(A, B, C, 0, ny, nz, r, g, b, emit);
      this.tri(A, C, D, 0, ny, nz, r, g, b, emit);
    }
    return this;
  }
  // 三角形：自动修正绕序，使正面朝向给定法线
  tri(a, b, c, nx, ny, nz, r, g, bl, e) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * nx + cy * ny + cz * nz < 0) { const t = b; b = c; c = t; }
    this.push(a[0], a[1], a[2], nx, ny, nz, r, g, bl, e);
    this.push(b[0], b[1], b[2], nx, ny, nz, r, g, bl, e);
    this.push(c[0], c[1], c[2], nx, ny, nz, r, g, bl, e);
  }
  // 并入另一个拼装器的内容（保留它自己的顶点色和自发光），按矩阵变换
  merge(o, m) {
    _n3.getNormalMatrix(m);
    for (let i = 0; i < o.P.length; i += 3) {
      _v.set(o.P[i], o.P[i + 1], o.P[i + 2]).applyMatrix4(m);
      const x = _v.x, y = _v.y, z = _v.z;
      _v.set(o.N[i], o.N[i + 1], o.N[i + 2]).applyMatrix3(_n3).normalize();
      this.push(x, y, z, _v.x, _v.y, _v.z, o.C[i], o.C[i + 1], o.C[i + 2], o.E[i / 3]);
    }
    return this;
  }
  get empty() { return this.P.length === 0; }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.C, 3));
    g.setAttribute('emit', new T.Float32BufferAttribute(this.E, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// 把几何体的法线改成每面独立（低多边形硬边效果）
export function flatten(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

// 底面在 y=0 的单位立方体（建筑、人行道等实例化用）
export const BOX0 = new T.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
// 实例化网格：list 里每项调用 fn 摆好位置；有 c（sRGB 十六进制）的项写进实例颜色。
// 三角形多的（树、楼、屋顶设备……）按 192 米见方的地块分成几个网格，每块有自己的包围球：
// r128 的 InstancedMesh 不会按单个实例剔除，不分块的话全城的树每帧都要画两遍（画面一遍、阴影一遍）。
// 分块以后镜头背后的块、阴影相机框外面的块都直接跳过；雾外面的块由 cullChunks 每帧藏起来。
// 返回第一块网格，所有块在它的 chunks 里。
const CH = 192;
export const CHUNKS = [];
function viewGeo(geo, rows) {
  const g = new T.BufferGeometry();
  for (const k in geo.attributes) {
    const a = geo.attributes[k];
    if (a.isInstancedBufferAttribute && rows) {
      const n = a.itemSize, arr = new a.array.constructor(rows.length * n);
      rows.forEach((r, i) => { for (let j = 0; j < n; j++) arr[i * n + j] = a.array[r * n + j]; });
      g.setAttribute(k, new T.InstancedBufferAttribute(arr, n, a.normalized, a.meshPerAttribute));
    } else g.setAttribute(k, a);
  }
  if (geo.index) g.setIndex(geo.index);
  for (const gr of geo.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  g.drawRange.start = geo.drawRange.start; g.drawRange.count = geo.drawRange.count;
  return g;
}
export function inst(scene, geo, mat, list, fn, cast = true, recv = true) {
  if (!list.length) return null;
  if (!geo.boundingSphere) geo.computeBoundingSphere();
  const o = new T.Object3D(), c = new T.Color(), sp = new T.Sphere(), box = new T.Box3(), v = new T.Vector3();
  const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  const split = tris * list.length > 16000 && list.length > 24;
  const groups = new Map();
  list.forEach((it, i) => {
    o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); o.scale.set(1, 1, 1); o.quaternion.identity();
    fn(o, it);
    o.updateMatrix();
    const k = split ? Math.floor(o.position.x / CH) + ',' + Math.floor(o.position.z / CH) : '';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ i, m: o.matrix.clone(), c: it.c });
  });
  const meshes = [];
  for (const arr of groups.values()) {
    const g = viewGeo(geo, arr.map(e => e.i));
    const m = new T.InstancedMesh(g, mat, arr.length);
    let rmax = 0;
    box.makeEmpty();
    arr.forEach((e, j) => {
      m.setMatrixAt(j, e.m);
      // 每块都带实例颜色（没给 c 的是白色）：r128 里共用一个材质的实例网格，有的带颜色、有的不带，会编出对不上的着色器而报错
      if (e.c != null) c.setHex(e.c).convertSRGBToLinear(); else c.setRGB(1, 1, 1);
      m.setColorAt(j, c);
      sp.copy(geo.boundingSphere).applyMatrix4(e.m);
      rmax = Math.max(rmax, sp.radius);
      box.expandByPoint(v.copy(sp.center).addScalar(sp.radius));
      box.expandByPoint(v.copy(sp.center).addScalar(-sp.radius));
    });
    g.boundingSphere = box.getBoundingSphere(new T.Sphere());
    m.instanceMatrix.needsUpdate = true;
    m.instanceColor.needsUpdate = true;
    m.frustumCulled = true;
    m.userData.top = box.max.y; m.userData.reach = rmax * 320;
    m.castShadow = cast;
    m.receiveShadow = recv;
    scene.add(m);
    meshes.push(m);
    if (split) CHUNKS.push(m);
  }
  meshes[0].chunks = meshes;
  return meshes[0];
}
// 完全融进天色里的分块直接不画（画了也看不见）。越高的地方空气越薄、看得越远，所以按每块最高点算；
// 小东西（空调外机、卫星锅……）远到只剩几个像素也不画
export function cullChunks(cam, far) {
  for (const m of CHUNKS) {
    const s = m.geometry.boundingSphere, u = m.userData;
    if (u.top === undefined) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); u.top = m.geometry.boundingBox.max.y; }
    m.visible = cam.distanceTo(s.center) - s.radius < Math.min(u.reach || 1e9, far / airDensity(cam.y, u.top) + 4);
  }
}
