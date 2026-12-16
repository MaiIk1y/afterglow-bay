// 合成音效：引擎、警笛、喇叭、撞击、爆炸、任务提示（无需音频文件）
export class Sfx {
  constructor() { this.ctx = null; this.on = true; this.ready = false; }
  init() {
    if (this.ready) { this.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain();
      this.master.gain.value = this.on ? 0.55 : 0;
      this.master.connect(ctx.destination);
      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      // 引擎
      this.eGain = ctx.createGain(); this.eGain.gain.value = 0;
      this.eFilt = ctx.createBiquadFilter(); this.eFilt.type = 'lowpass'; this.eFilt.frequency.value = 500;
      this.e1 = ctx.createOscillator(); this.e1.type = 'sawtooth'; this.e1.frequency.value = 50;
      this.e2 = ctx.createOscillator(); this.e2.type = 'square'; this.e2.frequency.value = 25;
      const g2 = ctx.createGain(); g2.gain.value = 0.5;
      this.e1.connect(this.eFilt); this.e2.connect(g2); g2.connect(this.eFilt);
      this.eFilt.connect(this.eGain); this.eGain.connect(this.master);
      this.e1.start(); this.e2.start();
      // 警笛
      this.sGain = ctx.createGain(); this.sGain.gain.value = 0;
      this.sOsc = ctx.createOscillator(); this.sOsc.type = 'triangle'; this.sOsc.frequency.value = 700;
      this.sOsc.connect(this.sGain); this.sGain.connect(this.master); this.sOsc.start();
      // 轮胎尖叫
      this.kGain = ctx.createGain(); this.kGain.gain.value = 0;
      const kf = ctx.createBiquadFilter(); kf.type = 'bandpass'; kf.frequency.value = 1400; kf.Q.value = 3;
      const ks = ctx.createBufferSource(); ks.buffer = this.noise; ks.loop = true;
      ks.connect(kf); kf.connect(this.kGain); this.kGain.connect(this.master); ks.start();
      // 环境风声/城市底噪
      this.aGain = ctx.createGain(); this.aGain.gain.value = 0.02;
      const af = ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 380;
      const as = ctx.createBufferSource(); as.buffer = this.noise; as.loop = true;
      as.connect(af); af.connect(this.aGain); this.aGain.connect(this.master); as.start();
      this.ready = true;
    } catch (e) { this.ctx = null; }
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }
  setOn(on) {
    this.on = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.55 : 0, this.ctx.currentTime, 0.05);
  }
  frame(st) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const eng = st.inCar ? 0.05 + st.throttle * 0.05 : 0;
    const f = 42 + st.rpm * 120;
    this.e1.frequency.setTargetAtTime(f, t, 0.06);
    this.e2.frequency.setTargetAtTime(f * 0.5, t, 0.06);
    this.eFilt.frequency.setTargetAtTime(300 + st.rpm * 1700, t, 0.08);
    this.eGain.gain.setTargetAtTime(eng, t, 0.1);
    const wail = 700 + 260 * Math.sin(t * Math.PI * 2 * 0.55);
    this.sOsc.frequency.setTargetAtTime(st.yelp ? (Math.floor(t * 4) % 2 ? 960 : 720) : wail, t, 0.02);
    this.sGain.gain.setTargetAtTime(st.siren * 0.07, t, 0.15);
    this.kGain.gain.setTargetAtTime(st.skid * 0.09, t, 0.05);
    this.aGain.gain.setTargetAtTime(0.015 + st.wind * 0.06, t, 0.3);
  }
  burst(freq, dur, vol, type = 'lowpass') {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  tone(freq, dur, vol, type = 'triangle', when = 0, slide = 0) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  crash(v) { const k = Math.min(1, v / 20); this.burst(500 + k * 1800, 0.25 + k * 0.3, 0.25 + k * 0.5); this.tone(90, 0.2, 0.2 * k, 'square', 0, 0.5); }
  boom() { this.burst(260, 1.6, 1.0); this.tone(70, 0.9, 0.6, 'sine', 0, 0.35); }
  horn() { this.tone(392, 0.38, 0.09, 'square'); this.tone(494, 0.38, 0.07, 'square'); }
  thud() { this.burst(300, 0.18, 0.35); }
  step() { this.burst(900, 0.05, 0.04, 'highpass'); }
  cash() { [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, 0.12, 'triangle', i * 0.07)); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 0.14, 'triangle', i * 0.11)); }
  fail() { [392, 311, 233].forEach((f, i) => this.tone(f, 0.35, 0.12, 'sawtooth', i * 0.16)); }
  blip() { this.tone(1320, 0.08, 0.08, 'square'); }
  star() { this.tone(660, 0.12, 0.1, 'square'); this.tone(990, 0.16, 0.08, 'square', 0.1); }
  door() { this.burst(1200, 0.08, 0.2, 'bandpass'); this.tone(160, 0.08, 0.15, 'square'); }
}
