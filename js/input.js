// 输入：键盘、鼠标（指针锁定或拖拽）、触屏摇杆与按钮、手柄
import { clamp } from './util.js';

const KEYMAP = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  sprint: ['ShiftLeft', 'ShiftRight'], jump: ['Space'], enter: ['KeyF', 'Enter'], action: ['KeyE'],
  horn: ['KeyH'], map: ['KeyM'], pause: ['Escape', 'KeyP'], cam: ['KeyC'], time: ['KeyT'], radio: ['KeyR'], reload: ['KeyR'],
  wheel: ['KeyQ'], aimt: ['KeyV'], phone: ['Tab'],
  ok: ['Enter'], s1: ['Digit1'], s2: ['Digit2'], s3: ['Digit3'], s4: ['Digit4'], s5: ['Digit5'], s6: ['Digit6'], s7: ['Digit7'], s8: ['Digit8'],
};
// 滑块、输入框自己处理按键（方向键调音量），游戏不抢
const isForm = el => !!el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA');
const CODE2ACT = {};
for (const [a, list] of Object.entries(KEYMAP)) for (const c of list) (CODE2ACT[c] ||= []).push(a);

export class Input {
  constructor(canvas, touchLayer) {
    this.canvas = canvas;
    this.held = new Set();
    this.edges = new Set();
    this.mdx = 0; this.mdy = 0;
    this.locked = false;
    this.touchMode = false;
    this.joy = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
    this.lookId = null; this.lx = 0; this.ly = 0;
    this.drag = false;
    this.wheel = 0;
    this.gpPrev = []; this.gpNav = []; this.panel = false;
    this.fire = false; this.aim = false; this.noLock = false;
    this.onUnlock = null;
    this.enabled = false;
    this.menu = false;      // 暂停、设置这类菜单开着时，方向键、空格、Tab 留给菜单用

    window.addEventListener('keydown', e => {
      const acts = CODE2ACT[e.code];
      if (!acts) return;
      if (isForm(e.target) && e.code !== 'Escape') return;
      if (this.enabled && !this.menu && (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab' || (this.panel && e.code === 'Enter'))) e.preventDefault();
      for (const a of acts) { if (!this.held.has(a)) this.edges.add(a); this.held.add(a); }
    });
    window.addEventListener('keyup', e => { const acts = CODE2ACT[e.code]; if (acts) for (const a of acts) this.held.delete(a); });
    window.addEventListener('blur', () => { this.held.clear(); this.fire = this.aim = false; });

    canvas.addEventListener('mousedown', e => {
      if (!this.enabled) return;
      if (this.panel) { this.drag = e.button === 0; return; }      // 商店面板开着：拖动画面是转一转自己
      // 第一下点击只是锁定鼠标；锁定以后，左键开枪、出拳，右键瞄准
      if (!this.locked && !this.noLock) {
        if (e.button === 0) { this.drag = true; this.tryLock(); }
        return;
      }
      if (e.button === 0) { this.fire = true; this.edges.add('fire'); }
      else if (e.button === 2) this.aim = true;
    });
    window.addEventListener('mouseup', e => { this.drag = false; if (e.button === 0) this.fire = false; else if (e.button === 2) this.aim = false; });
    window.addEventListener('contextmenu', e => { if (this.enabled) e.preventDefault(); });
    // 滚轮：镜头拉近拉远
    canvas.addEventListener('wheel', e => {
      if (!this.enabled) return;
      e.preventDefault();
      // 鼠标滚轮一格（约 100 像素）算一档；触控板的连续小滚动按比例累加，不会一划就拉到底
      const k = e.deltaMode === 1 ? 1 / 3 : e.deltaMode === 2 ? 1 : 1 / 100;
      this.wheel += clamp(e.deltaY * k, -1, 1);
    }, { passive: false });
    window.addEventListener('mousemove', e => {
      if (this.locked || this.drag) { this.mdx += e.movementX || 0; this.mdy += e.movementY || 0; }
    });
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.fire = this.aim = false;
      const mine = this.byGame; this.byGame = false;      // 游戏自己松开鼠标（开手机、进店）不算玩家按了 Esc
      if (was && !this.locked && !mine && this.onUnlock) this.onUnlock();
    });

    // 触屏：左侧摇杆，右侧滑动转视角，按钮
    const tl = touchLayer;
    this.knob = document.getElementById('joyKnob');
    this.base = document.getElementById('joyBase');
    tl.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      this.touchMode = true;
      const b = e.target.closest('[data-act]');
      if (b) {
        const a = b.dataset.act;
        this.edges.add(a); this.held.add(a);
        b.classList.add('on');
        b.setPointerCapture?.(e.pointerId);
        b._pid = e.pointerId;
        e.preventDefault();
        return;
      }
      if (e.clientX < window.innerWidth * 0.45 && this.joy.id === null) {
        this.joy.id = e.pointerId; this.joy.x0 = e.clientX; this.joy.y0 = e.clientY; this.joy.x = 0; this.joy.y = 0;
        this.showJoy(true);
      } else if (this.lookId === null) {
        this.lookId = e.pointerId; this.lx = e.clientX; this.ly = e.clientY;
      }
      tl.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    tl.addEventListener('pointermove', e => {
      if (e.pointerId === this.joy.id) {
        const R = 56;
        let dx = (e.clientX - this.joy.x0) / R, dy = (e.clientY - this.joy.y0) / R;
        const L = Math.hypot(dx, dy);
        if (L > 1) { dx /= L; dy /= L; }
        this.joy.x = dx; this.joy.y = dy;
        if (this.knob) this.knob.style.transform = `translate(${dx * R}px, ${dy * R}px)`;
      } else if (e.pointerId === this.lookId) {
        this.mdx += (e.clientX - this.lx) * 1.6; this.mdy += (e.clientY - this.ly) * 1.6;
        this.lx = e.clientX; this.ly = e.clientY;
      }
    });
    const up = e => {
      if (e.pointerId === this.joy.id) { this.joy.id = null; this.joy.x = this.joy.y = 0; this.showJoy(false); }
      if (e.pointerId === this.lookId) this.lookId = null;
      for (const b of tl.querySelectorAll('[data-act]')) if (b._pid === e.pointerId) { this.held.delete(b.dataset.act); b.classList.remove('on'); b._pid = null; }
    };
    tl.addEventListener('pointerup', up);
    tl.addEventListener('pointercancel', up);
  }
  showJoy(on) {
    if (!this.base) return;
    this.base.style.opacity = on ? '1' : '0.45';
    if (on) { this.base.style.left = this.joy.x0 + 'px'; this.base.style.top = this.joy.y0 + 'px'; this.base.classList.add('live'); }
    else { this.base.style.left = ''; this.base.style.top = ''; this.base.classList.remove('live'); if (this.knob) this.knob.style.transform = ''; }
  }
  tryLock() {
    if (this.touchMode || this.locked) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch (e) { /* 沙盒可能不允许，退回拖拽 */ }
  }
  unlock() { if (this.locked) try { this.byGame = true; document.exitPointerLock(); } catch (e) { this.byGame = false; } }
  pressed(a) { return this.edges.has(a); }
  // 每帧读取统一的控制状态
  read() {
    const h = this.held;
    let mx = (h.has('right') ? 1 : 0) - (h.has('left') ? 1 : 0);
    let my = (h.has('up') ? 1 : 0) - (h.has('down') ? 1 : 0);
    let thr = my, steer = mx;
    let sprint = h.has('sprint'), jump = h.has('jump');
    let lookX = this.mdx, lookY = this.mdy;
    this.mdx = 0; this.mdy = 0;
    const zoom = this.wheel;
    this.wheel = 0;
    let fire = this.fire, aim = this.aim, wheel = h.has('wheel'), dpx = 0, dpy = 0;
    const dvFire = this.fire, dvAim = this.aim, dvEdge = this.edges.has('fire');      // 开车、开船时开枪：只认鼠标，手柄的扳机是油门和刹车
    if (this.joy.id !== null) {
      mx += this.joy.x; my -= this.joy.y;
      steer += this.joy.x;
      thr += -this.joy.y;
      if (Math.hypot(this.joy.x, this.joy.y) > 0.92) sprint = true;
    }
    // 手柄
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const gp = pads && Array.from(pads).find(p => p && p.connected);
      if (gp) {
        const dz = v => (Math.abs(v) < 0.15 ? 0 : v);
        const ax = dz(gp.axes[0] || 0), ay = dz(gp.axes[1] || 0);
        mx += ax; my -= ay; steer += ax;
        lookX += dz(gp.axes[2] || 0) * 14; lookY += dz(gp.axes[3] || 0) * 10;
        const bv = i => (gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0);
        thr += bv(7) - bv(6) - (bv(7) || bv(6) ? 0 : ay);
        if (bv(0) > 0.5 && !this.panel) jump = true;
        if (bv(10) > 0.5) sprint = true;
        // 步行时：左扳机瞄准、右扳机开枪、左肩键武器轮盘、右肩键切换镜头
        if (bv(6) > 0.35) aim = true;
        if (bv(7) > 0.35) { fire = true; if (!this.gpFire) this.edges.add('fire'); this.gpFire = true; } else this.gpFire = false;
        if (bv(4) > 0.5) wheel = true;
        if (this.panel) for (const [i, a] of [[12, 'up'], [13, 'down'], [14, 'left'], [15, 'right'], [0, 'ok']]) { const on = bv(i) > 0.5; if (on && !this.gpNav[i]) { this.edges.add(a); if (i === 12) dpy = -1; else if (i === 13) dpy = 1; else if (i === 14) dpx = -1; else if (i === 15) dpx = 1; } this.gpNav[i] = on; }
        const map = { 3: 'enter', 2: 'action', 4: 'horn', 8: 'map', 9: 'pause', 5: 'cam', 1: 'radio', 12: 'phone', 11: 'reload' };
        for (const [i, a] of Object.entries(map)) {
          const on = bv(+i) > 0.5;
          if (on && !this.gpPrev[i] && !(this.panel && a === 'phone')) this.edges.add(this.panel && a === 'radio' ? 'back' : a);      // 手机、店里：B 键是返回，十字键上是往上挑
          this.gpPrev[i] = on;
          if (on) h.add('gp-' + a); else h.delete('gp-' + a);
        }
        if (Math.abs(ax) + Math.abs(ay) > 0) this.touchMode = false;
      }
    } catch (e) { /* 忽略 */ }
    const st = {
      mx: clamp(mx, -1, 1), my: clamp(my, -1, 1), thr: clamp(thr, -1, 1), steer: clamp(steer, -1, 1),
      sprint, jump, hb: jump, lookX, lookY,
      jumpEdge: this.edges.has('jump'), enter: this.edges.has('enter'), action: this.edges.has('action'),
      horn: this.edges.has('horn'), map: this.edges.has('map'), pause: this.edges.has('pause'),
      cam: this.edges.has('cam'), zoom, time: h.has('time'), radio: this.edges.has('radio'),
      fire, dvFire, dvAim, dvEdge, fireEdge: this.edges.has('fire'), aim, aimEdge: this.edges.has('aimt'), reload: this.edges.has('reload'), wheel, slot: 0, phone: this.edges.has('phone'),
      nu: this.edges.has('up'), nd: this.edges.has('down'), nl: this.edges.has('left'), nr: this.edges.has('right'), ok: this.edges.has('ok'), back: this.edges.has('back'), dpx, dpy,      // dpx/dpy：手柄十字键（看手机时用；WASD 还是走路）
    };
    for (let i = 1; i <= 8; i++) if (this.edges.has('s' + i)) st.slot = i;
    this.edges.clear();
    return st;
  }
}
