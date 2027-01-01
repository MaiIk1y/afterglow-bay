// 新支线的登记表：联系人 id → 用哪个任务类、有哪些关卡、怎么打招呼、全金牌送什么
import { INFO } from './missions.js';
import { choose } from './job.js';
import { Range, RANGES } from './range.js';

Object.assign(INFO, {
  range: { title: '靶场打靶', brief: '三组靶子，枪和子弹都借给你。' },
});
class Soon { constructor() { this.bad = '还没开张'; } }
export const JOBS = {
  range: {
    K: Range, title: '东郊靶场', sub: 'EASTSIDE RANGE', levels: RANGES, hi: ['今天想打哪一组？', '枪在台子上，子弹管够。', '手要稳，心要慢。'], no: G => (G.wanted >= 1 ? '外面有警察找你？先把麻烦甩掉再来摸枪。' : ''),
    hello: [['韩教练', '生面孔。来打靶的？'], ['韩教练', '枪借给你，子弹管够，打得好还有奖金。'], ['韩教练', '规矩就一条：枪口永远朝着山。三组全拿金牌，我教你一手真本事。']],
    perk: { id: 'aim', n: '韩教练的真传', d: '以后拿什么枪都更稳、更准' },
  },
};
for (const k in JOBS) JOBS[k].choose = choose;
