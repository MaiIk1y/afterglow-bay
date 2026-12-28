// 枪声、爆炸、换弹、击中的声音：全部现场合成。每种枪的声音先算成一段波形存着，开枪时直接放，
// 按远近调音量、发闷、延迟（声音走得比光慢）。
const R = Math.random;
// 一把枪的声音由几层叠起来：清脆的炸响、低沉的膛压、胸口能感觉到的闷响、枪机、远处的回声
const G = {
  pistol: { len: 0.7, f0: 7600, f1: 1500, tf: 0.016, tb: 0.040, a1: 0.9, a2: 1.9, fh: 210, fl: 70, tt: 0.055, a3: 0.36, mech: 0.05, a4: 0.16, tail: 0.24, tr: 0.20, drive: 2.0 },
  revolver: { len: 1.0, f0: 6800, f1: 1050, tf: 0.024, tb: 0.070, a1: 1.0, a2: 2.2, fh: 170, fl: 48, tt: 0.085, a3: 0.52, mech: 0, a4: 0, tail: 0.33, tr: 0.30, drive: 2.4 },
  smg: { len: 0.5, f0: 6600, f1: 1700, tf: 0.012, tb: 0.030, a1: 0.75, a2: 1.6, fh: 230, fl: 85, tt: 0.040, a3: 0.3, mech: 0.035, a4: 0.2, tail: 0.17, tr: 0.15, drive: 1.8 },
  shotgun: { len: 1.2, f0: 5600, f1: 760, tf: 0.034, tb: 0.105, a1: 0.9, a2: 2.7, fh: 140, fl: 40, tt: 0.12, a3: 0.72, mech: 0, a4: 0, tail: 0.4, tr: 0.36, drive: 2.8 },
  rifle: { len: 1.0, f0: 9000, f1: 1350, tf: 0.018, tb: 0.052, a1: 1.3, a2: 2.2, fh: 190, fl: 58, tt: 0.065, a3: 0.42, mech: 0.045, a4: 0.14, tail: 0.36, tr: 0.30, drive: 2.3 },
  sniper: { len: 1.9, f0: 9800, f1: 850, tf: 0.026, tb: 0.090, a1: 1.6, a2: 2.5, fh: 150, fl: 40, tt: 0.12, a3: 0.66, mech: 0, a4: 0, tail: 0.52, tr: 0.62, drive: 2.8 },
};
function gunWave(sr, p) {
  const n = Math.ceil(sr * p.len), o = new Float32Array(n);
  let l1 = 0, l2 = 0, h = 0, ph = 0, m1 = 0, t1 = 0, t2 = 0;
  const echo = [[0.085, 0.30], [0.15, 0.24], [0.24, 0.17], [0.37, 0.11]].map(([t, a]) => [Math.round(t * sr * (0.9 + 0.2 * R())), a * p.tail * 2]);
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = R() * 2 - 1;
    h += (w - h) * 0.55; const crack = (w - h) * Math.exp(-t / 0.0042) * p.a1;
    const fc = p.f1 + (p.f0 - p.f1) * Math.exp(-t / p.tf), k = 1 - Math.exp(-2 * Math.PI * fc / sr);
    l1 += (w - l1) * k; l2 += (l1 - l2) * k;
    const blast = l2 * Math.exp(-t / p.tb) * p.a2 * 1.5;
    ph += 2 * Math.PI * (p.fl + (p.fh - p.fl) * Math.exp(-t / 0.022)) / sr;
    const thump = Math.sin(ph) * Math.exp(-t / p.tt) * p.a3 * Math.min(1, t / 0.001);
    let mech = 0;
    if (p.a4 && t > p.mech && t < p.mech + 0.05) { const u = t - p.mech; m1 += (w - m1) * 0.5; mech = (w - m1) * (Math.exp(-u / 0.005) + (u > 0.022 ? 0.8 * Math.exp(-(u - 0.022) / 0.006) : 0)) * p.a4; }
    t1 += (w - t1) * 0.19; t2 += (t1 - t2) * 0.19;
    o[i] = crack + blast + thump + mech + t2 * 1.7 * p.tail * Math.exp(-t / p.tr) * (1 - Math.exp(-t / 0.025));
  }
  // 建筑之间弹回来的几声
  const d = o.slice(); let e1 = 0;
  for (const [q, a] of echo) { e1 = 0; for (let i = q; i < n; i++) { e1 += (d[i - q] - e1) * 0.24; o[i] += e1 * a; } }
  let mx = 0; for (let i = 0; i < n; i++) { o[i] = Math.tanh(o[i] * p.drive); mx = Math.max(mx, Math.abs(o[i])); }
  const fo = Math.round(sr * 0.08); for (let i = 0; i < n; i++) o[i] = o[i] / mx * 0.92 * Math.min(1, (n - i) / fo);
  return o;
}
// 爆炸：一声闷雷似的巨响，后面拖着碎石和滚动的低频
function boomWave(sr) {
  const n = Math.ceil(sr * 3.2), o = new Float32Array(n); let a = 0, b = 0, c = 0, d = 0, ph = 0, mx = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = R() * 2 - 1, fc = 130 + 5200 * Math.exp(-t / 0.05) + 500 * Math.exp(-t / 0.4), k = 1 - Math.exp(-2 * Math.PI * fc / sr);
    a += (w - a) * k; b += (a - b) * k; c += (w - c) * 0.012; d += (c - d) * 0.02; ph += 2 * Math.PI * (30 + 75 * Math.exp(-t / 0.09)) / sr;
    let v = b * 2.6 * Math.exp(-t / 0.32) + Math.sin(ph) * 1.5 * Math.exp(-t / 0.42) + d * 26 * Math.exp(-t / 1.0) * (1 - Math.exp(-t / 0.1));
    if (t > 0.25 && R() < 0.0016 * Math.exp(-(t - 0.25) / 0.8)) v += (R() - 0.5) * 0.9;     // 掉下来的碎块
    o[i] = Math.tanh(v * 1.7); mx = Math.max(mx, Math.abs(o[i]));
  }
  for (let i = 0; i < n; i++) o[i] = o[i] / mx * 0.95 * Math.min(1, (n - i) / (sr * 0.4));
  return o;
}
function rocketWave(sr) {
  const n = Math.ceil(sr * 1.5), o = new Float32Array(n); let a = 0, b = 0, h = 0, ph = 0, mx = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = R() * 2 - 1, k = 1 - Math.exp(-2 * Math.PI * (700 + 3800 * Math.exp(-t / 0.5)) / sr);
    a += (w - a) * k; b += (a - b) * k; h += (b - h) * 0.02; ph += 2 * Math.PI * (50 + 100 * Math.exp(-t / 0.05)) / sr;
    o[i] = Math.tanh(((b - h) * 2.4 * Math.exp(-t / 0.45) + (b - h) * 5 * Math.exp(-t / 0.03) + Math.sin(ph) * 1.3 * Math.exp(-t / 0.12)) * 1.6); mx = Math.max(mx, Math.abs(o[i]));
  }
  for (let i = 0; i < n; i++) o[i] = o[i] / mx * 0.9 * Math.min(1, (n - i) / (sr * 0.2));
  return o;
}
// 波形都按 48000 算（放的时候浏览器自己换算成声卡的采样率）。标题画面时一段一段先算好，
// 这样第一次拿枪、警察第一次开枪都不会卡一下
const RATE = 48000, waves = {}, cache = {};
export const WAVES = ['pistol', 'smg', 'rifle', 'boom', 'shotgun', 'revolver', 'sniper', 'rocket'];
export const makeWave = id => waves[id] || (waves[id] = id === 'boom' ? boomWave(RATE) : id === 'rocket' ? rocketWave(RATE) : gunWave(RATE, G[id] || G.pistol));
export class GunSound {
  // sfx：audio.js 的声音总管；ear：听的人（镜头）在哪、右边朝哪
  constructor(sfx, ear) { this.s = sfx; this.ear = ear; }
  buf(id) {
    const s = this.s; if (!s.ready) return null;
    if (cache[id]) return cache[id];
    const d = makeWave(id), b = s.ctx.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0);
    return (cache[id] = b);
  }
  // 拿到枪的时候先把波形算好，第一枪就不会卡一下
  warm(id) { if (G[id] || id === 'rocket') this.buf(id); if (id === 'rocket' || id === 'grenade') this.buf('boom'); }
  // 声源相对镜头：距离、左右
  place(x, y, z) {
    const e = this.ear(), dx = x - e.x, dy = y - e.y, dz = z - e.z, d = Math.hypot(dx, dy, dz);
    return { d, pan: d < 1 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * e.rx + dz * e.rz) / d)) };
  }
  play(id, x, y, z, vol = 1, rate = 1) {
    const b = this.buf(id); if (!b) return;
    const ctx = this.s.ctx, { d, pan } = this.place(x, y, z), far = id === 'boom' ? 420 : 260;
    if (d > far) return;
    const t = ctx.currentTime + d / 343, src = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    src.buffer = b; src.playbackRate.value = rate * (0.97 + 0.06 * R());
    lp.type = 'lowpass'; lp.frequency.value = 500 + 17000 * Math.exp(-d / (id === 'boom' ? 120 : 70));
    g.gain.value = vol * (id === 'boom' ? 1.3 : 0.85) / (1 + d / (id === 'boom' ? 40 : 16)) * (1 - d / far);
    src.connect(lp); lp.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.s.sfxBus); } else g.connect(this.s.sfxBus);
    src.start(t);
  }
  // 短促的小声音：金属、玻璃、墙面、弹壳、枪机
  tick(freq, dur, vol, type, x, y, z, when = 0, q = 1) {
    const s = this.s; if (!s.ready) return;
    let k = 1, pan = 0;
    if (x !== undefined) { const p = this.place(x, y, z); if (p.d > 60) return; k = (1 - p.d / 60) / (1 + p.d / 9); pan = p.pan; }
    const ctx = s.ctx, t = ctx.currentTime + when, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = s.noise; f.type = type; f.frequency.value = freq * (0.92 + 0.16 * R()); f.Q.value = q;
    g.gain.setValueAtTime(vol * k, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    n.connect(f); f.connect(g); if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(s.sfxBus); } else g.connect(s.sfxBus);
    n.start(t, R() * 0.5); n.stop(t + dur + 0.03);
  }
  ring(freq, dur, vol, x, y, z, when = 0) {
    const s = this.s; if (!s.ready) return;
    let k = 1; if (x !== undefined) { const p = this.place(x, y, z); if (p.d > 50) return; k = (1 - p.d / 50) / (1 + p.d / 8); }
    s.tone(freq * (0.94 + 0.12 * R()), dur, vol * k, 'triangle', when, 0.96);
  }
  // 子弹打在什么上
  impact(kind, x, y, z) {
    if (kind === 'metal') { this.tick(3600, 0.05, 0.35, 'bandpass', x, y, z, 0, 2); this.ring(1500 + R() * 1400, 0.13, 0.07, x, y, z); }
    else if (kind === 'glass') { this.tick(5200, 0.16, 0.4, 'highpass', x, y, z); this.ring(3100, 0.1, 0.05, x, y, z, 0.02); this.ring(4300, 0.12, 0.04, x, y, z, 0.05); }
    else if (kind === 'flesh') { this.tick(420, 0.09, 0.55, 'lowpass', x, y, z); this.tick(1500, 0.03, 0.2, 'bandpass', x, y, z); }
    else if (kind === 'water') { this.tick(900, 0.22, 0.25, 'bandpass', x, y, z, 0, 0.8); }
    else { this.tick(1700, 0.045, 0.34, 'bandpass', x, y, z, 0, 1.2); this.tick(3800, 0.09, 0.09, 'highpass', x, y, z, 0.015); }
  }
  tink(x, y, z) { this.ring(4200, 0.07, 0.035, x, y, z); this.ring(5600, 0.05, 0.02, x, y, z, 0.05); }
  dry() { this.tick(2600, 0.03, 0.3, 'bandpass', undefined, 0, 0, 0, 3); }
  // 换弹：卸下、插上、上膛
  reload(kind, T) {
    const c = (w, f, v) => this.tick(f, 0.045, v, 'bandpass', undefined, 0, 0, w, 2.5);
    if (kind === 'shell') { c(0.12, 1500, 0.3); c(0.17, 2600, 0.22); return; }
    c(T * 0.13, 2100, 0.3); c(T * 0.15, 900, 0.3); c(T * 0.56, 1700, 0.32); c(T * 0.60, 2700, 0.38); c(T * 0.60, 700, 0.3); c(T * 0.80, 2300, 0.32); c(T * 0.88, 3000, 0.4); c(T * 0.88, 1100, 0.3);
  }
  pump(d = 0.18) { this.tick(1500, 0.06, 0.36, 'bandpass', undefined, 0, 0, d, 2); this.tick(2500, 0.05, 0.4, 'bandpass', undefined, 0, 0, d + 0.16, 2); }
  draw(metal) { this.tick(metal ? 2400 : 900, 0.06, 0.2, 'bandpass', undefined, 0, 0, 0, 1.5); this.tick(700, 0.1, 0.12, 'lowpass'); }
  swing(k = 1) {
    const s = this.s; if (!s.ready) return;
    const ctx = s.ctx, t = ctx.currentTime, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = s.noise; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(350, t); f.frequency.exponentialRampToValueAtTime(1500 * k, t + 0.10); f.frequency.exponentialRampToValueAtTime(420, t + 0.22);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22 * k, t + 0.09); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.24);
    n.connect(f); f.connect(g); g.connect(s.sfxBus); n.start(t, R() * 0.5); n.stop(t + 0.28);
  }
  punch(x, y, z, k = 1) { this.tick(260, 0.11, 0.9 * k, 'lowpass', x, y, z); this.tick(1300, 0.035, 0.4 * k, 'bandpass', x, y, z); }
  bounce(x, y, z, v) { this.tick(1900, 0.04, Math.min(0.4, v * 0.05), 'bandpass', x, y, z, 0, 3); this.ring(900, 0.06, Math.min(0.08, v * 0.012), x, y, z); }
}
