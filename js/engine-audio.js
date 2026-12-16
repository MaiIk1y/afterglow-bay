// 写实引擎声：用 AudioWorklet 实时合成，不需要录音文件。
// · 每台发动机按气缸数和点火间隔产生排气脉冲；脉冲形状按曲轴转角定义，转速高了脉冲自然变窄、连成一片
// · 每个缸的脉冲略有差别，怠速时还有燃烧波动，所以听起来有"抖"和"喘"，不是死板的电子音
// · 排气管、消音器的共鸣用固定频率的滤波器（不随转速变），所以高转不会像快放的录音
// · 变速箱模拟：按车速算档位和转速；起步时离合半联动、换挡断油、断油转速、松油门时排气回火
export const ENGINES = {};
const even = n => Array.from({ length: n }, (_, i) => (i * 720) / n);
const alt = n => Array.from({ length: n }, (_, i) => i % 2);
const def = (k, o) => {
  ENGINES[k] = Object.assign({
    bank: o.fire.map(() => 0), bankAmp: 1, bankDly: 0,
    launch: 0.3, upLo: 0.36, upHi: 0.86, shift: 0.3,
    rise: 9, decay: 30, crackF: 1600, crackT: 0.0011, crack: 0.15, rasp: 0.12, hiss: 0.2, knock: 0, kF: 3000,
    lope: 0.05, miss: 0, popP: 0, turbo: 0,
    f1: 130, q1: 1.3, g1: 7, f2: 500, q2: 1.4, g2: 4, lpLo: 1000, lpHi: 3200, drive: 1.8, vol: 1,
  }, o);
};
// 家用直列四缸：细、有点嗡嗡声，换挡早
def('i4', { fire: even(4), idle: 820, red: 6400, gears: [3.4, 2.0, 1.36, 1.03, 0.82], shift: 0.32, upHi: 0.8,
  f1: 145, q1: 1.4, g1: 7, f2: 560, q2: 1.6, g2: 4, lpLo: 1100, lpHi: 3400, drive: 1.6, vol: 1.53 });
// 小排量高转四缸（敞篷跑车）：尖、脆，松油门有"噼啪"
def('i4s', { fire: even(4), idle: 950, red: 7800, gears: [3.2, 2.15, 1.6, 1.28, 1.05, 0.88], shift: 0.13, launch: 0.42, upHi: 0.95,
  rise: 7, decay: 26, crackF: 2100, crack: 0.3, rasp: 0.22, hiss: 0.3, lope: 0.06, popP: 0.05,
  f1: 170, q1: 1.2, g1: 6, f2: 820, q2: 1.4, g2: 5, lpLo: 1300, lpHi: 5200, drive: 2.4, vol: 1.76 });
// V6（SUV）：圆润、平顺
def('v6', { fire: even(6), bank: alt(6), bankAmp: 0.9, bankDly: 4, idle: 720, red: 6200, gears: [4.0, 2.4, 1.55, 1.15, 0.9, 0.72],
  f1: 120, q1: 1.3, g1: 7, f2: 470, q2: 1.4, g2: 4, lpLo: 1000, lpHi: 3200, drive: 1.8, vol: 1.74 });
// 运动型 V6（双门跑车）
def('v6s', { fire: even(6), bank: alt(6), bankAmp: 0.88, bankDly: 5, idle: 850, red: 7400, gears: [3.3, 2.2, 1.65, 1.3, 1.06, 0.88], shift: 0.12, launch: 0.42, upHi: 0.95,
  rise: 7, decay: 24, crackF: 1900, crack: 0.26, rasp: 0.2, hiss: 0.25, lope: 0.06, popP: 0.04,
  f1: 150, q1: 1.2, g1: 7, f2: 640, q2: 1.3, g2: 5, lpLo: 1200, lpHi: 4800, drive: 2.4, vol: 1.67 });
// 十字曲轴 V8（肌肉车）：两排气缸点火不均匀 → 低沉的"突突"声，怠速明显抖动
def('v8m', { fire: even(8), bank: [0, 1, 1, 0, 1, 0, 0, 1], bankAmp: 0.74, bankDly: 10, idle: 760, red: 6200, gears: [2.9, 1.95, 1.35, 1.0, 0.8], shift: 0.22, launch: 0.36, upHi: 0.92,
  rise: 8, decay: 30, crackF: 1300, crack: 0.25, rasp: 0.22, hiss: 0.2, lope: 0.3, miss: 0.05, popP: 0.06,
  f1: 88, q1: 1.1, g1: 9, f2: 330, q2: 1.2, g2: 5, lpLo: 800, lpHi: 3000, drive: 3.2, vol: 1.2 });
// 普通 V8（警车、皮卡）：低沉但规矩
def('v8', { fire: even(8), bank: [0, 1, 1, 0, 1, 0, 0, 1], bankAmp: 0.84, bankDly: 6, idle: 680, red: 5800, gears: [3.0, 1.9, 1.3, 1.0, 0.78, 0.64], shift: 0.28, launch: 0.32, upHi: 0.85,
  crackF: 1200, rasp: 0.14, hiss: 0.18, lope: 0.08, popP: 0.01,
  f1: 95, q1: 1.2, g1: 8, f2: 360, q2: 1.3, g2: 4, lpLo: 850, lpHi: 2800, drive: 2.4, vol: 1.35 });
// 平面曲轴双涡轮 V8（GT 跑车）：高亢，带涡轮哨音和泄压阀"嘶"声
def('v8f', { fire: even(8), bank: alt(8), bankAmp: 0.92, bankDly: 3, idle: 900, red: 7600, gears: [3.2, 2.2, 1.65, 1.3, 1.07, 0.9, 0.77], shift: 0.1, launch: 0.45, upHi: 0.95,
  rise: 7, decay: 22, crackF: 2200, crack: 0.28, rasp: 0.22, hiss: 0.3, lope: 0.05, popP: 0.05, turbo: 1,
  f1: 160, q1: 1.2, g1: 6, f2: 620, q2: 1.3, g2: 5, lpLo: 1300, lpHi: 5600, drive: 2.4, vol: 1.54 });
// 自然吸气 V10（超跑）：转速极高，尖啸
def('v10', { fire: even(10), bank: alt(10), bankAmp: 0.9, bankDly: 4, idle: 1050, red: 8700, gears: [3.1, 2.2, 1.7, 1.38, 1.15, 0.98, 0.84], shift: 0.08, launch: 0.5, upHi: 0.97,
  rise: 6, decay: 20, crackF: 2500, crack: 0.34, rasp: 0.26, hiss: 0.35, lope: 0.05, popP: 0.08,
  f1: 220, q1: 1.1, g1: 6, f2: 950, q2: 1.2, g2: 6, lpLo: 1500, lpHi: 7000, drive: 2.6, vol: 1.36 });
// 柴油四缸（货车）：咔哒咔哒的燃烧敲击声、转速低、换挡慢
def('diesel', { fire: even(4), idle: 700, red: 4100, gears: [4.2, 2.4, 1.5, 1.05, 0.8], shift: 0.4, launch: 0.38, upHi: 0.8, upLo: 0.42,
  rise: 4, decay: 22, crackF: 2600, crack: 0.18, rasp: 0.1, hiss: 0.3, knock: 0.5, kF: 3100, lope: 0.04, turbo: 0.6,
  f1: 100, q1: 1.2, g1: 8, f2: 420, q2: 1.4, g2: 4, lpLo: 1400, lpHi: 3000, drive: 2, vol: 1.66 });

// 每个缸固定的小差别（点火时刻、力度），让每台发动机有自己的"嗓音"
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function workletCfg(p) {
  const ev = p.fire.map((a, i) => ({
    ang: (a + (p.bank[i] ? p.bankDly : 0) + (hash(i) - 0.5) * 2.5 + 720) % 720,
    amp: (p.bank[i] ? p.bankAmp : 1) * (0.94 + 0.12 * hash(i + 17)),
  })).sort((a, b) => a.ang - b.ang);
  return {
    ev, rise: p.rise, decay: p.decay, crackF: p.crackF, crackT: p.crackT, crack: p.crack, rasp: p.rasp, hiss: p.hiss,
    knock: p.knock, kF: p.kF, lope: p.lope, miss: p.miss, popP: p.popP, popRpm: p.red * 0.38, idle: p.idle, red: p.red,
  };
}

// ---------- 合成器（在音频线程里跑） ----------
const SRC = `
class EngineVoiceProc extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 800, minValue: 0, maxValue: 16000, automationRate: 'k-rate' },
      { name: 'load', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'cut', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'on', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }
  constructor() {
    super();
    this.c = null; this.phi = 0; this.base = 0; this.ni = 0; this.nextAng = 0; this.live = 0;
    this.P = [];
    for (let i = 0; i < 20; i++) this.P.push({ on: 0, x: 0, t: 0, a: 0, ca: 0, pop: 0, kn: 0, tm: 0 });
    this.port.onmessage = e => this.setCfg(e.data);
  }
  setCfg(c) {
    this.c = c; this.ni = 0; this.base = Math.floor(this.phi / 720) * 720;
    this.nextAng = this.base + c.ev[0].ang;
    while (this.nextAng <= this.phi) this.adv();
  }
  adv() {
    this.ni++;
    if (this.ni >= this.c.ev.length) { this.ni = 0; this.base += 720; }
    this.nextAng = this.base + this.c.ev[this.ni].ang;
  }
  fire(rpm, load, cut) {
    const c = this.c, e = c.ev[this.ni];
    const idleK = Math.max(0, Math.min(1, 1 - (rpm - c.idle) / 1600));
    let a = e.amp * (1 + (Math.random() * 2 - 1) * (0.07 + 0.04 * load + c.lope * idleK));
    if (c.miss && Math.random() < c.miss * idleK) a *= 0.35;
    let pop = 0;
    if (cut > 0.5) a *= 0.05; else a *= 0.26 + 0.74 * load;
    if (c.popP > 0 && load < 0.12 && rpm > c.popRpm && Math.random() < c.popP * (cut > 0.5 ? 3 : 1)) pop = 0.6 + Math.random() * 0.9;
    for (let j = 0; j < this.P.length; j++) {
      const p = this.P[j];
      if (p.on) continue;
      p.on = 1; p.x = 0; p.t = 0; p.a = a;
      p.ca = a * c.crack * (0.35 + 0.65 * load) + pop * 0.9;
      p.pop = pop;
      p.kn = c.knock * (1 - 0.5 * load) * (cut > 0.5 ? 0.2 : 1);
      p.tm = Math.round((pop > 0 ? 0.05 : 0.009) * sampleRate);
      this.live++;
      return;
    }
  }
  process(inputs, outputs, params) {
    const o0 = outputs[0] && outputs[0][0], o1 = outputs[1] && outputs[1][0];
    if (!o0) return true;
    const c = this.c;
    const rpm = Math.max(0, params.rpm[0]), load = params.load[0], cut = params.cut[0], on = params.on[0];
    if (!c || (on < 0.5 && this.live === 0)) { o0.fill(0); if (o1) o1.fill(0); return true; }
    const sr = sampleRate, dphi = (rpm * 6) / sr;
    const R = c.rise, D = c.decay, end = R + 8 * D;
    const wc = (2 * Math.PI * c.crackF) / sr, tc = 1 / (c.crackT * sr);
    const wk = (2 * Math.PI * c.kF) / sr, tk = 1 / (0.0009 * sr), tp = 1 / (0.012 * sr);
    const hiss = c.hiss * (0.06 + load * Math.min(1.2, rpm / c.red));
    for (let i = 0; i < o0.length; i++) {
      this.phi += dphi;
      while (this.phi >= this.nextAng) { if (on >= 0.5) this.fire(rpm, load, cut); this.adv(); }
      let s0 = 0, s1 = 0, env = 0;
      if (this.live) {
        for (let j = 0; j < this.P.length; j++) {
          const p = this.P[j];
          if (!p.on) continue;
          p.x += dphi; p.t++;
          const x = p.x, tt = p.t;
          let v = 0;
          if (x < R) v = 0.5 - 0.5 * Math.cos((Math.PI * x) / R);
          else if (x < end) { const y = (x - R) / D; v = (1 - y) * Math.exp(-y); }
          v *= p.a;
          env += v < 0 ? -v : v;
          s0 += v;
          if (tt < p.tm) {
            s0 += p.ca * Math.sin(wc * tt) * Math.exp(-tt * tc);
            if (p.kn > 0) s1 += p.kn * Math.sin(wk * tt) * Math.exp(-tt * tk);
            if (p.pop > 0) s1 += p.pop * (Math.random() * 2 - 1) * Math.exp(-tt * tp);
          }
          if (x >= end && tt >= p.tm) { p.on = 0; this.live--; }
        }
      }
      if (this.phi > 1e6) { this.phi -= this.base; this.nextAng -= this.base; this.base = 0; }
      o0[i] = s0;
      if (o1) o1[i] = s1 + (Math.random() * 2 - 1) * (c.rasp * env + (on >= 0.5 ? hiss : 0));
    }
    return true;
  }
}
registerProcessor('engine-voice', EngineVoiceProc);
`;

// 加载合成器；不支持 AudioWorklet 的环境返回 false（退回老的简单引擎声）
const loaded = new WeakMap();
export function loadEngineWorklet(ctx) {
  if (!ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') return Promise.resolve(false);
  if (!loaded.has(ctx)) {
    const url = URL.createObjectURL(new Blob([SRC], { type: 'application/javascript' }));
    loaded.set(ctx, ctx.audioWorklet.addModule(url).then(() => true, () => false));
  }
  return loaded.get(ctx);
}

const softClip = k => {
  const n = 1024, c = new Float32Array(n), d = Math.tanh(k);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / d; }
  return c;
};

// ---------- 一台发动机的声音（合成器 + 共鸣滤波 + 音量/声像） ----------
export class EngineVoice {
  constructor(ctx, out, noise, opts = {}) {
    this.ctx = ctx;
    this.key = null;
    const bq = (type, f, q = 0.7, g = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = g; return b; };
    const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    this.node = new AudioWorkletNode(ctx, 'engine-voice', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [1, 1] });
    this.prm = this.node.parameters;
    this.hp = bq('highpass', 30, 0.7);
    this.pre = gain(0.45);
    this.sat = ctx.createWaveShaper(); this.sat.oversample = '2x';
    this.pk1 = bq('peaking', 130, 1.3, 7);
    this.pk2 = bq('peaking', 500, 1.4, 4);
    this.lp = bq('lowpass', 2000, 0.8);
    this.exG = gain(1);
    this.nHp = bq('highpass', 450, 0.7);
    this.nLp = bq('lowpass', 7000, 0.7);
    this.nG = gain(0.35);
    this.vG = gain(0);
    this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    this.node.connect(this.hp, 0);
    this.hp.connect(this.pre); this.pre.connect(this.sat); this.sat.connect(this.pk1); this.pk1.connect(this.pk2);
    this.pk2.connect(this.lp); this.lp.connect(this.exG); this.exG.connect(this.vG);
    this.node.connect(this.nHp, 1);
    this.nHp.connect(this.nLp); this.nLp.connect(this.nG); this.nG.connect(this.vG);
    if (this.pan) { this.vG.connect(this.pan); this.pan.connect(out); } else this.vG.connect(out);
    // 涡轮：随增压升高的哨音
    if (opts.turbo) {
      this.tOsc = ctx.createOscillator(); this.tOsc.type = 'sine'; this.tOsc.frequency.value = 2500;
      this.tG = gain(0);
      this.tOsc.connect(this.tG); this.tG.connect(this.vG); this.tOsc.start();
      this.noise = noise;
    }
    this.boost = 0; this.lastLoad = 0;
  }
  setProfile(key) {
    if (key === this.key || !ENGINES[key]) return;
    this.key = key;
    const p = (this.p = ENGINES[key]), t = this.ctx.currentTime;
    this.node.port.postMessage(workletCfg(p));
    this.sat.curve = softClip(p.drive);
    this.pk1.frequency.setValueAtTime(p.f1, t); this.pk1.Q.setValueAtTime(p.q1, t); this.pk1.gain.setValueAtTime(p.g1, t);
    this.pk2.frequency.setValueAtTime(p.f2, t); this.pk2.Q.setValueAtTime(p.q2, t); this.pk2.gain.setValueAtTime(p.g2, t);
    this.exG.gain.setValueAtTime(0.13 * p.vol, t);
    this.nG.gain.setValueAtTime(0.05 * p.vol, t);
    this.boost = 0;
  }
  // g：发动机状态（Gearbox）；vol：音量；pan：-1 左 … 1 右；air：远处高频被空气吸收（0–1）；pitch：多普勒
  update(g, vol, pan = 0, air = 1, pitch = 1, dt = 1 / 60) {
    if (!this.p) return;
    const t = this.ctx.currentTime, p = this.p;
    this.prm.get('rpm').setTargetAtTime(g.rpm * pitch, t, 0.012);
    this.prm.get('load').setTargetAtTime(g.load, t, 0.025);
    this.prm.get('cut').setValueAtTime(g.cut, t);
    this.prm.get('on').setValueAtTime(g.on, t);
    const r = Math.min(1, g.rpm / p.red);
    this.lp.frequency.setTargetAtTime((p.lpLo + (p.lpHi - p.lpLo) * (0.35 * r + 0.65 * g.load)) * (0.3 + 0.7 * air), t, 0.04);
    this.vG.gain.setTargetAtTime(vol, t, 0.05);
    if (this.pan) this.pan.pan.setTargetAtTime(pan, t, 0.06);
    if (this.tOsc) {
      // 增压：转速和油门都高时慢慢建立（涡轮迟滞），松油门很快泄掉
      const want = p.turbo ? g.load * Math.max(0, Math.min(1, (g.rpm / p.red - 0.3) / 0.45)) : 0;
      const k = want > this.boost ? 1.6 : 6;
      const b0 = this.boost;
      this.boost += (want - this.boost) * (1 - Math.exp(-k * dt));
      this.tOsc.frequency.setTargetAtTime(2400 + 4200 * this.boost, t, 0.05);
      this.tG.gain.setTargetAtTime(0.0035 * p.turbo * this.boost * this.boost * vol, t, 0.05);
      // 泄压阀：有增压时突然松油门，"嘶——"一声
      if (b0 > 0.45 && g.load < 0.08 && this.lastLoad > 0.4) this.bov(b0 * vol);
    }
    this.lastLoad = g.load;
  }
  bov(k) {
    if (!this.noise) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(1500, t + 0.4); f.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * k + 0.0001, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    s.connect(f); f.connect(g); g.connect(this.vG);
    s.start(t, Math.random() * 0.4); s.stop(t + 0.5);
  }
}

// ---------- 变速箱和转速（每台发声的车一份） ----------
const ex = (k, dt) => 1 - Math.exp(-k * dt);
export class Gearbox {
  constructor() { this.p = null; this.gear = 1; this.rpm = 0; this.load = 0; this.cut = 0; this.on = 0; this.shiftT = 0; this.cutT = 0; this.blipT = 0; this.state = 'off'; this.stT = 0; this.wob = 0; }
  setProfile(key) { this.p = ENGINES[key] || ENGINES.i4; }
  // 直接处于运转状态（路过的车），不播点火过程
  running(vf = 0, max = 40) { this.state = 'run'; this.on = 1; this.maxV = Math.max(10, max); this.shiftT = 0; this.cutT = 0; this.blipT = 0; this.pickGear(Math.abs(vf)); this.rpm = Math.max(this.p.idle, (this.p.red * Math.abs(vf)) / this.vRed(this.gear)); }
  start() { this.state = 'start'; this.stT = 0; this.gear = 1; }
  stop() { if (this.state !== 'off') this.state = 'off'; }
  vRed(i) { const g = this.p.gears; return (this.maxV * 1.04 * g[g.length - 1]) / g[i - 1]; }
  pickGear(v) {
    const n = this.p.gears.length;
    this.gear = 1;
    while (this.gear < n && (this.p.red * v) / this.vRed(this.gear) > this.p.red * 0.62) this.gear++;
  }
  // s：{ vf 前进速度, max 最高速, thr 油门 -1–1, hb 手刹, grounded 着地 }
  update(dt, s) {
    const p = this.p, idle = p.idle, red = p.red;
    this.maxV = Math.max(10, s.max);
    if (this.state === 'off') {
      this.on = 0; this.load = 0; this.cut = 0;
      this.rpm += (0 - this.rpm) * ex(this.rpm > idle * 0.5 ? 2.5 : 5, dt);
      return this;
    }
    if (this.state === 'start') {
      // 起动机带着转 0.5 秒，然后着火，转速冲高再回到怠速
      this.stT += dt;
      if (this.stT < 0.5) { this.on = this.stT > 0.28 ? 1 : 0; this.rpm = 240 + 60 * Math.sin(this.stT * 46); this.load = 0.2; this.cut = 0; return this; }
      this.state = 'run'; this.on = 1; this.rpm = idle * 0.8; this.blipT = 0.35;
    }
    this.on = 1;
    const v = Math.abs(s.vf), n = p.gears.length;
    const back = s.vf < -0.4 || (s.thr < -0.05 && s.vf < 0.5);
    const pedal = back ? Math.max(0, -s.thr) : Math.max(0, s.thr);
    const braking = !back && s.thr < -0.05 && s.vf > 0.5;
    let tgt, free = false;
    if (back) {
      this.gear = -1;
      tgt = (red * v) / (this.vRed(1) * 0.85);
    } else {
      if (this.gear < 1) this.gear = 1;
      if (this.shiftT > 0) this.shiftT -= dt;
      else if (s.grounded) {
        const rc = (red * v) / this.vRed(this.gear);
        const up = red * (p.upLo + (p.upHi - p.upLo) * Math.pow(pedal, 0.8));
        if (this.gear < n && rc > up) { this.gear++; this.shiftT = p.shift; this.upshift = true; }
        else if (this.gear > 1) {
          const rl = (red * v) / this.vRed(this.gear - 1);
          const down = red * (braking ? 0.34 : 0.24 + 0.16 * pedal);
          const kick = pedal > 0.92 && rl < red * 0.8 && rc < red * 0.5;
          if ((rc < down && rl < red * 0.82) || kick) {
            this.gear--; this.shiftT = p.shift * 0.7; this.upshift = false;
            if (p.shift < 0.2 || kick) this.blipT = 0.14;   // 跑车降挡补油："轰"一下
          }
        }
      }
      tgt = (red * v) / this.vRed(this.gear);
    }
    // 起步：离合半联动，转速先拉到起步转速
    if (this.gear === 1 || this.gear === -1) {
      const launch = idle + pedal * (p.launch * red - idle);
      const k = Math.min(1, v / (this.vRed(1) * 0.35));
      tgt = Math.max(tgt, launch * (1 - k) + tgt * k);
    }
    // 原地拉手刹踩油门、或者车腾空：发动机空转，一路冲到断油转速
    if ((v < 0.6 && s.hb && pedal > 0.05) || (!s.grounded && pedal > 0.05)) { tgt = Math.max(tgt, idle + pedal * (red * 1.05 - idle)); free = true; }
    if (this.blipT > 0) { this.blipT -= dt; tgt = Math.max(tgt, this.state === 'run' && v < 0.5 ? idle * 1.8 : tgt * 1.12); }
    // 怠速时转速有一点点飘
    this.wob += dt * (1.7 + Math.random());
    tgt = Math.max(tgt, idle + 18 * Math.sin(this.wob));
    // 转速跟随：挂着挡时紧跟车速；空转时有惯性
    const k = this.shiftT > 0 ? (this.upshift ? 11 : 16) : free ? (tgt > this.rpm ? 6 : 3) : this.gear === 1 ? 9 : 14;
    this.rpm += (tgt - this.rpm) * ex(k, dt);
    // 断油：碰到红线就断一下，转速掉下来再点火（"嗒嗒嗒"的限速器声）
    if (this.cutT > 0) { this.cutT -= dt; this.rpm -= 2600 * dt; }
    else if (this.rpm >= red) { this.rpm = red; this.cutT = 0.065; }
    let load = pedal;
    if (braking || this.cutT > 0 || (this.shiftT > 0 && this.upshift)) load = 0;
    if (this.blipT > 0) load = Math.max(load, 0.55);
    this.load += (load - this.load) * ex(load > this.load ? 18 : 12, dt);
    // 断油只在碰红线、或者跑车全油门换挡时（点火切断的"啪"声）；普通车换挡只是收油
    this.cut = this.cutT > 0 || (this.shiftT > 0 && this.upshift && pedal > 0.3 && p.shift < 0.2) ? 1 : 0;
    return this;
  }
}
