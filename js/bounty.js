// 魏记悬赏：老魏给一张照片，照片就是在嫌疑人藏身的地方拍的。照着店招、衣服把人找出来，追上去扑倒、上铐，押回候审区。
// 三个案子：白天抓扒手；偷车贼会跳上车跑；夜里进港口抓头目，要活的，回来的路上他的人会来抢。
import { Job } from './job.js';
import { Tail } from './tail.js';
import { LOT } from './bountysite.js';
import { bail, chaseCheck, hpPct, roadSpot } from './missions.js';
import { ejectChar } from './player.js';
import { Char, bolt, knockDown, resumeWalk, setWalk, corner, fullLook, randomLook } from './people.js';
import { thugLook } from './people/looks.js';
import { makeAI } from './ai.js';
import { groundAt, collideCircle, rayWorld, losBlocked, cellBlock } from './world.js';
import { colAt, rowAt } from './city.js';
import { clamp, pick, rand, chance } from './util.js';
import { GOLD, RED } from './act.js';
const { sin, cos, atan2, hypot, abs, min, max, round, floor, PI, tan } = Math, wrap = a => a - 2 * PI * round(a / (2 * PI)), dd = (a, b) => hypot(a.x - b.x, a.z - b.z);
const clock = t => `${floor(t / 60)}:${floor(t % 60).toString().padStart(2, '0')}`, TM = { x: 0, z: 0 }, WR = { kind: '' }, mix = L => { const a = L.slice(); for (let i = a.length - 1; i > 0; i--) { const k = floor(Math.random() * (i + 1)); [a[i], a[k]] = [a[k], a[i]]; } return a; };
const X = (o, p = {}) => Object.assign({}, o, p), LK = (outfit, head, o) => fullLook(Object.assign({ outfit, head, female: outfit[0] === 'f', pat: 'plain', pat2: 'plain' }, o));

// ---------- 嫌疑人 ----------
// n 绰号，what 干了什么，feat 特征（照片是黑白的，颜色看这里），look 长相，like 容易认错的路人，say 各种时候说的话，v 跑得多快
const WHO = [
  [
    { n: '快手阿七', what: '闹市扒手，一上午摸走十一个钱包', v: 1, feat: [['黄色鸭舌帽', '#e6b32e'], ['绿色 T 恤', '#2f7a46'], ['卡其色裤子', '#b8ae9c']],
      look: LK('m_tee', 'm1', { hat: 'cap', hatC: 0xe6b32e, skin: 0xc68f62, hair: 0x1b1410, shirt: 0x2f7a46, pants: 0xb8ae9c, shoes: 0xeeeeea }),
      like: [['m_tee', 'm2', { hat: 'cap', hatC: 0xe6b32e, shirt: 0x34587d, pants: 0x27324a }], ['m_tee', 'm6', { shirt: 0x2f7a46, pants: 0xb8ae9c }], ['m_tee', 'm5', { hat: 'cap', hatC: 0x9e1b1b, shirt: 0x2f7a46, pants: 0x1e1f22 }]],
      say: { go: ['这么快就找上门了？！', '不是我！我没拿！'], hit: ['轻点轻点！手是吃饭的家伙！'], up: ['行行行，我自己会走。'], jail: '老板，能给把扇子吗？' } },
    { n: '甜嘴阿桃', what: '假扮导游，收了钱人就没影了', v: 0.97, feat: [['红底白点连衣裙', '#c23b3b'], ['白鞋', '#f2f0ea'], ['深色头发', '#2a1c14']],
      look: LK('f_dress', 'f4', { skin: 0xdcb498, hair: 0x2a1c14, shirt: 0xc23b3b, pat: 'dots', accent: 0xf6efe0, pants: 0xc23b3b, shoes: 0xf2f0ea }),
      like: [['f_dress', 'f2', { shirt: 0xc23b3b, pants: 0xc23b3b, hair: 0xb89a68, shoes: 0xf2f0ea }], ['f_dress', 'f4', { shirt: 0x34587d, pat: 'dots', accent: 0xf6efe0, pants: 0x34587d, hair: 0x2a1c14, shoes: 0x2b211b }], ['f_skirt', 'f6', { shirt: 0xc23b3b, pants: 0x26272b }]],
      say: { go: ['哎呀，认错人啦，亲！', '今天的团已经满了！'], hit: ['鞋！我的鞋！'], up: ['帅哥美女都好商量，我给你打折。'], jail: '这里的环境，我给差评。' } },
    { n: '气球哥', what: '卖气球的，气球飞了，客人的钱包也飞了', v: 0.94, feat: [['蓝色毛线帽', '#2a5fa8'], ['橙色卫衣', '#d9762a'], ['牛仔裤', '#2f405e']],
      look: LK('m_hoodie', 'm5', { hat: 'beanie', hatC: 0x2a5fa8, skin: 0xe0ac86, hair: 0x3d2a1d, shirt: 0xd9762a, pants: 0x2f405e, pat2: 'denim', shoes: 0xeeeeea, build: 1.1 }),
      like: [['m_hoodie', 'm2', { shirt: 0xd9762a, pants: 0x1e1f22 }], ['m_hoodie', 'm5', { hat: 'beanie', hatC: 0x2a5fa8, shirt: 0x7d8590, pants: 0x2f405e, pat2: 'denim' }], ['m_tee', 'm3', { hat: 'cap', hatC: 0x1c1d21, shirt: 0xd9762a, pants: 0x2f405e, pat2: 'denim' }]],
      say: { go: ['气球不要了！再见！', '今天不卖了！'], hit: ['呼……跑不动……'], up: ['我的气球谁看着啊？'], jail: '来个气球吗？哦，不行，没带。' } },
  ],
  [
    { n: '万能钥匙', what: '三分钟一把锁，专开别人的车', v: 1, car: ['kestrel', 0xb3322b], feat: [['蓝色牛仔外套', '#4a6c92'], ['黑裤子', '#1e1f22'], ['黑头发', '#15100e']],
      look: LK('f_jacket', 'f1', { skin: 0xdcb498, hair: 0x15100e, shirt: 0x4a6c92, pat: 'denim', acc: 0xf2f2ee, pants: 0x1e1f22, shoes: 0xeeeeea }),
      like: [['f_jacket', 'f2', { shirt: 0x4a6c92, pat: 'denim', pants: 0xb8ae9c, hair: 0xb89a68 }], ['f_jacket', 'f1', { shirt: 0x26272b, pants: 0x1e1f22, hair: 0x15100e }], ['f_tee', 'f1', { shirt: 0x4a6c92, pants: 0xe0ded6, hair: 0x15100e }]],
      say: { go: ['这锁……是我自己的！', '回头见，慢走不送！'], hit: ['行，你赢了，车还你。'], up: ['你这副铐子，我三秒就能开。'], jail: '这锁不错，哪家买的？' } },
    { n: '夜班司机', what: '偷了辆出租车接客，还给人开发票', v: 0.95, car: ['taxi', 0xf2c014], feat: [['黄色衬衫', '#e0b84f'], ['黑裤子', '#26272b'], ['没戴帽子', '#1b1511']],
      look: LK('m_shirt', 'm2', { skin: 0xc99a74, hair: 0x1b1511, shirt: 0xe0b84f, pants: 0x26272b, shoes: 0x2b211b, build: 1.1 }),
      like: [['m_shirt', 'm5', { shirt: 0xe8ecf0, pants: 0x26272b }], ['m_tee', 'm1', { shirt: 0xe0b84f, pants: 0x27324a, pat2: 'denim' }], ['m_shirt', 'm6', { shirt: 0xe0b84f, pants: 0xb8ae9c }]],
      say: { go: ['不拉客！交班了！', '打表的！我都打表的！'], hit: ['五星好评，能不能少判两天？'], up: ['后座？我从来没坐过后座。'], jail: '等候费怎么算？' } },
    { n: '红绿灯', what: '专偷等红灯时没熄火的车', v: 1.02, car: ['haiyan', 0x2f8a4e], feat: [['绿色毛线帽', '#2f8a4e'], ['红色夹克', '#b3322b'], ['牛仔裤', '#27324a']],
      look: LK('m_jacket', 'm6', { hat: 'beanie', hatC: 0x2f8a4e, skin: 0xb07c58, hair: 0x1b1410, shirt: 0xb3322b, acc: 0xf2f2ee, pants: 0x27324a, pat2: 'denim', shoes: 0xeeeeea }),
      like: [['m_jacket', 'm2', { shirt: 0xb3322b, pants: 0x27324a, pat2: 'denim' }], ['m_hoodie', 'm6', { hat: 'beanie', hatC: 0x2f8a4e, shirt: 0x3f3f44, pants: 0x27324a, pat2: 'denim' }], ['m_jacket', 'm3', { hat: 'cap', hatC: 0x1c1d21, shirt: 0xb3322b, pants: 0x1e1f22 }]],
      say: { go: ['绿灯了！走！', '黄灯！黄灯能过！'], hit: ['停停停！红灯！我停！'], up: ['我就是在等红灯嘛……'], jail: '这儿的红灯要等多久？' } },
  ],
  [
    { n: '笑面佛', what: '码头地下钱庄的老板，见人就笑', v: 0.9, feat: [['米白色西装', '#e9e2d0'], ['灰白头发', '#a8a8a4']],
      look: LK('m_suit', 'm4', { skin: 0xd6a27a, hair: 0xa8a8a4, shirt: 0xe9e2d0, pants: 0xe9e2d0, acc: 0xb23a34, shoes: 0x4a3426, build: 1.2, height: 0.97 }),
      say: { go: ['和气生财，和气生财……跑！'], hit: ['别打脸，别打脸，还要见客呢。'], up: ['朋友，开个价？'], jail: '呵呵，明天我律师就来。' } },
    { n: '算盘', what: '走私账房，账算得清，人跑得快', v: 1, feat: [['酒红色西装', '#6a2230'], ['黑头发', '#120f0d']],
      look: LK('m_suit', 'm1', { skin: 0xe0ac86, hair: 0x120f0d, shirt: 0x6a2230, pants: 0x6a2230, acc: 0xf0f0ec, shoes: 0x1b1b1d, build: 0.95 }),
      say: { go: ['风险太大，这笔不做了！'], hit: ['停手！医药费我先记账上！'], up: ['押我回去的成本，你算过吗？'], jail: '一天三顿，包吃包住……不亏。' } },
    { n: '汤圆婆婆', what: '放高利贷的老太太，手下二十号人', v: 0.86, feat: [['紫色毛衣', '#5c3b5e'], ['灰白头发', '#c8c8c4'], ['深色裙子', '#2b2d33']],
      look: LK('f_skirt', 'f5', { skin: 0xdcb498, hair: 0xc8c8c4, shirt: 0x6a4170, pat: 'heather', pants: 0x2b2d33, shoes: 0x2b211b, height: 0.9, build: 1.1 }),
      say: { go: ['孩子们，婆婆先走一步！'], hit: ['哎哟，我这老腰……'], up: ['年轻人，欠婆婆的钱还了没有？'], jail: '来碗汤圆，芝麻馅的。' } },
  ],
];
// 抓到的人：候审区里站着（scene 用）。i 是第几个案子，k 是名单里第几个
export const inCell = G => WHO.map((_, i) => (G.save.medal[`bty${i}`] ? [WHO[i][(G.save.best[`bty${i}s`] || 0) % WHO[i].length].look, ...LOT.cell[i]] : null)).filter(Boolean);

export const CASES = [
  { id: 'bty0', n: '街头扒手', d: '白天在闹市里认人，追上去扑倒', pay: 700, need: [700, 880, 1060], par: 100, R: 52, time: 14.6, slow: 0.4, wx: 'clear',
    hi: w => [[`这回是${w.n}。${w.what}。`], ['二十分钟前的监控，老板标过了。颜色看右边，地方看背后那家店的招牌。'], ['车借你。要活的，打死了给四折。']] },
  { id: 'bty1', n: '偷车惯犯', d: '他的车就停在旁边，一跑就是一场追车', pay: 1300, need: [700, 880, 1040], par: 150, R: 52, time: 16.4, slow: 0.4, wx: 'cloudy', car: true,
    hi: w => [[`${w.n}，${w.what}。`], ['他的车从来停在三步以内。能在他上车以前按住最好。'], ['上了车就把车截停，人跳下来接着追。别把车打爆，里头的人也值钱。']] },
  { id: 'bty2', n: '港口头目', d: '夜里进堆场，四个枪手守着；只要活的', pay: 2200, need: [700, 860, 1020], par: 190, R: 46, time: 21.2, slow: 0.7, wx: 'drizzle', guns: ['pistol', 'smg', 'pistol', 'shotgun'], alive: true, color: true,
    hi: w => [[`大鱼：${w.n}，${w.what}。`], ['线人偷拍的，就在港口堆场里。认准那几个集装箱的颜色。'], ['身边四把枪。这一单只要活的，死的一分没有。抓到以后别停，他的人会来抢。']] },
];
const OOPS = ['你看我像他吗？', '认错人了吧？', '照片给我看看……这哪是我！', '神经病啊！', '我长得有那么坏吗？', '不是我，真不是我。', '要签名？不给。'];

// ---------- 照片：冲洗、画悬赏令、右上角的小卡片 ----------
const PH = [640, 480], SHEET = [1180, 800], F = '"ZCOOL QingKe HuangYou","Noto Sans SC",sans-serif', N = '"Noto Sans SC",sans-serif', $ = id => document.getElementById(id);
function develop(cv, color, time, ring) {
  const g = cv.getContext('2d'), [W, H] = PH, im = g.getImageData(0, 0, W, H), d = im.data; let lo = 255, hi = 0, sum = 0; for (let i = 0; i < d.length; i += 64) { const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; sum += l; if (l < lo) lo = l; if (l > hi) hi = l; }
  const mean = sum / (d.length / 64), gain = clamp((color ? 96 : 118) / max(8, mean), 0.85, color ? 1.7 : 1.9); for (let y = 0, i = 0; y < H; y++) { const s = color ? 1 : y % 3 === 2 ? 0.86 : 1; for (let x = 0; x < W; x++, i += 4) { const n = (Math.random() - 0.5) * (color ? 20 : 30), l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, v = k => { let q = (color ? l + (k - l) * 0.88 : l) * gain; q = 128 + (q - 128) * 1.1; return q * s + n; }; d[i] = v(d[i]) * (color ? 1.04 : 0.95); d[i + 1] = v(d[i + 1]); d[i + 2] = v(d[i + 2]) * (color ? 0.92 : 0.98); } } g.putImageData(im, 0, 0);
  const q = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, H * 0.86); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
  // 老魏拿红笔圈出来的
  if (ring) { const [x, y, r] = ring; g.strokeStyle = 'rgba(214,44,30,.92)'; g.lineCap = 'round'; g.lineWidth = 6; for (const k of [0, 1]) { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = -2.2 + i / 40 * 6.5 + k * 0.5, e = 1 + 0.05 * sin(a * 3 + k * 2) + k * 0.05; g[i ? 'lineTo' : 'moveTo'](x + cos(a) * r * 0.62 * e, y + sin(a) * r * e); } g.stroke(); } }
  const t = `${floor(time).toString().padStart(2, '0')}:${floor(time % 1 * 60).toString().padStart(2, '0')}:${floor(rand(10, 59))}`; g.font = `600 22px Oswald,${N}`; g.textBaseline = 'top'; const put = (s, x, al) => { g.textAlign = al; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillText(s, x + 2, 18); g.fillStyle = color ? '#ffd27a' : '#eef3ee'; g.fillText(s, x, 16); }; if (!color) put(`监控 ${floor(rand(3, 60)).toString().padStart(2, '0')}`, 18, 'left'); put(t, W - 18, 'right');
}
function drawSheet(cv, J) {
  const [W, H] = SHEET, S = J.S, L = J.L; cv.width = W; cv.height = H; const g = cv.getContext('2d'); let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = '#efe2c2'; g.fillRect(0, 0, W, H); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '120,86,40' : '255,250,230'},${0.03 + r() * 0.07})`; g.fillRect(r() * W, r() * H, 1 + r() * 7, 1 + r() * 2); } const e = g.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.66); e.addColorStop(0, 'rgba(120,80,30,0)'); e.addColorStop(1, 'rgba(120,80,30,.3)'); g.fillStyle = e; g.fillRect(0, 0, W, H);
  g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#9c2f1e'; g.fillRect(34, 34, W - 68, 92); g.fillStyle = '#f7ecd2'; g.font = `400 72px ${F}`; g.fillText('悬赏', 62, 82); g.font = `700 26px ${N}`; g.textAlign = 'right'; g.fillText(`魏记悬赏 · 第 ${L.id === 'bty2' ? 9 : L.id === 'bty1' ? 6 : 3}${String(WHO[J.k].indexOf(S) + 1)} 号`, W - 62, 82);
  // 照片，四角贴着胶带
  g.save(); g.translate(44 + 326, 152 + 256); g.rotate(-0.012); g.fillStyle = 'rgba(40,24,8,.32)'; g.fillRect(-322, -240, 660, 500); g.fillStyle = '#fbf8f0'; g.fillRect(-330, -250, 660, 500); g.drawImage(J.shot, -320, -240, 640, 480); g.fillStyle = 'rgba(232,214,150,.72)'; for (const [x, y, a] of [[-322, -242, -0.7], [322, -242, 0.7], [-322, 242, 0.7], [322, 242, -0.7]]) { g.save(); g.translate(x, y); g.rotate(a); g.fillRect(-46, -15, 92, 30); g.restore(); } g.restore();
  g.fillStyle = '#4a3a24'; g.font = `700 25px ${N}`; g.textAlign = 'left'; g.fillText(L.color ? '线人偷拍。集装箱的颜色就是线索' : '监控截图。背后那家店就是线索', 52, 706); g.fillStyle = '#8a7650'; g.font = `400 21px ${N}`; g.fillText('先看清楚，再动手。', 52, 744);
  const x = 736, WR1 = W - x - 46; g.fillStyle = '#2a1d14'; g.font = `400 84px ${F}`; g.fillText(S.n, x, 198); g.font = `400 26px ${N}`; g.fillStyle = '#4a3a24'; let ln = '', y = 268; for (const c of S.what) { if (g.measureText(ln + c).width > WR1) { g.fillText(ln, x, y); y += 38; ln = c; } else ln += c; } g.fillText(ln, x, y);
  y = 392; g.fillStyle = '#9c2f1e'; g.font = `700 24px ${N}`; g.fillText('特征', x, y); g.fillRect(x, y + 22, WR1, 3); y += 62; for (const [t, c] of S.feat) { g.fillStyle = c; g.fillRect(x, y - 20, 40, 40); g.strokeStyle = 'rgba(42,29,20,.55)'; g.lineWidth = 2; g.strokeRect(x, y - 20, 40, 40); g.fillStyle = '#2a1d14'; g.font = `700 30px ${N}`; g.fillText(t, x + 58, y); y += 56; }
  g.fillStyle = '#9c2f1e'; g.font = `700 92px Oswald,${N}`; g.textAlign = 'right'; g.fillText(`$${L.pay.toLocaleString('en-US')}`, W - 50, 684); g.font = `700 24px ${N}`; g.fillText(L.alive ? '只要活的' : '活的全价，死的四折', W - 52, 746);
}
export function mug(J) {
  const o = $('mug'); if (!J) { o.classList.remove('show', 'done'); return; } const c = o.querySelector('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(J.shot, 0, 0, 320, 240); o.querySelector('b').textContent = J.S.n; o.querySelector('ul').innerHTML = ''; for (const [t, k] of J.S.feat) { const li = document.createElement('li'), i = document.createElement('i'); i.style.background = k; li.append(i, t); o.querySelector('ul').append(li); } o.classList.remove('done'); o.classList.add('show');
}

// ---------- 嫌疑人的脑子 ----------
// mode：roam 闲逛、wait 有人护着、tocar 奔向车、drive 开车跑、run 两条腿跑、floor 倒在地上、yield 举手、cuffed 跟着你、ride 坐你车里、dead
class Prey {
  constructor(J, x, z, h) {
    const c = (this.ch = new Char(J.S.look, 'prey')); c.place(x, z, h); c.y = groundAt(x, z, true, 3); c.state = 'idle'; c.prey = this; c.h0 = h; J.G.people.alloc(c); J.G.chars.push(c); Object.assign(this, { J, G: J.G, mode: 'roam', hp: 100, wind: 1, nerve: 0, burst: 0, wt: rand(2, 5), base: [x, z], ax: [1, 0], aimT: 0, bt: 0 });
  }
  get d() { return dd(this.ch, this.G.playerPos); }
  get seen() { const p = this.G.playerPos, c = this.ch; return !losBlocked(p.x, p.z, c.x, c.z); }
  // 受惊、挨打、被车撞
  spook(x, z) { if (this.mode === 'roam' && hypot(this.ch.x - x, this.ch.z - z) < 60) { this.nerve += 0.7; } }
  hurt(ch, dmg, o) {
    if (this.mode === 'dead' || this.mode === 'ride' || this.mode === 'jail') return 0; const J = this.J, G = this.G, was = this.hp, down = this.mode === 'floor' || this.mode === 'yield' || this.mode === 'cuffed'; let h = this.hp - dmg * (o.kind === 'melee' ? 0.75 : 1); if (o.kind !== 'blast' && !down && was > 40) h = max(h, 14); this.hp = max(0, h);      // 第一下打不死人：先趴下求饶
    if (o.by === 'player' && o.kind !== 'melee') J.shots++; if (this.hp <= 0) { this.die(o); return 3; }
    if (this.hp < 42 && !down) { if (ch.state !== 'down') this.yield(pick(['别打了！我投降！', '停停停！我认了！', '不跑了不跑了！'])); else this.fell = 1; } else if (this.mode === 'roam' || this.mode === 'wait') this.run(); else if (!down && ch.state === 'bolt') { ch.vx *= 0.5; ch.vz *= 0.5; this.wind = max(0, this.wind - 0.12); this.burst = 0; }
    return o.head ? 2 : 1;
  }
  rammed(ch, car, sp) { if (this.mode === 'dead') return; const mine = car === this.G.playerCar || car === this.G.lastCar; this.hp = max(0, this.hp - sp * (mine ? 3.4 : 1.2)); if (mine) this.J.shots++; if (this.hp <= 0) { this.die({ by: mine ? 'player' : null, car: true }); return; } this.drop(this.mode === 'cuffed' ? 1.6 : 3.2); }
  die(o) { const c = this.ch, J = this.J; this.mode = 'dead'; c.slain = true; c.cuff = 0; c.duck = false; c.aiming = false; if (c.state !== 'down') knockDown(c, (o.dx || 0) * 2.2, (o.dz || 0) * 2.2, 1.1, 1e6); c.timer = 1e6; J.killed(); }
  drop(t) { const k = this.mode === 'cuffed'; if (!k) this.mode = 'floor'; this.ch.timer = t; if (this.ch.state !== 'down') knockDown(this.ch, 0, 0, 1, t); this.ch.duck = false; this.hold = t; }
  yield(t) { const c = this.ch; this.mode = 'yield'; c.state = 'handsup'; c.speed = c.vx = c.vz = 0; c.duck = false; this.hold = 30; if (t) this.J.says(t); }
  run(quiet) {
    const c = this.ch, J = this.J, first = !this.ran; this.ran = true; this.mode = 'run'; c.kind = 'prey'; c.duck = false; c.still = false; this.burst = first ? 2.6 : 1.4; this.aimT = 0; this.far = 0; bolt(c, this.G.playerPos); if (!quiet) J.says(pick(J.S.say.go)); if (first) J.bolted();
  }
  // 沿着店门口来回溜达，走走停停
  roam(dt) {
    const c = this.ch, G = this.G, p = G.playerPos, d = this.d; this.wt -= dt; if (c.state !== 'goto' && c.state !== 'idle') { c.state = 'idle'; }
    if (c.state === 'idle' && this.wt <= 0) { const k = rand(-1, 1) * 11, [ax, az] = this.ax; Object.assign(c, { state: 'goto', gotoSpd: rand(1.1, 1.5), tx: this.base[0] + ax * k, tz: this.base[1] + az * k }); this.wt = 12; c.onArrive = () => { c.state = 'idle'; c.speed = c.vx = c.vz = 0; this.wt = rand(3, 8); }; } else if (c.state === 'goto' && this.wt <= 0) { c.onArrive = null; c.state = 'idle'; c.speed = c.vx = c.vz = 0; this.wt = rand(1, 3); }
    // 盯着他看、举着家伙、跑着冲过来，他都会起疑心
    const a = abs(wrap(atan2(c.x - p.x, c.z - p.z) - G.cam.yaw)), foot = !G.playerCar; let up = -0.05; if (d < 15 && foot && a < 0.5 && this.seen) up = (16 - d) / 16 * 0.2 * (hypot(G.player.vx, G.player.vz) > 5.5 ? 1.7 : 1) * (G.player.aiming ? 4 : 1); else if (!foot && d < 9 && G.playerCar.speed < 6) up = 0.16; this.nerve = max(0, this.nerve + up * dt);
    if (this.nerve > 0.55 && d < 18 && c.state === 'idle') c.h += wrap(atan2(p.x - c.x, p.z - c.z) - c.h) * (1 - Math.exp(-5 * dt)); if (this.nerve >= 1) startle(this);
  }
  step(dt) {
    const c = this.ch, G = this.G, J = this.J, p = G.playerPos, d = this.d; this.hold -= dt; if (c.slain) { c.timer = 1e6; return; }
    switch (this.mode) {
      case 'roam': this.roam(dt); break;
      case 'wait': {
        c.speed = 0; const n = J.guards.filter(t => !t.slain).length; if (G.gang.hot || J.loud) { c.duck = true; if (!this.cry) { this.cry = 1; J.says('有人来了！拦住他！'); } if (n === 0 || (d < 8 && this.seen)) { this.run(); } } else if (d < 6.5 && this.seen) this.run(); break;
      }
      case 'tocar': {
        const q = J.his; if (!q || q.dead || !q.active) { this.run(true); break; } const s = sin(q.h), k = cos(q.h), e = (c.x - q.x) * k - (c.z - q.z) * s > 0 ? 1 : -1, o = e * (q.t.wid / 2 + 0.5), x = q.x + k * o, z = q.z - s * o;      // 从近的那一侧钻进去
        Object.assign(c, { state: 'goto', gotoSpd: 7.9, tx: x, tz: z, onArrive: null }); this.tt = (this.tt || 0) + dt;
        if (hypot(c.x - x, c.z - z) < 1.1 || (this.tt > 7 && dd(c, q) < 5)) { this.mode = 'drive'; c.kind = 'driver'; c.state = 'seated'; c.car = q; c.seatSide = 1; c.speed = 0; q.driver = c; q.wake(); makeAI(q, { mode: 'flee', flee: p, fast: 23.5 }); q.sleep = false; G.sfx.door(); J.gone(); } else if (this.tt > 12) this.run(true); break;
      }
      case 'drive': if (c.state !== 'seated' || !c.car) { this.wind = 0.6; c.kind = 'prey'; this.run(true); } break;
      case 'run': {
        // 倒了、被别人撞了：爬起来接着跑
        if (c.state === 'down') { this.mode = 'floor'; break; } if (c.state !== 'bolt') bolt(c, p); this.burst -= dt; this.wind = max(0, this.wind - dt / 46); const cu = c.cuff ? 0.7 : 1; c.boltSpd = (this.burst > 0 ? 8.3 : 6.75 * J.S.v * (0.8 + 0.2 * this.wind)) * cu;
        // 挡路的人被他撞开
        if ((this.bt -= dt) <= 0 && c.speed > 4) for (const o of G.chars) if (o.kind === 'ped' && o.state !== 'down' && o.state !== 'seated' && abs(o.x - c.x) < 0.8 && abs(o.z - c.z) < 0.8) { this.bt = 0.7; knockDown(o, c.vx * 0.45, c.vz * 0.45, 1.5, rand(1.4, 2.2)); c.vx *= 0.75; c.vz *= 0.75; G.sfx.thud(); break; }
        if (this.wind <= 0.02) { this.yield(pick(['呼……呼……不跑了……', '我……我认输……喘不上气了……'])); break; }
        // 枪口对着他：还有力气就不理你，跑累了才肯停
        const me = G.player, gun = me.aiming && me.wp && me.wp.hold && d < 22 && abs(wrap(atan2(c.x - p.x, c.z - p.z) - me.aimH)) < 0.14 && this.seen; this.aimT = gun ? this.aimT + dt : max(0, this.aimT - dt * 2); if (this.aimT > 0.9) { if (this.wind < 0.62) this.yield(pick(['别开枪！我停！', '好好好，手举着呢！'])); else if (!this.dare) { this.dare = 1; J.says(pick(['有种你开枪！', '大街上你敢开枪？'])); } this.aimT = 0; }
        // 看不见又离得远：算跟丢
        this.far = d > 95 ? this.far + dt * 3 : d > 34 && !this.seen ? this.far + dt : max(0, this.far - dt * 2); if (this.far > 7) J.lost(); break;
      }
      case 'floor': if (c.state !== 'down' && c.state !== 'getup') { c.fall = 0; if (this.fell) { this.fell = 0; this.yield('别打了！我投降！'); } else { this.wind = max(0.1, this.wind - 0.25); this.run(true); J.says(pick(['还没完呢！', '抓不住我！'])); } } break;
      case 'yield': c.state = 'handsup'; if (d < 12) c.h += wrap(atan2(p.x - c.x, p.z - c.z) - c.h) * (1 - Math.exp(-6 * dt)); if (this.hold < 0 && d > 14) { this.wind = max(this.wind, 0.3); this.run(true); } break;
      case 'cuffed': this.follow(dt); break;
      case 'ride': this.sit(dt); break;
    }
  }
  // 铐着走：看得见你就直接跟上；隔着箱子、墙角，就踩着你走过的路走。车停在旁边就塞进去
  follow(dt) {
    const c = this.ch, G = this.G, p = G.playerPos, d = this.d, J = this.J; if (c.state === 'down' || c.state === 'getup') return; if (J.pickup(c, dt)) { this.mode = 'ride'; this.idle = 0; this.said = 0; J.seated(); return; }
    const s = sin(G.player.h), k = cos(G.player.h), car = G.playerCar, T = this.trail || (this.trail = []), q = T[T.length - 1]; if (!q || hypot(q[0] - p.x, q[1] - p.z) > 0.9) { T.push([p.x, p.z]); if (T.length > 70) T.shift(); }
    // 走着走着卡住了：也改成踩脚印
    this.jam = c.state === 'goto' && hypot(c.vx, c.vz) < 0.5 ? (this.jam || 0) + dt : 0; if (this.jam > 0.5) { this.tread = 2.5; this.jam = 0; } this.tread = max(0, (this.tread || 0) - dt); let tx = car ? car.x : p.x - s * 1.4 + k * 0.5, tz = car ? car.z : p.z - k * 1.4 - s * 0.5;
    while (T.length > 1 && hypot(T[0][0] - c.x, T[0][1] - c.z) < 0.9) T.shift(); if (this.tread > 0 || !this.seen) [tx, tz] = T[0]; else if (T.length > 2) T.splice(0, T.length - 2); const l = hypot(tx - c.x, tz - c.z), far = max(l, d - 1.4);
    Object.assign(c, { state: l > 0.7 ? 'goto' : 'idle', gotoSpd: far > 8 ? 7.3 : far > 4 ? 5.4 : far > 2 ? 3.4 : 1.9, tx, tz, onArrive: null }); if (l <= 0.7) c.speed = c.vx = c.vz = 0; if (d > 15 && !car && !this.said) { this.said = 1; J.tell('别把他落下！', 1.8, true); } if (d < 8) this.said = 0; this.far = d > 26 ? (this.far || 0) + dt : 0; if (this.far > 5) { this.wind = max(0.35, this.wind); this.run(true); J.slip(); }
  }
  // 坐在你车里：车停太久他就开门溜
  sit(dt) {
    const c = this.ch, G = this.G, J = this.J, v = c.car; if (c.state !== 'seated' || !v || !v.active) { c.kind = 'prey'; c.car = null; this.mode = 'cuffed'; if (v && v.exploded) this.die({}); return; } if (v.dead) { this.out(); return; } if (G.playerCar && G.playerCar !== v) { if (J.pickup(c, dt)) { this.idle = 0; } }
    const still = v.speed < 1.6 && !J.home(v); this.idle = still ? this.idle + dt : max(0, this.idle - dt * 2); if (this.idle > 4.5 && !this.said) { this.said = 1; J.tell('他在拉车门，快开车！', 2.4, true); G.sfx.door(); } if (this.idle < 1) this.said = 0; if (this.idle > 9) { this.out(); this.wind = max(0.4, this.wind); this.run(true); J.slip(); }
  }
  out() { const c = this.ch, v = c.car; c.seatSide = -1; ejectChar(c, v, false); c.kind = 'prey'; c.state = 'idle'; this.mode = 'cuffed'; this.G.sfx.door(); }
  remove() { const c = this.ch; if (c.car && c.car.driver === c) c.car.driver = null; c.prey = null; this.G.peds.remove(c); }
}
// 起疑心、被认出来：有车的先奔车，没车的撒腿就跑
function startle(P) { const J = P.J; if (P.mode !== 'roam') return; if (J.his && !J.his.dead && J.his.active && dd(P.ch, J.his) < 34) { P.mode = 'tocar'; P.ran = true; P.tt = 0; J.says(pick(J.S.say.go)); J.bolted(); } else P.run(); }

// ---------- 一单 ----------
const SEEN = {};
export class Bounty extends Job {
  constructor(M, g, L) {
    super(M, g, L); Object.assign(this, { quiet: true, k: CASES.indexOf(L), prey: null, wrong: 0, lostN: 0, fines: 0, shots: 0, crowd: [], guards: [], his: null, tail: null, dv: null, cu: 0, proof: false, used: new Set() });
    const all = WHO[this.k], last = SEEN[L.id]; this.S = pick(all.filter(w => w !== last || all.length < 2)); this.fresh = !last; SEEN[L.id] = this.S; this.shot = document.createElement('canvas'); [this.shot.width, this.shot.height] = PH; this.old = { w: M.G.weather.state, l: M.G.weather.left };
    this.fade(() => this.setup(), () => this.start());
  }
  setup() {
    const G = this.G, L = this.L, p = LOT.me; if (G.playerCar) G.pc.exit(true); G.setWanted(0); G.weather.force(L.wx); G.weather.left = 900; G.time = L.time; G.clockK = 1 - L.slow; G.player.place(p.x, p.z, p.h); G.player.state = 'player'; G.cam.yaw = p.h; G.cam.pitch = 0.1; G.cam.blend = 1;
    for (const c of G.cars.slice()) if (c.club && hypot(c.x - LOT.car[0], c.z - LOT.car[1]) < 4.4) G.removeCar(c); const s = this.free([LOT.car, ...LOT.spare].map(([x, z, h]) => ({ x, z, h })), 3); this.mine = this.car('thunder', 0x8a4a22, s.x, s.z, s.h); this.mine.lent = true; { const m = this.mine, k = L.guns ? 1.8 : 1.3; m.t = X(m.t, { hp: m.t.hp * k }); m.hp = m.t.hp; } this.place();      // 老魏的车钢板厚
  }
  // 换个地方藏身，拍照
  place() {
    const q = this.L.guns ? this.yard() : this.street(); this.at = q; const P = (this.prey = new Prey(this, q.x, q.z, q.h)), c = P.ch; P.ax = q.ax || [1, 0]; if (this.L.guns) P.mode = 'wait';
    if (this.L.car) { const s = q.park; this.free([s], 3.4); const [type, paint] = this.S.car, v = (this.his = this.car(type, paint, s.x, s.z, s.h)); v.takeMul = 0.85; }
    const a = rand(0, 6.28), r = this.L.R * rand(0.2, 0.62); this.zone = { x: q.x + cos(a) * r, z: q.z + sin(a) * r }; this.filled = false; this.snapshot(q); void c;
  }
  snapshot(q) {
    const G = this.G, v = q.cam; G.snap(v, this.shot, 14); const f = [v.lx - v.x, v.ly - v.y, v.lz - v.z], l = hypot(...f); f.forEach((_, i) => (f[i] /= l)); const rl = hypot(f[0], f[2]), R = [-f[2] / rl, 0, f[0] / rl], U = [R[1] * f[2] - R[2] * f[1], R[2] * f[0] - R[0] * f[2], R[0] * f[1] - R[1] * f[0]], d = [q.x - v.x, q.y + 0.95 - v.y, q.z - v.z], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], w = dot(d, f), T = tan(v.fov * PI / 360), [W, H] = PH;
    const sx = W / 2 + dot(d, R) / (w * T * W / H) * W / 2, sy = H / 2 - dot(d, U) / (w * T) * H / 2; develop(this.shot, this.L.color, G.time - 0.33, [sx, sy, 1.12 / (w * T) * H / 2]);
  }
  // 街上：挑一家店，门口站得下人，斜对面装得下摄像头，中间没有树和墙
  street() {
    const G = this.G, P = LOT.drop, TR = G.W.L.trees, PK = G.W.L.parking, free = (x, z, r, y = 0.2) => { TM.x = x; TM.z = z; return !collideCircle(TM, r, y); }; let best = null;
    const C = mix(G.rooms.shops.filter(s => { const d = hypot(s.x - P.x, s.z - P.z); return d > 170 && d < 420 && !s.fl && !this.used.has(s) && s.x < 660; }));
    for (const s of C) {
      const ox = -s.nx, oz = -s.nz, ax = s.ax, az = s.az, y = groundAt(s.x + ox * 2, s.z + oz * 2, true, 2), park = this.L.car ? PK.filter(k => !k.police).find(k => { const d = hypot(k.x - s.x, k.z - s.z); return d > 6 && d < 21; }) : null; if (this.L.car && !park) continue;
      for (const e of chance(0.5) ? [1, -1] : [-1, 1]) {
        const x = s.x + ox * 1.9 + ax * e * 0.7, z = s.z + oz * 1.9 + az * e * 0.7, cx = s.x + ox * 4.5 + ax * e * 6.1, cz = s.z + oz * 4.5 + az * e * 6.1, cy = y + 3.7; if (!free(x, z, 0.55) || !free(x + ax * 4, z + az * 4, 0.5) || !free(x - ax * 4, z - az * 4, 0.5)) continue;
        const dx = x - cx, dy = y + 1 - cy, dz = z - cz, l = hypot(dx, dy, dz); rayWorld(cx, cy, cz, dx / l, dy / l, dz / l, l, WR); if (WR.kind) continue; if (TR.some(t => { const u = clamp(((t.x - cx) * dx + (t.z - cz) * dz) / (dx * dx + dz * dz), -0.2, 1.3); return hypot(t.x - cx - dx * u, t.z - cz - dz * u) < 2.5; })) continue;
        best = { x, z, y, h: atan2(cx - x, cz - z) + rand(-0.5, 0.5), ax: [ax, az], park, shop: s, cam: { x: cx, y: cy, z: cz, lx: s.x + ox * 0.7 - ax * e * 0.9, ly: y + 2.05, lz: s.z + oz * 0.7 - az * e * 0.9, fov: 50, far: true } }; break;
      }
      if (best) { this.used.add(s); return best; }
    }
    return { x: 363, z: 470, y: 0.15, h: 0, park: PK[3], cam: { x: 368, y: 3.8, z: 476, lx: 363, ly: 1.4, lz: 469, fov: 54, far: true } };
  }
  // 港口：集装箱之间的空档，旁边至少三堆箱子；镜头从过道那头偷拍
  yard() {
    const G = this.G, free = (x, z, r, y = 0.2) => { TM.x = x; TM.z = z; return !collideCircle(TM, r, y); }, see = (a, b, h = 1.2) => { const dx = b.x - a.x, dz = b.z - a.z, l = hypot(dx, dz) || 1; rayWorld(a.x, 0.15 + h, a.z, dx / l, 0, dz / l, l, WR); return !WR.kind; }, B = mix(G.W.blocks.filter(b => b.kind === 'port' && b.x0 > 200 && b.x0 < 1000 && !this.used.has(b)));
    for (let t = 0; t < 900; t++) {
      const b = B[floor(t / 300) % B.length], o = { x: rand(b.x0 + 14, b.x1 - 14), z: rand(b.z0 + 38, b.z1 - 12) }; if (!free(o.x, o.z, 1.3)) continue; let n = 0; for (let i = 0; i < 12; i++) { const a = i * PI / 6; rayWorld(o.x, 1.4, o.z, sin(a), 0, cos(a), 7, WR); if (WR.kind) n++; } if (n < 5 || n > 9) continue;
      const P = []; for (let i = 0; i < 60 && P.length < 4; i++) { const a = rand(0, 6.28), r = rand(3.2, 11), q = { x: o.x + sin(a) * r, z: o.z + cos(a) * r, h: a }; if (free(q.x, q.z, 0.6) && see(o, q) && P.every(k => dd(k, q) > 3)) P.push(q); } if (P.length < 4) continue;
      for (let i = 0; i < 24; i++) { const a = rand(0, 6.28), r = rand(9, 14), c = { x: o.x + sin(a) * r, z: o.z + cos(a) * r }; if (!free(c.x, c.z, 0.6) || !see(o, c, 2.4) || !see(o, c)) continue; this.used.add(b); return { x: o.x, z: o.z, y: 0.15, h: a + rand(-0.4, 0.4), P, cam: { x: c.x, y: 2.9, z: c.z, lx: o.x, ly: 1.5, lz: o.z, fov: 50, far: true } }; }
    }
    return { x: 560, z: 900, y: 0.15, h: 0, P: [{ x: 563, z: 903, h: 0 }, { x: 557, z: 903, h: 0 }, { x: 563, z: 896, h: 3 }, { x: 557, z: 896, h: 3 }], cam: { x: 560, y: 3, z: 912, lx: 560, ly: 1.4, lz: 900, fov: 50, far: true } };
  }
  start() { const L = this.L, S = this.S, T = L.hi(S).map(l => [this.g.who, l[0]]); this.read(cv => drawSheet(cv, this), this.fresh ? T : [T[0]], () => this.go1()); }
  go1() {
    const L = this.L; this.up = 0; mug(this); if (L.guns) { const A = this.G.arms; if (!Object.keys(A.S.own).some(k => !['fist', 'bat', 'knife'].includes(k))) this.gift({ gun: 'pistol', n: 60, armor: 50 }); }
    this.later(0.6, () => this.bark(L.guns ? '照片在右上角，随时能看。先找到那几个箱子。' : '照片在右上角，随时能看。先找到那家店。')); this.armed();
  }
  // 港口的枪手：人到附近了才站出来
  armed() { const L = this.L, G = this.G; if (!L.guns || this.guards.length) return; this.at.P.forEach((q, i) => { const t = G.gang.add(q.x, q.z, q.h, { gun: L.guns[i], hp: 75, view: 34, leash: 9, walk: i < 2 ? [this.at.P[i + 2].x * 0.6 + q.x * 0.4, this.at.P[i + 2].z * 0.6 + q.z * 0.4] : null }); if (t) this.guards.push(t); }); }
  // 街上的路人：三个穿得像他的，其余随便
  fill() {
    if (this.filled || this.L.guns) return; this.filled = true; const G = this.G, Z = this.zone, blocks = G.W.blocks, B = []; for (let i = 0; i < 40 && B.length < 14; i++) { const a = rand(0, 6.28), r = rand(4, this.L.R), b = cellBlock(colAt(Z.x + cos(a) * r), rowAt(Z.z + sin(a) * r)); if (b) B.push(b); } if (!B.length) return;
    const own = cellBlock(colAt(this.at.x), rowAt(this.at.z)), put = (look, b, near) => { const ch = new Char(look); let x = 0, z = 0, k = 0; for (let t = 0; t < 12; t++) { k = floor(rand(0, 4)); const c0 = corner(b, k), c1 = corner(b, (k + 1) % 4), u = Math.random(); x = c0[0] + (c1[0] - c0[0]) * u; z = c0[1] + (c1[1] - c0[1]) * u; if (hypot(x - Z.x, z - Z.z) < this.L.R && (!near || hypot(x - this.at.x, z - this.at.z) < 34)) break; } ch.place(x, z); setWalk(ch, blocks, b, (k + 1) % 4, 1); ch.walkSpd = rand(0.9, 1.3); if (G.peds.add(ch)) this.crowd.push(ch); };
    for (const [o, h, l] of this.S.like) put(LK(o, h, l), own && chance(0.7) ? own : pick(B), true); for (let i = 0; i < 9; i++) put(randomLook(), pick(B));
  }

  // ---------- 说话、提示 ----------
  says(t) { const G = this.G; G.hud.sub(t, this.S.n); G.sfx.talk(); }
  tell(t, s = 2.2, bad = false) { this.note = [t, s, bad]; }
  bolted() { const G = this.G; this.ranAt = this.up; G.hud.banner('就是他！', '', '#ff6a4d', 1.3); G.sfx.star(); this.tell(this.prey.mode === 'tocar' ? '别让他上车！' : '追上去，按 E 扑倒', 2.6, true); }
  gone() { this.tell('他上车了！回车上追！', 3, true); this.chase = { box: 0 }; }
  slip() { this.tell('他挣脱了，再抓一次！', 2.6, true); this.G.sfx.fail(); }
  seated() { const G = this.G; this.tell('人上车了，押回魏记', 2.6); G.sfx.blip(); this.later(0.8, () => this.says(pick(this.S.say.up))); mug(null); if (this.L.guns && !this.tail) this.tail = new Tail(this, { max: 4, two: 2, first: 7, gap: 11, stop: 130, lose: 110, near: 48, re: true, cut: n => n === 1 || n === 3, make: n => { const gun = [null, 'pistol', null, 'smg'][n], w = pick([['lumen', 0x2b2e33], ['shanmao', 0x23262b], ['thunder', 0x1c1d21]]); return { type: w[0], paint: w[1], look: thugLook(), gun, keep: gun ? 13 : 0, fast: 24 }; }, came: n => this.bark(n ? ['又来一辆，别停！', '他们急了，油门踩到底！'] : ['他的人追来了！别停车！']) }); }
  killed() { const G = this.G; if (this.L.alive) { this.later(1.2, () => this.M.fail('人死了。这一单只要活的')); return; } this.tell('人没了……拍张照回去交差', 3, true); G.sfx.fail(); }
  // 跟丢了：老魏再发一张照片；第二次就算了
  lost() {
    const G = this.G; this.lostN++; mug(null); if (this.his) { const c = this.his; this.his = null; if (c.active) { this.cars.splice(this.cars.indexOf(c), 1); G.removeCar(c); } } this.prey.remove(); this.prey = null; if (this.lostN > 1) return this.M.fail(`又让${this.S.n}跑了`); G.sfx.fail(); this.tell('跟丢了　-100', 3, true); this.wait = 3.2; this.text = '老魏在打听他的下落……'; this.bark('别慌，他跑不远。我再找人问问。'); this.chase = null; if (this.L.guns) { G.gang.clear(); this.guards = []; this.eye = this.loud = false; }
  }

  // ---------- 动手 ----------
  // 面前最近的人：能对照片的
  who(R) { const G = this.G, me = G.player, yaw = G.cam.yaw; let best = null, bs = 1e9; for (const o of G.chars) { if (o === me || !o.visible || o.slain || o.asked || o.state === 'seated' || o.state === 'down' || (o.kind !== 'ped' && o.kind !== 'prey') || abs(o.y - me.y) > 1.5) continue; const dx = o.x - me.x, dz = o.z - me.z, d = hypot(dx, dz); if (d > R) continue; const a = abs(wrap(atan2(dx, dz) - yaw)); if (a > 1 && d > 1.2) continue; const s = d + a * 1.3; if (s < bs) { bs = s; best = o; } } return best; }
  press(t) { const G = this.G; if (G.hud.talking || G.busy || G.playerCar || G.player.state !== 'player') return false; G.prompt = G.touchHint('E') + t; G.claimed = true; return !!G.inp.action; }
  hands(dt) {
    const G = this.G, P = this.prey, me = G.player, c = P && P.ch; if (!P) return;
    if (this.daze > 0) { if ((this.daze -= dt) <= 0) G.busy = false; return; } if (this.dv) { this.lunge(dt); return; } if (this.cu > 0) { this.click(dt); return; } if (G.playerCar || me.state !== 'player') return; const d = P.d;
    if (P.mode === 'roam') { const o = this.who(3.3); if (o && this.press('对照片')) { if (o === c) { P.nerve = 1; startle(P); this.shove(c); } else this.miss(o); } return; }
    if (P.mode === 'run' || P.mode === 'tocar') { if (d < 2.9 && abs(c.y - me.y) < 1.4 && this.press('扑倒')) { this.dv = { t: 0 }; G.sfx.burst(700, 0.16, 0.14, 'bandpass'); } return; }
    if (P.mode === 'floor' || P.mode === 'yield') { if (d < 2.3 && this.press('上铐')) { this.cu = 0.95; G.busy = true; c.timer = max(c.timer || 0, 2); } return; }
    if (P.mode === 'dead' && !this.proof && d < 3 && this.press('拍照取证')) { this.proof = true; G.flash(); G.sfx.tone(2400, 0.03, 0.12, 'square'); G.sfx.tone(1500, 0.05, 0.1, 'square', 0.06); this.tell('照片有了，回去交差', 2.6); mug(null); }
  }
  // 被认出来的人先推你一把，抢出几步
  shove(c) { const G = this.G, me = G.player, a = atan2(me.x - c.x, me.z - c.z); me.vx = sin(a) * 5; me.vz = cos(a) * 5; me.h = a + PI; G.busy = true; this.daze = 0.75; G.shake = min(1, G.shake + 0.3); G.sfx.thud(); G.fx.dust(me.x, me.y + 0.1, me.z, 0.7, 0.66, 0.6, 1); }
  // 扑过去：手伸出去，够着了两个人一起倒
  lunge(dt) {
    const D = this.dv, G = this.G, me = G.player, P = this.prey, c = P.ch, dx = c.x - me.x, dz = c.z - me.z, d = hypot(dx, dz) || 1; D.t += dt; me.haul = 1; me.vx = dx / d * 9.8; me.vz = dz / d * 9.8; me.h = atan2(dx, dz);
    if (d < 1.25) { this.dv = null; me.haul = 0; P.hp = max(20, P.hp - 6); knockDown(c, dx / d * 4.6, dz / d * 4.6, 2, 3.6); P.drop(3.6); me.vx *= 0.25; me.vz *= 0.25; G.sfx.thud(); G.shake = min(1, G.shake + 0.35); G.fx.dust(c.x, c.y + 0.2, c.z, 0.7, 0.66, 0.6, 1); this.says(pick(this.S.say.hit)); this.tell('按住了！快上铐', 2.4); G.sfx.star(); } else if (D.t > 0.5) { this.dv = null; me.haul = 0; me.vx *= 0.3; me.vz *= 0.3; this.tell('扑空了！', 1.4, true); }
  }
  click(dt) {
    const G = this.G, me = G.player, P = this.prey, c = P.ch, a = this.cu; this.cu -= dt; me.vx = me.vz = 0; me.h += wrap(atan2(c.x - me.x, c.z - me.z) - me.h) * (1 - Math.exp(-12 * dt)); me.haul = 1; me.duck = c.state === 'down'; if (a > 0.45 && this.cu <= 0.45) { G.sfx.tone(2600, 0.03, 0.14, 'square'); G.sfx.tone(1900, 0.04, 0.14, 'square', 0.09); }
    if (this.cu > 0) return; me.haul = 0; me.duck = false; G.busy = false; c.cuff = 1; c.fall = c.state === 'down' ? c.fall : 0; if (c.state === 'down') { c.timer = 0; c.grounded = true; } else c.state = 'idle'; P.mode = 'cuffed'; P.far = 0; $('mug').classList.add('done'); G.hud.banner('抓到了', `${this.S.n}　带他上车`, '#ffcf4a', 1.8); G.sfx.win(); this.fetch();
  }
  // 追出去太远了：老魏叫人把车开到附近的路边（没人看着的地方）
  fetch() {
    const G = this.G, m = this.mine, p = G.playerPos, l = G.lastCar; if (!m || !m.active || m.dead || dd(m, p) < 85 || (l && l !== m && l.active && !l.dead && dd(l, p) < 60)) return;
    for (let i = 0; i < 14; i++) { const s = roadSpot(G, p.x, p.z, 18, i < 9 ? 50 : 75); if (!s || G.inView(s.x, s.z, 5)) continue; const o = max(...s.e.lanes) - s.e.lanes[0]; m.reset(s.x - cos(s.h) * o, s.z + sin(s.h) * o, s.h, s.y || 0); this.later(1.6, () => this.bark('车我叫人给你开过来了，就停在路边。')); return; }
  }
  // 认错了人
  miss(o) { const G = this.G; this.wrong++; o.asked = true; o.state = 'idle'; o.speed = o.vx = o.vz = 0; o.h = atan2(G.playerPos.x - o.x, G.playerPos.z - o.z); G.hud.sub(pick(OOPS), '路人'); G.sfx.fail(); this.tell('认错人了　-50', 2, true); this.later(2, () => { if (o.state === 'idle' && !o.slain) resumeWalk(o, G.W.blocks); }); const P = this.prey; if (P.d < 26 && P.seen) P.nerve += 0.3; }
  home(v) { return dd(v, LOT.drop) < LOT.drop.r + 1; }

  // ---------- 每帧 ----------
  step(dt) {
    const G = this.G, L = this.L, p = G.playerPos; if (this.up === undefined) return; if (this.endT !== undefined) { if (this.prey && this.prey.mode !== 'dead') this.prey.ch.speed = this.prey.ch.state === 'goto' ? this.prey.ch.speed : 0; return this.show(dt); } this.up += dt;
    if (G.wanted >= 3) return this.M.fail('警察先把你盯上了'); if (G.wanted >= 1) { G.setWanted(0); this.fines++; this.tell('伤到路人　-100', 2.6, true); this.bark(['悠着点，局里我去打招呼，钱从你那份里扣。', '抓人，不是拆街！扣你一百。']); }
    if (!this.prey) { if ((this.wait -= dt) <= 0) { this.place(); mug(this); this.armed(); this.bark('有人看见他了！新照片发给你了。'); G.sfx.blip(); } return this.show(dt); }
    const P = this.prey, c = P.ch, Z = this.zone, dz = hypot(p.x - Z.x, p.z - Z.z); this.in = dz < L.R + 4; if (dz < L.R + 90) this.fill(); if (G.gang.hot) this.loud = true;
    P.step(dt); if (this.M.active !== this || !this.prey) return; if (P.mode === 'drive') this.pursue(dt); if (this.M.active !== this || !this.prey) return; this.hands(dt); if (this.M.active !== this) return;
    if (this.tail && G.playerCar) { this.tail.step(dt, G.playerCar, G.nav.len || dd(p, LOT.drop)); this.junk(); }
    if (P.mode === 'wait' && !this.eye && P.d < 34 && P.seen && abs(wrap(atan2(c.x - p.x, c.z - p.z) - G.cam.yaw)) < 0.6) { this.eye = true; this.tell(`那就是${this.S.n}！`, 2.6); G.sfx.star(); }
    this.words(P); const v = G.playerCar, home = v ? this.home(v) && v.speed < 1.5 : hypot(p.x - LOT.drop.x, p.z - LOT.drop.z) < LOT.drop.r; if (home && ((P.mode === 'ride' && c.car === v) || (P.mode === 'cuffed' && !v && P.d < 7) || (P.mode === 'dead' && this.proof))) return this.finish(); this.show(dt);
  }
  words(P) {
    const S = this.S, L = this.L, foot = !this.G.playerCar; this.text = { roam: this.in ? (foot ? `在附近认人，走近按 E 对照片` : `${S.n}就在附近，下车找`) : `去照片里的地方找${S.n}`, wait: this.eye ? `活捉${S.n}，先对付枪手` : this.in ? `在箱子之间找到${S.n}` : `去港口堆场找${S.n}`, tocar: `别让${S.n}上车！`, drive: `截停${S.n}的车（车况 ${this.his ? hpPct(this.his) : 0}%）`, run: `追上${S.n}，靠近按 E 扑倒`, floor: `给${S.n}上铐`, yield: `${S.n}投降了，过去上铐`, cuffed: foot ? `带${S.n}上车` : '停在他旁边，让他上车', ride: `把${S.n}押回魏记`, dead: this.proof ? '带着照片回魏记交差' : '过去拍照取证' }[P.mode] || ''; void L;
  }
  // 他开车跑
  pursue(dt) {
    const G = this.G, P = this.prey, v = this.his, q = chaseCheck(G, v, this.chase || (this.chase = {}), dt, 230); if (q === 'lost') { this.lt = (this.lt || 0) + dt; if (this.lt > 3) this.lost(); return; } this.lt = 0;
    if (q === 'stopped') { const c = P.ch; if (v.exploded) return; if (c.car === v) { c.seatSide = 1; bail(G, v); } c.kind = 'prey'; c.car = null; v.ctl.hb = true; P.wind = 0.58; P.run(true); this.says(pick(['这车不行！', '下车下车！'])); this.tell('他弃车了，下去追！', 2.6, true); G.sfx.star(); }
  }
  // 撞废、甩开的追兵收走
  junk() { const G = this.G, p = G.playerPos; for (const c of this.cars.slice()) { if (c === this.mine || c === this.his || c.wave === undefined) continue; if (!c.active) { this.cars.splice(this.cars.indexOf(c), 1); continue; } if (!c.cnt && (c.dead || c.hp < c.t.hp * 0.3 || (c.driver && c.driver.slain))) { c.cnt = 1; if (!c.dead) bail(G, c); this.tell('甩掉一辆', 1.6); } if (dd(c, p) > 210 && !G.inView(c.x, c.z, 6)) { for (const o of G.chars) if (o.car === c && o.gm) o.gm.out = true; G.removeCar(c); this.cars.splice(this.cars.indexOf(c), 1); } } }
  get sum() { const P = this.prey, dead = P && P.mode === 'dead', t = this.endT ?? this.up ?? 0; return max(0, round((dead ? 250 : 600) + max(0, 150 - this.wrong * 50) + (dead ? 0 : (P ? P.hp : 100) * 1.5) + clamp((this.L.par + 125 - t) * 2, 0, 250) - this.fines * 100 - this.lostN * 100)); }
  targets() {
    const P = this.prey, Z = this.zone, D = LOT.drop, G = this.G; if (this.up === undefined || this.endT !== undefined || !P) return []; const c = P.ch, O = [], m = P.mode, home = { x: D.x, z: D.z, y: 0.15, r: D.r, color: GOLD, label: '魏记悬赏' };
    if ((m === 'roam' || (m === 'wait' && !this.eye))) return [{ x: Z.x, z: Z.z, area: this.L.R, color: 0xe8743b, label: '藏身处', r: 1, small: this.in }, ...(!G.playerCar && !this.in && this.mine && this.mine.active && dd(this.mine, G.playerPos) < 60 ? [{ x: this.mine.x, z: this.mine.z, y: this.mine.y, r: 2.2, low: 3.4, small: true, color: GOLD, label: '老魏的车' }] : []), ...this.foes()];
    if (m === 'ride' || (m === 'dead' && this.proof)) O.push(home); else if (m === 'drive') O.push({ x: this.his.x, z: this.his.z, y: this.his.y, r: 2.4, low: 3.4, color: RED, label: this.S.n }); else O.push({ x: c.x, z: c.z, y: c.y, r: 0.8, tip: m === 'floor' || m === 'dead' ? 1.2 : 2.35, color: m === 'cuffed' ? GOLD : RED, label: this.S.n });
    if (m === 'cuffed' && !G.playerCar) { const v = G.lastCar && G.lastCar.active && !G.lastCar.dead && dd(G.lastCar, G.playerPos) < 130 ? G.lastCar : this.mine && this.mine.active && dd(this.mine, G.playerPos) < 130 ? this.mine : null; if (v) O.push({ x: v.x, z: v.z, y: v.y, r: 2.2, low: 3.4, small: true, color: GOLD, label: '你的车' }); }
    return O.concat(this.tail ? this.tail.marks() : [], this.foes());
  }
  show(dt) {
    const n = this.note, P = this.prey, m = P && P.mode; if (n && (n[1] -= dt) <= 0) this.note = null; const hint = !P ? '等老魏的消息' : m === 'roam' ? (this.in ? `疑心 ${round(clamp(P.nerve, 0, 1) * 100)}%` : '') : m === 'run' ? `相距 ${round(P.d)} 米` : m === 'ride' ? '别停车，停久了他会溜' : '';
    this.G.hud.score({ l: '成绩', n: this.sum, r: !P ? '' : m === 'roam' ? `认错 ${this.wrong} 次` : `状态 ${round(P.hp)}%`, need: this.L.need, c: n ? n[0] : hint, bad: n ? n[2] : m === 'roam' && P.nerve > 0.55 });
  }

  // ---------- 交人 ----------
  finish() {
    const G = this.G, P = this.prey, c = P.ch, dead = P.mode === 'dead', g = LOT.gate; this.endT = this.up; if (this.tail) this.tail.quit(); mug(null); if (G.playerCar) { G.playerCar.ctl.thr = 0; G.playerCar.ctl.hb = true; G.raceHold = true; } G.hud.banner(dead ? '交差' : '到案！', dead ? '照片为证' : `${this.S.n}，归案`, '#e8743b', 2.4); G.sfx.win(); this.bark(dead ? ['唉，又是四折。', '我说过要活的……'] : ['好小子，活蹦乱跳的！', '进去吧，给你留了位置。']);
    if (!dead) { if (c.state === 'seated') this.hop(c, g[0], g[1], PI, 1.7); else Object.assign(c, { state: 'goto', gotoSpd: 1.7, tx: g[0], tz: g[1], onArrive: null }); P.mode = 'jail'; c.kind = 'passenger'; } this.later(2.7, () => this.fade(() => this.back(dead), () => this.after(dead)));
  }
  back(dead) {
    const G = this.G, p = LOT.me, P = this.prey, c = P.ch; G.raceHold = false; if (G.playerCar) G.pc.exit(true); G.player.place(p.x, p.z, p.h); G.player.state = 'player'; G.cam.yaw = p.h; G.cam.pitch = 0.1; G.cam.blend = 1; this.fin = { hp: P.hp, sum: this.sum, dead }; G.gang.clear(); this.guards.length = 0;
    for (const q of this.cars.slice()) if (q.active) G.removeCar(q); this.cars.length = 0; this.mine = this.his = this.tail = null; if (dead) { P.remove(); this.prey = null; return; } const [x, z, h] = LOT.cell[this.k]; G.save.best[`${this.L.id}s`] = WHO[this.k].indexOf(this.S); G.scenes.hush('bounty', x, z); c.place(x, z, h); c.cuff = 0; c.h0 = h; c.state = 'idle'; c.kind = 'passenger'; c.still = true; c.onArrive = null;
    this.shoot(t => [308.1 + t * 0.06, 1.95, 555.2 - t * 0.22, (x + 308.75) / 2, 1.42, z, 34]);
  }
  after(dead) { if (dead) return this.close(); this.later(0.5, () => this.says(this.S.say.jail)); this.later(3.1, () => { this.cut(); this.close(); }); }
  close() {
    const L = this.L, F1 = this.fin, G = this.G, rows = [[this.S.n, F1.dead ? '没能活着回来' : '活捉'], ...(F1.dead ? [] : [['状态', `${round(F1.hp)}%`]]), ['认错人', `${this.wrong} 次`], ['用时', clock(this.endT)], ...(this.lostN ? [['跟丢', `${this.lostN} 次`]] : []), ...(this.fines ? [['伤到路人', `-$${this.fines * 100}`]] : [])];
    const m = this.score(F1.sum, max(0, L.pay * (F1.dead ? 0.4 : 1) - this.fines * 100), rows, { title: L.n, msg: F1.dead ? '四折' : `${this.S.n}归案` }); G.scenes.redo('bounty'); G.hud.sub(m === 3 ? pick(['干净利落。你该吃这碗饭。', '我干了二十年，没见过这么利索的。']) : m ? pick(['人到了就行。下回下手轻点、快点。', '不错。下次先看清楚再开口。']) : pick(['这……勉强算交了差。', '先去街上多认认人吧。']), this.g.who);
  }
  end() {
    const G = this.G, me = G.player; mug(null); if (this.mine) this.mine.lent = false; me.haul = 0; me.duck = false; if (this.cu > 0 || this.dv || this.daze > 0) { G.busy = false; this.cu = this.daze = 0; this.dv = null; } if (this.prey) { this.prey.remove(); this.prey = null; } for (const t of this.guards) if (!t.slain && !t.gm && dd(t, G.playerPos) > 120) G.peds.remove(t); this.guards.length = 0; G.clockK = 1; G.raceHold = false; if (this.old) { G.weather.force(this.old.w); G.weather.left = this.old.l; this.old = null; } if (G.scenes) G.scenes.redo('bounty');
  }
}
