// 人物的外观：穿哪套衣服、长哪张脸、什么颜色。所有搭配都是原创的普通街头穿着
import { rand, pick, chance } from '../util.js';

// 每张脸适合的肤色和发色（肤色是真实反照率，太阳一照就对了）
const FACE = {
  m1: { skin: [0xc6946f, 0xd0a27c, 0xd9b090], hair: [0x1b1511, 0x15100e, 0x2a1c14] },
  m2: { skin: [0xd4a888, 0xe0bca0, 0xc99a74], hair: [0x1b1511, 0x3d2a1d, 0x5a3e28] },
  m3: { skin: [0x5c3823, 0x4a2c1b, 0x7a4c30], hair: [0x120d0b, 0x1a1210] },
  m4: { skin: [0xcc9c78, 0xd4a888, 0xb98560], hair: [0xa8a8a4, 0xc8c8c4, 0x8a8a88], old: true },
  m5: { skin: [0xe0bca0, 0xd4a888], hair: [0x5a3e28, 0x8a6a43, 0x6e3a22, 0x3d2a1d] },
  m6: { skin: [0xb07c58, 0x96643f, 0xc08c66], hair: [0x1b1410, 0x120d0b] },
  f1: { skin: [0xe0bca0, 0xd9b090, 0xcfa07a], hair: [0x15100e, 0x1b1511, 0x3a2416] },
  f2: { skin: [0xe6c4aa, 0xe0bca0], hair: [0x8a6a43, 0xb89a68, 0x5a3e28, 0x6e3a22] },
  f3: { skin: [0x6b4229, 0x5c3823, 0x8a5a3a], hair: [0x1a100c, 0x2a1810] },
  f4: { skin: [0xd4a888, 0xe0bca0, 0xc6946f], hair: [0x3d2a1d, 0x1b1511, 0x5a3e28] },
  f5: { skin: [0xdcb498, 0xd4a888, 0xc6946f], hair: [0xc8c8c4, 0x9a9a98, 0xb0a89c], old: true },
  f6: { skin: [0xb98560, 0xc6946f, 0x96643f], hair: [0x2a1c14, 0x1b1410, 0x4a2c1b] },
};
const HM = ['m1', 'm1', 'm2', 'm2', 'm3', 'm3', 'm4', 'm5', 'm6', 'm6'], HF = ['f1', 'f1', 'f2', 'f2', 'f3', 'f3', 'f4', 'f4', 'f5', 'f6', 'f6'];

const TOPS = [0xf2f2ee, 0xe8e6e0, 0x1c1d21, 0x2b3a55, 0x7d8590, 0x5a6b48, 0x8c2f39, 0xb9a88f, 0x34587d, 0xd8d2c4, 0x3f3f44, 0x6d4c3d, 0x1f4d4a, 0xc5553d, 0xe0b84f, 0x9db4c9, 0x5c3b5e, 0xd98aa0];
const DENIM = [0x27324a, 0x2f405e, 0x3b4e6e, 0x5a7192, 0x1e1f22, 0x6f87a3];
const CHINO = [0x8a7a62, 0xb8ae9c, 0x4b4f55, 0x2b3a55, 0x6e6455, 0x2f3a2c];
const SNEAK = [0xeeeeea, 0xeeeeea, 0xe4e2dc, 0x1b1b1d, 0x2b2b2e, 0x8f8f94, 0x3a4a66, 0x8c2f39];
const LEATHER = [0x4a3426, 0x2b211b, 0x6b4a32, 0x1b1b1d];
const WHITE = 0xf2f2ee, BELT = [0x1b1714, 0x3a281c, 0x241c18];

// 花纹：0 素色 1 横条 2 格子 3 杂色针织 4 胸前图案 5 插肩袖 6 竖细条 7 小圆点 8 牛仔布
export const PAT = { plain: 0, stripe: 1, plaid: 2, heather: 3, print: 4, raglan: 5, pin: 6, dots: 7, denim: 8 };
const w = o => { const e = Object.entries(o); let s = 0; for (const [, v] of e) s += v; let r = Math.random() * s; for (const [k, v] of e) if ((r -= v) <= 0) return k; return e[0][0]; };
const dark = () => pick([0x26272b, 0x2b3a55, 0x5c3b5e, 0x1f4d4a, 0x8c2f39]);
const light = () => pick([0xf2f2ee, 0xe8e6e0, 0xd8d2c4, 0x9db4c9]);
const lum = c => (c >> 16 & 255) * 0.3 + (c >> 8 & 255) * 0.59 + (c & 255) * 0.11;
const contrast = c => (lum(c) > 120 ? dark() : light());

// 每套衣服怎么配色
const DRESS = {
  m_tee: () => { const shirt = pick(TOPS); return { shirt, pat: w({ plain: 40, heather: 16, stripe: 12, print: 18, raglan: 14 }), accent: contrast(shirt), pants: pick(DENIM), pat2: 'denim', shoes: pick(SNEAK), acc: WHITE }; },
  m_shirt: () => { const shirt = pick([0xe8ecf0, 0xbfd0e2, 0x9db4c9, WHITE, 0x5a6b48, 0x2b3a55, 0x8c2f39, 0xd8d2c4]); return { shirt, pat: w({ plain: 50, plaid: 28, pin: 22 }), accent: contrast(shirt), pants: pick(CHINO), shoes: pick(LEATHER), acc: WHITE }; },
  m_hoodie: () => ({ shirt: pick([0x3f3f44, 0x7d8590, 0x1c1d21, 0x2b3a55, 0x5a6b48, 0x8c2f39, 0xb9a88f, 0xe8e6e0]), pat: w({ plain: 50, heather: 50 }), pants: pick(DENIM), pat2: 'denim', shoes: pick(SNEAK), acc: WHITE }),
  m_shorts: () => { const shirt = pick(TOPS); return { shirt, pat: w({ plain: 60, stripe: 25, heather: 15 }), accent: contrast(shirt), pants: pick(CHINO), shoes: pick(SNEAK), acc: WHITE }; },
  m_jacket: () => ({ shirt: pick([0x26272b, 0x4c5640, 0x2b3a55, 0x5a4032, 0xa89878, 0x6b2f2a]), pants: pick(DENIM), pat2: 'denim', shoes: pick(SNEAK), acc: pick([WHITE, 0x7d8590, 0x1c1d21, 0xd8d2c4]) }),
  m_suit: () => { const c = pick([0x23262e, 0x2c3444, 0x3b3c40, 0x4d4842, 0x1b1c20]); return { shirt: c, pants: c, shoes: pick([0x1b1b1d, 0x2b211b, 0x4a3426]), acc: pick([0xf0f0ec, 0xdfe8f2, 0xeadfd8]) }; },
  f_tee: () => { const shirt = pick(TOPS); return { shirt, pat: w({ plain: 46, stripe: 20, print: 14, heather: 20 }), accent: contrast(shirt), pants: pick(DENIM), pat2: 'denim', shoes: pick(SNEAK), acc: WHITE }; },
  f_dress: () => { const shirt = pick([0xc5553d, 0xe0b84f, 0x34587d, 0xf2e6dc, 0xd98aa0, 0x5c7a66, 0x26303f, 0x8c2f39]); return { shirt, pat: w({ plain: 40, dots: 38, stripe: 22 }), accent: contrast(shirt), pants: shirt, shoes: pick([0xd8d2c4, 0x2b211b, 0x8c5a3a, 0xeeeeea]), acc: shirt }; },
  f_blouse: () => ({ shirt: pick([WHITE, 0xe8e6e0, 0xbfd0e2, 0xe6c9c0, 0x34384a]), pat: w({ plain: 75, pin: 25 }), accent: 0x7d8590, pants: pick([0x26272b, 0x2b3a55, 0x8a7a62, 0x4b4f55]), shoes: pick([0x1b1b1d, 0x4a3426, 0xb9a088]), acc: WHITE }),
  f_skirt: () => ({ shirt: pick([0xd8d2c4, 0x8c2f39, 0x34587d, 0xb9a88f, 0x5c3b5e, 0x1f4d4a, 0xe8e6e0]), pat: w({ plain: 45, heather: 55 }), pants: pick([0x26272b, 0x5c4636, 0x4b4f55, 0x7a2d2f, 0x2b3a55]), pat2: chance(0.3) ? 'plaid' : 'plain', accent2: 0xb9a88f, tights: chance(0.5) ? pick([0x1b1b1d, 0x2a2426]) : 0, shoes: pick([0x1b1b1d, 0x3a281c, 0x5a3a28]), acc: WHITE }),
  f_shorts: () => { const shirt = pick(TOPS); return { shirt, pat: w({ plain: 45, stripe: 20, print: 22, raglan: 13 }), accent: contrast(shirt), pants: pick([0x6f87a3, 0x8fa3b8, 0xe0ded6, 0x3b4e6e, 0x26272b]), pat2: 'denim', shoes: pick(SNEAK), acc: WHITE }; },
  f_jacket: () => ({ shirt: pick([0x5a7192, 0x3b4e6e, 0x26272b, 0x6f87a3]), pat: 'denim', pants: pick([0x1e1f22, 0x27324a, 0x3b4e6e, 0xb8ae9c]), pat2: 'denim', shoes: pick(SNEAK), acc: pick([WHITE, 0xd8d2c4, 0x1c1d21, 0xd98aa0]) }),
};
const WEAR_M = { m_tee: 24, m_shirt: 20, m_hoodie: 15, m_shorts: 15, m_jacket: 13, m_suit: 11 };
const WEAR_F = { f_tee: 20, f_dress: 16, f_blouse: 16, f_skirt: 16, f_shorts: 14, f_jacket: 16 };

export const randomLook = () => {
  const female = chance(0.48), outfit = w(female ? WEAR_F : WEAR_M), head = pick(female ? HF : HM), f = FACE[head];
  let hat = null;
  if (!f.old && ['m_tee', 'm_hoodie', 'm_shorts', 'm_jacket', 'f_tee', 'f_shorts', 'f_jacket'].includes(outfit) && chance(female ? 0.07 : 0.2)) hat = outfit === 'm_shorts' || female || chance(0.6) ? 'cap' : 'beanie';
  if (hat && (head === 'f3' || head === 'f1')) hat = null;
  return fullLook(Object.assign({
    female, outfit, head, hat, hatC: pick([0x1c1d21, 0x2b3a55, 0x8c2f39, 0x5a6b48, 0xb9a88f, 0x3f3f44]),
    skin: pick(f.skin), hair: pick(f.hair),
    height: female ? rand(0.88, 0.97) : rand(0.93, 1.04), build: rand(0.93, 1.12),
  }, DRESS[outfit]()));
};

// 任务里临时拼的外观只给了几种颜色：按给的条件挑合适的衣服和脸，再把缺的补齐。补过一次以后不再变
export const fullLook = L0 => {
  const L = Object.assign({ female: false, tights: 0, height: 1, build: 1, hat: null }, L0);
  if (!L.head) {
    const l = lum(L.skin ?? 0xc6946f), grey = L.hair !== undefined && lum(L.hair) > 130;
    L.head = L.female ? (grey ? 'f5' : l < 90 ? 'f3' : l < 140 ? 'f6' : pick(['f1', 'f2', 'f4'])) : grey ? 'm4' : l < 90 ? 'm3' : l < 140 ? pick(['m6', 'm1']) : pick(['m1', 'm2', 'm5']);
  }
  const f = FACE[L.head];
  if (L.skin === undefined) L.skin = pick(f.skin);
  if (L.hair === undefined) L.hair = pick(f.hair);
  if (!L.outfit) {
    L.outfit = L.female ? (L.legs === 'skirt' ? 'f_skirt' : L.legs === 'shorts' ? 'f_shorts' : L.sleeves === 'long' ? 'f_jacket' : 'f_tee')
      : L.legs === 'shorts' ? 'm_shorts' : L.sleeves === 'long' ? pick(['m_shirt', 'm_jacket']) : 'm_tee';
  }
  const d = DRESS[L.outfit] ? DRESS[L.outfit]() : {};
  // 只给了颜色的，花纹就用素的
  if (L0.shirt !== undefined && L0.pat === undefined) { d.pat = L.outfit === 'f_jacket' ? 'denim' : 'plain'; if (L.outfit === 'f_dress') d.pants = L0.shirt; }
  for (const k in d) if (L[k] === undefined || (k === 'tights' && L0.tights === undefined)) L[k] = d[k];
  L.shoes ??= 0x1b1b1d; L.acc ??= WHITE; L.accent ??= contrast(L.shirt); L.belt ??= pick(BELT); L.hatC ??= 0x26272b;
  return L;
};
export const PLAYER_LOOK = fullLook({ outfit: 'm_jacket', head: 'm1', skin: 0xc6946f, hair: 0x1b1410, shirt: 0x9c3426, acc: 0xe8e6e0, pants: 0x27324a, pat2: 'denim', shoes: 0xeeeeea, belt: 0x241c18, height: 1.0, build: 1.03 });
// 警察：制服一样，脸和肤色每个人不同（脸留空，生成时再挑）
export const COP_LOOK = { outfit: 'm_cop', cop: true, hat: 'cop', hatC: 0x1a2742, shirt: 0x1b2a48, pants: 0x141c2e, shoes: 0x111113, belt: 0x141414, acc: 0x141c2e, pat: 'plain', pat2: 'plain', height: 1.0, build: 1.06 };
export const copLook = () => {
  const head = pick(['m1', 'm2', 'm3', 'm5', 'm6', 'm6', 'm2']), f = FACE[head];
  return fullLook(Object.assign({}, COP_LOOK, { head, skin: pick(f.skin), hair: pick(f.hair), height: rand(0.97, 1.04), build: rand(1.0, 1.1) }));
};

// 剧情和任务里的固定人物：长相、衣服固定，谁是谁一眼认得出来
const BLACK = 0x17171a;
export const CAST = {
  haibo: { outfit: 'm_shirt', head: 'm4', skin: 0xc68a62, hair: 0xc8c8c2, shirt: 0x3a6f8f, pants: 0x3b3b3b, shoes: 0x3a281c, height: 0.955, build: 1.02 },
  keeper: { outfit: 'm_shirt', head: 'm2', skin: 0xc68a62, hair: 0x7a7a76, shirt: 0xc9b48a, pat: 'plaid', accent: 0x6b4a32, pants: 0x3b3b3b, shoes: 0x2b211b, height: 0.96, build: 1.1 },
  courier: { outfit: 'm_shorts', head: 'm6', hat: 'cap', hatC: 0xd99a2b, skin: 0xb07c58, hair: 0x1b1410, shirt: 0xe0a93a, accent: 0x26272b, pants: 0x3a3f46, shoes: 0x2b2b2e, build: 1.0 },
  ride: { female: true, outfit: 'f_blouse', head: 'f4', skin: 0xd4a888, hair: 0x1b1511, shirt: 0x1aa6b7, pants: 0x26272b, shoes: 0x1b1b1d, height: 0.94 },
  race: { outfit: 'm_hoodie', head: 'm2', skin: 0xe0ac86, hair: 0x7a2f1f, shirt: 0xe0603f, pants: 0x1e1f22, pat2: 'denim', shoes: 0xeeeeea, height: 1.0, build: 0.96 },
  heist: { outfit: 'm_jacket', head: 'm5', skin: 0xd4a888, hair: 0x2a1c14, shirt: 0x241f2b, acc: 0x6d5a86, pants: 0x1e1f22, pat2: 'denim', shoes: 0x2b211b, build: 1.08 },
  mei: { female: true, outfit: 'f_blouse', head: 'f1', skin: 0xe6c0a0, hair: 0x2a1a12, shirt: 0xe890b2, pants: 0x2a2f3a, shoes: 0x1b1b1d, height: 0.955 },
  food: { female: true, outfit: 'f_tee', head: 'f6', skin: 0xcf9a72, hair: 0x1b1410, shirt: 0x6fae55, pants: 0x26272b, shoes: 0x2b2b2e, height: 0.92, build: 1.2 },
  boss: { outfit: 'm_suit', head: 'm6', skin: 0xe0ac86, hair: 0x120f0d, shirt: 0x2f3138, acc: 0xf0f0ec, pants: 0x2f3138, shoes: 0x1b1b1d, height: 1.0, build: 1.15 },
};
CAST.takedown = CAST.mei; CAST.lei = CAST.race;
// 支线的联系人：靶场韩教练、山路阿弯、摩托艇阿豹、救生员阿澜、押运公司四姐、中介老魏、报社小舟
CAST.range = { outfit: 'm_shirt', head: 'm4', hat: 'cap', hatC: 0x3d4a33, skin: 0xb87a56, hair: 0xb9b6ae, shirt: 0x5d6b45, pants: 0x4a4436, shoes: 0x2b211b, height: 0.99, build: 1.08 };
CAST.drift = { female: true, outfit: 'f_jacket', head: 'f2', skin: 0xe0b592, hair: 0x1b1511, shirt: 0x1f2d3f, acc: 0xff8a3c, pants: 0x26272b, shoes: 0xeeeeea, height: 0.96 };
CAST.regatta = { outfit: 'm_shorts', head: 'm3', skin: 0x8a5a3c, hair: 0x15100e, shirt: 0x18a0b8, accent: 0xffcf4a, pants: 0xd94f2b, shoes: 0xeeeeea, height: 1.02, build: 1.06 };
CAST.rescue = { female: true, outfit: 'f_shorts', head: 'f6', hat: 'cap', hatC: 0xd8352a, skin: 0xb87e58, hair: 0x1b1410, shirt: 0xe8402f, accent: 0xf6efe0, pants: 0xd8352a, shoes: 0xf2f0ea, height: 0.96 };
CAST.escort = { female: true, outfit: 'f_blouse', head: 'f3', skin: 0xd4a888, hair: 0x17110e, shirt: 0x24384f, pants: 0x1f2126, shoes: 0x1b1b1d, height: 0.98, build: 1.06 };
CAST.bounty = { outfit: 'm_jacket', head: 'm2', hat: 'cap', hatC: 0x4b3a2a, skin: 0xc68a62, hair: 0x8c8a84, shirt: 0x6b4f33, acc: 0xd8cdb4, pants: 0x35322e, shoes: 0x2b211b, height: 0.98, build: 1.14 };
CAST.photo = { outfit: 'm_hoodie', head: 'm5', skin: 0xe0ac86, hair: 0x2a1c14, shirt: 0xe3b23c, pants: 0x35506b, pat2: 'denim', shoes: 0xeeeeea, height: 0.98, build: 0.95 };
// 第二幕：酒馆老板娘莺姐、渔船老大老张、走私的潮爷
CAST.ying = { female: true, outfit: 'f_dress', head: 'f3', skin: 0xe2b793, hair: 0x17110e, shirt: 0x7a1f2e, shoes: 0x1b1b1d, height: 0.965 };
CAST.zhang = { outfit: 'm_shirt', head: 'm1', hat: 'cap', hatC: 0x23384a, skin: 0xa9714c, hair: 0xb9b6ae, shirt: 0xc9c2ae, pat: 'stripe', accent: 0x23384a, pants: 0x3a4650, shoes: 0x2b211b, height: 0.96, build: 1.08 };
CAST.chao = { outfit: 'm_suit', head: 'm2', skin: 0xd9a57e, hair: 0x9a9a96, shirt: 0xe9e4d6, acc: 0x1f3f5a, pants: 0xe9e4d6, shoes: 0x5a3a24, height: 0.985, build: 1.2 };
// 潮爷的手下：深蓝绿色的衣服，跟大飞那帮一身黑的分得开
export const tideLook = () => {
  const head = pick(['m1', 'm2', 'm3', 'm5', 'm6']), f = FACE[head], o = pick(['m_tee', 'm_hoodie', 'm_jacket', 'm_shirt']);
  return fullLook({ outfit: o, head, hat: o !== 'm_hoodie' && chance(0.4) ? 'beanie' : null, hatC: 0x1f3a4a, skin: pick(f.skin), hair: 0x15100e, shirt: o === 'm_jacket' ? 0x26343c : pick([0x1f3a4a, 0x24495a, 0x1c4450]), pat: 'plain', acc: 0x6e7a80, pants: pick([0x33363a, 0x3a3d40, 0x2c2f33]), pat2: 'denim', shoes: 0x1b1b1d, height: rand(0.98, 1.05), build: rand(1.05, 1.16) });
};
// 大飞的手下：一身黑，脸每次不同
export const thugLook = () => {
  const head = pick(['m1', 'm2', 'm5', 'm6']), f = FACE[head], o = pick(['m_tee', 'm_hoodie', 'm_jacket']);
  return fullLook({ outfit: o, head, hat: o !== 'm_hoodie' && chance(0.35) ? 'beanie' : null, hatC: BLACK, skin: pick(f.skin), hair: 0x15100e, shirt: pick([BLACK, 0x26272b, 0x1f2126]), acc: 0x3a3d44, pants: 0x18181c, pat2: 'denim', shoes: 0x1b1b1d, height: rand(0.98, 1.05), build: rand(1.05, 1.16) });
};
