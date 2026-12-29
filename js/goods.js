// 店里卖什么：货品、价钱、买了有什么用。每样东西买下来都真有用处，花的钱、学会的本事、衣服都记在存档的 bag 里。
// 货品：n 名字，p 价钱，d 说明，fx 效果那一行，tab 分类，vars 可选的颜色，bars 数值条，icon 图标
//   have(G) 已经有了（返回要显示的字），no(G) 买不了的原因，buy(G, v) 买下（返回店员说的话），prev(G, v) 试穿
import { WEAPONS, W_LIST } from './weapons.js';
import { CASES } from './guns.js';
import { SHOPS } from './shops.js';
import { PAT } from './people/looks.js';
import { clamp, pick } from './util.js';

// ---------- 存档里的随身物品 ----------
export const MAX = { med: 3, kit: 3, flower: 6 };
export const newBag = () => ({ med: 0, kit: 0, flower: 0, sk: {}, gear: {}, wear: {}, toys: {}, rec: {}, look: null, case: 0, wall: 0, gave: 0 });
const LOOK_NUM = ['shirt', 'pants', 'shoes', 'acc', 'accent', 'belt', 'hatC', 'hair', 'sole'], LOOK_PAT = ['pat', 'pat2', 'pat3'], FIT = ['m_tee', 'm_shirt', 'm_hoodie', 'm_shorts', 'm_jacket', 'm_suit'];
const okColor = v => Number.isInteger(v) && v >= 0 && v <= 0xffffff;
export function okBag(raw) {
  const b = newBag();
  if (!raw || typeof raw !== 'object') return b;
  for (const k in MAX) if (Number.isFinite(raw[k])) b[k] = clamp(Math.round(raw[k]), 0, MAX[k]);
  for (const k of ['sk', 'gear', 'wear', 'rec']) if (raw[k] && typeof raw[k] === 'object') for (const id in raw[k]) if (raw[k][id]) b[k][id] = 1;
  if (raw.toys && typeof raw.toys === 'object') for (const id in raw.toys) if (Number.isFinite(raw.toys[id])) b.toys[id] = clamp(Math.round(raw.toys[id]), 0, 99);
  if (Number.isInteger(raw.case)) b.case = clamp(raw.case, 0, CASES.length - 1);
  if (Number.isInteger(raw.wall)) b.wall = clamp(raw.wall, 0, 2);      // 手机壁纸
  if (Number.isFinite(raw.gave)) b.gave = clamp(Math.round(raw.gave), 0, 9999);      // 送出去多少束花
  b.look = okLook(raw.look);
  return b;
}
export function okLook(l) {
  if (!l || typeof l !== 'object' || !FIT.includes(l.outfit)) return null;
  const o = { outfit: l.outfit, hat: l.hat === 'cap' || l.hat === 'beanie' ? l.hat : null };
  for (const k of LOOK_NUM) if (okColor(l[k])) o[k] = l[k];
  for (const k of LOOK_PAT) if (l[k] in PAT) o[k] = l[k];
  return okColor(o.shirt) && okColor(o.pants) ? o : null;
}
// 人身上现在这一身，存进存档
export const keepLook = G => { G.save.bag.look = okLook(G.player.look); };
// 换几样，别的不动；马上重新上色
export function wear(G, part) { Object.assign(G.player.look, part); G.people.paint(G.player); }

// ---------- 吃的喝的 ----------
const BUFF = { fast: '跑得更快', regen: '回血快', tough: '更抗打', steady: '瞄得更稳', drunk: '头晕' };
export const BUFF_END = { fast: '劲儿过去了，跑回原来的速度', tough: '止痛药的劲过去了', steady: '手又开始抖了', drunk: '酒醒了' };
const secs = s => (s >= 60 ? `${Math.round(s / 60)} 分钟` : `${s} 秒`);
// k：c 冷饮，w 热饮，h 热的吃的，m 药；不写就是普通吃的
const ATE = { c: ['慢点喝，冰的', '解渴吧？', '瓶子别乱扔'], w: ['小心烫', '趁热喝', '要糖自己加'], h: ['趁热', '慢用', '小心烫嘴'], m: ['按说明用', '别一次吃完', '少受点伤啊'], '': ['慢用', '好吃吧？', '吃饱了再上路'] };
const F = (n, p, hp, d, b, kd = '') => ({ n, p, d, fx: [hp >= 100 ? '血回满' : hp ? `回 ${hp} 点血` : '', ...Object.entries(b || {}).map(([k, v]) => `${secs(v)}${BUFF[k]}`)].filter(Boolean).join(' · '),
  no: G => (kd === 'm' && !b && G.playerHP >= 100 ? '你好好的，用不上' : ''),
  buy: G => {
    const full = G.playerHP >= 100; G.playerHP = Math.min(100, G.playerHP + hp);
    for (const k in b || {}) G.buff[k] = Math.max(G.buff[k], b[k]);
    return full && hp && !b && Math.random() < 0.4 ? '你一点伤都没有，纯粹解馋' : pick(ATE[kd]);
  } });
const FOOD = {
  water: F('冰镇矿泉水', 3, 10, '刚从冰柜里拿出来，瓶子上全是水珠', null, 'c'),
  soda: F('柠檬汽水', 4, 12, '气很足，喝快了要打嗝', null, 'c'),
  energy: F('「浪头」能量饮料', 9, 8, '一罐下去，腿自己想跑', { fast: 90 }, 'c'),
  rice: F('金枪鱼饭团', 8, 25, '今天早上做的'),
  sandwich: F('鸡蛋三明治', 10, 30, '料多，边吃边掉'),
  chips: F('海盐薯片', 5, 10, '咔嚓咔嚓'),
  noodlebox: F('桶装泡面', 7, 28, '店里有热水，泡好再走', null, 'h'),
  ice: F('海盐冰淇淋', 6, 15, '咸里带甜，化得很快'),
  coffee: F('手冲咖啡', 8, 5, '豆子是老板自己烘的', { fast: 120 }, 'w'),
  latte: F('海盐拿铁', 11, 12, '奶泡上撒了一点海盐', { fast: 150 }, 'w'),
  cake: F('柚子芝士蛋糕', 14, 35, '一天只做两盘'),
  cookie: F('燕麦曲奇', 5, 14, '硬，但是香'),
  beef: F('码头牛肉面', 18, 100, '汤熬了一整夜，码头工人的早饭', null, 'h'),
  wonton: F('鲜虾馄饨', 15, 60, '一碗十只，每只一整个虾仁', null, 'h'),
  fried: F('猪油炒饭', 13, 50, '锅气很足', null, 'h'),
  tea: F('冰红茶', 4, 12, '免费续杯，不过要自己倒', null, 'c'),
  hotpot: F('红灯笼小火锅', 58, 100, '辣得一身汗，伤口都不疼了', { regen: 300 }, 'h'),
  duck: F('脆皮鸭饭', 24, 80, '皮是脆的'),
  dumpling: F('一笼小笼包', 16, 55, '先咬一小口，小心烫', null, 'h'),
  fish: F('清蒸海鱼', 42, 100, '早上刚上岸', { regen: 180 }),
  platter: F('潮汐海鲜拼盘', 96, 100, '两个人的份量，你一个人吃', { regen: 420 }),
  oyster: F('炭烤生蚝', 28, 45, '蒜蓉比蚝还多', { tough: 60 }),
  toast: F('厚切吐司', 6, 20, '抹了黄油，刚出炉'),
  croissant: F('牛角包', 8, 26, '二十七层，一碰就掉渣'),
  bun: F('红豆面包', 5, 18, '里面真的全是红豆'),
  birthday: F('奶油生日蛋糕', 66, 100, '今天不是你生日？没人会问', { regen: 240 }),
  apple: F('脆苹果', 3, 12, '在衣服上擦擦就能吃'),
  coconut: F('冰椰子', 9, 28, '插根吸管就能喝', null, 'c'),
  melon: F('半个西瓜', 7, 24, '自己拿勺挖'),
  basket: F('水果篮', 36, 100, '本来是探病用的', { regen: 180 }),
  burger: F('双层牛肉堡', 19, 70, '两只手才拿得住'),
  pancake: F('枫糖松饼', 12, 40, '三层，糖浆随便加'),
  shake: F('香草奶昔', 9, 22, '吸管会立在里面', null, 'c'),
  beer: F('夜莺精酿', 12, 8, '有一点焦糖味', { drunk: 35, tough: 60 }, 'c'),
  sunset: F('「晚霞」特调', 24, 12, '橙色在上，红色在下，后劲很大', { drunk: 70, tough: 120 }, 'c'),
  peanut: F('盐水花生', 6, 14, '老板送过来就不管了'),
  dogbone: F('骨头形状的饼干', 6, 6, '包装上画着一只狗，应该没关系吧'),
};

// ---------- 药店 ----------
const carry = (k, n, p, d, fx) => ({ n, p, d, fx, have: G => (G.save.bag[k] ? `带着 ${G.save.bag[k]} 个` : ''), no: G => (G.save.bag[k] >= MAX[k] ? `最多带 ${MAX[k]} 个` : ''), buy: G => { G.save.bag[k]++; return `收好了，你带着 ${G.save.bag[k]} 个`; } });
const MED = {
  bandage: F('创可贴和碘伏', 12, 30, '小伤口自己贴一贴', null, 'm'),
  medkit: carry('med', '急救包', 140, '装在外套里，快倒下的时候会自己拿出来用', '快倒下时自动回 60 点血'),
  pain: F('止痛药', 45, 0, '不治伤，只是没那么疼', { tough: 180 }, 'm'),
  vitamin: F('复合维生素', 35, 10, '一天一粒，别今天就吃一瓶', { regen: 420 }, 'm'),
  drops: F('清凉眼药水', 15, 0, '一睁眼，远处的招牌都清楚了', { steady: 480 }, 'm'),
};

// ---------- 学会就不会忘的本事（书店），电器 ----------
const learn = (box, id, n, p, d, fx, say) => ({ id, n, p, d, fx, have: G => (G.save.bag[box][id] ? (box === 'sk' ? '学会了' : '已经装上') : ''), no: G => (G.save.bag[box][id] ? '不用买第二次' : ''), buy: G => { G.save.bag[box][id] = 1; return say; } });
const BOOKS = {
  aim: learn('sk', 'aim', '《稳稳地瞄准》', 600, '讲呼吸，讲手腕，讲什么时候别开枪', '开枪的散布小 18%', '第三章最有用'),
  swim: learn('sk', 'swim', '《自由泳三十天》', 280, '封面上的人笑得很勉强', '游泳快三成', '记得换气'),
  aid: learn('sk', 'aid', '《急救常识》', 420, '图很多，字很少', '受伤后回血快六成', '希望你用不上'),
  drive: learn('sk', 'drive', '《海湾漂移笔记》', 550, '上一位主人在每一页都写了批注', '开车抓地力多 8%', '慢点开'),
  deal: learn('sk', 'deal', '《讨价还价的艺术》', 900, '这本书不打折', '所有店里都便宜一成', '……下次来我就得少收你钱了'),
};
export const GEAR = {
  scan: learn('gear', 'scan', '警用频道接收器', 950, '巴掌大，能听见巡警在哪', '小地图上看得见更远的警察，甩掉他们快三成', '别说是在我这儿买的'),
  chip: learn('gear', 'chip', '行车电脑改写器', 1500, '插上就行，开哪辆都管用', '你开的车加速快 8%', '保修？没有保修'),
  lens: learn('gear', 'lens', '定制射击镜片', 780, '按你的度数磨的', '开枪的散布再小 12%', '戴着习惯两天就好'),
};
// 手机壳
const phoneCase = { n: '手机壳', p: 25, d: '换个颜色，心情好一点', fx: '换手机的颜色', vars: CASES.map(([n, c]) => ({ n, c })), cur: G => G.save.bag.case, buy: (G, v) => { G.save.bag.case = v; return '好看多了'; } };

// ---------- 盲盒：海湾小动物一套八只 ----------
export const TOYS = [['gull', '海鸥船长'], ['crab', '搬家寄居蟹'], ['octo', '八爪邮差'], ['otter', '漂着的海獭'], ['puffer', '生气的河豚'], ['pengu', '迷路的企鹅'], ['whale', '小小鲸鱼'], ['cat', '灯塔猫（隐藏款）']];
const toy = { n: '「海湾小动物」盲盒', p: 30, d: '一套八只，拆开才知道是哪只。集齐了厂家有大奖', fx: '集齐一套奖 $6,000', have: G => { const n = TOYS.filter(([k]) => G.save.bag.toys[k]).length; return n ? `已有 ${n} / 8` : ''; },
  buy: G => {
    const T = G.save.bag.toys, before = TOYS.every(([k]) => T[k]), [k, n] = Math.random() < 0.06 ? TOYS[7] : pick(TOYS.slice(0, 7)), isNew = !T[k];
    T[k] = (T[k] || 0) + 1;
    if (!before && TOYS.every(([q]) => T[q])) { G.addMoney(6000); G.achieve('toys'); return `${n}！一整套齐了，厂家寄来了 $6,000`; }
    return isNew ? `拆开了：${n}！` : `又是${n}……`;
  } };

// ---------- 五金、鲜花、洗衣 ----------
const kit = carry('kit', '修车工具包', 180, '扳手、胶带、一小桶机油', '站在受损的车旁边按 E，当场修好');
const FLOWERS = [['向日葵', 24, 0xf2b81e, '朝着太阳开'], ['红玫瑰', 45, 0xc02030, '送之前想好说什么'], ['满天星', 18, 0xf0ece8, '小小的，很多朵']].map(([n, p, c, d]) => ({ n, p, d, dot: c, fx: '送给路人，对方会很高兴', have: G => (G.save.bag.flower ? `拿着 ${G.save.bag.flower} 束` : ''), no: G => (G.save.bag.flower >= MAX.flower ? '两只手都拿满了' : ''), buy: G => { G.save.bag.flower++; return '走到路人身边按 E 就能送'; } }));
const hide = (G, n) => {
  if (G.wanted < 1) { G.buff.regen = Math.max(G.buff.regen, 120); return '洗得香喷喷的'; }
  G.setWanted(Math.max(0, Math.floor(G.wanted) - n)); if (G.wanted < 1) G.maxStars = 0;
  return G.wanted >= 1 ? '他们没那么容易认出你了' : '干干净净，谁也认不出你';
};
const wash = (n, p, k, d) => ({ n, p, d, fx: `没被警察盯着的时候，通缉少 ${k} 颗星`, no: G => (G.wanted >= 1 && G.policeSeen ? '警察正盯着你' : ''), buy: G => hide(G, k) });

// ---------- 衣服 ----------
const DENIM = 0x27324a, WHITE = 0xf2f2ee;
const V = (...a) => a.map(([n, c, more]) => ({ n, c, more }));
// base：这一身固定的部分；每个颜色 c 是上衣（西装连裤子），more 是跟着颜色变的
const W_ = (id, tab, n, p, d, base, vars, suit) => ({ id, tab, n, p, d, base, vars, suit });
export const WEAR = [
  W_('start', '套装', '出门那身', 0, '你来海湾的时候穿的', { outfit: 'm_jacket', pat: 'plain', acc: 0xe8e6e0, pants: DENIM, pat2: 'denim' }, V(['砖红', 0x9c3426])),
  W_('tee', '套装', '棉 T 恤配牛仔裤', 60, '最普通，也最舒服', { outfit: 'm_tee', pat: 'plain', pants: DENIM, pat2: 'denim', acc: WHITE }, V(['白', 0xf2f2ee], ['黑', 0x1c1d21], ['海军蓝', 0x2b3a55], ['砖红', 0xb4452f], ['墨绿', 0x1f4d4a], ['沙色', 0xb9a88f])),
  W_('stripe', '套装', '海魂条纹衫', 78, '码头上人手一件', { outfit: 'm_tee', pat: 'stripe', pants: 0x1e1f22, pat2: 'denim', acc: WHITE }, V(['蓝白', 0xf2f2ee, { accent: 0x2b3a55 }], ['红白', 0xf2f2ee, { accent: 0x8c2f39 }], ['黑灰', 0x7d8590, { accent: 0x1c1d21 }])),
  W_('raglan', '套装', '插肩袖球衫', 82, '袖子和身子两个颜色', { outfit: 'm_tee', pat: 'raglan', pants: 0x3b4e6e, pat2: 'denim', acc: WHITE }, V(['白配蓝', 0xf2f2ee, { accent: 0x34587d }], ['灰配黑', 0x9a9c9e, { accent: 0x1c1d21 }], ['黄配绿', 0xe0b84f, { accent: 0x1f4d4a }])),
  W_('print', '套装', '夕阳印花 T 恤', 88, '胸前印着海湾的太阳', { outfit: 'm_tee', pat: 'print', pants: DENIM, pat2: 'denim', acc: WHITE }, V(['黑', 0x1c1d21, { accent: 0xe0803a }], ['白', 0xf2f2ee, { accent: 0xc5553d }], ['蓝', 0x34587d, { accent: 0xf2d27a }])),
  W_('shorts', '套装', 'T 恤配短裤', 70, '去海边就穿这个', { outfit: 'm_shorts', pat: 'plain', pants: 0x8a7a62, pat2: 'plain', acc: WHITE }, V(['天蓝', 0x9db4c9], ['白', 0xf2f2ee], ['珊瑚', 0xc5553d], ['橄榄', 0x5a6b48])),
  W_('hoodie', '套装', '加绒连帽衫', 145, '晚上的海风很冷', { outfit: 'm_hoodie', pat: 'plain', pants: 0x1e1f22, pat2: 'denim', acc: WHITE }, V(['炭灰', 0x3f3f44], ['黑', 0x1c1d21], ['酒红', 0x7a2832], ['米白', 0xe8e6e0], ['军绿', 0x5a6b48])),
  W_('field', '套装', '工装外套', 260, '口袋多，耐磨', { outfit: 'm_jacket', pat: 'plain', acc: 0x7d8590, pants: 0x3b3b3b, pat2: 'plain' }, V(['橄榄', 0x4c5640], ['卡其', 0xa89878], ['藏青', 0x2b3a55])),
  W_('leather', '套装', '黑皮夹克', 640, '穿上它，走路都慢半拍', { outfit: 'm_jacket', pat: 'plain', acc: WHITE, pants: 0x1e1f22, pat2: 'denim' }, V(['黑', 0x1a1a1c], ['深棕', 0x4a2f20])),
  W_('shirt', '套装', '牛津纺衬衫', 130, '领口很挺', { outfit: 'm_shirt', pat: 'plain', pants: 0x8a7a62, pat2: 'plain', acc: WHITE }, V(['白', 0xf2f2ee], ['浅蓝', 0xbfd0e2], ['藏青', 0x2b3a55], ['酒红', 0x7a2832])),
  W_('plaid', '套装', '法兰绒格子衫', 120, '山里人都这么穿', { outfit: 'm_shirt', pat: 'plaid', pants: DENIM, pat2: 'denim', acc: WHITE }, V(['红黑', 0x8c2f39, { accent: 0x1c1d21 }], ['蓝白', 0x9db4c9, { accent: 0x2b3a55 }], ['绿棕', 0x5a6b48, { accent: 0x3a281c }])),
  W_('pin', '套装', '细条纹衬衫', 185, '谈生意的人爱穿', { outfit: 'm_shirt', pat: 'pin', pants: 0x2b2f38, pat2: 'plain', acc: WHITE }, V(['白底蓝', 0xe8ecf0, { accent: 0x34587d }], ['蓝底白', 0x34587d, { accent: 0xe8ecf0 }])),
  W_('suit', '套装', '修身西装', 1450, '南岸的老师傅手工改的', { outfit: 'm_suit', pat: 'plain', pat2: 'plain', acc: 0xf0f0ec }, V(['深灰', 0x2f3138], ['藏青', 0x222c42], ['炭黑', 0x1b1c20], ['棕', 0x4d3f34]), true),
  W_('tux', '套装', '晚宴礼服', 4800, '游艇上开派对才用得上', { outfit: 'm_suit', pat: 'plain', pat2: 'plain', acc: 0xfafaf6 }, V(['午夜黑', 0x0e0f12], ['象牙白', 0xd8d2c4, { pants: 0x121316 }], ['勃艮第', 0x4a1420, { pants: 0x121316 }]), true),
  W_('cap', '帽子', '棒球帽', 28, '挡太阳，也挡脸', { hat: 'cap' }, V(['黑', 0x1c1d21], ['藏青', 0x2b3a55], ['酒红', 0x8c2f39], ['军绿', 0x5a6b48], ['沙色', 0xb9a88f])),
  W_('beanie', '帽子', '针织帽', 34, '很暖和', { hat: 'beanie' }, V(['炭灰', 0x3f3f44], ['芥末黄', 0xc8962e], ['酒红', 0x7a2832], ['墨绿', 0x1f4d4a])),
  W_('sneak', '鞋', '帆布鞋', 75, '走哪儿都行', {}, V(['白', 0xeeeeea], ['黑', 0x1b1b1d], ['蓝', 0x3a4a66], ['红', 0x8c2f39])),
  W_('brogue', '鞋', '手工皮鞋', 320, '走起路来嗒嗒响', { sole: 0x2a211a }, V(['黑', 0x1b1b1d], ['深棕', 0x3a281c], ['栗色', 0x6b4a32])),
  W_('runner', '鞋', '「风道」跑鞋', 420, '鞋底是弹的。穿着它跑起来真的快一点', { sole: 0xf0f0ea }, V(['荧光橙', 0xf0602a], ['亮蓝', 0x2a7ad0], ['银灰', 0xb8bcc0])),
];
export const WEAR_BY = {}; for (const w of WEAR) WEAR_BY[w.id] = w;
// 穿上第 v 个颜色要改哪几项
export function wearPart(w, v) {
  const q = w.vars[v] || w.vars[0], o = Object.assign({}, w.base);
  if (w.tab === '帽子') o.hatC = q.c;
  else if (w.tab === '鞋') { o.shoes = q.c; if (!o.sole) o.sole = undefined; }
  else { o.shirt = q.c; if (w.suit) o.pants = q.c; o.accent = 0x7d8590; Object.assign(o, q.more || {}); }
  return o;
}
export const ownsWear = (G, id) => id === 'start' || !!G.save.bag.wear[id];
export const runnerOn = G => { const w = WEAR_BY.runner; return w.vars.some(q => q.c === G.player.look.shoes) && !!G.save.bag.wear.runner; };
const wearItem = w => ({
  n: w.n, p: w.p, d: w.d, tab: w.tab, vars: w.vars, fx: w.id === 'runner' ? '跑步快 7%' : '换了衣服，没被盯着时通缉少一颗星',
  free: G => ownsWear(G, w.id), have: G => (ownsWear(G, w.id) ? '买过了' : ''), verb: G => (ownsWear(G, w.id) ? '换上' : '买下穿上'),
  prev: (G, v) => wear(G, wearPart(w, v)),
  buy: (G, v) => {
    G.save.bag.wear[w.id] = 1; wear(G, wearPart(w, v)); keepLook(G);
    if (G.wanted >= 1 && !G.policeSeen && w.id !== 'runner' && !(G.dressT > G.clock)) { G.dressT = G.clock + 60; return hide(G, 1); }
    return pick(['很合身', '就是你的尺码', '这颜色衬你', '镜子在那边']);
  },
});
const noHat = { n: '不戴帽子', p: 0, d: '', tab: '帽子', fx: '', free: () => true, verb: () => '摘掉', prev: G => wear(G, { hat: null }), buy: G => { wear(G, { hat: null }); keepLook(G); return '也挺好'; } };
// 衣柜（自己家里）：买过的随便换
export const wardrobe = G => [...WEAR.filter(w => ownsWear(G, w.id)).map(wearItem), noHat];

// ---------- 理发 ----------
const HAIR = [['黑色', 0x1b1410, 0], ['深棕', 0x2a1c14, 0], ['栗色', 0x5a3e28, 0], ['亚麻', 0x8a6a43, 0], ['金色', 0xb89a68, 0], ['白金', 0xd8ccb0, 1], ['铜红', 0x7a2f1f, 1], ['酒红', 0x5a1f28, 1], ['奶奶灰', 0x9a9a98, 1], ['雾蓝', 0x3a5a78, 1], ['薄荷', 0x4f9a86, 1], ['樱粉', 0xb8607a, 1], ['葡萄紫', 0x5a3c78, 1]];
const dye = k => ({ n: k ? '潮色漂染' : '自然色染发', p: k ? 120 : 55, d: k ? '要漂两遍，坐三个钟头' : '理完顺便修一修', fx: '没被盯着时，通缉少一颗星', vars: HAIR.filter(h => h[2] === k).map(([n, c]) => ({ n, c })),
  prev: (G, v) => { G.player.look.hat = null; wear(G, { hair: HAIR.filter(h => h[2] === k)[v][1] }); },
  buy: (G, v) => { wear(G, { hair: HAIR.filter(h => h[2] === k)[v][1], hat: null }); keepLook(G); return G.wanted >= 1 && !G.policeSeen ? hide(G, 1) : pick(['精神多了', '后面要不要也修一下？', '欢迎下次再来']); } });
const nails = { n: '手部护理', p: 35, d: '泡手、修甲、按摩，手稳得能绣花', fx: '10 分钟瞄得更稳', buy: G => { G.buff.steady = Math.max(G.buff.steady, 600); return '别急着碰东西'; } };

// ---------- 唱片：解锁新电台 ----------
export const RECORDS = [
  { id: 'bossa', n: '《海边的椅子》', p: 60, d: '木吉他和沙锤，很适合堵车', st: '沙滩椅 FM' },
  { id: 'funk', n: '《夜班司机》', p: 60, d: '贝斯弹得人坐不住', st: '夜班放克' },
];
const recs = RECORDS.map(r => ({ n: r.n, p: r.p, d: r.d, fx: `车上多一个电台：${r.st}`, have: G => (G.save.bag.rec[r.id] ? '有这张了' : ''), no: G => (G.save.bag.rec[r.id] ? '不用买第二次' : ''), buy: G => { G.save.bag.rec[r.id] = 1; if (G.radio.unlock) G.radio.unlock(G.save.bag.rec); return `上车按 R，换到「${r.st}」`; } }));

// ---------- 枪店 ----------
const bar = (n, v) => ({ n, v: clamp(v, 0.04, 1) });
const wBars = w => (w.kind === 'gun' ? [bar('伤害', Math.pow((w.dmg * (w.pel || 1)) / 220, 0.6)), bar('射速', Math.pow(w.rof / 13, 0.6)), bar('射程', Math.pow(w.range / 700, 0.55)), bar('弹匣', Math.pow(w.mag / 32, 0.6))] : w.kind === 'throw' ? [bar('伤害', 0.9)] : [bar('伤害', w.dmg / 80), bar('出手', 0.45 / w.time)]);
const gun = id => {
  const w = WEAPONS[id], thrown = w.kind === 'throw';
  return { n: w.cn, p: w.price, d: w.desc, tab: '武器', icon: id, bars: wBars(w), fx: '', have: G => (G.arms.has(id) && !thrown ? '已经有了' : thrown && G.arms.has(id) ? `带着 ${tot(G, id)} 颗` : ''), no: G => (thrown ? (tot(G, id) >= w.max ? '带不下了' : '') : G.arms.has(id) ? (w.max ? '子弹在「弹药」那页' : '你已经有一把了') : ''),
    buy: G => { G.arms.give(id, thrown ? 1 : w.max ? w.mag : 0, true); if (!thrown) G.arms.select(id); return thrown ? '拿稳了，别在店里拔' : pick(['好眼光', '出门右拐有靶场……开玩笑的', '规矩你懂的，别说是我卖的']); } };
};
const tot = (G, id) => { const a = G.arms.ammo(id); return a ? a.m + a.a : 0; };
const ammo = id => { const w = WEAPONS[id]; return { n: `${w.cn}的子弹`, p: w.box[1], d: `一盒 ${w.box[0]} 发`, tab: '弹药', icon: id, fx: '', have: G => `${G.arms.ammo(id).a} / ${w.max}`, no: G => (G.arms.ammo(id).a >= w.max ? '已经带满了' : ''), buy: G => { G.arms.give(id, w.box[0], true); return ''; } }; };
const refill = G => {
  const L = W_LIST.filter(id => WEAPONS[id].box && WEAPONS[id].kind === 'gun' && G.arms.has(id)), need = id => Math.ceil((WEAPONS[id].max - G.arms.ammo(id).a) / WEAPONS[id].box[0]);
  const p = L.reduce((s, id) => s + need(id) * WEAPONS[id].box[1], 0);
  return { n: '全部带满', p, d: '每把枪的子弹都装到带不下为止', tab: '弹药', fx: '', no: () => (p ? '' : '已经全满了'), buy: () => { for (const id of L) G.arms.give(id, WEAPONS[id].max, true); return '一颗都不少你的'; } };
};
const vest = (n, p, v, d) => ({ n, p, d, tab: '防弹衣', fx: `护甲补到 ${v}`, have: G => (G.arms.armor > 0 ? `现在 ${Math.round(G.arms.armor)}` : ''), no: G => (G.arms.armor >= v ? '身上这件还好好的' : ''), buy: G => { G.arms.setArmor(v); return '穿在外套里面，看不出来'; } });
const guns = (G, ids, vests) => [...ids.map(gun), ...(ids.some(id => WEAPONS[id].box && WEAPONS[id].kind === 'gun' && G.arms.has(id)) ? [refill(G)] : []), ...W_LIST.filter(id => WEAPONS[id].kind === 'gun' && G.arms.has(id)).map(ammo), ...vests];

// ---------- 旅行社：坐车去别处 ----------
export const TRIPS = [
  { n: '落日码头', p: 25, d: '摩天轮和海滩', x: -38, z: 520, h: -Math.PI / 2 },
  { n: '市中心', p: 25, d: '高楼最多的地方', at: 'downtown' },
  { n: '北山观景台', p: 60, d: '看得见整个海湾', at: 'lookout' },
  { n: '货运码头', p: 35, d: '集装箱和大吊车', x: 420, z: 860 },
  { n: '东边住宅区', p: 30, d: '安静，树很多', at: 'suburb' },
];
const trip = t => ({ n: `去${t.n}`, p: t.p, d: t.d, fx: '专车送到门口', no: G => (G.wanted >= 1 ? '被通缉的客人，司机不接' : ''), verb: () => '买票出发', buy: G => { G.shop.travel(t); return ''; } });

// ---------- 每家店的货架（按店面设计的编号） ----------
const food = (...k) => k.map(q => FOOD[q]);
const outfits = (...k) => k.map(id => wearItem(WEAR_BY[id]));
const LONG = ['bat', 'knife', 'pistol', 'revolver', 'smg', 'shotgun', 'rifle', 'sniper', 'grenade', 'rocket'];
const STOCK = {
  0: () => food('coffee', 'latte', 'cake', 'cookie', 'sandwich'),
  1: () => [...food('water', 'energy', 'rice', 'sandwich', 'chips', 'noodlebox', 'ice'), MED.bandage, toy],
  2: () => food('beef', 'wonton', 'fried', 'tea'),
  3: () => Object.values(BOOKS),
  4: () => outfits('tee', 'stripe', 'raglan', 'print', 'shorts', 'hoodie', 'field', 'leather', 'start', 'cap', 'beanie').concat(noHat),
  5: () => [wash('自助洗衣', 15, 1, '洗掉一身的味道'), wash('加急干洗', 70, 2, '连帽子一起洗，像新的一样')],
  6: () => [MED.bandage, MED.medkit, MED.pain, MED.vitamin, MED.drops],
  7: () => [GEAR.scan, GEAR.chip, phoneCase],
  8: () => food('toast', 'croissant', 'bun', 'cookie', 'birthday'),
  9: () => FLOWERS,
  10: () => [dye(0), dye(1)],
  11: G => (G.estate ? G.estate.goods('home') : []),
  12: () => TRIPS.map(trip),
  13: () => food('hotpot', 'duck', 'dumpling', 'fried', 'tea'),
  14: () => food('fish', 'platter', 'oyster', 'wonton', 'soda'),
  15: () => outfits('shirt', 'plaid', 'pin', 'suit', 'tux', 'leather', 'brogue', 'start'),
  16: () => [...food('apple', 'melon', 'water', 'soda', 'energy', 'rice', 'chips'), MED.bandage, toy],
  17: () => food('coffee', 'latte', 'cookie', 'cake', 'toast'),
  18: () => Object.values(BOOKS),
  19: () => food('apple', 'coconut', 'melon', 'basket'),
  20: () => [phoneCase, GEAR.scan, GEAR.chip],
  21: () => [wash('投币洗衣', 10, 1, '自己动手，便宜五块')],
  22: () => food('toast', 'bun', 'croissant', 'coffee', 'birthday'),
  23: () => FLOWERS,
  24: () => [nails, dye(0), dye(1)],
  25: () => outfits('sneak', 'brogue', 'runner'),
  26: () => [...recs, toy],
  27: () => [kit, gunAs('bat'), gunAs('knife')],
  28: () => food('burger', 'pancake', 'shake', 'coffee', 'sandwich'),
  29: () => [GEAR.lens, MED.drops],
  30: () => [toy, FOOD.dogbone, FOOD.water],
  31: () => food('beer', 'sunset', 'peanut', 'soda'),
  32: G => guns(G, LONG, [vest('轻型防弹背心', 420, 50, '薄，跑起来不碍事'), vest('重型防弹衣', 950, 100, '里面是陶瓷板')]),
  33: G => guns(G, ['knife', 'bat', 'revolver', 'shotgun', 'sniper'], [vest('轻型防弹背心', 420, 50, '薄，跑起来不碍事')]),
};
const gunAs = id => Object.assign(gun(id), { tab: undefined });
export const stockOf = (G, o) => (STOCK[SHOPS.indexOf(o.s)] || (() => []))(G);
// 现在卖多少钱：学过讨价还价便宜一成
export const priceOf = (G, it) => (it.free && it.free(G) ? 0 : Math.max(it.p ? 1 : 0, Math.round(it.p * (G.save.bag.sk.deal && !it.firm ? 0.9 : 1))));

// 店员说的话
const HI = {
  dealer: ['欢迎光临，随便看，随便摸。', '您来了，转盘上那台刚擦过。', '喜欢哪台？钥匙都在我这儿。'],
  gunshop: ['看可以，别乱碰。', '生面孔？钱是熟的就行。', '需要点什么，自己看墙上。'], cafe: ['欢迎，今天的豆子不错。', '坐里面还是带走？'], noodle: ['里面坐！', '几位？随便坐。'], bar: ['随便坐，吧台有位子。', '今天这桶刚开。', '点唱机要硬币，我这儿能换。'],
  store: ['欢迎光临。', '随便看，冰柜在里面。'], boutique: ['欢迎，新款都在那边。', '喜欢可以试穿。'], books: ['慢慢看，不催你。', '要找什么书？'], salon: ['来啦，坐这边。', '想换个发型？'],
  laundry: ['三号机器坏了，用别的。', '洗衣粉在桌上。'], pharmacy: ['哪里不舒服？', '您好，买点什么？'], gadgets: ['有什么能帮你的？', '这批货刚到。'], bakery: ['刚出炉的！', '早上好……哦，都这个点了。'],
  florist: ['欢迎，送人还是自己养？', '小心别碰倒花桶。'], agency: ['请坐，想看点什么？', '您好，欢迎咨询。'],
};
export const hello = o => pick(HI[o.key] || HI.store);
const ASK = { gunshop: '看上哪把了？', cafe: '喝点什么？', noodle: '吃点什么？', bar: '喝点什么？', store: '要点什么？', boutique: '想试哪件？试穿不要钱。', books: '找哪一本？', salon: '今天想怎么弄？', laundry: '洗哪一种？', pharmacy: '要什么药？', gadgets: '想看看哪个？', bakery: '要哪个？都是今天做的。', florist: '想要什么花？', agency: '想去哪儿？' };
export const ask = o => (/房产/.test(o.name) ? '想买什么样的房子？' : /鞋/.test(o.name) ? '你穿多大的？' : ASK[o.key] || ASK.store);
