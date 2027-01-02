// 新支线的登记表：联系人 id → 用哪个任务类、有哪些关卡、怎么打招呼、全金牌送什么
import { INFO } from './missions.js';
import { choose } from './job.js';
import { Range, RANGES } from './range.js';
import { Drift, DRIFTS } from './drift.js';
import { Regatta, RACES } from './regatta.js';
import { fullLook } from './people.js';

Object.assign(INFO, {
  range: { title: '靶场打靶', brief: '三组靶子，枪和子弹都借给你。' },
  drift: { title: '云顶漂移', brief: '借你一辆车，一路漂到山脚。' },
  regatta: { title: '水上竞速', brief: '借你一条艇，跟五个对手抢名次。' },
});
class Soon { constructor() { this.bad = '还没开张'; } }
export const JOBS = {
  range: {
    K: Range, title: '东郊靶场', sub: 'EASTSIDE RANGE', levels: RANGES, hi: ['今天想打哪一组？', '枪在台子上，子弹管够。', '手要稳，心要慢。'], no: G => (G.wanted >= 1 ? '外面有警察找你？先把麻烦甩掉再来摸枪。' : ''),
    hello: [['韩教练', '生面孔。来打靶的？'], ['韩教练', '枪借给你，子弹管够，打得好还有奖金。'], ['韩教练', '规矩就一条：枪口永远朝着山。三组全拿金牌，我教你一手真本事。']],
    perk: { id: 'aim', n: '韩教练的真传', d: '以后拿什么枪都更稳、更准' },
  },
  drift: {
    K: Drift, title: '云顶车会', sub: 'CLOUDTOP DRIFT CLUB', levels: DRIFTS, hi: ['今晚想跑哪条道？', '车热好了，挑一条。', '山上封好路了，放心漂。'], no: G => (G.wanted >= 1 ? '后面跟着警察还敢上山？甩干净了再来。' : ''),
    hello: [['阿弯', '来看风景，还是来跑山的？'], ['阿弯', '规矩简单：车借你，路我们封好，从坡顶漂到山脚。'], ['阿弯', '带着方向点一下空格，车尾就出来了。角度越大、车越快，分越高。'], ['阿弯', '三条道全拿金牌，我把漂移套件装到你每一辆车上。']],
    perk: { id: 'kit', n: '漂移套件', d: '以后开什么车，带着方向点空格都能漂' },
    scene: {
      x: 262, z: -297, cars: [['thunder', 0x1f3556, 263.4, -304.6, 2.05], ['pebble', 0xf3f2ee, 259.2, -306.3, 2.3], ['kestrel', 0xd8661c, 261.6, -289.3, 1.25]],
      crew: [[fullLook({ outfit: 'm_hoodie', head: 'm6', skin: 0xe0ac86, hair: 0x15100e, shirt: 0x35506b, pants: 0x26272b, shoes: 0xeeeeea }), 266.2, -301.6, 2.6], [fullLook({ female: true, outfit: 'f_tee', head: 'f5', skin: 0xe6c0a0, hair: 0x5a2f1c, shirt: 0xd8d2c4, pants: 0x35506b, pat2: 'denim', shoes: 0x2b2b2e }), 265.1, -300.4, -0.5], [fullLook({ outfit: 'm_tee', head: 'm3', hat: 'cap', hatC: 0x9e1b1b, skin: 0xb87a56, hair: 0x15100e, shirt: 0x26272b, pants: 0x4a4436, shoes: 0x2b211b }), 259.6, -302.6, 1.4]],
    },
  },
  regatta: {
    K: Regatta, title: '晚霞杯水上赛', sub: 'AFTERGLOW REGATTA', levels: RACES, fg: 0x0c2a33, hi: ['今天浪不大，正好开赛。', '艇加满油了，挑一场。', '前三名都有奖杯，别客气。'], no: G => (G.wanted >= 1 ? '水警在找你？先躲过去再来。' : ''),
    hello: [['阿豹', '听这马达声！来比一场？'], ['阿豹', '艇我借你，浮标从中间过，左边橙、右边青。'], ['阿豹', '前三名都有奖。三场全拿第一，我给你换上竞赛用的螺旋桨，以后开什么船都快一截。']],
    perk: { id: 'prop', n: '竞赛螺旋桨', d: '以后开什么船都快一成多' },
    scene: {
      x: -48, z: 450, cars: [['mule', 0xf3f2ee, -41.2, 461.5, 0.35]],
      crew: [[fullLook({ outfit: 'm_shorts', head: 'm2', skin: 0xb87e58, hair: 0x15100e, shirt: 0xf2c014, pants: 0x23303a, shoes: 0xeeeeea }), -49.9, 450.6, -1.9], [fullLook({ female: true, outfit: 'f_shorts', head: 'f4', skin: 0xe0ac86, hair: 0x2a1712, shirt: 0xf6efe0, pants: 0x1c6fd0, shoes: 0xeeeeea }), -42.9, 449.5, 1.4], [fullLook({ outfit: 'm_tee', head: 'm5', skin: 0xe0ac86, hair: 0x15100e, shirt: 0x1fa58a, pants: 0x3a3d44, shoes: 0xeeeeea }), -46.2, 455.9, -1.7]],
    },
  },
};
for (const k in JOBS) JOBS[k].choose = choose;
