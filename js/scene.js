// 支线联系人身边的小场景：停着的车、站着聊天的人。走近了才摆出来，走远了收掉。写在登记表的 scene 里：
// { x, z, cars: [[车型, 颜色, x, z, 朝向, 改装函数]], crew: [[长相, x, z, 朝向, 姿势, 站多高（站在台子上才要写）]] }
import { Car } from './vehicles.js';
import { Char } from './people.js';
import { d2 } from './util.js';

export class Scenes {
  constructor(G, jobs) { this.G = G; this.list = Object.entries(jobs).filter(([, J]) => J.scene).map(([id, J]) => ({ id, S: J.scene, cars: [], crew: [], on: false })); this.t = 0; }
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = 0.4; const p = this.G.playerPos;
    for (const s of this.list) { const d = d2(p.x, p.z, s.S.x, s.S.z); if (!s.on && d < 150 * 150) this.show(s); else if (s.on && d > 210 * 210) this.hide(s); }
  }
  show(s) {
    const G = this.G; s.on = true;
    for (const [type, paint, x, z, h, kit] of s.S.cars || []) {
      // 位置被占着（玩家把车停这儿了）就不摆
      if (G.cars.some(c => c.active && d2(c.x, c.z, x, z) < 9)) continue; const c = new Car(G.scene, type, paint); c.reset(x, z, h, 60); if (kit) kit(c); c.kind = 'parked'; c.club = true; c.at = [x, z]; G.cars.push(c); s.cars.push(c);
    }
    for (const [look, x, z, h, state, y] of (typeof s.S.crew === 'function' ? s.S.crew(G) : s.S.crew) || []) { const c = new Char(look, 'giver'); c.place(x, z, h); if (y !== undefined) c.y = y; c.h0 = h; c.state = 'idle'; if (state) c.pose0 = state; if (G.people.alloc(c)) G.chars.push(c); s.crew.push(c); }
  }
  // 摆的东西变了：重新摆一遍；hush 先把站在 (x, z) 的那个人收起来
  redo(id) { for (const s of this.list) if (s.id === id && s.on) { this.hide(s); this.show(s); } }
  hush(id, x, z) { for (const s of this.list) if (s.id === id) for (let i = s.crew.length - 1; i >= 0; i--) if (d2(s.crew[i].x, s.crew[i].z, x, z) < 0.4) { this.G.peds.remove(s.crew[i]); s.crew.splice(i, 1); } }
  hide(s) {
    const G = this.G; s.on = false;
    // 开走了的、挪过窝的就不管了，交给街上的规矩
    for (const c of s.cars) { c.club = false; if (c.active && c.kind === 'parked' && c !== G.playerCar && d2(c.x, c.z, c.at[0], c.at[1]) < 36) G.removeCar(c); } s.cars.length = 0;
    for (const c of s.crew) G.peds.remove(c); s.crew.length = 0;
  }
}
