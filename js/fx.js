// 粒子（烟、火、火花、尘土、水花）与刹车印
import { particleMat } from './materials.js';
import { rand } from './util.js';
const T = window.THREE;

class PSys {
  constructor(scene, max, kind) {
    const additive = kind === 'glow'; this.max = max;
    this.n = 0;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.ml = new Float32Array(max);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.rgb = new Float32Array(max * 3);
    this.a0 = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.flo = new Float32Array(max);
    this.seed = new Float32Array(max * 2);      // 第几种样子、转了多少度；过了多少（0–1）
    const g = new T.BufferGeometry();
    this.aPos = new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage);
    this.aCol = new T.BufferAttribute(this.col, 4).setUsage(T.DynamicDrawUsage);
    this.aSize = new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('aCol', this.aCol);
    g.setAttribute('aSize', this.aSize);
    if (!additive) g.setAttribute('aSeed', (this.aSeed = new T.BufferAttribute(this.seed, 2).setUsage(T.DynamicDrawUsage)));
    g.setDrawRange(0, 0);
    this.geo = g;
    this.mat = particleMat(kind);
    this.points = new T.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    scene.add(this.points);
  }
  // floor：落到这个高度就停（地面、水面）
  emit(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, grav = 0, drag = 0, floor = 0.05) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.life[i] = life; this.ml[i] = life; this.s0[i] = s0; this.s1[i] = s1;
    this.rgb[i * 3] = r; this.rgb[i * 3 + 1] = g; this.rgb[i * 3 + 2] = b; this.a0[i] = a;
    this.grav[i] = grav; this.drag[i] = drag; this.flo[i] = floor; this.seed[i * 2] = Math.random(); this.seed[i * 2 + 1] = 0;
  }
  move(from, to) {
    for (let k = 0; k < 3; k++) {
      this.pos[to * 3 + k] = this.pos[from * 3 + k];
      this.vel[to * 3 + k] = this.vel[from * 3 + k];
      this.rgb[to * 3 + k] = this.rgb[from * 3 + k];
    }
    this.life[to] = this.life[from]; this.ml[to] = this.ml[from]; this.s0[to] = this.s0[from]; this.s1[to] = this.s1[from];
    this.a0[to] = this.a0[from]; this.grav[to] = this.grav[from]; this.drag[to] = this.drag[from]; this.flo[to] = this.flo[from]; this.seed[to * 2] = this.seed[from * 2];
  }
  update(dt) {
    let i = 0;
    while (i < this.n) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.move(this.n - 1, i); this.n--; continue; }
      const k = i * 3, dr = Math.exp(-this.drag[i] * dt);
      this.vel[k] *= dr; this.vel[k + 2] *= dr;
      this.vel[k + 1] = this.vel[k + 1] * dr - this.grav[i] * dt;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.pos[k + 1] < this.flo[i] && this.grav[i] > 0) { this.pos[k + 1] = this.flo[i]; this.vel[k + 1] *= -0.3; this.vel[k] *= 0.6; this.vel[k + 2] *= 0.6; }
      const t = 1 - this.life[i] / this.ml[i];
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t; this.seed[i * 2 + 1] = t;
      this.col[i * 4] = this.rgb[k]; this.col[i * 4 + 1] = this.rgb[k + 1]; this.col[i * 4 + 2] = this.rgb[k + 2];
      this.col[i * 4 + 3] = this.a0[i] * (1 - t) * Math.min(1, t * 8 + 0.2);
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    this.aPos.needsUpdate = true; this.aCol.needsUpdate = true; this.aSize.needsUpdate = true; if (this.aSeed) this.aSeed.needsUpdate = true;
  }
}

export class FX {
  constructor(scene) {
    this.soft = new PSys(scene, 1300, 'soft');
    this.wet = new PSys(scene, 900, 'wet');
    this.glow = new PSys(scene, 700, 'glow');
    // 刹车印
    const max = 360;
    this.skidMax = max; this.skidI = 0;
    const geo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new T.MeshBasicMaterial({ color: new T.Color(0x111111).convertSRGBToLinear(), transparent: true, opacity: 0.38, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.skid = new T.InstancedMesh(geo, mat, max);
    const z = new T.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < max; i++) this.skid.setMatrixAt(i, z);
    this.skid.frustumCulled = false;
    scene.add(this.skid);
    this.o = new T.Object3D();
    this.last = new Map();
  }
  setScale(s) { for (const k of ['soft', 'wet', 'glow']) this[k].mat.uniforms.uScale.value = s; }
  update(dt) { this.soft.update(dt); this.wet.update(dt); this.glow.update(dt); }
  smoke(x, y, z, dark = 0.3, amt = 1) {
    const c = 0.25 + (1 - dark) * 0.5;
    this.soft.emit(x + rand(-0.3, 0.3), y, z + rand(-0.3, 0.3), rand(-0.4, 0.4), rand(1.2, 2.4), rand(-0.4, 0.4), rand(1.2, 2.2), 0.8 * amt, 3.2 * amt, c, c, c * 1.02, 0.5, -0.3, 0.6);
  }
  fire(x, y, z) {
    this.glow.emit(x + rand(-0.5, 0.5), y, z + rand(-0.5, 0.5), rand(-0.4, 0.4), rand(1.5, 3.5), rand(-0.4, 0.4), rand(0.4, 0.8), 1.4, 0.3, 1.0, rand(0.35, 0.6), 0.1, 0.9, -1, 0.5);
  }
  // 漂移时后轮搓出来的白烟：k 越大越浓
  tyre(x, y, z, vx, vz, k) {
    const c = rand(0.78, 0.92); this.soft.emit(x + rand(-0.25, 0.25), y + 0.36, z + rand(-0.25, 0.25), vx * 0.2 + rand(-0.6, 0.6), rand(0.7, 1.5), vz * 0.2 + rand(-0.6, 0.6), rand(0.9, 1.7), 0.7, 1.9 + 1.6 * k, c, c, c, 0.09 + 0.12 * k, -0.2, 1.0);
  }
  sparks(x, y, z, n = 10, v = 6) {
    for (let i = 0; i < n; i++) this.glow.emit(x, y, z, rand(-v, v), rand(1, v), rand(-v, v), rand(0.25, 0.6), 0.16, 0.05, 1.0, rand(0.6, 0.85), 0.3, 1, 14, 0.5);
  }
  dust(x, y, z, r = 0.75, g = 0.68, b = 0.55, n = 2) {
    for (let i = 0; i < n; i++) this.soft.emit(x + rand(-0.3, 0.3), y + 0.2, z + rand(-0.3, 0.3), rand(-0.8, 0.8), rand(0.3, 1.0), rand(-0.8, 0.8), rand(0.6, 1.2), 0.6, 2.2, r, g, b, 0.35, -0.1, 1.2);
  }
  spray(x, y, z) {
    this.wet.emit(x + rand(-0.2, 0.2), y, z + rand(-0.2, 0.2), rand(-1.2, 1.2), rand(4, 6), rand(-1.2, 1.2), rand(0.8, 1.2), 0.5, 1.1, 0.8, 0.92, 1.0, 0.85, 9, 0.2);
  }
  // 落水的水花：一圈往外溅的水珠，中间一股往上冒；k 是大小
  splash(x, y, z, k = 1) {
    const S = this.wet, n = Math.round(14 + 24 * k), r0 = 0.35 * k;
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.283), v = rand(0.8, 2.6) * (0.6 + 0.5 * k);
      S.emit(x + Math.cos(a) * r0, y, z + Math.sin(a) * r0, Math.cos(a) * v, rand(2.0, 4.6) * (0.55 + 0.45 * k), Math.sin(a) * v, rand(0.5, 1.0), 0.24 + 0.2 * k, 0.6 + 0.62 * k, 0.86, 0.93, 0.97, 0.9, 10, 0.4, y - 0.15);
    }
    for (let i = 0; i < 4 * k; i++) S.emit(x + rand(-r0, r0), y + 0.1, z + rand(-r0, r0), rand(-0.5, 0.5), rand(3, 5.5) * (0.5 + 0.5 * k), rand(-0.5, 0.5), rand(0.7, 1.1), 0.5 * k, 1.25 * k, 0.9, 0.95, 0.98, 0.75, 10, 0.3, y - 0.2);
  }
  // 撞断的消防栓：白花花的水柱，散开的水珠，落地溅起的水花
  jet(x, y, z, v) {
    const S = this.wet;
    for (let i = 0; i < 2; i++) S.emit(x + rand(-0.05, 0.05), y + rand(0, 0.5), z + rand(-0.05, 0.05), rand(-0.3, 0.3), v * rand(0.92, 1.06), rand(-0.3, 0.3), rand(0.7, 1.0), 0.3, 0.62, 0.9, 0.95, 1.0, 0.75, 9.5, 0.1);
    S.emit(x, y + 0.2, z, rand(-1.7, 1.7), v * rand(0.7, 1.0), rand(-1.7, 1.7), rand(1.3, 2.0), 0.2, 0.75, 0.84, 0.92, 1.0, 0.5, 9.5, 0.1);
    if (Math.random() < 0.6) { const a = rand(0, 6.283), r = rand(0.3, 2.6); S.emit(x + Math.cos(a) * r, 0.2, z + Math.sin(a) * r, rand(-0.5, 0.5), rand(0.6, 1.8), rand(-0.5, 0.5), rand(0.25, 0.45), 0.25, 0.8, 0.88, 0.94, 1.0, 0.4, 6, 0.4); }
  }
  explosion(x, y, z) {
    this.glow.emit(x, y + 1, z, 0, 0, 0, 0.35, 14, 22, 1, 0.85, 0.5, 1);
    for (let i = 0; i < 36; i++) {
      const a = Math.random() * 6.283, v = rand(2, 9);
      this.glow.emit(x, y + 1, z, Math.cos(a) * v, rand(2, 9), Math.sin(a) * v, rand(0.5, 1.1), rand(2.5, 4.5), 0.5, 1, rand(0.3, 0.6), 0.08, 1, 2, 1.8);
    }
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * 6.283, v = rand(1, 5);
      this.soft.emit(x, y + 1.5, z, Math.cos(a) * v, rand(2, 6), Math.sin(a) * v, rand(2, 3.5), 2, 7, 0.16, 0.15, 0.15, 0.7, -0.6, 1.2);
    }
    this.sparks(x, y + 1, z, 30, 14);
  }
  // 车辆漂移/急刹时留下轮胎印
  skidMark(car, on) {
    const s = Math.sin(car.h), c = Math.cos(car.h);
    const ax = car.t.wid / 2 - 0.2, az = car.t.len / 2 - 0.9, rise = Math.tan(car.tpitch || 0) * az, tilt = Math.tan(car.troll || 0) * ax;
    let prev = this.last.get(car.id);
    const cur = [car.x - c * ax - s * az, car.z + s * ax - c * az, car.x + c * ax - s * az, car.z - s * ax - c * az, car.y + rise - tilt, car.y + rise + tilt];
    if (!on || !car.grounded) { this.last.delete(car.id); return; }
    if (!prev) { this.last.set(car.id, cur); return; }
    for (let w = 0; w < 2; w++) {
      const x0 = prev[w * 2], z0 = prev[w * 2 + 1], x1 = cur[w * 2], z1 = cur[w * 2 + 1];
      const L = Math.hypot(x1 - x0, z1 - z0);
      if (L < 0.05 || L > 4) continue;
      const o = this.o;
      o.position.set((x0 + x1) / 2, (prev[4 + w] + cur[4 + w]) / 2 + 0.035, (z0 + z1) / 2);
      o.rotation.set(-Math.atan2(cur[4 + w] - prev[4 + w], L), Math.atan2(x1 - x0, z1 - z0), 0, 'YXZ');
      o.scale.set(0.26, 1, L + 0.05);
      o.updateMatrix();
      this.skid.setMatrixAt(this.skidI, o.matrix);
      this.skidI = (this.skidI + 1) % this.skidMax;
    }
    this.skid.instanceMatrix.needsUpdate = true;
    this.last.set(car.id, cur);
  }
}
