// 车载电台：四个原创电台。音乐全部由程序实时合成——每首歌的调式、和弦进行、旋律和鼓点都是随机生成的，
// 不用任何音频文件。开车时按 R 换台。
import { rand, randi, pick } from './util.js';

export const STATIONS = [
  { name: '晚霞 FM', tag: '合成器流行', style: 'synth', bpm: [94, 104] },
  { name: '海风电台', tag: 'Lo-Fi 慢摇', style: 'lofi', bpm: [72, 82] },
  { name: '涡轮 104', tag: '电子舞曲', style: 'house', bpm: [120, 126] },
  { name: '像素频道', tag: '8 位芯片乐', style: 'chip', bpm: [136, 150] },
  { name: '沙滩椅 FM', tag: '木吉他 Bossa', style: 'bossa', bpm: [116, 128], lock: 'bossa' },
  { name: '夜班放克', tag: '放克', style: 'funk', bpm: [100, 110], lock: 'funk' },
];
const W1 = ['霓虹', '夕阳', '海风', '午夜', '旧港', '雨夜', '天际', '潮汐', '灯塔', '街角', '流星', '晚霞', '沙滩', '月台', '汽水', '星光', '白浪', '远方'];
const W2 = ['公路', '慢车', '来信', '漫步', '巡游', '心跳', '追逐', '之夏', '回声', '航线', '信号', '派对', '狂奔', '余温', '日记', '飞驰', '暗号', '列车'];
const SCALES = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11] };
// 和弦进行（按音阶级数，从 0 起）
const PROGS = {
  minor: [[0, 5, 2, 6], [0, 3, 4, 0], [0, 5, 3, 4], [0, 6, 5, 4], [0, 2, 5, 4], [5, 6, 0, 0], [0, 3, 6, 2]],
  major: [[0, 4, 5, 3], [0, 5, 3, 4], [3, 4, 0, 5], [0, 3, 1, 4], [0, 2, 3, 4], [5, 3, 0, 4], [0, 3, 0, 4]],
};
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

function makeTitle() {
  for (let k = 0; k < 20; k++) {
    const a = pick(W1), b = pick(W2);
    if (a !== b && !a.split('').some(ch => b.includes(ch))) return a + b;
  }
  return '晚霞公路';
}
// 两小节（32 个十六分音符）的旋律动机：{ deg 音阶级数, len 长度 }
function makeMotif(density) {
  const m = new Array(32).fill(null);
  let deg = randi(0, 4);
  for (let s = 0; s < 32; s++) {
    const strong = s % 4 === 0, eighth = s % 2 === 0;
    const p = strong ? density + 0.25 : eighth ? density : density * 0.3;
    if (Math.random() >= p) continue;
    deg = Math.max(-2, Math.min(9, deg + pick([-2, -1, -1, 0, 1, 1, 2, 3, -3])));
    const len = Math.min(32 - s, pick(strong ? [2, 3, 4, 6] : [1, 2, 2, 3]));
    m[s] = { deg, len };
    s += len - 1;
  }
  return m;
}
// 25% 占空比的方波（芯片音乐的经典音色）
function pulseWave(ctx, duty) {
  const n = 32, re = new Float32Array(n), im = new Float32Array(n);
  for (let k = 1; k < n; k++) re[k] = (2 / (k * Math.PI)) * Math.sin(k * Math.PI * duty);
  return ctx.createPeriodicWave(re, im);
}

export class Radio {
  constructor(sfx) {
    this.sfx = sfx;
    this.station = 0;      // -1 表示关
    this.built = false;
    this.song = null;
    this.step = 0;
    this.nextT = 0;        // 下一个十六分音符的时间
    this.gap = 0;
    this.on = false;
    this.hold = 0;
    this.mem = {};
    this.onSong = null;    // (电台序号, 歌名) => {}
  }
  get name() { return this.station >= 0 ? STATIONS[this.station].name : ''; }
  build() {
    const ctx = (this.ctx = this.sfx.ctx);
    this.mix = ctx.createGain(); this.mix.gain.value = 0.5;
    this.tone = ctx.createBiquadFilter(); this.tone.type = 'lowpass'; this.tone.frequency.value = 9000; this.tone.Q.value = 0.3;
    this.hp = ctx.createBiquadFilter(); this.hp.type = 'highpass'; this.hp.frequency.value = 40;
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -18; this.comp.knee.value = 10; this.comp.ratio.value = 4; this.comp.attack.value = 0.005; this.comp.release.value = 0.2;
    this.out = ctx.createGain(); this.out.gain.value = 0;
    this.mix.connect(this.tone); this.tone.connect(this.hp); this.hp.connect(this.comp); this.comp.connect(this.out); this.out.connect(this.sfx.radioBus);
    // 回声（附点八分）
    this.send = ctx.createGain();
    this.dly = ctx.createDelay(1.5); this.dly.delayTime.value = 0.45;
    this.dlp = ctx.createBiquadFilter(); this.dlp.type = 'lowpass'; this.dlp.frequency.value = 2400;
    this.fb = ctx.createGain(); this.fb.gain.value = 0.3;
    const wet = ctx.createGain(); wet.gain.value = 0.32;
    this.send.connect(this.dly); this.dly.connect(this.dlp); this.dlp.connect(this.fb); this.fb.connect(this.dly); this.dlp.connect(wet); wet.connect(this.mix);
    this.pulse = pulseWave(ctx, 0.25);
    this.built = true;
  }
  // 换台：记住当前台播到哪，回来时按经过的时间接着放（像真的电台一直在播）
  set(i) {
    const now = this.built ? this.ctx.currentTime : 0;
    if (this.song && this.station >= 0) this.mem[this.station] = { song: this.song, step: this.step, gap: this.gap, at: now };
    this.station = i;
    this.song = null; this.gap = 0;
    const m = this.mem[i];
    if (m) {
      const st = m.step + Math.floor((now - m.at) / m.song.sd);
      if (m.gap === 0 && st < m.song.bars * 16) { this.song = m.song; this.step = st; }
    }
    if (this.built) {
      this.out.gain.cancelScheduledValues(now);
      this.out.gain.setValueAtTime(0, now);
      this.hold = now + 0.32;
      if (this.on) this.sfx.burst(2300, 0.32, 0.1, 'bandpass', this.sfx.radioBus);
    }
    this.on = false;
  }
  // 买了唱片才有的台
  unlock(rec) { this.rec = rec || {}; if (this.station >= 0 && !this.has(this.station)) this.set(0); }
  has(i) { const k = STATIONS[i].lock; return !k || !!(this.rec && this.rec[k]); }
  next() {
    let i = this.station + 1; while (i < STATIONS.length && !this.has(i)) i++;
    this.set(i >= STATIONS.length ? -1 : i);
    return this.station;
  }
  // 每帧调用；active：玩家在车里
  update(active) {
    if (!this.sfx.ready) return;
    if (!this.built) this.build();
    const ctx = this.ctx, now = ctx.currentTime;
    const want = active && this.station >= 0;
    if (want !== this.on) {
      this.on = want;
      this.out.gain.cancelScheduledValues(now);
      this.out.gain.setTargetAtTime(want ? 1 : 0, Math.max(now, this.hold), want ? 0.12 : 0.2);
      if (want) {
        if (!this.song) this.newSong();
        else if (this.onSong) this.onSong(this.station, this.song.title);
      }
    }
    if (!want) return;
    if (this.nextT < now) this.nextT = Math.max(now, this.hold) + 0.05;
    let guard = 0;
    while (this.nextT < now + 0.22 && guard++ < 32) { this.tick(this.nextT); this.nextT += this.song.sd; }
  }
  newSong() {
    const st = STATIONS[this.station], style = st.style;
    const mode = style === 'chip' ? pick(['major', 'major', 'minor', 'dorian'])
      : style === 'lofi' ? pick(['major', 'dorian', 'minor'])
      : style === 'bossa' ? pick(['major', 'major', 'dorian']) : style === 'funk' ? pick(['dorian', 'dorian', 'minor']) : style === 'house' ? pick(['minor', 'dorian', 'minor']) : pick(['minor', 'minor', 'dorian', 'major']);
    const progs = mode === 'major' ? PROGS.major : PROGS.minor;
    const bpm = rand(st.bpm[0], st.bpm[1]);
    const S = (this.song = {
      style, scale: SCALES[mode], bpm, sd: 60 / bpm / 4,
      root: style === 'chip' ? randi(57, 63) : randi(50, 57),
      progA: pick(progs), progB: pick(progs),
      motifA: makeMotif(style === 'lofi' ? 0.2 : 0.36), motifB: makeMotif(style === 'lofi' ? 0.28 : 0.48),
      kick2: Math.random() < 0.5, keys2: pick([6, 7, 10]),
      stabs: pick([[3, 6, 11], [2, 7, 10], [0, 3, 6, 10], [3, 10, 14]]),
      arp: pick([[0, 1, 2, 1], [0, 1, 2, 3], [0, 2, 1, 2], [2, 1, 0, 1]]),
      sections: [['I', 4], ['A', 8], ['B', 8], ['A', 8], ['O', 4]],
      title: makeTitle(),
    });
    S.bars = S.sections.reduce((a, s) => a + s[1], 0);
    this.step = 0;
    if (this.built) {
      const t = this.ctx.currentTime;
      this.dly.delayTime.setValueAtTime(S.sd * 3, t);
      this.tone.frequency.setValueAtTime(style === 'lofi' ? 3200 : style === 'chip' ? 7000 : 10000, t);
    }
    if (this.onSong) this.onSong(this.station, S.title);
  }
  tick(t) {
    const S = this.song;
    if (this.gap > 0) { if (--this.gap === 0) this.newSong(); return; }
    if (this.step >= S.bars * 16) { this.jingle(t); this.gap = 12; this.step = 0; return; }
    const i = this.step++, bar = Math.floor(i / 16), s = i % 16;
    let b = bar, part = 'A', sib = 0, slen = 8;
    for (const [p, n] of S.sections) { if (b < n) { part = p; sib = b; slen = n; break; } b -= n; }
    const cd = (part === 'B' ? S.progB : S.progA)[bar % 4];
    this[S.style](t, s, bar, part, cd, sib, slen);
  }

  // ---------- 音色 ----------
  degNote(deg, oct = 0) {
    const S = this.song, n = S.scale.length, o = Math.floor(deg / n), i = ((deg % n) + n) % n;
    return S.root + (o + oct) * 12 + S.scale[i];
  }
  chord(deg, n = 3) { return [0, 2, 4, 6].slice(0, n).map(k => this.degNote(deg + k)); }
  voice(type, f, t, dur, vol, o = {}) {
    const c = this.ctx, osc = c.createOscillator();
    if (type === 'pulse') osc.setPeriodicWave(this.pulse); else osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(f * o.slide, t + dur);
    if (o.detune) osc.detune.value = o.detune;
    const g = c.createGain(), a = o.a ?? 0.005, r = o.r ?? 0.06;
    let end;
    if (o.decay) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.01, dur));
      end = t + Math.max(a + 0.01, dur);
    } else {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + a);
      g.gain.setValueAtTime(vol, t + Math.max(a, dur));
      g.gain.linearRampToValueAtTime(0, t + Math.max(a, dur) + r);
      end = t + Math.max(a, dur) + r;
    }
    let node = osc;
    if (o.cut) {
      const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = o.q ?? 0.7;
      fl.frequency.setValueAtTime(o.cut, t);
      if (o.cutEnd) fl.frequency.exponentialRampToValueAtTime(o.cutEnd, t + Math.max(0.02, dur));
      osc.connect(fl); node = fl;
    }
    node.connect(g); g.connect(this.mix);
    if (o.send) { const sg = c.createGain(); sg.gain.value = o.send; g.connect(sg); sg.connect(this.send); }
    osc.start(t); osc.stop(end + 0.03);
  }
  hit(t, dur, vol, type, freq, q = 0.7) {
    const c = this.ctx, s = c.createBufferSource(); s.buffer = this.sfx.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(this.mix);
    s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
  }
  kick(t, v = 1) {
    const c = this.ctx, o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * v, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
    o.connect(g); g.connect(this.mix); o.start(t); o.stop(t + 0.4);
    this.hit(t, 0.02, 0.12 * v, 'highpass', 3000);
  }
  snare(t, v = 1) { this.hit(t, 0.17, 0.4 * v, 'bandpass', 1900, 0.8); this.voice('triangle', 185, t, 0.09, 0.25 * v, { decay: true, slide: 0.7 }); }
  clap(t, v = 1) { for (const k of [0, 0.011, 0.022]) this.hit(t + k, 0.03, 0.28 * v, 'bandpass', 1300, 1.2); this.hit(t + 0.03, 0.14, 0.3 * v, 'bandpass', 1200, 0.9); }
  hat(t, v = 1, open = false) { this.hit(t, open ? 0.24 : 0.045, (open ? 0.1 : 0.12) * v, 'highpass', 7600); }
  ep(t, f, dur, vol) { this.voice('sine', f, t, dur, vol, { decay: true, a: 0.006 }); this.voice('triangle', f * 2, t, dur * 0.45, vol * 0.25, { decay: true, a: 0.004 }); }
  melody(t, s, bar, part, cd, type, vol, o) {
    const S = this.song, m = (part === 'B' ? S.motifB : S.motifA)[(bar % 2) * 16 + s];
    if (!m) return;
    let deg = m.deg;
    if (s % 8 === 0) {
      // 重拍落在和弦音上，听起来不刺耳
      let best = deg, bd = 99;
      for (let k = -1; k <= 1; k++) for (const x of [0, 2, 4]) { const c = cd + x + k * 7; if (Math.abs(c - deg) < bd) { bd = Math.abs(c - deg); best = c; } }
      deg = best;
    }
    this.voice(type, mtof(this.degNote(deg, 1)), t, S.sd * m.len * (o.decay ? 1.4 : 0.92), vol, o);
  }

  // ---------- 曲风 ----------
  // 木吉他：拨弦，很快就弱下去
  pluck(t, f, dur, vol) { this.voice('triangle', f, t, dur, vol, { decay: true, a: 0.003, cut: 3200, cutEnd: 700, send: 0.25 }); this.voice('sawtooth', f, t, dur * 0.35, vol * 0.18, { decay: true, a: 0.002, cut: 2600, cutEnd: 600 }); }
  bossa(t, s, bar, part, cd, sib) {
    const S = this.song, sd = S.sd, u = (bar % 2) * 16 + s, intro = part === 'I';
    // 沙锤一直沙沙响；边击打两小节一轮的节奏
    this.hit(t, 0.035, (s % 4 === 0 ? 0.05 : s % 2 === 0 ? 0.035 : 0.022), 'highpass', 6200);
    if (!(intro && sib < 2)) {
      if ([0, 6, 12, 20, 26].includes(u)) { this.hit(t, 0.03, 0.22, 'bandpass', 1700, 3); this.voice('triangle', 820, t, 0.03, 0.06, { decay: true }); }
      if (s === 0 || s === 6 || s === 8 || s === 14) this.kick(t, s % 8 === 0 ? 0.42 : 0.24);
      if (s === 0 || s === 6) this.voice('sine', mtof(this.degNote(cd, -2)), t, sd * (s ? 2 : 5), 0.28, { a: 0.012, r: 0.07 });
      if (s === 8 || s === 14) this.voice('sine', mtof(this.degNote(cd + 4, -2)), t, sd * (s === 8 ? 5 : 2), 0.24, { a: 0.012, r: 0.07 });
    }
    if ([0, 3, 6, 10, 13, 18, 22, 26, 29].includes(u)) this.chord(cd, 4).forEach((m, i) => this.pluck(t + i * 0.007, mtof(m + 12 * (i === 0 ? 0 : 0)), sd * 3.2, 0.05));
    if (part === 'A' || part === 'B') this.melody(t, s, bar, part, cd, 'triangle', part === 'B' ? 0.10 : 0.075, { decay: true, a: 0.015, send: 0.5 });
  }
  funk(t, s, bar, part, cd, sib, slen) {
    const S = this.song, sd = S.sd, sw = s % 2 ? sd * 0.12 : 0, intro = part === 'I';
    if (!(intro && sib < 1)) {
      if (s === 0 || s === 3 || s === 10 || (S.kick2 && s === 7)) this.kick(t + sw, s === 0 ? 0.9 : 0.6);
      if (s === 4 || s === 12) { this.snare(t, 0.7); this.clap(t, 0.25); }
      if (s === 9 || s === 15) this.snare(t + sw, 0.12);
      this.hat(t + sw, s % 4 === 2 ? 0.8 : s % 2 ? 0.25 : 0.45, s === 14 && bar % 2 === 1);
    }
    // 贝斯：主音打底，八度跳上去，切分收尾
    const L = [0, -9, -9, 0, -9, -9, 7, -9, -9, 4, 0, -9, 7, -9, 6, -9][s];
    if (!intro && L > -9) this.voice('sawtooth', mtof(this.degNote(cd + L, -2)), t + sw, sd * (s === 0 ? 2.2 : 1.1), 0.26, { decay: true, cut: s === 0 ? 1100 : 800, cutEnd: 160, q: 6 });
    // 闷音扫弦
    if ((part === 'A' || part === 'B') && [2, 5, 6, 9, 13, 14].includes(s)) for (const m of this.chord(cd, 3)) this.voice('square', mtof(m + 12), t + sw, sd * 0.5, 0.022, { decay: true, a: 0.002, cut: 3400, cutEnd: 1200 });
    if (part === 'B' && s === 0) for (const m of this.chord(cd, 4)) this.ep(t, mtof(m), sd * 9, 0.05);
    if (part === 'B' || (part === 'A' && bar >= 20)) this.melody(t + sw, s, bar, part, cd, 'sawtooth', 0.05, { cut: 1900, cutEnd: 900, send: 0.3, a: 0.008, r: 0.05 });
  }
  synth(t, s, bar, part, cd, sib, slen) {
    const S = this.song, sd = S.sd, intro = part === 'I', B = part === 'B';
    if (!intro || sib >= 2) {
      if (s === 0 || s === 8 || (S.kick2 && s === 6) || (B && s === 10)) this.kick(t, 0.9);
      if (!intro && (s === 4 || s === 12)) { this.snare(t, 0.75); this.clap(t, 0.4); }
      if (sib === slen - 1 && part !== 'O' && s >= 13) this.snare(t, 0.3 + (s - 12) * 0.12);
    }
    if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.9 : 0.45);
    if (!intro && s % 2 === 0) this.voice('sawtooth', mtof(this.degNote(cd, -2) + (s % 4 === 2 ? 12 : 0)), t, sd * 1.6, 0.2, { decay: true, cut: 560, cutEnd: 180, q: 4 });
    if (s === 0) for (const m of this.chord(cd, 3)) for (const det of [-8, 8]) this.voice('sawtooth', mtof(m), t, sd * 15, 0.04, { a: 0.35, r: 0.5, cut: 1500, detune: det });
    if (part === 'A' || B) { const ch = this.chord(cd, 3); this.voice('square', mtof(ch[S.arp[s % 4] % 3] + 12), t, sd * 0.9, 0.03, { decay: true, cut: 2400, send: 0.5 }); }
    if (B || (part === 'A' && bar >= 20)) this.melody(t, s, bar, part, cd, 'sawtooth', 0.06, { cut: 2600, send: 0.35, a: 0.012, r: 0.1 });
  }
  lofi(t, s, bar, part, cd, sib) {
    const S = this.song, sd = S.sd, sw = s % 4 === 2 ? sd * 0.33 : 0;
    if (!(part === 'I' && sib < 1)) {
      if (s === 0 || s === 7 || (S.kick2 && s === 10)) this.kick(t, 0.65);
      if (s === 4 || s === 12) this.snare(t + 0.012, 0.42);
      if (s % 2 === 0) this.hat(t + sw, (s % 4 === 0 ? 0.32 : 0.48) * (0.8 + Math.random() * 0.4));
    }
    if (s === 0 || s === S.keys2) for (const m of this.chord(cd, 4)) this.ep(t + Math.random() * 0.014, mtof(m), sd * (s === 0 ? 7 : 6), 0.045);
    if (part !== 'I') {
      if (s === 0) this.voice('sine', mtof(this.degNote(cd, -2)), t, sd * 6, 0.3, { a: 0.01, r: 0.08 });
      if (s === 10) this.voice('sine', mtof(this.degNote(cd + 4, -2)), t, sd * 4, 0.24, { a: 0.01, r: 0.08 });
    }
    if (part === 'A' || part === 'B') this.melody(t + sw, s, bar, part, cd, 'triangle', 0.08, { decay: true, a: 0.01, send: 0.45 });
    if (Math.random() < 0.25) this.hit(t + Math.random() * sd, 0.008, 0.02 + Math.random() * 0.03, 'highpass', 2500);
  }
  house(t, s, bar, part, cd, sib) {
    const S = this.song, sd = S.sd, intro = part === 'I';
    if (s % 4 === 0 && !(intro && sib < 2)) this.kick(t, 1);
    if (!intro && (s === 4 || s === 12)) this.clap(t, 0.75);
    if (s % 4 === 2) this.hat(t, 0.85, true);
    else if (part === 'B' || part === 'O') this.hat(t, 0.32);
    if (!intro && s % 4 === 2) this.voice('sawtooth', mtof(this.degNote(cd, -2) + (S.kick2 && s === 14 ? 12 : 0)), t, sd * 1.3, 0.22, { decay: true, cut: 900, cutEnd: 200, q: 6 });
    if (part !== 'I' && S.stabs.includes(s)) for (const m of this.chord(cd, 3)) this.voice('sawtooth', mtof(m + 12), t, sd * 2.2, 0.045, { decay: true, cut: 2600, cutEnd: 500, send: 0.35 });
    if (intro && s === 0) for (const m of this.chord(cd, 3)) this.voice('sawtooth', mtof(m), t, sd * 15, 0.03, { a: 1.0, r: 0.4, cut: 900 });
    if (part === 'B') this.melody(t, s, bar, part, cd, 'square', 0.04, { decay: true, cut: 3000, send: 0.4 });
  }
  chip(t, s, bar, part, cd, sib) {
    const S = this.song, sd = S.sd, intro = part === 'I';
    if (s === 0 || s === 8 || (S.kick2 && s === 11)) this.voice('triangle', 120, t, 0.12, 0.32, { decay: true, slide: 0.35 });
    if (!intro && (s === 4 || s === 12)) this.hit(t, 0.11, 0.28, 'bandpass', 3200, 0.5);
    if (s % 2 === 0) this.hit(t, 0.03, 0.07, 'highpass', 9000);
    if (!intro && s % 2 === 0) this.voice('triangle', mtof(this.degNote(cd + (s % 8 === 4 ? 4 : 0), -1)), t, sd * 1.8, 0.24, { a: 0.002, r: 0.02 });
    if (part !== 'O' || sib < 2) { const ch = this.chord(cd, 3); this.voice('pulse', mtof(ch[s % 3] + 12), t, sd * 0.9, part === 'B' ? 0.018 : 0.03, { a: 0.002, r: 0.01 }); }
    if (part === 'A' || part === 'B') this.melody(t, s, bar, part, cd, part === 'B' ? 'square' : 'pulse', 0.04, { a: 0.004, r: 0.03 });
  }
  // 歌与歌之间的台标
  jingle(t) {
    const S = this.song, type = { synth: 'sawtooth', lofi: 'sine', house: 'square', chip: 'pulse' }[S.style];
    [0, 4, 7, 12].forEach((x, i) => this.voice(type, mtof(S.root + 12 + x), t + i * 0.13, 0.7, 0.06, { decay: true, cut: 3000, send: 0.5 }));
  }
}
