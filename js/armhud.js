// 武器的界面：准星（按散布张开）、命中提示、瞄准镜、弹药、护甲条、武器轮盘、挨打的方向
import { gunIcons } from './guns.js';
import { clamp } from './util.js';
const $ = id => document.getElementById(id);
const FIST = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160" viewBox="0 0 320 160"><g fill="#e3ab84" stroke="#6b3c26" stroke-width="5" stroke-linejoin="round"><path d="M70 56 L142 42 L146 126 L72 112 Z" fill="#3b4a57" stroke="#1c262e"/><path d="M134 40 q10 -10 34 -8 l34 2 q14 4 14 16 q0 10 -12 12 l6 0 q14 4 13 17 q-1 10 -13 11 q10 4 8 15 q-2 10 -14 11 q6 5 2 12 q-5 8 -18 8 l-40 -3 q-14 -3 -16 -12 z"/><path d="M168 62 L206 62 M166 90 L210 90 M170 116 L200 116" fill="none" stroke-width="4"/><path d="M142 66 q26 -10 44 4 q12 10 4 20 q-6 8 -18 6 q-16 -2 -28 4 z"/></g></svg>');
const N = 8, STEP = Math.PI * 2 / N;

export class ArmHud {
  constructor(G, arms, WEAPONS, LIST) {
    this.G = G; this.A = arms; this.W = WEAPONS; this.L = LIST; this.c = {}; this.nameT = 0; this.hitT = 0; this.mem = {}; this.open = false; this.key = '';
    const src = gunIcons(G.renderer, G.scene.environment, 320, 160); src.fist = FIST;
    this.icons = src; this.img = {};
    for (const id of LIST) { const im = this.img[id] = new Image(); im.onload = () => { this.key = ''; }; im.src = src[id] || FIST; }
    this.dirEl = [0, 1, 2, 3].map(() => { const d = document.createElement('i'); $('dirs').appendChild(d); return d; });
    this.cv = $('wheel');
  }
  set(id, k, v, f) { const q = id + k; if (this.c[q] === v) return; this.c[q] = v; f($(id), v); }
  // 命中：1 打中，2 爆头，3 打倒
  hit(k) { this.hitT = k === 3 ? 0.42 : 0.24; const e = $('hitm'); e.className = k === 3 ? 'k' : k === 2 ? 'h' : 'n'; }

  update(dt) {
    const G = this.G, A = this.A, w = A.w, a = A.ammo(), ch = G.player, foot = G.state === 'play' && !ch.swim && (!G.playerCar || A.dvT > 0), C = A.cam;
    // 准星
    const aim = foot && !A.wheel && !C.scope && (ch.aiming || (w.kind === 'throw' && C.aim > 0)) && A.scopeK < 0.3;
    this.set('cross', 'on', aim, (e, v) => e.classList.toggle('on', v));
    if (aim) {
      const h = innerHeight / 2, g = clamp(Math.tan(A.spread() * Math.PI / 180) / Math.tan(G.camera.fov * Math.PI / 360) * h, 3, 90) + 3;
      this.set('cross', 'g', Math.round(g * 2) / 2, (e, v) => e.style.setProperty('--g', v + 'px'));
      const t = A.pt.ch, hot = !!(t && t.kind !== 'giver' && !t.slain);
      this.set('cross', 'hot', hot, (e, v) => e.classList.toggle('hot', v));
      this.set('cross', 'kind', w.pel ? 'ring' : w.proj ? 'box' : w.kind === 'throw' ? 'dot' : 'std', (e, v) => { e.dataset.k = v; });
    }
    if (this.hitT > 0) this.hitT -= dt;
    this.set('hitm', 'on', this.hitT > 0 && foot, (e, v) => e.classList.toggle('on', v));
    // 换弹进度：准星外面一圈
    const rl = foot && A.rel > 0 && w.kind === 'gun' ? Math.round(A.rel * 50) * 2 : 0;
    this.set('relr', 'v', rl, (e, v) => { e.style.opacity = v ? 1 : 0; e.style.setProperty('--v', v + '%'); });
    // 瞄准镜
    this.set('scope', 'on', !!C.scope && foot, (e, v) => e.classList.toggle('on', v));
    if (C.scope) this.set('scopeT', 't', `${Math.round(A.pt.d)} 米 · ${(62 / G.camera.fov).toFixed(1)}×`, (e, v) => { e.textContent = v; });
    // 弹药
    const show = foot && A.cur !== 'fist' || (this.nameT > 0 && foot);
    if (this.last !== A.cur) { this.last = A.cur; this.nameT = 2.6; this.mem[w.grp] = A.cur; }
    if (this.nameT > 0) this.nameT -= dt;
    this.set('gun', 'on', show, (e, v) => e.classList.toggle('show', v));
    if (show) {
      this.set('gunIc', 'src', A.cur, (e, v) => { e.src = this.icons[v] || FIST; });
      this.set('gunN', 't', w.cn, (e, v) => { e.textContent = v; });
      this.set('gunN', 'on', this.nameT > 0, (e, v) => { e.style.opacity = v ? 1 : 0; });
      const mg = w.kind === 'gun' && a ? String(a.m) : w.kind === 'throw' && a ? '×' + (a.m + a.a) : '', rs = w.kind === 'gun' && a ? String(a.a) : '';
      this.set('amMag', 't', mg, (e, v) => { e.textContent = v; }); this.set('amRes', 't', rs, (e, v) => { e.textContent = v; });
      this.set('amMag', 'low', !!(a && w.kind === 'gun' && a.m <= Math.max(1, w.mag * 0.2)), (e, v) => e.classList.toggle('low', v));
      this.set('am', 'on', !!mg, (e, v) => { e.style.display = v ? '' : 'none'; });
    }
    // 护甲
    const ar = Math.round(A.armor);
    this.set('arbar', 'v', ar, (e, v) => { e.hidden = v <= 0; e.firstElementChild.style.width = v + '%'; });
    // 从哪边挨打
    for (let i = 0; i < 4; i++) {
      const d = A.dirs[i], el = this.dirEl[i]; let o = 0;
      if (d) { d.t -= dt * 0.9; o = clamp(d.t * 1.4, 0, 1); if (d.t <= 0) { A.dirs.splice(i, 1); o = 0; } else { const p = G.playerPos, th = Math.atan2(d.x - p.x, d.z - p.z) - G.cam.yaw; el.style.transform = `rotate(${(-th * 180 / Math.PI).toFixed(1)}deg)`; } }
      if (this.c['d' + i] !== o) { this.c['d' + i] = o; el.style.opacity = o; }
    }
    if (this.open) this.draw();
  }

  // ---------- 武器轮盘 ----------
  openWheel(on) { this.open = on; this.key = ''; this.cv.classList.toggle('show', on); if (on) { this.G.sfx.blip(); this.draw(); } }
  own(g) { return this.L.filter(k => this.W[k].grp === g && this.A.has(k)); }
  best(g) { const o = this.own(g); if (!o.length) return null; return o.includes(this.mem[g]) ? this.mem[g] : o[o.length - 1]; }
  pick(x, y) {
    const i = ((Math.round(Math.atan2(x, -y) / STEP) % N) + N) % N, g = i + 1, cur = this.A.pickId;
    return cur && this.W[cur].grp === g ? cur : this.best(g);
  }
  step(id, dir) {
    const g = this.W[id].grp, o = this.own(g);
    if (o.length > 1) { const n = o[(o.indexOf(id) + dir + o.length) % o.length]; this.mem[g] = n; return n; }
    for (let k = 1; k < N; k++) { const b = this.best(((g - 1 + dir * k + N * 2) % N) + 1); if (b) return b; }
    return id;
  }
  draw() {
    const cv = this.cv, A = this.A, pr = Math.min(2, devicePixelRatio || 1), S = Math.round(clamp(Math.min(innerWidth, innerHeight) * 0.86, 320, 760)), sel = A.pickId, key = sel + S + this.L.map(k => (A.S.own[k] ? A.S.own[k].m + '/' + A.S.own[k].a : '')).join();
    if (key === this.key) return; this.key = key;
    if (cv.width !== S * pr) { cv.width = cv.height = S * pr; cv.style.width = cv.style.height = S + 'px'; }
    const c = cv.getContext('2d'), R = S / 2 - 6, r = R * 0.43, m = S / 2, gs = this.W[sel].grp; c.setTransform(pr, 0, 0, pr, 0, 0); c.clearRect(0, 0, S, S); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < N; i++) {
      const g = i + 1, on = g === gs, id = on ? sel : this.best(g), a0 = -Math.PI / 2 + (i - 0.5) * STEP + 0.018, a1 = a0 + STEP - 0.036, am = (a0 + a1) / 2;
      c.beginPath(); c.arc(m, m, on ? R : R - 7, a0, a1); c.arc(m, m, r, a1, a0, true); c.closePath();
      c.fillStyle = on ? 'rgba(255,106,77,.92)' : id ? 'rgba(8,38,46,.84)' : 'rgba(8,38,46,.5)'; c.fill();
      const x = m + Math.cos(am) * R * 0.71, y = m + Math.sin(am) * R * 0.71, wd = R * 0.40;
      if (id) {
        const im = this.img[id]; if (im && im.complete && im.naturalWidth) { c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 6; c.shadowOffsetY = 2; c.drawImage(im, x - wd / 2, y - wd / 4 - 6, wd, wd / 2); c.shadowColor = 'transparent'; c.shadowBlur = c.shadowOffsetY = 0; }
        const o = A.S.own[id], w = this.W[id], n = this.own(g).length; c.fillStyle = on ? '#14232b' : '#fff6ea'; c.font = `700 ${Math.round(R * 0.055)}px Oswald, "Noto Sans SC", sans-serif`;
        c.fillText(w.kind === 'gun' ? `${o.m} / ${o.a}` : w.kind === 'throw' ? `×${o.m + o.a}` : '', x, y + wd * 0.27);
        if (n > 1) for (let k = 0; k < n; k++) { c.beginPath(); c.arc(x + (k - (n - 1) / 2) * 10, y + wd * 0.27 + (w.kind === 'melee' ? 0 : 14), 2.6, 0, 7); c.globalAlpha = this.own(g)[k] === id ? 1 : 0.4; c.fill(); c.globalAlpha = 1; }
      }
      c.fillStyle = on ? '#14232b' : id ? 'rgba(255,246,234,.75)' : 'rgba(255,246,234,.3)'; c.font = `700 ${Math.round(R * 0.05)}px Oswald, sans-serif`; c.fillText(String(g), m + Math.cos(am) * (R - 20), m + Math.sin(am) * (R - 20));
    }
    c.beginPath(); c.arc(m, m, r - 5, 0, 7); c.fillStyle = 'rgba(8,38,46,.88)'; c.fill();
    const w = this.W[sel], fs = Math.round(R * 0.075); c.fillStyle = '#ffcf4a'; c.font = `900 ${fs}px "Noto Sans SC", sans-serif`; c.fillText(w.cn, m, m - R * 0.10);
    c.fillStyle = '#fff6ea'; c.font = `400 ${Math.round(R * 0.045)}px "Noto Sans SC", sans-serif`; wrapText(c, w.desc || '', m, m + R * 0.02, r * 1.55, R * 0.066);
    c.globalAlpha = 0.65; c.font = `400 ${Math.round(R * 0.040)}px "Noto Sans SC", sans-serif`; c.fillText('滚轮换同类 · 松开 Q 确定', m, m + R * 0.22); c.globalAlpha = 1;
  }
}
function wrapText(c, s, x, y, W, lh) { let l = '', i = 0; for (const ch of s) { if (c.measureText(l + ch).width > W) { c.fillText(l, x, y + lh * i++); l = ''; } l += ch; } c.fillText(l, x, y + lh * i); }
