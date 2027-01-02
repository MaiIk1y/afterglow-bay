// 新支线的登记表：联系人 id → 用哪个任务类、有哪些关卡、怎么打招呼、全金牌送什么
import { INFO } from './missions.js';
import { choose } from './job.js';
import { Range, RANGES } from './range.js';
import { Drift, DRIFTS } from './drift.js';
import { Regatta, RACES } from './regatta.js';
import { Rescue, SHIFTS } from './rescue.js';
import { Escort, RUNS, CREW } from './escort.js';
import { armorUp, NAVY } from './vankit.js';
import { Bounty, CASES, inCell } from './bounty.js';
import { LOT } from './bountysite.js';
import { fullLook } from './people.js';

Object.assign(INFO, {
  range: { title: '靶场打靶', brief: '三组靶子，枪和子弹都借给你。' },
  drift: { title: '云顶漂移', brief: '借你一辆车，一路漂到山脚。' },
  regatta: { title: '水上竞速', brief: '借你一条艇，跟五个对手抢名次。' },
  rescue: { title: '海上救援', brief: '开救生艇出海，把落水的人接回来。' },
  escort: { title: '武装押运', brief: '开装甲运钞车送钱，一路上有人抢。' },
  bounty: { title: '悬赏追逃', brief: '照着照片把人找出来，抓回来领赏。' },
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
  rescue: {
    K: Rescue, title: '海岸救生队', sub: 'COAST RESCUE', levels: SHIFTS, fg: 0x3a1408, hi: ['海上又有人喊救命，能出一趟吗？', '艇就在水边，随时能走。', '多一双手，就多救一个人。'], no: G => (G.wanted >= 1 ? '你身后怎么跟着警察？先去把事情说清楚。' : ''),
    hello: [['阿澜', '你会开船？太好了，今天我们人手不够。'], ['阿澜', '记住三件事：看谁体力最低；靠过去要慢，浪会把人打下去；够近了就抛救生圈，把人拉过来。'], ['阿澜', '座位坐满了先送回沙滩。三班都拿金牌，我把队里的专业脚蹼送你，游泳快一大截。']],
    perk: { id: 'fins', n: '专业脚蹼', d: '以后在水里游得快一大截' },
    scene: {
      x: -50, z: 226, cars: [['shanmao', 0xd8341c, -43.4, 231.8, 2.7]],
      crew: [[fullLook({ female: true, outfit: 'f_shorts', head: 'f5', hat: 'cap', hatC: 0xd8352a, skin: 0xe0ac86, hair: 0x1b1410, shirt: 0xf2c014, pants: 0xd8352a, shoes: 0xf2f0ea }), -55.9, 228.1, -1.57, null, 1.72], [fullLook({ outfit: 'm_shorts', head: 'm1', skin: 0xb07c58, hair: 0x15100e, shirt: 0xe8402f, pants: 0xd8352a, shoes: 0xf2f0ea }), -50.9, 219.9, -2.2]],
    },
  },
  escort: {
    K: Escort, title: '晚霞押运', sub: 'AFTERGLOW SECURE TRANSIT', levels: RUNS, hi: ['今天跑哪趟？车加好油了。', '钱不等人，挑一趟。', '阿虎已经坐上副驾了，就等你。'], no: G => (G.wanted >= 1 ? '你身上还背着通缉？开运钞车更招眼，先去避避。' : ''),
    hello: [['四姐', '会开大车吗？我这儿正缺司机。'], ['四姐', '车是装甲的，子弹打不着驾驶室。可后门挨撞挨多了会震开，钱袋就掉在路上。'], ['四姐', '有人追就按 E 撒钉刺。掉了东西，慢下来从旁边过，阿虎会捡。'], ['四姐', '三趟都拿金牌，我让人给你每一辆车都衬上防弹钢板。']],
    perk: { id: 'plate', n: '防弹钢板', d: '以后开什么车都少受四成伤' },
    scene: { x: 870, z: 104, cars: [['hauler', NAVY, 885, 100.9, 0, armorUp], ['hauler', NAVY, 893, 100.9, 0, armorUp]], crew: [[CREW[0], 871.1, 109.1, -1.2], [CREW[1], 859.7, 98.3, 0.3, null, 1.05]] },
  },
  bounty: {
    K: Bounty, title: '魏记悬赏', sub: 'WEI BOUNTY OFFICE', levels: CASES, hi: ['板上又多了几张，挑一个？', '活的全价，死的四折，规矩没变。', '咖啡还热着，喝一口再走。'], no: G => (G.wanted >= 1 ? '你自己还挂着通缉呢。先去甩干净，我这儿可就在警察局后院。' : ''),
    hello: [['老魏', '看照片认人，会吗？'], ['老魏', '我给照片，你去找人。照片在哪儿拍的，人就在哪儿附近。看招牌，看衣服，别认错。'], ['老魏', '靠太近、盯太久，他会起疑心。跑了就追，贴上去按 E 扑倒，再上铐。'], ['老魏', '三张单子都拿金牌，我给你一张名片。以后犯了小事，局里会给我几分面子。']],
    perk: { id: 'card', n: '老魏的名片', d: '以后犯了事，通缉涨得慢四成' },
    scene: { x: LOT.drop.x, z: LOT.drop.z, cars: [['thunder', 0x8a4a22, ...LOT.car]], crew: inCell },
  },
};
for (const k in JOBS) JOBS[k].choose = choose;
