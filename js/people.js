// 人物：分段的写实人体（实例化渲染，所有人一共十几个 draw call）、走路跑步动作、行人 AI、车撞人
import { NX, NZ, colAt, rowAt } from './city.js';
import { clamp, damp, dampAngle, rand, pick, chance, d2 } from './util.js';
import { collideCircle, groundAt, cellBlock } from './world.js';
import { charMat } from './materials.js';
const T = window.THREE;

export class Char {
  constructor(look, kind = 'ped') {
    this.look = fullLook(look); this.kind = kind;
    this.x = 0; this.y = 0; this.z = 0; this.h = 0;
    this.vx = 0; this.vz = 0; this.vy = 0; this.speed = 0;
    this.state = 'walk'; this.phase = Math.random() * 6; this.fall = 0; this.timer = 0;
    this.slot = -1; this.visible = true; this.car = null; this.hp = 100; this.grounded = true;
    this.blk = null; this.corner = 0; this.dir = 1; this.tx = 0; this.tz = 0; this.cross = false;
    this.walkSpd = rand(1.1, 1.6); this.think = Math.random() * 0.3; this.stuck = 0; this.wave = 0;
    this.fx = 0; this.fz = 0; this.seatSide = 1;
  }
  place(x, z, h = 0) { this.x = x; this.z = z; this.h = h; this.y = groundAt(x, z, true); this.vx = this.vz = this.vy = 0; this.fall = 0; }
}

// ---------- 人体模型：分段的身体（骨盆、躯干、脖子、头、头发、上臂、前臂、手、大腿、小腿、鞋、裙子） ----------
// 每个部位一个实例化网格，所有人一起画；颜色 = 几何体顶点色（脸上的眼睛、眉毛、嘴）× 每人的实例颜色
const WHITE = [1, 1, 1];
function finish(g, rgb = WHITE) {
  if (g.index) g = g.toNonIndexed();
  if (g.attributes.uv) g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = rgb[0]; c[i * 3 + 1] = rgb[1]; c[i * 3 + 2] = rgb[2]; }
  g.setAttribute('color', new T.BufferAttribute(c, 3));
  return g;
}
function merge(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), C = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    P.set(g.attributes.position.array, o * 3); Nn.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(P, 3));
  g.setAttribute('normal', new T.BufferAttribute(Nn, 3));
  g.setAttribute('color', new T.BufferAttribute(C, 3));
  g.computeBoundingSphere();
  return g;
}
// 旋转体：prof 是从下到上的 [半径, 高度]；sx、sz 把截面压成椭圆（法线跟着修正）
function lathe(prof, segs, sx = 1, sz = 1) {
  const g = new T.LatheGeometry(prof.map(([r, y]) => new T.Vector2(Math.max(1e-4, r), y)), segs);
  const p = g.attributes.position, nn = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    p.setXYZ(i, p.getX(i) * sx, p.getY(i), p.getZ(i) * sz);
    const x = nn.getX(i) / sx, y = nn.getY(i), z = nn.getZ(i) / sz, l = Math.hypot(x, y, z) || 1;
    nn.setXYZ(i, x / l, y / l, z / l);
  }
  return g;
}
// 四肢：上端关节在原点，往 -y 方向长 len；两头是圆的，弯曲时关节处不会露缝
function limb(r0, rm, r1, len, bulgeAt, sx = 1, sz = 1, segs = 8) {
  const pts = [];
  for (let i = 0; i <= 3; i++) { const a = (i / 3) * Math.PI / 2; pts.push([Math.sin(a) * r1, -len - Math.cos(a) * r1 * 0.7]); }
  pts.push([rm, -len * bulgeAt]);
  for (let i = 0; i <= 3; i++) { const a = (i / 3) * Math.PI / 2; pts.push([Math.cos(a) * r0, Math.sin(a) * r0 * 0.7]); }
  return finish(lathe(pts, segs, sx, sz));
}
function ellipsoid(rx, ry, rz, x = 0, y = 0, z = 0, rgb = WHITE, ws = 10, hs = 7) {
  const g = new T.SphereGeometry(1, ws, hs);
  g.scale(rx, ry, rz); g.translate(x, y, z);
  return finish(g, rgb);
}
function rbox(sx, sy, sz, x, y, z, r = 0.3, rgb = WHITE) {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3).toNonIndexed();
  const P = g.attributes.position, Nn = g.attributes.normal, c = 0.5 - r;
  for (let i = 0; i < P.count; i++) {
    const px = P.getX(i), py = P.getY(i), pz = P.getZ(i);
    const cx = Math.max(-c, Math.min(c, px)), cy = Math.max(-c, Math.min(c, py)), cz = Math.max(-c, Math.min(c, pz));
    let dx = px - cx, dy = py - cy, dz = pz - cz;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    P.setXYZ(i, (cx + dx * r) * sx + x, (cy + dy * r) * sy + y, (cz + dz * r) * sz + z);
    const nx = dx / sx, ny = dy / sy, nz = dz / sz, nl = Math.hypot(nx, ny, nz) || 1;
    Nn.setXYZ(i, nx / nl, ny / nl, nz / nl);
  }
  return finish(g, rgb);
}
function headGeo() {
  // 头：椭球，下巴收窄、后脑勺饱满
  const g = new T.SphereGeometry(1, 16, 12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const low = Math.max(0, -y);
    x *= 1 - 0.3 * low * low;
    z *= z > 0 ? 1 + 0.05 * low : 1.06 - 0.12 * low;
    p.setXYZ(i, x * 0.077, y * 0.112, z * 0.097);
  }
  g.computeVertexNormals();
  const dark = [0.07, 0.06, 0.06], brow = [0.32, 0.27, 0.25], lip = [0.78, 0.52, 0.5];
  const nose = finish(new T.ConeGeometry(0.017, 0.042, 5).rotateX(Math.PI * 0.62).translate(0, -0.012, 0.098));
  return merge([
    finish(g), nose,
    ellipsoid(0.011, 0.008, 0.006, 0.03, 0.02, 0.087, dark, 6, 4), ellipsoid(0.011, 0.008, 0.006, -0.03, 0.02, 0.087, dark, 6, 4),
    rbox(0.032, 0.007, 0.01, 0.031, 0.039, 0.088, 0.3, brow), rbox(0.032, 0.007, 0.01, -0.031, 0.039, 0.088, 0.3, brow),
    rbox(0.034, 0.009, 0.012, 0, -0.05, 0.084, 0.4, lip),
    ellipsoid(0.012, 0.026, 0.017, 0.077, 0.0, -0.005, WHITE, 6, 5), ellipsoid(0.012, 0.026, 0.017, -0.077, 0.0, -0.005, WHITE, 6, 5),
  ]);
}
// 头发（以头的中心为原点）
function hairCap(sx, sy, sz, tilt) {
  const g = new T.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, 1.9);
  g.scale(sx, sy, sz); g.rotateX(-tilt); g.translate(0, 0.004, -0.004);
  return finish(g);
}
const HAIR_GEO = {
  short: () => hairCap(0.083, 0.12, 0.104, 0.82),
  buzz: () => hairCap(0.08, 0.116, 0.1, 0.9),
  long: () => merge([hairCap(0.085, 0.122, 0.105, 0.72), rbox(0.165, 0.27, 0.055, 0, -0.08, -0.068, 0.45), rbox(0.026, 0.19, 0.075, 0.076, -0.04, -0.03, 0.45), rbox(0.026, 0.19, 0.075, -0.076, -0.04, -0.03, 0.45)]),
  bun: () => merge([hairCap(0.083, 0.12, 0.104, 0.8), ellipsoid(0.045, 0.042, 0.042, 0, 0.065, -0.1)]),
  pony: () => merge([hairCap(0.083, 0.12, 0.104, 0.8), finish(new T.CylinderGeometry(0.028, 0.012, 0.22, 7).rotateX(0.35).translate(0, -0.05, -0.125))]),
  cop: () => merge([finish(new T.CylinderGeometry(0.108, 0.088, 0.075, 14).translate(0, 0.098, 0)), rbox(0.15, 0.012, 0.075, 0, 0.066, 0.088, 0.4)]),
};
export const HAIR_STYLES = Object.keys(HAIR_GEO);

// 肤色、衣服、鞋、发色：现实里常见的颜色
// 肤色是真实的反照率（比照片里的颜色暗一些，太阳光一照就对了）
const SKIN = [0xe0bca0, 0xd4a888, 0xc6946f, 0xb07c58, 0x96643f, 0x7a4c30, 0x5c3823, 0x46291a, 0xd9b090];
const TOPS = [0xf2f2ee, 0xe8e6e0, 0x1c1d21, 0x2b3a55, 0x7d8590, 0x5a6b48, 0x8c2f39, 0xb9a88f, 0x34587d, 0xd8d2c4, 0x3f3f44, 0x6d4c3d, 0x1f4d4a, 0xc5553d, 0xe0b84f, 0x9db4c9, 0x5c3b5e, 0xd98aa0];
const BOTTOMS = [0x27324a, 0x3b4e6e, 0x5a7192, 0x1e1f22, 0x4b4f55, 0x8a7a62, 0x6e6455, 0x2f3a2c, 0xb8ae9c, 0x27324a, 0x3b4e6e];
const SHOES = [0xeeeeea, 0xeeeeea, 0x1b1b1d, 0x2b2b2e, 0x4a3426, 0x6b4a32, 0x8f8f94, 0x3a4a66];
const HAIRC = [0x1b1511, 0x2a1c14, 0x3d2a1d, 0x5a3e28, 0x8a6a43, 0xb89a68, 0x6e2c1c, 0x111111, 0x1b1511];
export const randomLook = () => {
  const female = chance(0.48), old = chance(0.16);
  return {
    female,
    skin: pick(SKIN), shirt: pick(TOPS), pants: pick(BOTTOMS), shoes: pick(SHOES),
    hair: old ? pick([0x9a9a98, 0xc8c8c4, 0x6f6f6c]) : pick(HAIRC),
    hairStyle: female ? pick(['long', 'long', 'bun', 'pony', 'short']) : pick(['short', 'short', 'short', 'buzz', 'buzz', old ? 'buzz' : 'short']),
    sleeves: female && chance(0.15) ? 'none' : pick(['short', 'short', 'long', 'long', 'long']),
    legs: female ? pick(['pants', 'pants', 'skirt', 'skirt', 'shorts']) : pick(['pants', 'pants', 'pants', 'shorts']),
    tights: female && chance(0.4) ? pick([0x1b1b1d, 0x3a3030]) : 0,
    height: female ? rand(0.88, 0.97) : rand(0.93, 1.04),
    build: rand(0.9, 1.14),
  };
};
// 缺的字段补上默认值（任务里临时拼的外观只给了几种颜色）
export const fullLook = L => Object.assign({ female: false, shoes: 0x1b1b1d, hairStyle: 'short', sleeves: 'short', legs: 'pants', tights: 0, height: 1, build: 1 }, L);
export const PLAYER_LOOK = fullLook({ skin: 0xc6946f, shirt: 0xb8432c, pants: 0x27324a, shoes: 0xeeeeea, hair: 0x1b1410, sleeves: 'long', height: 1.0, build: 1.06 });
export const COP_LOOK = fullLook({ skin: 0xb07c58, shirt: 0x223a62, pants: 0x141c2e, shoes: 0x111113, hair: 0x101826, hairStyle: 'cop', sleeves: 'short', height: 1.0, build: 1.1 });

const ZERO = new T.Matrix4().makeScale(0, 0, 0);
const _e = new T.Euler(), _q = new T.Quaternion(), _v = new T.Vector3(), _s = new T.Vector3();
const mL = new T.Matrix4();
// out = parent × 平移 (x,y,z) × 旋转 (rx,ry,rz) × 缩放
function seg(out, parent, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _e.set(rx, ry, rz, 'XYZ'); _q.setFromEuler(_e); _v.set(x, y, z); _s.set(sx, sy, sz);
  mL.compose(_v, _q, _s);
  return out.multiplyMatrices(parent, mL);
}
const mRoot = new T.Matrix4(), mPel = new T.Matrix4(), mTor = new T.Matrix4(), mNeck = new T.Matrix4(), mHead = new T.Matrix4();
const mA = new T.Matrix4(), mB = new T.Matrix4(), mC = new T.Matrix4(), mT = new T.Matrix4(), mP = new T.Matrix4();
// 骨架尺寸（身高 1.0 时约 1.76 米）
const HIP_Y = 0.95, THIGH = 0.44, SHIN = 0.43, UARM = 0.29, FARM = 0.25;

export class People {
  constructor(scene, max = 150) {
    this.max = max;
    const skinM = charMat({ roughness: 0.55 }), clothM = charMat({ roughness: 0.88 }), hairM = charMat({ roughness: 0.6 }), shoeM = charMat({ roughness: 0.45 });
    const skirtM = charMat({ roughness: 0.88, side: T.DoubleSide });
    const parts = (this.parts = []);
    const mk = (geo, mat, n) => {
      const m = new T.InstancedMesh(geo, mat, n);
      m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
      for (let i = 0; i < n; i++) m.setMatrixAt(i, ZERO);
      m.setColorAt(0, new T.Color(1, 1, 1));
      m.count = 0;
      m.perChar = n / max;
      scene.add(m);
      parts.push(m);
      return m;
    };
    this.pelvis = mk(finish(lathe([[0.001, -0.115], [0.085, -0.11], [0.134, -0.07], [0.147, 0.0], [0.141, 0.06], [0.13, 0.1], [0.001, 0.105]], 12, 1, 0.74)), clothM, max);
    this.torso = mk(finish(lathe([[0.001, -0.04], [0.124, -0.03], [0.128, 0.04], [0.134, 0.12], [0.15, 0.22], [0.165, 0.3], [0.17, 0.345], [0.163, 0.39], [0.146, 0.43], [0.116, 0.462], [0.076, 0.487], [0.001, 0.5]], 12, 1.12, 0.7)), clothM, max);
    this.neck = mk(finish(lathe([[0.001, -0.02], [0.06, -0.01], [0.055, 0.06], [0.057, 0.11], [0.001, 0.12]], 8)), skinM, max);
    this.head = mk(headGeo(), skinM, max);
    this.hair = {};
    for (const k of HAIR_STYLES) this.hair[k] = mk(HAIR_GEO[k](), hairM, max);
    this.uarm = mk(limb(0.052, 0.05, 0.038, UARM, 0.35, 0.92, 1), clothM, max * 2);
    this.farm = mk(limb(0.04, 0.039, 0.026, FARM, 0.3, 0.95, 0.85), clothM, max * 2);
    this.hand = mk(merge([ellipsoid(0.04, 0.08, 0.022, 0, -0.07, 0.004), ellipsoid(0.014, 0.035, 0.014, 0.03, -0.045, 0.02, WHITE, 6, 4)]), skinM, max * 2);
    this.thigh = mk(limb(0.088, 0.08, 0.055, THIGH, 0.3, 1, 1.02), clothM, max * 2);
    this.shin = mk(limb(0.053, 0.06, 0.033, SHIN, 0.28, 0.9, 1.06), clothM, max * 2);
    this.shoe = mk(rbox(0.094, 0.08, 0.255, 0, -0.037, 0.05, 0.35), shoeM, max * 2);
    this.skirt = mk(finish(lathe([[0.205, -0.44], [0.188, -0.3], [0.168, -0.1], [0.157, 0.06], [0.001, 0.07]], 14, 1, 0.8)), skirtM, max);
    this.free = [];
    for (let i = max - 1; i >= 0; i--) this.free.push(i);
    this.hi = 0;
    this.c = new T.Color();
    this.fr = new T.Frustum(); this.pm = new T.Matrix4(); this.sp = new T.Sphere();
  }
  alloc(ch) {
    if (ch.slot >= 0) return true;
    if (!this.free.length) return false;
    const s = this.free.pop();
    ch.slot = s;
    this.hi = Math.max(this.hi, s + 1);
    this.paint(ch);
    return true;
  }
  // 衣服、皮肤、头发的颜色（线性）先算好存在人身上；每帧 render 时按这一帧的绘制序号写进实例颜色
  paint(ch) {
    const L = (ch.look = fullLook(ch.look));
    const c = hex => new T.Color().setHex(hex).convertSRGBToLinear();
    const bare = L.tights || L.skin;
    ch.pc = {
      pelvis: c(L.legs === 'skirt' ? bare : L.pants), torso: c(L.shirt), skin: c(L.skin), hair: c(L.hair), skirt: c(L.pants),
      uarm: c(L.sleeves === 'none' ? L.skin : L.shirt), farm: c(L.sleeves === 'long' ? L.shirt : L.skin),
      thigh: c(L.legs === 'skirt' ? bare : L.pants), shin: c(L.legs === 'pants' ? L.pants : bare), shoe: c(L.shoes),
    };
  }
  release(ch) {
    if (ch.slot < 0) return;
    this.free.push(ch.slot);
    ch.slot = -1;
  }
  // 只画镜头里看得见、离得不太远的人：每帧把他们紧挨着排在实例的最前面，count 设成人数，
  // 镜头背后的人（GPU 不再为他们处理顶点，阴影也不画——包围球放大一些，免得近处的影子突然消失）
  render(chars, cam) {
    const now = performance.now() * 0.001;
    const fr = this.fr, bs = this.sp;
    if (cam) fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    let n = 0;
    for (const ch of chars) {
      if (ch.slot < 0 || !ch.visible || n >= this.max) continue;
      const L = ch.look;
      const seated = ch.state === 'seated' && ch.car;
      if (cam) {
        const o = seated ? ch.car : ch;
        bs.center.set(o.x, (o.y || 0) + 1, o.z); bs.radius = 5;
        if (cam.position.distanceToSquared(bs.center) > 170 * 170 || !fr.intersectsSphere(bs)) continue;
      }
      const s = n++, P = ch.pc;
      this.pelvis.setColorAt(s, P.pelvis); this.torso.setColorAt(s, P.torso); this.skirt.setColorAt(s, P.skirt);
      this.neck.setColorAt(s, P.skin); this.head.setColorAt(s, P.skin); this.hair[L.hairStyle].setColorAt(s, P.hair);
      for (let j = 0; j < 2; j++) {
        this.uarm.setColorAt(s * 2 + j, P.uarm); this.farm.setColorAt(s * 2 + j, P.farm); this.hand.setColorAt(s * 2 + j, P.skin);
        this.thigh.setColorAt(s * 2 + j, P.thigh); this.shin.setColorAt(s * 2 + j, P.shin); this.shoe.setColorAt(s * 2 + j, P.shoe);
      }
      const hgt = L.height, w = L.build, fem = L.female;
      // 根：脚底，朝向，摔倒时整个人转过去
      if (seated) {
        const cm = ch.car.mesh;
        cm.updateMatrix();
        const st = ch.car.model && ch.car.model.seat;
        if (st) mT.makeTranslation(st.x * ch.seatSide, st.y - HIP_Y * hgt, st.z);
        else mT.makeTranslation(0.4 * ch.seatSide, -0.38, -0.12);
        mRoot.multiplyMatrices(cm.matrix, mT);
      } else {
        mRoot.makeRotationY(ch.h);
        if (ch.fall) { mT.makeRotationX(ch.fall); mRoot.multiply(mT); }
        mRoot.setPosition(ch.x, ch.y + Math.abs(Math.sin(ch.fall)) * 0.14, ch.z);
      }
      if (hgt !== 1) { mT.makeScale(hgt, hgt, hgt); mRoot.multiply(mT); }
      // ---------- 姿势 ----------
      const spd = seated ? 0 : ch.speed;
      const k = Math.min(1, spd / 1.1);
      const run = Math.max(0, Math.min(1, (spd - 2.2) / 2.4));
      const cad = 1.55 + 0.21 * spd, stride = spd / cad;
      const aHip = k * Math.min(0.95, Math.asin(Math.min(0.98, stride / 1.7)) * (1 + 0.2 * run));
      const ph = ch.phase, sp = Math.sin(ph);
      const swing = a => Math.pow(Math.max(0, Math.cos(a + 0.35)), 1.4);
      let hipL = -aHip * sp, hipR = aHip * sp;
      let kneeL = k * (0.08 + (0.7 + 1.1 * run) * swing(ph)), kneeR = k * (0.08 + (0.7 + 1.1 * run) * swing(ph + Math.PI));
      const aArm = k * (0.26 + 0.55 * run);
      let armL = aArm * sp, armR = -aArm * sp, abL = 0.07, abR = -0.07;
      let elbL = 0.18 + 1.25 * run + 0.12 * k * Math.max(0, -sp), elbR = 0.18 + 1.25 * run + 0.12 * k * Math.max(0, sp);
      let lean = 0.03 + 0.2 * run * k, twistT = 0.07 * k * sp, twistP = -0.05 * k * sp;
      let bob = k * ((1 - run) * 0.018 * Math.cos(2 * ph) + run * 0.05 * (Math.abs(Math.cos(ph)) - 0.6));
      const breathe = 1 + (1 - k) * 0.012 * Math.sin(now * 1.7 + s);
      let sway = (1 - k) * 0.012 * Math.sin(now * 0.45 + s * 1.3), headP = 0;
      if (seated) {
        hipL = hipR = -1.45; kneeL = kneeR = 1.42; lean = -0.12; twistT = twistP = 0; bob = 0; sway = 0;
        if (ch.seatSide > 0) { armL = armR = -1.0; abL = 0.1; abR = -0.1; elbL = elbR = 0.75; }
        else { armL = armR = -0.35; elbL = elbR = 1.0; }
      } else if (ch.state === 'wave') {
        armR = -2.75; abR = -0.25; elbR = 0.35 + 0.35 * Math.sin(ch.wave * 9);
      } else if (ch.state === 'down') {
        armL = armR = -2.8; elbL = elbR = 0.2; hipL = hipR = 0; kneeL = kneeR = 0.15; headP = 0;
      } else if (!ch.grounded) {
        armL = armR = -2.3; abL = 0.35; abR = -0.35; elbL = elbR = 0.4;
        hipL = -0.6; kneeL = 1.0; hipR = 0.2; kneeR = 0.35;
      } else if (ch.state === 'chase' && spd < 1) {
        armL = armR = -1.4; abL = 0.15; abR = -0.15; elbL = elbR = 0.1;
      }
      const sh = fem ? 0.16 : 0.176;
      // 骨盆、腿
      seg(mPel, mRoot, sway, HIP_Y + bob, 0, 0, twistP, 0, fem ? 1.07 * w : w, 1, w);
      this.pelvis.setMatrixAt(s, mPel);
      if (L.legs === 'skirt') this.skirt.setMatrixAt(s, mPel); else this.skirt.setMatrixAt(s, ZERO);
      // 腿和脚：mPel 带着身材缩放，腿要从不缩放的骨盆出发
      seg(mP, mRoot, sway, HIP_Y + bob, 0, 0, twistP, 0);
      for (let j = 0; j < 2; j++) {
        const sg = j === 0 ? 1 : -1, hip = j === 0 ? hipL : hipR, knee = j === 0 ? kneeL : kneeR;
        seg(mA, mP, 0.084 * sg * w, -0.03, 0, hip, 0, 0.025 * sg, w, 1, w);
        this.thigh.setMatrixAt(s * 2 + j, mA);
        seg(mA, mP, 0.084 * sg * w, -0.03, 0, hip, 0, 0.025 * sg);
        seg(mB, mA, 0, -THIGH, 0, knee, 0, 0, w * 0.97, 1, w * 0.97);
        this.shin.setMatrixAt(s * 2 + j, mB);
        seg(mB, mA, 0, -THIGH, 0, knee);
        // 脚掌尽量保持水平（站着时贴地，迈步时脚尖略向下）
        const foot = seated ? -0.15 : -(hip + knee) * 0.92 + 0.25 * Math.max(0, knee - 0.3);
        seg(mC, mB, 0, -SHIN, 0, foot);
        this.shoe.setMatrixAt(s * 2 + j, mC);
      }
      // 躯干、脖子、头
      seg(mTor, mP, 0, 0.07, 0, lean, twistT, 0);
      seg(mA, mTor, 0, 0, 0, 0, 0, 0, (fem ? 0.93 : 1) * w, breathe, w);
      this.torso.setMatrixAt(s, mA);
      seg(mNeck, mTor, 0, 0.455 * breathe, 0.0, -lean * 0.5, -twistT * 0.6, 0);
      this.neck.setMatrixAt(s, mNeck);
      seg(mHead, mNeck, 0, 0.175, 0.014, headP - lean * 0.3, 0, 0);
      this.head.setMatrixAt(s, mHead);
      for (const kk of HAIR_STYLES) this.hair[kk].setMatrixAt(s, kk === L.hairStyle ? mHead : ZERO);
      // 手臂
      for (let j = 0; j < 2; j++) {
        const sg = j === 0 ? 1 : -1, arm = j === 0 ? armL : armR, ab = j === 0 ? abL : abR, elb = j === 0 ? elbL : elbR;
        seg(mA, mTor, sh * sg * w, 0.405 * breathe, 0, arm, 0, ab, w, 1, w);
        this.uarm.setMatrixAt(s * 2 + j, mA);
        seg(mA, mTor, sh * sg * w, 0.405 * breathe, 0, arm, 0, ab);
        seg(mB, mA, 0, -UARM, 0, -elb, 0, 0, w, 1, w);
        this.farm.setMatrixAt(s * 2 + j, mB);
        seg(mB, mA, 0, -UARM, 0, -elb);
        seg(mC, mB, 0, -FARM, 0, 0, sg * 0.25, 0);
        this.hand.setMatrixAt(s * 2 + j, mC);
      }
    }
    for (const m of this.parts) {
      m.count = n * m.perChar;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
    }
  }
}
// 走路/跑步的步频：慢走每秒约 1.8 步，快跑约 3 步（相位每走一步加 π）
export function gaitStep(ch, dt) {
  ch.phase += Math.PI * (1.55 + 0.21 * ch.speed) * dt * Math.min(1, ch.speed / 0.5);
}

// ---------- 人行道导航 ----------
function corner(b, k) {
  const o = 2;
  return k === 0 ? [b.bx0 + o, b.bz0 + o] : k === 1 ? [b.bx1 - o, b.bz0 + o] : k === 2 ? [b.bx1 - o, b.bz1 - o] : [b.bx0 + o, b.bz1 - o];
}
// 街区某个角所在的格子（几个格子并成的大街区，角在边上那几个格子里）
const cornerCell = (b, k) => (k === 0 ? [b.i0, b.j0] : k === 1 ? [b.i1, b.j0] : k === 2 ? [b.i1, b.j1] : [b.i0, b.j1]);
// 从某个角过马路到相邻街区：[di, dj, 对面角编号]
const CROSS = [
  [[-1, 0, 1], [0, -1, 3]],
  [[1, 0, 0], [0, -1, 2]],
  [[1, 0, 3], [0, 1, 1]],
  [[-1, 0, 2], [0, 1, 0]],
];
export function setWalk(ch, blocks, blk, k, dir) {
  ch.blk = blk; ch.corner = k; ch.dir = dir; ch.state = 'walk'; ch.cross = false;
  const c = corner(blk, k);
  ch.tx = c[0]; ch.tz = c[1];
}
// 让人物回到最近街区的人行道上继续散步
export function resumeWalk(ch, blocks) {
  const b = cellBlock(clamp(colAt(ch.x), 0, NX - 1), clamp(rowAt(ch.z), 0, NZ - 1));
  if (!b) { ch.state = 'idle'; return; }
  let best = 0, bd = 1e9;
  for (let k = 0; k < 4; k++) { const c = corner(b, k); const d = d2(c[0], c[1], ch.x, ch.z); if (d < bd) { bd = d; best = k; } }
  setWalk(ch, blocks, b, best, chance(0.5) ? 1 : -1);
}
function nextTarget(ch, blocks) {
  const b = ch.blk;
  if (!ch.cross && chance(0.22)) {
    // 过马路：只去正对面那个街角（并起来的大街区，那个角可能离得很远，就不过去）
    const [ci, cj] = cornerCell(b, ch.corner), here = corner(b, ch.corner), opts = [];
    for (const [di, dj, k2] of CROSS[ch.corner]) {
      const nb = cellBlock(ci + di, cj + dj);
      if (!nb || nb === b) continue;
      const c = corner(nb, k2);
      if (d2(c[0], c[1], here[0], here[1]) < 30 * 30) opts.push([nb, k2, c]);
    }
    if (opts.length) {
      const [nb, k2, c] = pick(opts);
      ch.blk = nb; ch.corner = k2; ch.cross = true;
      ch.tx = c[0]; ch.tz = c[1];
      return;
    }
  }
  ch.cross = false;
  ch.corner = (ch.corner + ch.dir + 4) % 4;
  const c = corner(ch.blk, ch.corner);
  ch.tx = c[0]; ch.tz = c[1];
}

const tmp = { x: 0, z: 0 };
function moveChar(ch, dx, dz, spd, dt, turn = 10) {
  const L = Math.hypot(dx, dz);
  const tv = L > 1e-4 ? spd : 0;
  const ux = L > 1e-4 ? dx / L : 0, uz = L > 1e-4 ? dz / L : 0;
  ch.vx = damp(ch.vx, ux * tv, 8, dt);
  ch.vz = damp(ch.vz, uz * tv, 8, dt);
  ch.speed = Math.hypot(ch.vx, ch.vz);
  if (ch.speed > 0.2) ch.h = dampAngle(ch.h, Math.atan2(ch.vx, ch.vz), turn, dt);
  ch.x += ch.vx * dt; ch.z += ch.vz * dt;
  tmp.x = ch.x; tmp.z = ch.z;
  const hit = collideCircle(tmp, 0.32, ch.y);
  ch.x = tmp.x; ch.z = tmp.z;
  const g = groundAt(ch.x, ch.z, true, ch.y);
  if (g - ch.y > 0.5) { ch.x -= ch.vx * dt; ch.z -= ch.vz * dt; }
  else ch.y = damp(ch.y, g, 20, dt);
  gaitStep(ch, dt);
  return hit;
}

// 行人 AI
export function updatePed(ch, dt, G) {
  const blocks = G.W.blocks;
  switch (ch.state) {
    case 'walk': {
      const dx = ch.tx - ch.x, dz = ch.tz - ch.z;
      if (dx * dx + dz * dz < 0.5) nextTarget(ch, blocks);
      const hit = moveChar(ch, dx, dz, ch.cross ? ch.walkSpd * 1.25 : ch.walkSpd, dt, 6);
      if (hit) { ch.stuck += dt; if (ch.stuck > 1.2) { ch.dir = -ch.dir; ch.corner = (ch.corner + ch.dir + 4) % 4; const c = corner(ch.blk, ch.corner); ch.tx = c[0]; ch.tz = c[1]; ch.stuck = 0; } }
      else ch.stuck = Math.max(0, ch.stuck - dt);
      ch.think -= dt;
      if (ch.think <= 0) { ch.think = 0.25 + Math.random() * 0.15; senseDanger(ch, G); }
      break;
    }
    case 'flee': {
      ch.timer -= dt;
      let dx = ch.x - ch.fx, dz = ch.z - ch.fz;
      const L = Math.hypot(dx, dz) || 1;
      dx = dx / L + Math.sin(ch.phase * 0.3) * 0.25; dz = dz / L + Math.cos(ch.phase * 0.27) * 0.25;
      const hit = moveChar(ch, dx, dz, 4.6, dt, 8);
      if (hit) { ch.fx = ch.x - hit.nz * 5 - dx; ch.fz = ch.z + hit.nx * 5 - dz; }
      if (ch.timer <= 0) resumeWalk(ch, blocks);
      break;
    }
    case 'dodge': {
      ch.timer -= dt;
      moveChar(ch, ch.fx, ch.fz, 5.2, dt, 14);
      if (ch.timer <= 0) { ch.state = 'flee'; ch.timer = rand(2, 4); ch.fx = ch.x - ch.fx * 3; ch.fz = ch.z - ch.fz * 3; }
      break;
    }
    case 'down': updateDown(ch, dt, G); break;
    case 'getup': {
      ch.timer -= dt;
      ch.fall = damp(ch.fall, 0, 7, dt);
      if (ch.timer <= 0) {
        ch.fall = 0;
        if (ch.kind === 'cop') ch.state = 'chase';
        else { ch.state = 'flee'; ch.timer = rand(4, 7); }
      }
      break;
    }
    case 'chase': {
      const p = G.playerPos;
      const dx = p.x - ch.x, dz = p.z - ch.z;
      const dd = Math.hypot(dx, dz);
      moveChar(ch, dx, dz, dd < 1.1 ? 0 : 6.0, dt, 10);
      if (G.wanted < 1) { ch.kind = 'ped'; resumeWalk(ch, blocks); }
      break;
    }
    case 'goto': {
      const dx = ch.tx - ch.x, dz = ch.tz - ch.z;
      const dd = dx * dx + dz * dz;
      moveChar(ch, dx, dz, dd < 0.1 ? 0 : ch.gotoSpd || 1.6, dt, 10);
      if (dd < 0.36 && ch.onArrive) { const f = ch.onArrive; ch.onArrive = null; f(ch); }
      break;
    }
    case 'wave':
      ch.wave += dt; ch.speed = 0;
      break;
    case 'idle':
      ch.speed = damp(ch.speed, 0, 8, dt);
      break;
  }
}

function updateDown(ch, dt, G) {
  ch.timer -= dt;
  ch.vy -= 20 * dt;
  ch.x += ch.vx * dt; ch.z += ch.vz * dt; ch.y += ch.vy * dt;
  tmp.x = ch.x; tmp.z = ch.z;
  const hit = collideCircle(tmp, 0.35, ch.y);
  if (hit) { const vn = ch.vx * hit.nx + ch.vz * hit.nz; if (vn < 0) { ch.vx -= 1.6 * vn * hit.nx; ch.vz -= 1.6 * vn * hit.nz; } }
  ch.x = tmp.x; ch.z = tmp.z;
  const g = groundAt(ch.x, ch.z, true, ch.y);
  if (ch.y <= g) { ch.y = g; ch.vy = 0; ch.grounded = true; ch.vx *= Math.exp(-5 * dt); ch.vz *= Math.exp(-5 * dt); }
  else ch.grounded = false;
  ch.fall = damp(ch.fall, -Math.PI / 2, 9, dt);
  ch.speed = 0;
  if (ch.timer <= 0 && ch.grounded) {
    if (ch.kind === 'player') return;
    ch.state = 'getup'; ch.timer = 0.7;
    ch.fx = ch.x - ch.vx; ch.fz = ch.z - ch.vz;
  }
}
export function knockDown(ch, vx, vz, up, time = 2.6) {
  ch.state = 'down'; ch.timer = time;
  ch.vx = vx; ch.vz = vz; ch.vy = up; ch.grounded = false;
  ch.h = Math.atan2(-vx, -vz);
}
export function flee(ch, fx, fz, time = 5) {
  if (ch.state === 'down' || ch.state === 'getup' || ch.state === 'seated' || ch.kind === 'player' || ch.kind === 'giver' || ch.kind === 'cop' || ch.state === 'goto') return;
  ch.state = 'flee'; ch.timer = time; ch.fx = fx; ch.fz = fz;
}

// 看见冲过来的车就跳开
function senseDanger(ch, G) {
  for (const c of G.cars) {
    if (!c.active || c.sleep) continue;
    const dx = ch.x - c.x, dz = ch.z - c.z;
    const dd = dx * dx + dz * dz;
    if (dd > 196) continue;
    const sp = c.speed;
    if (sp < 6) continue;
    const ux = c.vx / sp, uz = c.vz / sp;
    const fwd = dx * ux + dz * uz;
    if (fwd < 0) continue;
    const lat = -dx * uz + dz * ux;
    if (Math.abs(lat) < 2.6 && fwd < sp * 1.1) {
      const side = lat >= 0 ? 1 : -1;
      ch.state = 'dodge'; ch.timer = 0.55;
      ch.fx = -uz * side; ch.fz = ux * side;
      if (G.onScream) G.onScream(ch);
      return;
    }
  }
}

// 车撞人 / 人被车推开
export function carCharCollisions(cars, chars, G) {
  for (const c of cars) {
    if (!c.active) continue;
    const sp = c.speed;
    const s = Math.sin(c.h), co = Math.cos(c.h);
    const hl = c.t.len / 2 + 0.3, hw = c.t.wid / 2 + 0.3;
    for (const ch of chars) {
      if (!ch.visible || ch.state === 'seated' || ch.slot < 0 && ch.kind !== 'player') continue;
      const dx = ch.x - c.x, dz = ch.z - c.z;
      if (dx * dx + dz * dz > 16) continue;
      if (Math.abs(ch.y - c.y) > 1.6) continue;
      const lx = dx * co - dz * s, lz = dx * s + dz * co;
      if (Math.abs(lx) > hw || Math.abs(lz) > hl) continue;
      if (ch.state === 'down') {
        if (sp > 3) { ch.vx = c.vx * 0.6; ch.vz = c.vz * 0.6; }
        continue;
      }
      if (sp > 4.2 && !(ch.kind === 'player' && G.playerCar === c)) {
        const nx = dx / (Math.hypot(dx, dz) || 1), nz = dz / (Math.hypot(dx, dz) || 1);
        knockDown(ch, c.vx * 0.9 + nx * 2, c.vz * 0.9 + nz * 2, 3 + sp * 0.12, ch.kind === 'player' ? 1.6 : rand(2.2, 3.2));
        c.vx *= 0.93; c.vz *= 0.93;
        c.wake();
        if (G.onCharHit) G.onCharHit(ch, c, sp);
      } else {
        // 推出车身外
        const px = hw - Math.abs(lx), pz = hl - Math.abs(lz);
        if (px < pz) { const sg = Math.sign(lx) || 1; ch.x += co * px * sg; ch.z += -s * px * sg; }
        else { const sg = Math.sign(lz) || 1; ch.x += s * pz * sg; ch.z += co * pz * sg; }
      }
    }
  }
}

// 行人数量管理：在玩家附近生成、远处回收
export class PedManager {
  constructor(G) { this.G = G; this.peds = []; this.timer = 0; }
  update(dt, target) {
    const G = this.G;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.4;
    const f = G.focus;
    for (let i = this.peds.length - 1; i >= 0; i--) {
      const p = this.peds[i];
      if (p.state === 'seated') continue;
      if (d2(p.x, p.z, f.x, f.z) > 175 * 175 || p.dead) {
        this.remove(p);
      }
    }
    let n = 0;
    while (this.peds.filter(p => p.state !== 'seated').length < target && n++ < 4) this.spawn();
  }
  remove(p) {
    const G = this.G;
    G.people.release(p);
    const k = this.peds.indexOf(p);
    if (k >= 0) this.peds.splice(k, 1);
    const i = G.chars.indexOf(p);
    if (i >= 0) G.chars.splice(i, 1);
  }
  add(p) {
    const G = this.G;
    if (!G.people.alloc(p)) return false;
    this.peds.push(p);
    G.chars.push(p);
    return true;
  }
  spawn(force = false) {
    const G = this.G, f = G.focus, blocks = G.W.blocks;
    for (let t = 0; t < 10; t++) {
      const a = Math.random() * Math.PI * 2, r = rand(40, 150);
      const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
      const b = cellBlock(colAt(x), rowAt(z));
      if (!b) continue;
      if (!force && r < 80 && G.inView(x, z)) continue;
      const ch = new Char(randomLook());
      const k = Math.floor(Math.random() * 4);
      const c0 = corner(b, k), c1 = corner(b, (k + 1) % 4), u = Math.random();
      ch.place(c0[0] + (c1[0] - c0[0]) * u, c0[1] + (c1[1] - c0[1]) * u);
      setWalk(ch, blocks, b, (k + 1) % 4, 1);
      if (chance(0.5)) { ch.dir = -1; ch.corner = k; ch.tx = c0[0]; ch.tz = c0[1]; }
      return this.add(ch);
    }
    return false;
  }
}
export { moveChar, corner };
