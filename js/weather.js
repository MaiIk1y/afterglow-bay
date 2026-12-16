// 天气：晴、多云、小雨、大雨、雷雨。自动模式下每隔几分钟变一次，也可以在设置里固定成晴天或雨天
// 雨丝在 GPU 里下落；路面会慢慢变湿反光，雨停后再慢慢变干；雷雨时有闪电和远处的雷声
import { rainMat } from './materials.js';
import { rand, clamp } from './util.js';
import { groundAt } from './world.js';
const T = window.THREE;

export const STATES = {
  clear: { name: '晴', cloud: 0, rain: 0, dur: [160, 300] },
  cloudy: { name: '多云', cloud: 0.55, rain: 0, dur: [90, 180] },
  drizzle: { name: '小雨', cloud: 0.74, rain: 0.35, dur: [90, 160] },
  rain: { name: '大雨', cloud: 0.88, rain: 0.78, dur: [80, 150] },
  storm: { name: '雷雨', cloud: 1, rain: 1, dur: [60, 120], storm: true },
};
// 自动模式下一种天气（带权重）
const NEXT = {
  clear: [['clear', 2], ['cloudy', 3]],
  cloudy: [['clear', 3], ['drizzle', 2], ['rain', 1]],
  drizzle: [['cloudy', 2], ['rain', 2], ['clear', 1]],
  rain: [['drizzle', 2], ['storm', 1.5], ['cloudy', 1.5]],
  storm: [['rain', 2], ['drizzle', 1]],
};
const weighted = list => {
  let s = 0;
  for (const o of list) s += o[1];
  let r = Math.random() * s;
  for (const o of list) { r -= o[1]; if (r <= 0) return o[0]; }
  return list[list.length - 1][0];
};
const approach = (v, t, step) => (v < t ? Math.min(t, v + step) : Math.max(t, v - step));

export class Weather {
  constructor(G, quality) {
    this.G = G;
    this.mode = 'auto';
    this.state = 'clear';
    this.left = rand(170, 280);
    this.cloud = 0; this.rain = 0; this.wet = 0; this.flash = 0; this.flash2 = 0;
    this.boltT = rand(4, 9);
    this.t = 0;
    this.splash = 0;
    // 雨丝：每根两个顶点（头、尾）
    const n = (this.n = 12000);
    const pos = new Float32Array(n * 6), aD = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random(), b = Math.random(), c = Math.random(), d = Math.random();
      for (let k = 0; k < 2; k++) {
        const v = i * 2 + k;
        pos[v * 3] = a; pos[v * 3 + 1] = b; pos[v * 3 + 2] = c;
        aD[v * 2] = d; aD[v * 2 + 1] = k;
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aD', new T.BufferAttribute(aD, 2));
    this.mat = rainMat();
    this.lines = new T.LineSegments(geo, this.mat);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 5;
    this.lines.visible = false;
    G.scene.add(this.lines);
    this.setQuality(quality);
  }
  // 低画质只画一半雨丝
  setQuality(q) { this.lines.geometry.setDrawRange(0, this.n * 2 * (q === 'high' ? 1 : 0.5)); }
  // 'auto' 自动变化；'clear' 一直晴天；'rain' 一直下雨（偶尔打雷）
  setMode(m) {
    this.mode = m === 'clear' || m === 'rain' ? m : 'auto';
    if (this.mode === 'clear') this.state = 'clear';
    else if (this.mode === 'rain') this.state = this.state === 'storm' ? 'storm' : 'rain';
    this.left = rand(STATES[this.state].dur[0], STATES[this.state].dur[1]);
  }
  // 立刻换成某种天气（测试、剧情用）
  force(state) {
    if (!STATES[state]) return;
    const S = STATES[state];
    this.state = state;
    this.cloud = S.cloud; this.rain = S.rain; this.wet = S.rain > 0 ? 1 : 0;
    this.left = rand(S.dur[0], S.dur[1]);
  }
  label() { return STATES[this.state].name; }
  get storm() { return !!STATES[this.state].storm; }
  advance() {
    if (this.mode === 'clear') this.state = 'clear';
    else if (this.mode === 'rain') this.state = this.state === 'rain' ? 'storm' : 'rain';
    else this.state = weighted(NEXT[this.state]);
    const d = STATES[this.state].dur;
    this.left = rand(d[0], d[1]);
  }
  update(dt) {
    if (dt <= 0) return;
    const G = this.G;
    this.t += dt;
    this.left -= dt;
    if (this.left <= 0) this.advance();
    const S = STATES[this.state];
    // 先起云再下雨；雨停了云才慢慢散
    const cloudT = S.cloud < this.cloud && this.rain > S.rain + 0.05 ? this.cloud : S.cloud;
    const rainT = S.rain > this.rain && this.cloud < S.cloud * 0.8 ? this.rain : S.rain;
    this.cloud = approach(this.cloud, cloudT, dt / 25);
    this.rain = approach(this.rain, rainT, dt / 20);
    // 路面：下雨时慢慢变湿，雨停后慢慢变干
    if (this.rain > 0.05) this.wet = Math.min(1, this.wet + (dt * this.rain) / 25);
    else this.wet = Math.max(0, this.wet - dt / 90);
    // 闪电：一亮，隔一下再闪一次；雷声按距离晚一点到
    this.flash = Math.max(0, this.flash - dt * 4.5);
    if (this.flash2 > 0) { this.flash2 -= dt; if (this.flash2 <= 0) this.flash = Math.max(this.flash, 0.75); }
    if (S.storm && this.rain > 0.7) {
      this.boltT -= dt;
      if (this.boltT <= 0) {
        this.boltT = rand(7, 18);
        this.flash = 1; this.flash2 = rand(0.1, 0.2);
        const far = Math.random();
        G.sfx.thunder(0.3 + far * 2.2, 1 - far * 0.45);
      }
    }
    // 雨点打在地上溅起的水花（只在玩家附近）
    if (this.rain > 0.12 && G.fx) {
      this.splash += dt * this.rain * 80;
      const f = G.focus;
      let n = 0;
      while (this.splash >= 1 && n++ < 12) {
        this.splash -= 1;
        const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 16;
        const x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
        G.fx.soft.emit(x, groundAt(x, z, true) + 0.04, z, rand(-0.5, 0.5), rand(1.1, 1.9), rand(-0.5, 0.5), rand(0.16, 0.26), 0.06, 0.15, 0.86, 0.9, 0.95, 0.5, 9, 0.5);
      }
      this.splash = Math.min(this.splash, 4);
    }
  }
  // 每帧：雨丝的位置、亮度（夜里暗一些，闪电时亮一下）
  render(night) {
    const m = this.mat.uniforms;
    this.lines.visible = this.rain > 0.01;
    m.uRain.value = this.rain;
    m.uT.value = this.t % 600;
    m.uWind.value.set(0.6 + this.rain * 2.4, this.rain * 0.9);
    const k = clamp(0.8 - night * 0.45 + this.flash * 0.3, 0.25, 1.1);
    m.uCol.value.setRGB(0.78 * k, 0.83 * k, 0.9 * k);
    m.uA.value = 0.24 + this.rain * 0.12;
  }
}
