// 写实发动机声的合成器：在音频线程（AudioWorklet）里跑，engine-audio.js 按文件地址加载它
// 每个参数怎么用见 engine-audio.js 里的 EngineVoice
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
