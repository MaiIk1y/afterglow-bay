// 新支线共用的底子：选关卡、奖牌、记分牌、倒计时、交成绩、再来一次。
// 每一类支线是一个 Job（继承剧情用的 Act），写在自己的文件里，在 jobs.js 里登记。
import { Act } from './act.js';
import { pick } from './util.js';

export const MEDAL = [{ n: '', c: '#54616a' }, { n: '铜牌', c: '#c9854d' }, { n: '银牌', c: '#cdd6dc' }, { n: '金牌', c: '#ffcf4a' }];
export const medalOf = (G, k) => G.save.medal[k] || 0;
// 第一次拿到这一档奖牌另给的奖金
const BONUS = [0, 300, 700, 1500];
export const secs = t => `${t.toFixed(1)} 秒`;

export class Job extends Act {
  // L：选中的那一关（没有关卡的任务是 null）
  constructor(M, g, L) {
    super(M, { tries: 0, save: { ch: 0 } });
    this.g = g; this.L = L; this.lv = Math.min(4, M.G.save.done[g.id] || 0); this.cd = 0; this.go = false;
  }
  // 不打断操作的一句话
  bark(t) { this.G.hud.sub(Array.isArray(t) ? pick(t) : t, this.g.who || this.g.name.split(' · ').pop()); this.G.sfx.talk(); }
  // 3、2、1、开始：数的时候 this.cd > 0，数完调用 fn
  count(fn, go = '开始！') { this.cd = 3.2; this.cdF = fn; this.cdG = go; }
  tick(dt) {
    if (this.cd <= 0) return; const G = this.G, a = Math.ceil(this.cd), b = Math.ceil(this.cd -= dt);
    if (b !== a && b > 0) { G.hud.banner(String(b), '', '#ff6a4d', 0.8); G.sfx.blip(); }
    if (this.cd <= 0) { this.go = true; G.hud.banner(this.cdG, '', '#ffcf4a', 0.9); G.sfx.star(); const f = this.cdF; this.cdF = null; if (f) f(); }
  }
  update(dt) { this.tick(dt); super.update(dt); }
  // 记分牌：n 分、右边一行小字、下面一行连击之类的；三块奖牌的位置按这一关的分数线
  board(n, right, combo, label = '得分') { this.G.hud.score({ l: label, n, r: right, c: combo, need: this.L && this.L.need }); }
  // 多少分算哪一档；用时间比的关卡（low）越小越好
  grade(n) { const q = this.L.need, ok = k => (this.L.low ? n <= q[k] : n >= q[k]); return ok(2) ? 3 : ok(1) ? 2 : ok(0) ? 1 : 0; }

  // 交成绩：n 是分数（或者秒数），pay 是基本工钱，rows 是成绩卡上的几行
  score(n, pay, rows, { title, msg, lost = '没够铜牌' } = {}) {
    const G = this.G, L = this.L, S = G.save, m = this.grade(n), m0 = medalOf(G, L.id), b0 = S.best[L.id], rec = b0 === undefined || (L.low ? n < b0 : n > b0);
    if (rec && m) S.best[L.id] = Math.round(n * 10) / 10;
    const f = L.fmt || (L.low ? secs : q => String(Math.round(q))), best = [L.low && !L.fmt ? '最快' : '最好成绩', f(rec && m ? n : b0 ?? n)], card = { title: title || L.n, medal: m, rows: [...rows, ...(b0 === undefined ? [] : [best])], rec: rec && m && b0 !== undefined };
    if (!m) { const k = L.need[0]; card.sub = L.fmt ? `${f(n)}，${f(k)}才有铜牌` : `${lost}，铜牌要${L.low ? `在 ${secs(k)}内` : ` ${k} 分`}`; this.M.fail(card.sub, card); return 0; }
    let add = 0; for (let k = m0 + 1; k <= m; k++) add += BONUS[k];
    S.medal[L.id] = Math.max(m, m0); if (add) card.rows.push(['奖牌奖金', `$${add.toLocaleString('en-US')}`]);
    const nx = m < 3 ? L.need[m] : 0; card.sub = m === 3 ? '金牌！这一关到顶了' : L.fmt ? `${MEDAL[m].n}，${f(nx)}就是${MEDAL[m + 1].n}` : `${MEDAL[m].n}，离${MEDAL[m + 1].n}还差 ${L.low ? secs(n - nx) : Math.ceil(nx - n) + ' 分'}`;
    this.M.win(Math.round((pay + add) / 10) * 10, msg || MEDAL[m].n, card); this.perk(); return m;
  }
  // 一类支线的关卡全拿了金牌：送一样东西（在登记表里写）
  perk() {
    const G = this.G, J = this.M.jobs[this.g.id]; if (!J || !J.perk || G.save.perk[J.perk.id] || !J.levels.every(L => medalOf(G, L.id) === 3)) return;
    G.save.perk[J.perk.id] = 1; this.M.later(2.4, () => { G.hud.toast(`${J.perk.n}：${J.perk.d}`, 'ach'); this.G.sfx.win(); if (J.perk.give) J.perk.give(G); G.persist(); });
  }
  cleanup() { this.G.hud.score(null); this.G.raceHold = false; this.G.clockK = 1; super.cleanup(); }
}

// 选关卡：借用商店的价目单
export function choose(M, g, J) {
  const G = M.G, hi = typeof J.hi === 'function' ? J.hi(G) : pick(J.hi);
  G.shop.show({
    title: J.title, sub: J.sub || '', bg: g.color, fg: J.fg || 0x10202b, hi, clerk: g.char, keys: '↑ ↓ 选　E 开始　F 离开', job: true,
    items: () => J.levels.map((L, i) => {
      const m = medalOf(G, L.id), b = G.save.best[L.id], lock = i > 0 && !medalOf(G, J.levels[i - 1].id), unit = L.fmt || (L.low ? secs : n => `${n} 分`);
      return {
        id: L.id, n: L.n, d: L.d, p: 0, firm: true, tag: () => (lock ? '没开放' : m ? MEDAL[m].n : '还没拿牌'), md: lock ? -1 : m,
        fx: lock ? '先在前一关拿到铜牌' : `铜 ${unit(L.need[0])}　银 ${unit(L.need[1])}　金 ${unit(L.need[2])}${b === undefined ? '' : `　最好 ${unit(b)}`}`,
        no: () => (lock ? '还没开放' : L.no ? L.no(G) : ''), verb: () => '开始', buy: () => { G.shop.hide(); M.begin(g, L); },
      };
    }),
    at: (J.levels.find((L, i) => medalOf(G, L.id) < 3 && (i === 0 || medalOf(G, J.levels[i - 1].id))) || J.levels[0]).id,
  });
}
