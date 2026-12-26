// 车库：快喷车行隔壁。三个车位，存进去的车会一直留着（存档里记着车型、颜色、车况）
// 可以花钱买下，主线第二章后海伯也会把钥匙给你。开出去的车丢在很远的地方，会被拖回车库（有空位时）
import { Car, VT } from './vehicles.js';
import { d2, clamp } from './util.js';

const $ = id => document.getElementById(id);
const hex = c => '#' + c.toString(16).padStart(6, '0');
export const GARAGE_PRICE = 3000;
export const SLOTS = 3;

export class Garage {
  constructor(G) {
    this.G = G;
    this.L = G.W.places.lockup;
    this.open = false;
    this.t = 0;
    $('gClose').addEventListener('click', () => this.show(false));
  }
  get data() { return this.G.save.garage; }
  // 海伯给钥匙；已经买过的话改给钱
  grant() {
    const G = this.G;
    if (this.data.owned) { G.addMoney(1500); G.hud.toast('车库你早就买了，海伯改塞给你 $1,500'); return; }
    this.data.owned = true;
    G.hud.toast('获得车库：就在快喷车行隔壁，开到卷帘门前按 E', 'ach');
    G.persist();
  }
  // 游戏进行中每帧调用：门口的提示、开门、拖车
  update(dt, ctl) {
    const G = this.G, L = this.L, p = G.playerPos;
    this.t -= dt;
    if (this.t <= 0) { this.t = 2; this.tow(); }
    // 接任务的提示优先；对话时 E 是跳过
    if (G.claimed || G.hud.talking || d2(p.x, p.z, L.x, L.z) > L.r * L.r) return;
    if (!this.data.owned) {
      G.prompt = `${G.touchHint('E')}买下这间车库（$3,000，主线第二章后免费）`;
      if (ctl.action) {
        if (G.save.money < GARAGE_PRICE) G.hud.toast('钱不够，车库要 $3,000', 'warn');
        else {
          G.addMoney(-GARAGE_PRICE);
          this.data.owned = true;
          G.sfx.cash();
          G.hud.toast('车库买下了！开到卷帘门前按 E 存车、取车', 'ach');
          G.persist();
        }
      }
      return;
    }
    if (G.wanted >= 1) { G.prompt = '被通缉时车库不开门'; return; }
    const car = G.playerCar;
    if (car && car.speed > 2.5) { G.prompt = '车库：先把车停稳'; return; }
    G.prompt = `${G.touchHint('E')}打开车库`;
    if (ctl.action) this.show(true);
  }
  show(on) {
    const G = this.G;
    if (on === this.open) return;
    this.open = on;
    G.garageOpen = on;
    $('garage').classList.toggle('show', on);
    G.input.menu = on || G.paused;
    if (on) {
      G.input.unlock();
      this.msg('');
      this.render();
      G.sfx.door();
      const b = $('gSlots').querySelector('button:not([disabled])') || $('gClose');
      b.focus({ preventScroll: true });
    } else {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      if (!G.paused && !G.mapOpen) G.input.tryLock();
    }
  }
  msg(t) { $('gMsg').textContent = t; }
  render() {
    const car = this.G.playerCar, box = $('gSlots');
    box.textContent = '';
    this.data.slots.forEach((s, i) => {
      const row = document.createElement('div');
      row.className = 'slot';
      const sw = document.createElement('i');
      if (s) sw.style.setProperty('--c', hex(s.paint));
      const info = document.createElement('div');
      const b = document.createElement('b'), sp = document.createElement('span');
      b.textContent = s ? VT[s.type].cn : '空车位';
      sp.textContent = s ? `车况 ${Math.round(clamp(s.hp / VT[s.type].hp, 0, 1) * 100)}%` : `${i + 1} 号车位`;
      info.append(b, sp);
      const btn = document.createElement('button');
      if (car) {
        btn.textContent = s ? '换成这辆' : '把车存进来';
        btn.addEventListener('click', () => this.store(i));
      } else {
        btn.textContent = s ? '开出来' : '空着';
        btn.disabled = !s;
        btn.addEventListener('click', () => this.takeOut(i));
      }
      row.append(sw, info, btn);
      box.append(row);
    });
  }
  // 把正在开的车存进第 i 个车位；车位里原来有车就换出来开走
  store(i) {
    const G = this.G, car = G.playerCar, slots = this.data.slots;
    if (!car) return;
    const why = car.mission ? '任务用车不能存' : car.t.police ? '警车存不进来' : car.dead ? '车着火了，存不了' : '';
    if (why) { this.msg(why); G.sfx.blip(); return; }
    const old = slots[i];
    slots[i] = { type: car.type, paint: car.paint, hp: Math.round(car.hp) };
    G.pc.exit(true);
    G.removeCar(car);
    if (slots.every(Boolean)) G.achieve('collector');
    if (old) {
      this.drive(old);
      G.persist();
      this.show(false);
      G.hud.toast(`换好了，开上了${VT[old.type].cn}`);
      return;
    }
    const L = this.L;
    G.pc.spawn(L.door.x + 2.2, L.door.z, Math.PI / 2);
    G.sfx.door();
    G.persist();
    this.render();
    this.msg(`${VT[slots[i].type].cn}存好了`);
  }
  takeOut(i) {
    const G = this.G, slots = this.data.slots, s = slots[i];
    if (!s || G.playerCar) return;
    slots[i] = null;
    this.drive(s);
    G.persist();
    this.show(false);
  }
  // 在门口放出一辆车，直接坐进驾驶座
  drive(s) {
    const G = this.G, S = this.L.spawn;
    let spot = null;
    for (const dz of [0, 9, -9, 18]) {
      const z = S.z + dz;
      if (G.cars.some(c => c !== G.playerCar && (c.mission || c.kind === 'owned') && d2(c.x, c.z, S.x, z) < 36)) continue;
      spot = { x: S.x, z };
      break;
    }
    if (!spot) spot = { x: S.x, z: S.z };
    for (const c of G.cars.slice()) if (c !== G.playerCar && !c.mission && c.kind !== 'owned' && d2(c.x, c.z, spot.x, spot.z) < 36) G.removeCar(c);
    const car = new Car(G.scene, s.type, s.paint);
    car.reset(spot.x, spot.z, S.h);
    car.hp = clamp(s.hp, 1, car.t.hp);
    car.kind = 'owned';
    G.cars.push(car);
    G.pc.enterCar(car);
  }
  // 丢在很远处的自家车：有空位就拖回车库，没有就不管了
  tow() {
    const G = this.G, f = G.focus, slots = this.data.slots;
    for (const c of G.cars.slice()) {
      if (c.kind !== 'owned' || c === G.playerCar) continue;
      // 沉到海底的：过一会儿就捞上来，进水的车况掉一大截
      if (c.drowned) {
        const i = this.data.owned ? slots.indexOf(null) : -1;
        c.sunk = c.wet > 5.9 ? (c.sunk || 0) + 1 : 0;      // 这里每 2 秒来一次
        if (c.sunk < 5 || (c.y > -4 && G.inView(c.x, c.z, 6))) continue;
        G.removeCar(c);
        if (i < 0) { G.hud.toast(`你的${c.t.cn}沉到海底，捞不回来了`, 'warn'); continue; }
        slots[i] = { type: c.type, paint: c.paint, hp: Math.round(Math.max(c.t.hp * 0.12, c.hp * 0.4)) };
        G.hud.toast(`你的${c.t.cn}从海里捞上来，拖回车库了`);
        G.persist();
        continue;
      }
      if (d2(c.x, c.z, f.x, f.z) < 300 * 300 || G.inView(c.x, c.z, 6)) continue;
      if (c.dead) { G.removeCar(c); continue; }
      const i = slots.indexOf(null);
      if (!this.data.owned || i < 0) { c.kind = 'stolen'; continue; }
      slots[i] = { type: c.type, paint: c.paint, hp: Math.round(c.hp) };
      G.removeCar(c);
      G.hud.toast(`你的${c.t.cn}被拖回车库了`);
      G.persist();
    }
  }
}
