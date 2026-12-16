// 合成音效：引擎、警笛、喇叭、撞击、爆炸、任务提示、雨声和雷声（无需音频文件）
// 声音分四路：音效、电台、环境声，再汇到总音量，每一路都能在设置里单独调
export const VOL_DEFAULT = { master: 0.85, sfx: 1, radio: 0.7, amb: 0.8 };
// 滑块是线性的，耳朵听响度接近对数，所以平方一下，小音量时更好调
const curve = v => Math.max(0, Math.min(1, v)) ** 2;

export class Sfx {
  constructor() { this.ctx = null; this.ready = false; this.vol = Object.assign({}, VOL_DEFAULT); }
  init() {
    if (this.ready) { this.resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      const bus = () => { const g = ctx.createGain(); g.connect(this.master); return g; };
      this.sfxBus = bus(); this.radioBus = bus(); this.ambBus = bus();
      this.applyVolumes(true);
      const len = ctx.sampleRate;
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      const loop = () => { const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(); return s; };
      // 引擎
      this.eGain = ctx.createGain(); this.eGain.gain.value = 0;
      this.eFilt = ctx.createBiquadFilter(); this.eFilt.type = 'lowpass'; this.eFilt.frequency.value = 500;
      this.e1 = ctx.createOscillator(); this.e1.type = 'sawtooth'; this.e1.frequency.value = 50;
      this.e2 = ctx.createOscillator(); this.e2.type = 'square'; this.e2.frequency.value = 25;
      const g2 = ctx.createGain(); g2.gain.value = 0.5;
      this.e1.connect(this.eFilt); this.e2.connect(g2); g2.connect(this.eFilt);
      this.eFilt.connect(this.eGain); this.eGain.connect(this.sfxBus);
      this.e1.start(); this.e2.start();
      // 警笛
      this.sGain = ctx.createGain(); this.sGain.gain.value = 0;
      this.sOsc = ctx.createOscillator(); this.sOsc.type = 'triangle'; this.sOsc.frequency.value = 700;
      this.sOsc.connect(this.sGain); this.sGain.connect(this.sfxBus); this.sOsc.start();
      // 轮胎尖叫
      this.kGain = ctx.createGain(); this.kGain.gain.value = 0;
      const kf = ctx.createBiquadFilter(); kf.type = 'bandpass'; kf.frequency.value = 1400; kf.Q.value = 3;
      loop().connect(kf); kf.connect(this.kGain); this.kGain.connect(this.sfxBus);
      // 环境：风声 / 城市底噪
      this.aGain = ctx.createGain(); this.aGain.gain.value = 0.02;
      const af = ctx.createBiquadFilter(); af.type = 'lowpass'; af.frequency.value = 380;
      loop().connect(af); af.connect(this.aGain); this.aGain.connect(this.ambBus);
      // 环境：雨声（沙沙的高频 + 打在地上的低频）
      this.rGain = ctx.createGain(); this.rGain.gain.value = 0;
      const rf = ctx.createBiquadFilter(); rf.type = 'bandpass'; rf.frequency.value = 2600; rf.Q.value = 0.6;
      const rl = ctx.createBiquadFilter(); rl.type = 'lowpass'; rl.frequency.value = 700;
      const rlg = ctx.createGain(); rlg.gain.value = 0.7;
      const rs = loop();
      rs.connect(rf); rf.connect(this.rGain);
      rs.connect(rl); rl.connect(rlg); rlg.connect(this.rGain);
      this.rGain.connect(this.ambBus);
      this.ready = true;
    } catch (e) { this.ctx = null; }
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); }
  // v：{ master, sfx, radio, amb }，取值 0–1
  setVolumes(v) {
    for (const k of Object.keys(VOL_DEFAULT)) if (Number.isFinite(v[k])) this.vol[k] = Math.max(0, Math.min(1, v[k]));
    this.applyVolumes(false);
  }
  applyVolumes(now) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, set = (node, v) => { if (now) node.gain.value = v; else node.gain.setTargetAtTime(v, t, 0.04); };
    set(this.master, 0.62 * curve(this.vol.master));
    set(this.sfxBus, curve(this.vol.sfx));
    set(this.radioBus, 0.9 * curve(this.vol.radio));
    set(this.ambBus, 1.2 * curve(this.vol.amb));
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
    // 车里听到的雨声闷一些
    this.rGain.gain.setTargetAtTime((st.rain || 0) * (st.inCar ? 0.07 : 0.11), t, 0.4);
  }
  burst(freq, dur, vol, type = 'lowpass', out = this.sfxBus, when = 0) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = this.noise;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }
  tone(freq, dur, vol, type = 'triangle', when = 0, slide = 0, out = this.sfxBus) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  // 雷声：先一声脆响，再是长长的低频滚动；dist 越远越闷越晚
  thunder(delay = 0, k = 1) {
    if (!this.ready) return;
    this.burst(900, 0.35, 0.25 * k, 'lowpass', this.ambBus, delay);
    this.burst(160, 2.8, 0.9 * k, 'lowpass', this.ambBus, delay + 0.08);
    this.burst(90, 3.6, 0.7 * k, 'lowpass', this.ambBus, delay + 0.5);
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
  talk() { this.tone(740, 0.06, 0.05, 'sine'); }
}
