// 夜莺酒馆的点唱机：有人在附近就一直放歌，站在店外听到的是闷在里面的声音；走近按 E 投一块钱换一首。
// 和车载电台用同一套合成音乐，但是另外一台：不影响车上在听哪个台。
import { Radio, STATIONS } from './radio.js';
import { roomOf, toLocal } from './indoor.js';
const { hypot, max } = Math;

const AT = [0.5, 2.92], FAR = 13;      // 机器正面在屋里的位置（tools/blender/rooms/rooms.py 的 bar）；店外多远还听得见
const LIST = ['bossa', 'lofi', 'funk', 'synth'].map(s => STATIONS.findIndex(q => q.style === s));
export class Jukebox {
  constructor(G) { this.G = G; this.r = new Radio(G.sfx); this.r.station = -1; this.o = null; this.n = 0; this.v = 0; }
  // 音量和闷不闷：在店里看离机器多远；在街上看离门脸多远
  hear() {
    const G = this.G, p = G.player;
    if (G.state !== 'play' || G.playerCar || G.busy && !G.shop.src) return null;
    const c = roomOf(p.x, p.z);
    if (c) { if (c.key !== 'bar') return null; const [X, Y] = toLocal(c, p.x, p.z); return { o: c, v: 0.22 + 0.42 / (1 + (hypot(X - AT[0], Y - AT[1]) / 2.4) ** 2), f: 9000 }; }
    let best = null, bd = FAR;
    for (const S of G.rooms.slots) {
      const o = S.shop; if (!o || o.key !== 'bar') continue;
      const [X, Y] = toLocal(o, p.x, p.z), d = hypot(max(0, -X, X - o.sw), max(0, -Y));
      if (Y < 0.5 && d < bd) { bd = d; best = o; }
    }
    return best && { o: best, v: 0.15 * (1 - bd / FAR) ** 1.4, f: 520 };
  }
  update() {
    const h = this.hear(), r = this.r, x = this.G.sfx;
    if (!x.ready || (!h && !r.on)) return;
    if (!r.built) {
      r.build(); this.lp = r.ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.4; this.lp.frequency.value = h.f; this.g = r.ctx.createGain(); this.g.gain.value = 0;
      r.out.disconnect(); r.out.connect(this.lp); this.lp.connect(this.g); this.g.connect(x.radioBus);
    }
    if (h && h.o !== this.o) { this.o = h.o; this.n = h.o.i; this.pick(); }      // 每家店开头放的不一样
    r.update(!!h);
    if (!h) return;
    const t = r.ctx.currentTime;
    this.g.gain.setTargetAtTime(h.v, t, 0.15); this.lp.frequency.setTargetAtTime(h.f, t, 0.12); this.v = h.v;
  }
  // 换一种风格，新写一首
  pick() { const r = this.r, i = LIST[this.n++ % LIST.length]; r.on = false; r.song = null; delete r.mem[i]; r.set(i); }
  get title() { return this.r.song ? this.r.song.title : ''; }
  // 站在机器跟前：提示和按键
  serve(o, X, Y, ctl) {
    const G = this.G;
    if (hypot(X - AT[0] - 0.35, Y - AT[1]) > 0.95 || G.player.aiming) return false;
    G.prompt = `${G.touchHint('E')}点一首歌（$1）${this.title ? `　正在放《${this.title}》` : ''}`;
    if (!ctl.action) return true;
    if (G.save.money < 1) { G.hud.toast('连一块钱都没有了'); return true; }
    G.addMoney(-1); G.sfx.tone(2350, 0.05, 0.1, 'triangle'); G.sfx.tone(1760, 0.09, 0.09, 'triangle', 0.06); G.sfx.burst(700, 0.1, 0.16, 'bandpass', G.sfx.sfxBus, 0.3);
    if (this.o !== o) { this.o = o; this.n = o.i; }
    this.pick(); if (G.sfx.ready) { if (!this.r.built) this.update(); this.r.update(true); }
    if (this.title) G.hud.radio('点唱机', this.title);
    return true;
  }
}
