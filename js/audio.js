// 合成音效：引擎、警笛、喇叭、撞击、爆炸、任务提示、雨声和雷声（无需音频文件）
// 声音分四路：音效、电台、环境声，再汇到总音量，每一路都能在设置里单独调
// 引擎声在 engine-audio.js：玩家的车一台，附近最近的三辆车各一台（有远近、左右和多普勒）
import { loadEngineWorklet, EngineVoice, Gearbox } from './engine-audio.js';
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
      // 老的简单引擎声：浏览器不支持 AudioWorklet 时用
      this.eGain = ctx.createGain(); this.eGain.gain.value = 0;
      this.eFilt = ctx.createBiquadFilter(); this.eFilt.type = 'lowpass'; this.eFilt.frequency.value = 500;
      this.e1 = ctx.createOscillator(); this.e1.type = 'sawtooth'; this.e1.frequency.value = 50;
      this.e2 = ctx.createOscillator(); this.e2.type = 'square'; this.e2.frequency.value = 25;
      const g2 = ctx.createGain(); g2.gain.value = 0.5;
      this.e1.connect(this.eFilt); this.e2.connect(g2); g2.connect(this.eFilt);
      this.eFilt.connect(this.eGain); this.eGain.connect(this.sfxBus);
      this.e1.start(); this.e2.start();
      const bq = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
      const gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
      const panner = () => (ctx.createStereoPanner ? ctx.createStereoPanner() : gain(1));
      this.shaper = k => { const w = ctx.createWaveShaper(), n = 512, c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } w.curve = c; return w; };
      // 警笛：方波经过喇叭（带通 + 轻微失真），有远近、左右和多普勒
      this.sGain = gain(0);
      this.sOsc = ctx.createOscillator(); this.sOsc.type = 'square'; this.sOsc.frequency.value = 700;
      this.sOsc2 = ctx.createOscillator(); this.sOsc2.type = 'sawtooth'; this.sOsc2.frequency.value = 702;
      const sBp = bq('bandpass', 1300, 0.55), sLp = bq('lowpass', 4500), s2g = gain(0.35);
      this.sPan = panner();
      this.sOsc.connect(sBp); this.sOsc2.connect(s2g); s2g.connect(sBp);
      sBp.connect(this.shaper(2.2)).connect(sLp); sLp.connect(this.sGain); this.sGain.connect(this.sPan); this.sPan.connect(this.sfxBus);
      this.sOsc.start(); this.sOsc2.start(); this.sPh = 0;
      // 轮胎尖叫：两个窄带共振（橡胶在路面上"吱——"），音高随打滑程度变
      this.kGain = gain(0);
      const kSrc = loop();
      this.kb1 = bq('bandpass', 1100, 9); this.kb2 = bq('bandpass', 2050, 11);
      const kb2g = gain(0.55);
      kSrc.connect(this.kb1); kSrc.connect(this.kb2); this.kb2.connect(kb2g);
      this.kb1.connect(this.kGain); kb2g.connect(this.kGain); this.kGain.connect(this.sfxBus);
      // 胎噪：车速越快越响的低沉"呼呼"声；湿路面上还有溅水的"嘶嘶"声
      this.roadG = gain(0);
      loop().connect(bq('lowpass', 380)).connect(bq('highpass', 45)).connect(this.roadG);
      this.roadG.connect(this.sfxBus);
      this.sprayG = gain(0);
      loop().connect(bq('bandpass', 2600, 0.5)).connect(this.sprayG);
      this.sprayG.connect(this.sfxBus);
      // 写实引擎声（AudioWorklet），加载完成前先用老的
      this.wk = false;
      loadEngineWorklet(ctx).then(ok => {
        if (!ok) return;
        try {
          this.pv = new EngineVoice(ctx, this.sfxBus, this.noise, { turbo: true });
          this.tv = [0, 1, 2].map(() => ({ v: new EngineVoice(ctx, this.sfxBus, this.noise), g: new Gearbox(), id: 0, cur: null }));
          this.wk = true;
        } catch (e) { this.wk = false; }
      });
      this.pg = new Gearbox(); this.pid = 0;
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
      // 环境：海浪声（一阵一阵的"哗——"）
      this.wvG = gain(0);
      loop().connect(bq('lowpass', 850)).connect(bq('highpass', 90)).connect(this.wvG);
      this.wvG.connect(this.ambBus);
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
  // st.player：{ id, eng, vf, max, thr, hb, grounded, warm }（不在车里为 null）
  // st.traffic：附近的车 [{ id, eng, vf, max, thr, hb, grounded, d 距离, pan 左右, vr 接近速度 }]
  frame(st) {
    if (!this.ready) return;
    const t = this.ctx.currentTime, dt = st.paused ? 0 : Math.min(0.1, Math.max(0.001, st.dt || 1 / 60));
    // 玩家的车：换车时设定发动机，停着的车先打火
    const pl = st.player;
    if (pl) {
      if (pl.id !== this.pid) {
        this.pid = pl.id;
        this.pg.setProfile(pl.eng);
        if (this.wk) this.pv.setProfile(pl.eng);
        if (pl.warm) this.pg.running(pl.vf, pl.max); else { this.pg.start(); this.starter(); }
      }
      this.pg.update(dt, pl);
    } else {
      if (this.pid) { this.pid = 0; this.pg.stop(); }
      if (this.pg.p) this.pg.update(dt, { vf: 0, max: 40, thr: 0, hb: true, grounded: true });
    }
    const live = !st.paused;
    if (this.wk) {
      this.pv.update(this.pg, this.pg.p && live ? 1 : 0, 0, 1, 1, dt);
      this.eGain.gain.setTargetAtTime(0, t, 0.1);
      this.traffic(live ? st.traffic || [] : [], dt);
    } else {
      // 老引擎声（没有 AudioWorklet 时）：也跟着变速箱的转速走
      const r = this.pg.p ? this.pg.rpm / this.pg.p.red : 0;
      const f = 30 + r * 160;
      this.e1.frequency.setTargetAtTime(f, t, 0.03);
      this.e2.frequency.setTargetAtTime(f * 0.5, t, 0.03);
      this.eFilt.frequency.setTargetAtTime(300 + r * 1700, t, 0.05);
      this.eGain.gain.setTargetAtTime(this.pg.on && live ? 0.04 + this.pg.load * 0.05 : 0, t, 0.08);
    }
    // 警笛：长音（4 秒一个来回）或急促音；离得近、正在靠近时音调更高
    const sp = st.sirenPitch || 1;
    this.sPh += dt * (st.yelp ? 3.1 : 0.24);
    const ph = this.sPh % 1;
    const sw = st.yelp ? 0.5 - 0.5 * Math.cos(ph * Math.PI * 2) : ph < 0.62 ? Math.sin((ph / 0.62) * Math.PI / 2) : Math.cos(((ph - 0.62) / 0.38) * Math.PI / 2);
    const sf = (650 + 850 * sw) * sp;
    this.sOsc.frequency.setTargetAtTime(sf, t, 0.012);
    this.sOsc2.frequency.setTargetAtTime(sf * 1.004, t, 0.012);
    this.sGain.gain.setTargetAtTime(st.paused ? 0 : st.siren * st.siren * 0.11, t, 0.12);
    if (this.sPan.pan) this.sPan.pan.setTargetAtTime(st.sirenPan || 0, t, 0.08);
    // 轮胎尖叫：打滑越厉害音调越高，还有一点抖动
    const sk = st.skid;
    this.kb1.frequency.setTargetAtTime(950 + 380 * sk + (Math.random() - 0.5) * 90, t, 0.03);
    this.kb2.frequency.setTargetAtTime(1900 + 600 * sk + (Math.random() - 0.5) * 160, t, 0.03);
    this.kGain.gain.setTargetAtTime(live ? sk * sk * 0.32 : 0, t, 0.04);
    // 胎噪和溅水声（只在车里）
    const spd = pl ? Math.min(1, Math.abs(pl.vf) / 45) : 0;
    this.roadG.gain.setTargetAtTime(live && pl && pl.grounded && !pl.boat ? spd * 0.11 : 0, t, 0.15);
    this.sprayG.gain.setTargetAtTime(live && pl && pl.grounded ? spd * (pl.boat ? 0.13 : (st.wet || 0) * 0.05) : 0, t, 0.2);
    this.aGain.gain.setTargetAtTime(0.015 + st.wind * 0.06, t, 0.3);
    const wv = 0.5 + 0.5 * Math.sin(t * 0.62) * Math.sin(t * 0.23 + 1.3);
    this.wvG.gain.setTargetAtTime(live ? (st.sea || 0) * (0.05 + 0.13 * wv * wv) : 0, t, 0.5);
    // 车里听到的雨声闷一些
    this.rGain.gain.setTargetAtTime((st.rain || 0) * (st.inCar ? 0.07 : 0.11), t, 0.4);
  }
  // 附近的车：最近的三辆各分一个发动机声音，车离开了就把声音让给新来的
  traffic(list, dt) {
    for (const s of this.tv) s.cur = list.find(w => w.id === s.id) || null;
    for (const w of list) {
      if (this.tv.some(s => s.cur === w)) continue;
      const s = this.tv.find(x => !x.cur);
      if (!s) break;
      s.cur = w; s.id = w.id;
      s.v.setProfile(w.eng); s.g.setProfile(w.eng); s.g.running(w.vf, w.max);
    }
    for (const s of this.tv) {
      const w = s.cur;
      if (!w) {
        if (s.id) { s.id = 0; s.g.stop(); }
        if (s.g.p) { s.g.update(dt, { vf: 0, max: 40, thr: 0, hb: true, grounded: true }); s.v.update(s.g, 0, 0, 1, 1, dt); }
        continue;
      }
      s.g.update(dt, w);
      const att = Math.min(1, 6 / Math.max(1, w.d)) * 0.6;
      const air = Math.max(0, 1 - w.d / 90);
      const pitch = 343 / (343 - Math.max(-60, Math.min(60, w.vr || 0)));
      s.v.update(s.g, att, w.pan || 0, air, pitch, dt);
    }
  }
  // 起动机：带着发动机转的"嗡嗡嗡"
  starter() {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(190, t + 0.5);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 7.5;
    const lg = ctx.createGain(); lg.gain.value = 0.5;
    const am = ctx.createGain(); am.gain.value = 0.5;
    lfo.connect(lg); lg.connect(am.gain);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.9;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06, t + 0.04); g.gain.setValueAtTime(0.06, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(am); am.connect(f); f.connect(g); g.connect(this.sfxBus);
    o.start(t); lfo.start(t); o.stop(t + 0.65); lfo.stop(t + 0.65);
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
  // 喇叭：两个音（大三度）的电喇叭，有点"破"；货车低沉、跑车尖一些；k 是远近音量，pan 左右
  horn(k = 1, pan = 0, kind = 'car') {
    if (!this.ready || k <= 0.01) return;
    const ctx = this.ctx, t = ctx.currentTime, dur = kind === 'ship' ? 1.9 : kind === 'boat' ? 0.75 : 0.42;
    const f0 = kind === 'ship' ? 98 : kind === 'boat' ? 248 : kind === 'truck' ? 300 : kind === 'sport' ? 480 : 415;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = kind === 'ship' ? 420 : 1800; bp.Q.value = 0.7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4200 * (0.5 + 0.5 * k);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * k, t + 0.012); g.gain.setValueAtTime(0.16 * k, t + dur - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pn) pn.pan.value = Math.max(-1, Math.min(1, pan));
    bp.connect(this.shaper(2.5)).connect(lp); lp.connect(g); g.connect(pn || this.sfxBus); if (pn) pn.connect(this.sfxBus);
    for (const [f, a] of [[f0, 1], [f0 * 1.26, 0.8]]) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.01);
      const og = ctx.createGain(); og.gain.value = a;
      o.connect(og); og.connect(bp); o.start(t); o.stop(t + dur + 0.05);
    }
  }
  // 一群人叫好：几层带通噪声慢慢起来再落下去，夹几声口哨
  cheer(k = 1) {
    if (!this.ready) return; const ctx = this.ctx, t = ctx.currentTime;
    for (const [f, q, a, d] of [[620, 1.6, 0.2, 1.5], [1050, 2.2, 0.15, 1.3], [1750, 2.5, 0.07, 1.1]]) {
      const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; const b = ctx.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f * 0.85, t); b.frequency.linearRampToValueAtTime(f * 1.15, t + 0.35); b.frequency.linearRampToValueAtTime(f * 0.9, t + d);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a * k, t + 0.18); g.gain.setValueAtTime(a * k, t + d * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.5); s.connect(b); b.connect(g); g.connect(this.sfxBus); s.start(t, Math.random()); s.stop(t + d + 0.6);
    }
    for (const w of [0.25, 0.62]) { this.tone(1900, 0.16, 0.035 * k, 'sine', w, 1.35); this.tone(2500, 0.24, 0.03 * k, 'sine', w + 0.16, 0.72); }
  }
  thud() { this.burst(300, 0.18, 0.35); }
  step() { this.burst(900, 0.05, 0.04, 'highpass'); }
  // 划水、蹚水；落水的"扑通"
  stroke(k = 1) { this.burst(620, 0.3, 0.07 * k, 'bandpass'); this.burst(1900, 0.16, 0.028 * k, 'highpass', this.sfxBus, 0.03); }
  splash(k = 1) {
    this.burst(190, 0.35, 0.5 * k); this.burst(800, 0.75, 0.3 * k, 'bandpass', this.sfxBus, 0.02);
    this.burst(2400, 0.6, 0.12 * k, 'highpass', this.sfxBus, 0.05); this.burst(1200, 1.1, 0.07 * k, 'bandpass', this.sfxBus, 0.3);
  }
  cash() { [880, 1175, 1568].forEach((f, i) => this.tone(f, 0.18, 0.12, 'triangle', i * 0.07)); }
  win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 0.14, 'triangle', i * 0.11)); }
  fail() { [392, 311, 233].forEach((f, i) => this.tone(f, 0.35, 0.12, 'sawtooth', i * 0.16)); }
  blip() { this.tone(1320, 0.08, 0.08, 'square'); }
  star() { this.tone(660, 0.12, 0.1, 'square'); this.tone(990, 0.16, 0.08, 'square', 0.1); }
  door() { this.burst(1200, 0.08, 0.2, 'bandpass'); this.tone(160, 0.08, 0.15, 'square'); }
  talk() { this.tone(740, 0.06, 0.05, 'sine'); }
}
