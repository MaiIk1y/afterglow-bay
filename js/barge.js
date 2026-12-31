// 平板驳船：剧情里用来把车接走的。船头是能放下来的跳板，车直接开上甲板。
// 局部坐标：z 正方向是船头（跳板），y = 0 是水面，甲板高 DECK。
import { SEA_Y } from './sea.js';
const T = window.THREE, { sin, cos, PI } = Math;
export const DECK = 1.78;      // 比堤岸高一点，跳板从船头斜着搭到岸上
const LEN = 17, WID = 7, RAMP = 4.4;

// 甲板：钢板拼缝、防滑纹、磨掉的漆，两边和船头刷黄黑警示条
function deckTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 1244; const g = c.getContext('2d'), W = c.width, H = c.height, R = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(41);
  g.fillStyle = '#5a6066'; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.05)'; g.lineWidth = 2; for (let y = 0; y < H; y += 14) for (let x = (y / 14) % 2 * 9; x < W; x += 18) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8, y + 8); g.stroke(); }
  for (let i = 0; i < 70; i++) { const x = R() * W, y = R() * H, r = 20 + R() * 90, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, R() < 0.5 ? 'rgba(112,64,36,.28)' : 'rgba(20,22,26,.30)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  g.strokeStyle = 'rgba(16,18,22,.75)'; g.lineWidth = 3; for (let y = 156; y < H; y += 156) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); } for (const x of [W / 3, W * 2 / 3]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  g.strokeStyle = 'rgba(15,15,17,.42)'; g.lineWidth = 17; for (const x of [W * 0.36, W * 0.64]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 8, H); g.stroke(); }      // 轮胎印
  const haz = (x, y, w, h) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = '#d9a21c'; g.fillRect(x, y, w, h); g.strokeStyle = '#1a1a1c'; g.lineWidth = 17; for (let k = -h; k < w + h; k += 46) { g.beginPath(); g.moveTo(x + k, y + h + 10); g.lineTo(x + k + h + 20, y - 10); g.stroke(); } g.restore(); };
  haz(0, 0, W, 34); g.save(); g.translate(0, H); g.rotate(-PI / 2); haz(0, 0, H, 24); haz(0, W - 24, H, 24); g.restore();
  for (let i = 0; i < 260; i++) { g.fillStyle = R() < 0.6 ? 'rgba(96,56,32,.5)' : 'rgba(210,214,218,.22)'; g.fillRect(R() * W, R() * H, 2 + R() * 9, 1 + R() * 3); }
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
}

export class Barge {
  constructor(G, x, z, h) {
    this.G = G; this.x = x; this.z = z; this.h = h; this.v = 0; this.t = 0; this.lift = 0;
    const g = (this.mesh = new T.Group()), M = (c, r = 0.7, m = 0.1, o = {}) => new T.MeshStandardMaterial(Object.assign({ color: c, roughness: r, metalness: m }, o));
    const hull = M(0x23303a, 0.62, 0.25), red = M(0x6d2a20, 0.8), rail = M(0xd9dcdc, 0.5, 0.3), white = M(0xe4e2da, 0.6), glass = M(0x10171c, 0.12, 0.6), rub = M(0x141414, 0.95), deck = (this.map = deckTex());
    const add = (geo, m, px = 0, py = 0, pz = 0, p = g) => { const q = new T.Mesh(geo, m); q.position.set(px, py, pz); q.castShadow = q.receiveShadow = true; p.add(q); return q; }, box = (w, y, d) => new T.BoxGeometry(w, y, d);
    // 船体：侧面的轮廓拉出宽度；水线以下刷红漆
    const prof = (P, m) => { const s = new T.Shape(); P.forEach(([a, b], i) => (i ? s.lineTo(a, b) : s.moveTo(a, b))); const e = new T.ExtrudeGeometry(s, { depth: WID, bevelEnabled: false }); e.rotateY(-PI / 2); e.translate(WID / 2, 0, 0); add(e, m); };
    prof([[-LEN / 2, DECK], [-LEN / 2, 0.12], [-LEN / 2 + 0.1, 0.12], [LEN / 2 - 0.75, 0.12], [LEN / 2, 0.55], [LEN / 2, DECK]], hull);
    prof([[-LEN / 2, 0.12], [-LEN / 2 + 1, -0.95], [LEN / 2 - 2.3, -0.95], [LEN / 2 - 0.75, 0.12]], red);
    const top = add(new T.PlaneGeometry(WID, LEN), M(0xffffff, 0.86, 0.2, { map: deck }), 0, DECK + 0.006, 0); top.rotation.set(-PI / 2, 0, PI); top.castShadow = false;
    // 舷墙、栏杆、护舷轮胎
    for (const s of [-1, 1]) {
      add(box(0.13, 0.5, LEN - 2.6), hull, s * (WID / 2 - 0.065), DECK + 0.25, -1.3); add(box(0.2, 0.07, LEN - 2.6), rail, s * (WID / 2 - 0.065), DECK + 0.53, -1.3);
      for (let i = 0; i < 5; i++) { const q = add(new T.TorusGeometry(0.4, 0.17, 8, 20), rub, s * (WID / 2 + 0.13), 1.0, -6.6 + i * 3.2); q.rotation.y = PI / 2; }
      add(box(0.22, 0.5, 0.22), rail, s * (WID / 2 - 0.35), DECK + 0.25, LEN / 2 - 0.5);
    }
    // 船尾的小驾驶室
    const cab = new T.Group(); cab.position.set(-1.95, DECK, -6.75); g.add(cab);
    add(box(2.5, 1.05, 2.5), white, 0, 0.525, 0, cab); add(box(2.36, 0.95, 2.36), glass, 0, 1.52, 0, cab); add(box(2.8, 0.14, 2.8), white, 0, 2.06, 0, cab);
    for (const [a, b] of [[-1.18, -1.18], [1.18, -1.18], [-1.18, 1.18], [1.18, 1.18], [0, 1.2], [0, -1.2], [1.2, 0], [-1.2, 0]]) add(box(0.12, 0.98, 0.12), white, a, 1.52, b, cab);
    add(new T.CylinderGeometry(0.045, 0.06, 2.1, 8), rail, 0.7, 3.1, -0.7, cab); add(box(0.9, 0.06, 0.06), rail, 0.7, 3.7, -0.7, cab); add(new T.SphereGeometry(0.11, 10, 8), M(0xfff2d0, 0.4, 0, { emissive: 0xffe2a0, emissiveIntensity: 1.6 }), 0.7, 4.2, -0.7, cab);
    add(new T.CylinderGeometry(0.16, 0.16, 1.5, 10), rub, 2.1, 0.75, -1.2, cab);      // 排气管
    // 跳板
    const r = (this.ramp = new T.Group()); r.position.set(0, DECK - 0.02, LEN / 2); g.add(r); add(box(4.7, 0.12, RAMP), M(0xffffff, 0.86, 0.2, { map: deck }), 0, -0.04, RAMP / 2, r); for (const s of [-1, 1]) add(box(0.14, 0.24, RAMP), hull, s * 2.4, 0.02, RAMP / 2, r);
    G.scene.add(g); this.update(0);
  }
  // 跳板抬多高：0 放平搭在岸上，1 收起来
  update(dt) {
    this.t += dt; const s = sin(this.h), c = cos(this.h); this.x += s * this.v * dt; this.z += c * this.v * dt;
    this.y = SEA_Y + sin(this.t * 1.1) * 0.035; this.pitch = sin(this.t * 0.8 + 1) * 0.004 - this.v * 0.0012; this.roll = sin(this.t * 0.95) * 0.006;
    const g = this.mesh; g.position.set(this.x, this.y, this.z); g.rotation.set(this.pitch, this.h, this.roll, 'YXZ'); this.ramp.rotation.x = 0.122 - this.lift * 1.25;
  }
  // 甲板上的一点在世界里的位置
  at(x, z) { const s = sin(this.h), c = cos(this.h); return { x: this.x + x * c + z * s, z: this.z - x * s + z * c, y: this.y + DECK - this.pitch * z }; }
  // 车停在甲板上，跟着船走
  carry(car, x, z, turn = PI) { const p = this.at(x, z); car.x = p.x; car.z = p.z; car.y = p.y + 0.01; car.h = this.h + turn; car.vx = car.vz = car.av = 0; if (car.sync) car.sync(); }
  remove() { this.G.scene.remove(this.mesh); const done = new Set(); this.mesh.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (!done.has(o.material)) { done.add(o.material); o.material.dispose(); } } }); this.map.dispose(); }
}
