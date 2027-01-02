// 主程序：场景与灯光、各系统装配、游戏循环、昼夜与天气、通缉、死亡与被捕、设置、存档
import { U, skyMat, glowMat } from './materials.js';
import { buildWorld, districtAt, losBlocked, groundAt } from './world.js';
import { onFreeway } from './freeway.js';
import { carModel } from './carmodel.js';
import { Car, Wheels, collideCars, flashPolice, VT, respray, PARK_MIX, RICH_MIX, CAR_LIGHT } from './vehicles.js';
import { People, PedManager, updatePed, carCharCollisions, knockDown, flee, PLAYER_LOOK } from './people.js';
import { Traffic } from './ai.js';
import { FX } from './fx.js';
import { Sfx, VOL_DEFAULT } from './audio.js';
import { Radio, STATIONS } from './radio.js';
import { Jukebox } from './jukebox.js';
import { Weather } from './weather.js';
import { Garage } from './garage.js';
import { Estate } from './homes.js';
import { newProp, okProp } from './homesite.js';
import { Story, CHAPTERS } from './story.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { Missions } from './missions.js';
import { JOBS } from './jobs.js';
import { Scenes } from './scene.js';
import { Nav } from './nav.js';
import { Player, CamRig, ejectChar } from './player.js';
import { clamp, lerp, damp, smoothstep, d2, dist, rand, pick, fmtMoney } from './util.js';
import { cullChunks } from './geo.js';
import { villaFrame } from './houses.js';
import { AIR, airDensity, airMid } from './air.js';
import { SEA, offshore, waterAt } from './sea.js';
import { Wake } from './coast.js';
import { Shark } from './shark.js';
import { Fleet, boatsReady } from './boats.js';
import { Shop } from './shop.js';
import { Staff } from './staff.js';
import { Dealer } from './dealer.js';
import { Phone } from './phone.js';
import { newBag, okBag } from './goods.js';
import { Rooms } from './rooms.js';
import { Arsenal, WEAPONS, newWeapons, prepRay } from './weapons.js';
import { Gunmen } from './gunmen.js';
import { prepSeat } from './people/pose.js';
import { WAVES, makeWave } from './gunsound.js';

const T = window.THREE;
const $ = id => document.getElementById(id);
const KEY = 'afterglow-bay-v1';

const Q = {
  high: { shadows: true, map: 2048, pr: 1.5, traffic: 24, peds: 40, fog: 430 },
  low: { shadows: false, map: 1024, pr: 1, prCap: 1.5, traffic: 14, peds: 22, fog: 300 },
};
const ACH = {
  first_job: '开张大吉：完成第一单任务',
  speed200: '风驰电掣：时速突破 200',
  stunt: '腾云驾雾：滞空超过 2 秒',
  five_star: '满城风雨：五星通缉',
  escape: '金蝉脱壳：甩掉三星以上的追捕',
  rich: '小有积蓄：存款一万',
  food3: '夜宵准时达：三份外卖全部送到',
  collector: '收藏家：车库三个车位都停满',
  story: '旧港守护者：完成主线第一幕',
  tide: '退潮：完成主线第二幕',
  toys: '一只都不能少：集齐海湾小动物盲盒',
  homeowner: '有家了：买下第一套房子', skyhigh: '云端：买下全城最高的那一层',
  florist: '移动花店：给路人送出十束花',
  robber: '不劳而获：打劫一家店',
  owner: '提车：买下一台新车', hyper: '四十分之一：买下白虹',
  boss: '老板：盘下第一门生意',
  captain: '船长：买下第一条船', yacht: '海上的家：买下晚霞号',
};
const NEUTRAL = {
  mx: 0, my: 0, thr: 0, steer: 0, sprint: false, jump: false, hb: false, lookX: 0, lookY: 0,
  jumpEdge: false, enter: false, action: false, horn: false, map: false, pause: false, cam: false, time: false, radio: false, zoom: 0,
  fire: false, dvFire: false, dvAim: false, dvEdge: false, fireEdge: false, aim: false, aimEdge: false, reload: false, wheel: false, slot: 0, phone: false, nu: false, nd: false, nl: false, nr: false, ok: false, back: false, dpx: 0, dpy: 0,
};

// 一天的关键帧：时刻、天顶、太阳那边的地平线、背对太阳那边的地平线、日光（夜里是月光）、强度、太阳周围的光晕、天光、地面反光、天光强度、夜晚程度
// 日出 5:36、日落 18:36。太阳下去以后西边还红着，头顶和东边先变蓝
const KF = [
  [0, 0x070b1d, 0x1b2244, 0x1b2244, 0x8090c0, 0.28, 0x000000, 0x46558a, 0x1e1e20, 0.55, 1],
  [4.7, 0x0b1230, 0x2a3058, 0x232b54, 0x8a92c4, 0.28, 0x080608, 0x4a598c, 0x1e1e20, 0.55, 0.95],
  [5.25, 0x1a2c60, 0xa8685a, 0x3c4a78, 0x8a92c4, 0.24, 0x6a3020, 0x52608e, 0x2c2628, 0.72, 0.7],
  [5.65, 0x2f4f90, 0xf29a64, 0x8288aa, 0xff9a5c, 0.4, 0xff8a4c, 0x7886ae, 0x453832, 0.84, 0.45],
  [6.2, 0x3f72b6, 0xf7c795, 0xb9bccb, 0xffbe8c, 0.7, 0xffb880, 0x9db2d0, 0x58493e, 0.82, 0.14],
  [7.2, 0x4f93d8, 0xd5e6ef, 0xd5e6ef, 0xffe2c0, 0.88, 0xffe2c0, 0xbfd8f0, 0x6a5a48, 0.7, 0],
  [12, 0x3a86e0, 0xc2e1f4, 0xc2e1f4, 0xfff6e8, 0.95, 0xfff6e8, 0xc8e0f4, 0x707060, 0.68, 0],
  [16.2, 0x4786d0, 0xefdcbc, 0xd3dfe6, 0xffe2b6, 0.93, 0xffe2b6, 0xc8d8e8, 0x7a6450, 0.7, 0],
  [17.4, 0x4677b6, 0xffc78c, 0xc3c3cc, 0xffb870, 0.95, 0xffb870, 0xb2bcd4, 0x7a5a44, 0.78, 0],
  [18.15, 0x36599c, 0xff9a54, 0xa79db6, 0xff9450, 0.74, 0xff9450, 0x8f9abc, 0x664a3c, 0.9, 0.18],
  [18.6, 0x27427e, 0xff8048, 0x777ba4, 0xff7a40, 0.5, 0xff6e38, 0x6c7aa6, 0x4a3a38, 0.92, 0.4],
  [18.95, 0x182c62, 0xcc6a4a, 0x47527f, 0x8a94c4, 0.28, 0xc04a26, 0x4f5f92, 0x322a2c, 0.84, 0.62],
  [19.45, 0x0e1a42, 0x6c4650, 0x28325e, 0x8490c0, 0.28, 0x4a1c16, 0x3f4c7a, 0x221e20, 0.66, 0.86],
  [20, 0x0b1030, 0x2b2a50, 0x202650, 0x8090c0, 0.28, 0x080406, 0x4a598c, 0x1e1e20, 0.55, 1],
  [24, 0x070b1d, 0x1b2244, 0x1b2244, 0x8090c0, 0.28, 0x000000, 0x46558a, 0x1e1e20, 0.55, 1],
].map(k => { const c = h => new T.Color(h).convertSRGBToLinear(); return { t: k[0], top: c(k[1]), hor: c(k[2]), ant: c(k[3]), sun: c(k[4]), sunI: k[5], glow: c(k[6]), hs: c(k[7]), hg: c(k[8]), hemiI: k[9], night: k[10] }; });

function defaultSave() {
  return {
    money: 500, done: {}, best: {}, ach: {}, medal: {}, met: {}, perk: {}, quality: null, damage: 'normal',
    vol: Object.assign({}, VOL_DEFAULT), weather: 'auto', sens: 1, radio: 0,
    story: { ch: 1 }, garage: { owned: false, slots: [null, null, null], lot: [] }, prop: newProp(), weapons: newWeapons(), bag: newBag(),
  };
}
const SAVE_KEYS = ['money', 'done', 'best', 'ach', 'medal', 'met', 'perk', 'quality', 'damage', 'vol', 'weather', 'sens', 'radio', 'story', 'garage', 'prop', 'weapons', 'bag'];
const okSlot = o => (o && typeof o === 'object' && VT[o.type] && Number.isFinite(o.paint) && Number.isFinite(o.hp)
  ? { type: o.type, paint: o.paint, hp: clamp(o.hp, 1, VT[o.type].hp) } : null);
function loadSave() {
  const s = defaultSave();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (Number.isFinite(raw.money)) s.money = Math.max(0, raw.money);
      for (const k of ['done', 'best', 'ach']) if (raw[k] && typeof raw[k] === 'object') s[k] = raw[k];
      for (const k of ['medal', 'met', 'perk']) if (raw[k] && typeof raw[k] === 'object') for (const q in raw[k]) { const v = +raw[k][q]; if (v > 0 && v <= 3) s[k][q] = Math.floor(v); }      // 支线：奖牌、认识了谁、全金牌的奖励
      if (raw.quality === 'high' || raw.quality === 'low') s.quality = raw.quality;
      if (raw.damage === 'low' || raw.damage === 'normal') s.damage = raw.damage;
      if (raw.vol && typeof raw.vol === 'object') { for (const k in VOL_DEFAULT) if (Number.isFinite(raw.vol[k])) s.vol[k] = clamp(raw.vol[k], 0, 1); }
      else if (raw.sound === false) s.vol.master = 0;   // 旧版存档里关过声音
      if (['auto', 'clear', 'rain'].includes(raw.weather)) s.weather = raw.weather;
      if (Number.isFinite(raw.sens)) s.sens = clamp(raw.sens, 0.3, 2.5);
      if (Number.isInteger(raw.radio) && raw.radio >= -1 && raw.radio < STATIONS.length) s.radio = raw.radio;
      if (raw.story && Number.isInteger(raw.story.ch)) s.story.ch = clamp(raw.story.ch, 1, CHAPTERS.length + 1);
      if (raw.garage && typeof raw.garage === 'object') {
        s.garage.owned = !!raw.garage.owned;
        if (Array.isArray(raw.garage.slots)) s.garage.slots = [...Array(clamp(raw.garage.slots.length, 3, 40)).keys()].map(i => okSlot(raw.garage.slots[i]));
        if (Array.isArray(raw.garage.lot)) s.garage.lot = raw.garage.lot.slice(0, 20).map(q => { const c = okSlot(q); return c && Object.assign(c, { fee: Number.isFinite(q.fee) ? q.fee : 400 }); }).filter(Boolean);
        // 上次退出时停在外面的：有空车位就停进去，没有就放在拖车场，不收钱
        if (Array.isArray(raw.garage.out)) s.garage.back = raw.garage.out.slice(0, 20).map(okSlot).filter(Boolean);
      }
      if (raw.prop) s.prop = okProp(raw.prop);
      if (raw.weapons && raw.weapons.own) {
        for (const id in raw.weapons.own) { const w = WEAPONS[id], o = raw.weapons.own[id]; if (w && o && id !== 'fist') s.weapons.own[id] = { m: clamp(Math.round(o.m) || 0, 0, w.mag || 0), a: clamp(Math.round(o.a) || 0, 0, w.max || 0) }; }
        if (s.weapons.own[raw.weapons.cur]) s.weapons.cur = raw.weapons.cur;
        s.weapons.armor = clamp(+raw.weapons.armor || 0, 0, 100);
      }
      s.bag = okBag(raw.bag);
    }
  } catch (e) { /* 无法读取存档时从头开始 */ }
  return s;
}

function start(hot) {
  const fail = e => {
    console.error(e);
    const b = $('startBtn');
    if (b) { b.disabled = true; b.textContent = '启动失败：' + ((e && e.message) || e); }
  };
  // 船的模型要先载入，建场景的时候就用得上
  boatsReady.then(() => boot(hot || {})).catch(fail);
}

function boot(hot) {
  const save = loadSave();
  if (hot.save && typeof hot.save === 'object') Object.assign(save, hot.save);
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch) document.body.classList.add('touch');
  let qName = save.quality || (touch || Math.min(innerWidth, innerHeight) < 560 ? 'low' : 'high');
  let q = Q[qName];
  U.uQ.value = qName === 'high' ? 1 : 0;

  // ---------- 渲染器、场景、灯光 ----------
  const canvas = $('gl');
  const renderer = new T.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' });
  const DPR = window.devicePixelRatio || 1;
  let prMax = Math.min(DPR, q.prCap || q.pr), pr = Math.min(DPR, q.pr);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = q.shadows;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  // 写实的色彩管线：线性光照、ACES 电影感色调映射、sRGB 输出
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.9;

  const scene = new T.Scene();
  scene.fog = new T.Fog(0x9fb0c0, 70, q.fog);
  U.fogNear.value = 70; U.fogFar.value = q.fog;
  const camera = new T.PerspectiveCamera(62, innerWidth / innerHeight, 0.25, 2000);
  const hemi = new T.HemisphereLight(0xffffff, 0x444444, 0.6);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xffffff, 1);
  sun.castShadow = q.shadows;
  sun.shadow.mapSize.set(q.map, q.map);
  Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 10, far: 420 });
  sun.shadow.bias = -0.0006;
  // 法线偏移取一个阴影贴图像素那么大，避免玻璃幕墙上出现斑点状的自阴影
  sun.shadow.normalBias = 150 / q.map;
  scene.add(sun, sun.target);
  const skyM = skyMat();
  const sky = new T.Mesh(new T.SphereGeometry(1500, 32, 16), skyM);
  sky.frustumCulled = false; sky.renderOrder = -10; sky.name = 'sky';
  scene.add(sky);
  // 环境反射：把当前天空渲染成预滤波的环境贴图，车漆、玻璃、湿路面都反射它；天色变了就重新生成
  const pmrem = new T.PMREMGenerator(renderer);
  // 环境图用的天空：和真天空共用颜色参数，但不做色调映射（环境图要存线性的高动态范围颜色），也不画日轮和星星
  const envSkyM = skyMat();
  for (const k in skyM.uniforms) if (k !== 'uEnv') envSkyM.uniforms[k] = skyM.uniforms[k];
  envSkyM.uniforms.uEnv.value = 1;
  envSkyM.toneMapped = false;
  const envScene = new T.Scene();
  envScene.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), envSkyM));
  let envRT = null, envAt = -1e9, envSig = 0;
  const updateEnv = () => {
    const rt = pmrem.fromScene(envScene, 0, 0.1, 200);
    scene.environment = rt.texture;
    if (envRT) envRT.dispose();
    envRT = rt;
    envAt = performance.now();
  };

  const W = buildWorld(scene, qName);

  // ---------- 全局状态 ----------
  const G = {
    scene, camera, renderer, W, cars: [], chars: [],
    state: 'title', paused: false, mapOpen: false, garageOpen: false, settingsOpen: false, busy: false, claimed: false, wetGrip: 1, gripK: 1, accK: 1,
    save, time: Number.isFinite(hot.time) ? hot.time : 17.33, clock: 0,
    wanted: 0, policeSeen: false, alertT: 0, seeT: 0, evade: 0, bustT: 0, maxStars: 0,
    lastKnown: { x: 0, y: 0, z: 0 }, playerPos: { x: 0, y: 0, z: 0 }, playerVel: { x: 0, z: 0 }, focus: { x: 0, z: 0 },
    playerHP: 100, lastHurt: -99, hurtFlash: 0, shake: 0, ramCool: 0,
    playerCar: null, lastCar: null, prompt: '', raceHold: false, inp: NEUTRAL, deathT: 0, fee: 0,
  };
  window.__game = G;
  G.U = U; G.scene = scene; G.renderer = renderer;
  G.sfx = new Sfx();
  G.sfx.setVolumes(save.vol);
  G.input = new Input(canvas, $('touch'));
  if (touch) G.input.touchMode = true;
  G.people = new People(scene, 170);
  G.fx = new FX(scene);
  G.wake = new Wake(scene, W.wakeM);
  G.shark = new Shark(G);
  G.gang = new Gunmen(G);
  G.wheels = new Wheels(scene, 560);
  G.peds = new PedManager(G);
  G.traffic = new Traffic(G);
  G.cam = new CamRig(G, camera);
  G.cam.sens = save.sens;
  G.pc = new Player(G);
  G.player = G.pc.ch;
  G.fleet = new Fleet(G);
  const dress = () => { G.player.look = Object.assign({}, PLAYER_LOOK, G.save.bag.look || {}); G.people.paint(G.player); };
  dress();

  // 路边停着的车（含警局门口的警车、起点旁的车）
  const S = W.places.start;
  const startSpot = W.parking.find(p => p.start);
  for (const sp of W.parking) {
    if (!sp.start && startSpot && d2(sp.x, sp.z, startSpot.x, startSpot.z) < 49) continue;
    const type = sp.police ? 'police' : sp.start ? 'thunder' : pick(sp.rich ? RICH_MIX : PARK_MIX);
    const car = new Car(scene, type, sp.start ? 0xff6a4d : undefined);
    car.reset(sp.x, sp.z, sp.h);
    car.kind = 'parked';
    G.cars.push(car);
  }
  G.missions = new Missions(G, JOBS); G.scenes = new Scenes(G, JOBS);
  G.nav = new Nav(G);
  G.hud = new HUD(G);
  G.story = new Story(G);
  G.garage = new Garage(G);
  G.weather = new Weather(G, qName);
  G.weather.setMode(save.weather);
  if (save.weather !== 'auto') G.weather.force(save.weather);
  G.radio = new Radio(G.sfx); G.juke = new Jukebox(G);
  G.radio.unlock(save.bag.rec);
  G.radio.station = save.radio;
  G.radio.onSong = (i, title) => { if (G.playerCar && i >= 0) G.hud.radio(STATIONS[i].name, title); };

  // 夜里的车灯照地
  const HL_MAX = 44;
  const headlights = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMat(U.uHead), HL_MAX);
  headlights.frustumCulled = false;
  const hlC = new T.Color(0.62, 0.55, 0.42);
  for (let i = 0; i < HL_MAX; i++) headlights.setColorAt(i, hlC);
  headlights.count = 0;
  scene.add(headlights);
  const hlObj = new T.Object3D();
  hlObj.rotation.order = 'YXZ';

  // ---------- 小工具 ----------
  const frustum = new T.Frustum(), projM = new T.Matrix4(), sphere = new T.Sphere();
  const updateFrustum = () => {
    camera.updateMatrixWorld();
    projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projM);
  };
  G.inView = (x, z, r = 4) => {
    const c = camera.position;
    if (d2(x, z, c.x, c.z) > (U.fogFar.value + r) ** 2) return false;
    sphere.center.set(x, 2, z); sphere.radius = r + 2;
    return frustum.intersectsSphere(sphere);
  };
  G.touchHint = k => (G.input.touchMode ? `点「${{ F: '车', E: '互动' }[k] || k}」` : `按 ${k} `);
  let saveT = 0;
  G.persist = () => {
    try {
      const o = {};
      for (const k of SAVE_KEYS) o[k] = G.save[k];
      if (G.fleet) G.fleet.stash();
      o.garage = Object.assign({}, G.save.garage, { out: G.garage.outside() });      // 停在外面的自家车也记下来
      localStorage.setItem(KEY, JSON.stringify(o));
    } catch (e) { /* 存储不可用时不保存 */ }
  };
  G.addMoney = n => {
    G.save.money = Math.max(0, Math.round(G.save.money + n));
    if (G.save.money >= 10000) G.achieve('rich');
    saveT = 1.5;
  };
  G.achieve = id => {
    if (G.save.ach[id] || !ACH[id]) return;
    G.save.ach[id] = 1;
    G.hud.toast('成就 · ' + ACH[id], 'ach');
    G.sfx.cash();
    G.persist();
  };
  G.removeCar = car => {
    if (car === G.playerCar) G.pc.exit(true);
    const i = G.cars.indexOf(car);
    if (i >= 0) G.cars.splice(i, 1);
    scene.remove(car.mesh);
    car.active = false;
    for (const ch of G.chars.slice()) {
      if (ch.car !== car || ch === G.player) continue;
      if (ch.kind === 'passenger') { ejectChar(ch, car, false); continue; }
      G.peds.remove(ch);
    }
    if (car.driver && car.driver !== G.player) G.peds.remove(car.driver);
    car.driver = null;
    G.fx.last.delete(car.id);
    G.arms.shots.dropCar(car);
    if (G.lastCar === car) G.lastCar = null;
  };
  // 画面白光一闪（喷漆、比赛前把车摆到起跑线）
  G.flash = () => {
    const fd = $('fade');
    fd.classList.add('flash');
    setTimeout(() => fd.classList.remove('flash'), 350);
  };

  // ---------- 通缉 ----------
  const policeNear = (p, R) => {
    for (const c of G.cars) {
      if (!c.ai || !c.ai.police || c.dead) continue;
      const dd = d2(c.x, c.z, p.x, p.z);
      if (dd < R * R && (dd < 144 || !losBlocked(c.x, c.z, p.x, p.z))) return true;
    }
    for (const c of G.fleet.cops) if (!c.dead && c.ai && d2(c.x, c.z, p.x, p.z) < (R + 40) ** 2) return true;      // 海上看得远
    for (const o of G.chars) {
      if (o.kind !== 'cop' || o.state === 'seated') continue;
      const dd = d2(o.x, o.z, p.x, p.z);
      if (dd < R * R * 0.6 && !losBlocked(o.x, o.z, p.x, p.z)) return true;
    }
    return false;
  };
  G.setWanted = w => {
    const b = Math.floor(G.wanted + 1e-6);
    G.wanted = clamp(w, 0, 5);
    const a = Math.floor(G.wanted + 1e-6);
    if (a > b) {
      G.sfx.star();
      G.maxStars = Math.max(G.maxStars, a);
      if (a >= 5) G.achieve('five_star');
      G.evade = 0;
    }
    if (a >= 1 && b < 1) {
      G.alertT = 4; G.policeSeen = true;
      G.lastKnown.x = G.playerPos.x; G.lastKnown.y = G.playerPos.y; G.lastKnown.z = G.playerPos.z;
    }
    if (a < 1) { G.policeSeen = false; G.evade = 0; }
  };
  G.crime = type => {
    if (G.state !== 'play') return;
    const p = G.playerPos, near = policeNear(p, 50);
    const add = { hitped: near ? 1 : 0.35, hitcop: 1.2, jackcop: 1.2, carjack: near ? 1 : 0, stealcop: 1, ramcop: G.wanted < 1 ? 1 : 0.25, explode: near ? 1.5 : 1,
      gunfire: near ? 0.5 : 0.15, assault: near ? 0.5 : 0.12, shootped: near ? 0.7 : 0.4, killped: near ? 1 : 0.6, shootcop: G.wanted < 2 ? 1 : 0.12, killcop: G.wanted < 3 ? 1.2 : 0.4, robbery: near ? 1.5 : 1, robgun: 2 }[type] || 0;
    // 主线里跟潮爷的人交火：枪声、爆炸不算你的账（打到路人、警察照算）
    if (G.missions.active && G.missions.active.quiet && (type === 'gunfire' || type === 'explode')) return;
    if (type === 'gunfire') { if (G.clock - (G.gunCrime || -9) < 4) return; G.gunCrime = G.clock; }     // 连着开枪只算一次
    if (add <= 0) return;
    const before = Math.floor(G.wanted);
    G.setWanted(Math.min(5, G.wanted + add * (G.save.perk.card ? 0.6 : 1)));      // card：老魏的名片
    if (G.wanted >= 1) {
      G.alertT = Math.max(G.alertT, before >= 1 ? 2 : 3);
      G.lastKnown.x = p.x; G.lastKnown.y = p.y; G.lastKnown.z = p.z; G.policeSeen = true; G.evade = 0;
    }
  };
  const copBoat = (p, R) => G.fleet.cops.some(c => !c.dead && c.ai && c.speed < 6 && d2(c.x, c.z, p.x, p.z) < R * R);
  const updateWanted = dt => {
    const p = G.playerPos;
    if (G.wanted < 1) {
      G.policeSeen = false; G.bustT = 0;
      if (G.wanted > 0) G.wanted = Math.max(0, G.wanted - dt * 0.012);
      return;
    }
    G.alertT -= dt;
    G.seeT -= dt;
    if (G.seeT <= 0) { G.seeT = 0.3; G.policeSeen = G.alertT > 0 || policeNear(p, 46 + Math.floor(G.wanted) * 8); }
    if (G.policeSeen) { G.lastKnown.x = p.x; G.lastKnown.y = p.y; G.lastKnown.z = p.z; G.evade = 0; }
    else {
      G.evade += dt * (G.save.bag.gear.scan ? 1.4 : 1);
      const stars = Math.floor(G.wanted);
      if (G.evade > 5 + stars) {
        G.evade = 0;
        G.wanted = stars - 1;
        G.sfx.blip();
        if (G.wanted < 1) {
          G.wanted = 0;
          G.hud.toast('甩掉警察了');
          if (G.maxStars >= 3) G.achieve('escape');
          G.maxStars = 0;
        }
      }
    }
    // 被捕：开车时被警车堵停，步行时被警员按住
    if (away()) { G.bustT = 0; return; }
    let near = false;
    if (G.playerCar) {
      if (G.playerCar.speed < 1.5) {
        for (const c of G.cars) if (c.ai && c.ai.police && !c.dead && d2(c.x, c.z, p.x, p.z) < 36) { near = true; break; }
        if (G.playerCar.isBoat) near = copBoat(p, G.playerCar.t.len * 0.5 + 9);
      }
      G.bustT = near ? G.bustT + dt : Math.max(0, G.bustT - dt * 2);
      if (G.bustT > 3.5) return busted();
    } else {
      for (const o of G.chars) if (o.kind === 'cop' && o.state === 'chase' && d2(o.x, o.z, p.x, p.z) < 1.8) { near = true; break; }
      if (!near && G.player.swim && copBoat(p, 7.5)) { near = true; G.bustT -= dt * 0.45; }
      G.bustT = near ? G.bustT + dt : Math.max(0, G.bustT - dt * 2);
      if (G.bustT > 1.8) return busted();
      const R = G.wanted >= 2 ? 30 : 16;
      for (const c of G.cars) if (c.ai && c.ai.police && !c.dead && c.speed < 3 && d2(c.x, c.z, p.x, p.z) < R * R) G.traffic.dropOfficer(c);
    }
    if (G.bustT > 0.15) G.prompt = G.playerCar ? (G.playerCar.isBoat ? '被巡逻艇堵住了！快开走！' : '被警车堵住了！快开走！') : G.player.swim ? '水警要把你捞起来了！快游开！' : '警察要抓住你了！快跑！';
  };

  // ---------- 受伤、死亡、被捕、重生 ----------
  // 进出家门、坐专车、睡觉时屏幕是黑的：这一两秒里不挨打、不被捕（不然会先在医院醒来，再被拉回门里）
  const away = () => !!(G.estate && (G.estate.trip || G.estate.nap) || G.shop && G.shop.trip);
  G.hurt = (d, o) => {
    if (G.state !== 'play' || d <= 0 || away()) return;
    if (o) {
      if (o.x !== undefined) G.arms.from(o.x, o.z);
      if (o.armor && G.arms.armor > 0) { const k = Math.min(G.arms.armor, d * 0.7); G.arms.S.armor -= k; d -= k; }
    }
    if (G.buff.tough > 0) d *= 0.7;
    G.playerHP = Math.max(0, G.playerHP - d);
    // 急救包：快倒下的时候自己用掉一个
    if (G.playerHP <= 0 && G.save.bag.med > 0) { G.save.bag.med--; G.playerHP = 60; G.hud.toast(`用掉一个急救包（还有 ${G.save.bag.med} 个）`); G.sfx.door(); G.persist(); }
    G.lastHurt = G.clock;
    G.hurtFlash = Math.min(1, G.hurtFlash + d / 35);
    if (G.playerHP <= 0) wasted();
  };
  function endRun(kind, title, sub, color) {
    G.state = kind; G.deathT = 3.4; G.bustT = 0;
    G.arms.reset();
    if (G.missions.active) G.missions.cancel();
    G.phone.hide(); G.shop.hide(); G.arms.phone(false);
    G.hud.banner(title, sub, color, 3.2);
    G.sfx.fail();
  }
  function wasted() {
    if (G.playerCar && G.playerCar.exploded) G.pc.exit(true);
    if (!G.playerCar && G.player.state !== 'down') knockDown(G.player, 0, 0, 1.5, 9);
    G.fee = Math.min(G.save.money, 200);
    endRun('wasted', '你倒下了', `醒来时已在晚霞医院 · 医药费 ${fmtMoney(G.fee)}`, '#ff6a4d');
  }
  // 被鲨鱼吃掉（shark.js 叫）
  G.eaten = () => {
    if (G.state !== 'play') return;
    G.playerHP = 0; G.hurtFlash = 1;
    G.player.state = 'down'; G.player.timer = 9;
    G.fee = Math.min(G.save.money, 200);
    G.sfx.boom();
    endRun('wasted', '被鲨鱼吃掉了', `渔民把你捞了上来，送到晚霞医院 · 医药费 ${fmtMoney(G.fee)}`, '#5fb0c9');
  };
  function busted() {
    G.fee = Math.min(G.save.money, 100 + Math.floor(G.wanted) * 150);
    if (G.playerCar) G.playerCar.ctl.hb = true;
    endRun('busted', '被捕了', `交了罚款 ${fmtMoney(G.fee)}，从警察局出来`, '#3b6bff');
  }
  function respawn() {
    const kind = G.state;
    const pl = kind === 'busted' ? W.places.police : W.places.hospital;
    if (G.playerCar) G.pc.exit(true);
    G.pc.spawn(pl.x + 2.8, pl.z, pl.h);      // 正中间的路边有根路灯，站开一点
    G.player.y = 0.15;
    G.addMoney(-G.fee);
    G.playerHP = 100; G.hurtFlash = 0;
    G.setWanted(0); G.maxStars = 0;
    G.shark.reset();
    for (const o of G.traffic.officers) G.peds.remove(o);
    G.traffic.officers.length = 0;
    G.time = (G.time + 3) % 24;
    G.cam.yaw = pl.h; G.cam.pitch = 0.3; G.cam.blend = 1; G.cam.cur = 4.4;
    G.state = 'play';
    G.persist();
    setTimeout(() => $('fade').classList.remove('on'), 250);
  }

  // ---------- 物理与碰撞事件 ----------
  const camDist = (x, z) => dist(x, z, camera.position.x, camera.position.z);
  G.onImpact = (car, v, x, z) => {
    const dc = camDist(x, z);
    if (dc < 80) {
      G.fx.sparks(x, car.y + 0.6, z, Math.min(24, Math.round(v * 1.4)), 3 + v * 0.3);
      if (v > 5) G.sfx.crash(v * Math.max(0.15, 1 - dc / 80));
    }
    if (car === G.playerCar) G.shake = Math.min(1.5, G.shake + v * 0.03);
  };
  G.onCarCrash = (a, b, v, x, z) => {
    if (v < 2) return;
    if (v > 4) {
      // 任务里要拦下的车（takeMul）被玩家撞时掉血更多
      const pc0 = G.playerCar;
      const ka = a.takeMul && b === pc0 ? a.takeMul : 1, kb = b.takeMul && a === pc0 ? b.takeMul : 1;
      a.damage(((v - 4) * 2.4 / Math.sqrt(a.t.mass)) * ka, G);
      b.damage(((v - 4) * 2.4 / Math.sqrt(b.t.mass)) * kb, G);
    }
    const dc = camDist(x, z);
    if (dc < 80 && v > 3) {
      G.fx.sparks(x, Math.max(a.y, b.y) + 0.6, z, Math.min(26, Math.round(v * 1.5)), 3 + v * 0.3);
      G.sfx.crash(v * Math.max(0.15, 1 - dc / 80));
    }
    const pc = G.playerCar;
    if (pc && (a === pc || b === pc)) {
      const o = a === pc ? b : a;
      o.hitByPlayer = G.clock;
      G.shake = Math.min(1.5, G.shake + v * 0.03);
      // 撞警车：没被通缉时算袭警；被追捕时只有自己主动猛撞才加星（被警车撞不算）
      if (o.ai && o.ai.police && v > 3 && G.ramCool <= 0) {
        if (G.wanted < 1) { G.ramCool = 2; G.crime('ramcop'); }
        else if (pc.speed > o.speed + 4) { G.ramCool = 4; G.crime('ramcop'); }
      }
    }
  };
  // 落水、蹚水、下沉
  G.onSplash = (x, y, z, k = 1, car = null) => {
    const dc = camDist(x, z);
    if (dc > 160) return;
    G.fx.splash(x, y, z, k);
    G.wake.emit(x, z, 0.7 * k, 3.4 * k, 3.4, 0.9, 1); G.wake.emit(x, z, 0.5 * k, 2.2 * k, 2.6, 0.8);
    G.sfx.splash(Math.min(1.2, 0.45 + 0.3 * k) * Math.max(0.05, 1 - dc / 130));
    if (car && car === G.playerCar) G.shake = Math.min(1.4, G.shake + 0.5);
  };
  G.onWade = (car, w) => {
    if (camDist(car.x, car.z) > 90 || Math.random() > 0.5) return;
    const s = Math.sin(car.h), c = Math.cos(car.h), sd = Math.random() < 0.5 ? 1 : -1, f = car.t.len * 0.32, x = car.x + s * f + c * sd * car.t.wid * 0.5, z = car.z + c * f - s * sd * car.t.wid * 0.5, v = Math.min(1.5, car.speed / 12);
    G.fx.wet.emit(x, w + 0.05, z, c * sd * rand(1, 3) * v + car.vx * 0.3, rand(1.5, 3.4) * v, -s * sd * rand(1, 3) * v + car.vz * 0.3, rand(0.4, 0.8), 0.4, 1.5, 0.86, 0.93, 0.97, 0.85, 9, 0.5, w - 0.1);
    if (Math.random() < 0.3) G.wake.emit(car.x - s * f, car.z - c * f, 0.8, 2.6, 2.4, 0.5);
  };
  G.onSink = (car, w) => {
    if (camDist(car.x, car.z) > 90 || Math.random() > 0.25) return;
    const x = car.x + rand(-1, 1), z = car.z + rand(-1.6, 1.6);
    G.wake.emit(x, z, 0.3, 1.6, 1.8, 0.6);
    G.fx.wet.emit(x, w, z, 0, rand(0.4, 1.0), 0, rand(0.3, 0.6), 0.25, 0.65, 0.9, 0.95, 0.98, 0.8, 5, 0, w - 0.1);
  };
  G.onCharHit = (ch, car, sp) => {
    if (camDist(ch.x, ch.z) < 60) G.sfx.thud();
    if (ch === G.player) { G.hurt(sp * 2.4); return; }
    if (ch.prey) { ch.prey.rammed(ch, car, sp); return; }
    if (ch.gm) { const l = Math.hypot(car.vx, car.vz) || 1; if (car === G.playerCar) G.arms.hurtChar(ch, sp * 6, { by: 'player', kind: 'car', dx: car.vx / l, dz: car.vz / l }); return; }      // 撞倒开枪的打手：不犯法，还挺疼
    if (car === G.playerCar && ch.kind !== 'thug') G.crime(ch.kind === 'cop' ? 'hitcop' : 'hitped');
    for (const o of G.chars) if (o.kind === 'ped' && o !== ch && d2(o.x, o.z, ch.x, ch.z) < 400) flee(o, ch.x, ch.z, rand(4, 7));
  };
  G.onWrecked = car => {
    const d = car.driver;
    if (d && d !== G.player) ejectChar(d, car, false);
    if (car === G.playerCar) G.hud.toast(car.isBoat ? '船着火了，快跳船！' : '车着火了，快下车！', 'warn');
  };
  G.onExplode = car => {
    const x = car.x, y = car.y, z = car.z;
    car.makeWreck();
    G.arms.shots.dropCar(car);
    car.siren = false;
    if (car.kind !== 'mission') car.kind = 'wreck';
    const byPlayer = car === G.lastCar || (car.hitByPlayer && G.clock - car.hitByPlayer < 30);
    if (car === G.playerCar) { G.pc.exit(true); G.hurt(999); }
    G.arms.explode(x, y, z, { car, r: 8, dmg: 150, by: byPlayer && dist(x, z, G.playerPos.x, G.playerPos.z) < 90 ? 'player' : null });
  };
  G.onLand = (car, air, hit) => {
    if (hit > 4 && camDist(car.x, car.z) < 80) G.fx.dust(car.x, car.y, car.z, 0.7, 0.66, 0.6, 6);
    if (car !== G.playerCar) return;
    G.shake = Math.min(1.4, G.shake + hit * 0.035);
    if (hit > 5) G.sfx.thud();
    if (air > 1.1 && !car.dead && G.state === 'play') {
      const pay = Math.round(air * air * 45);
      G.addMoney(pay);
      G.hud.toast(`特技飞跃 ${air.toFixed(1)} 秒  +${fmtMoney(pay)}`);
      G.sfx.cash();
      if (air > 2) G.achieve('stunt');
    }
  };
  // 喇叭：按车型分音色（货车低沉、跑车尖），按远近和左右放
  G.onHonk = car => {
    const d = camDist(car.x, car.z);
    if (d > 45) return;
    const cp = camera.position, me = camera.matrixWorld.elements, rl = Math.hypot(me[0], me[2]) || 1;
    const pan = d < 0.5 ? 0 : clamp(((car.x - cp.x) * me[0] + (car.z - cp.z) * me[2]) / (rl * d), -1, 1) * 0.8;
    const kind = car.t.style === 'van' || car.t.style === 'pickup' ? 'truck' : car.t.sporty ? 'sport' : 'car';
    G.sfx.horn(Math.min(1, 7 / Math.max(1, d)), pan, kind);
  };
  G.onScream = () => {};
  G.groundY = (x, z, y) => Math.max(groundAt(x, z, false, y), waterAt(x, z));

  // ---------- 画质 ----------
  const resize = () => {
    renderer.setPixelRatio(pr);
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  const applyQuality = name => {
    qName = name; q = Q[name]; G.save.quality = name;
    U.uQ.value = name === 'high' ? 1 : 0;
    renderer.shadowMap.enabled = q.shadows;
    sun.castShadow = q.shadows;
    sun.shadow.mapSize.set(q.map, q.map);
    sun.shadow.normalBias = 150 / q.map;
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    prMax = Math.min(DPR, q.prCap || q.pr); pr = Math.min(DPR, q.pr);
    scene.fog.far = q.fog; U.fogFar.value = q.fog;
    G.weather.setQuality(name);
    resize();
    warmUp();
    G.persist();
  };

  // ---------- 昼夜 ----------
  const sunDir = new T.Vector3(), lightDir = new T.Vector3();
  const cTop = new T.Color(), cHor = new T.Color(), cAnt = new T.Color(), cSun = new T.Color(), cGlow = new T.Color(), cHs = new T.Color(), cHg = new T.Color(), cFog = new T.Color();
  const lampOff = new T.Color(0x8a8a80).convertSRGBToLinear(), lampOn = new T.Color(0xfff1c8).convertSRGBToLinear().multiplyScalar(3);
  const gTop = new T.Color(), gHor = new T.Color(), flashC = new T.Color(0.58, 0.65, 0.89);
  // night：真正的夜晚程度；nightEff：算上阴雨天的昏暗（路灯、车灯、窗户按这个亮）
  let night = 0, nightEff = 0;
  const applySky = () => {
    const t = ((G.time % 24) + 24) % 24;
    let i = 0;
    while (i < KF.length - 2 && KF[i + 1].t <= t) i++;
    const A = KF[i], B = KF[i + 1];
    let f = (t - A.t) / (B.t - A.t);
    f = f * f * (3 - 2 * f);
    cTop.copy(A.top).lerp(B.top, f); cHor.copy(A.hor).lerp(B.hor, f); cAnt.copy(A.ant).lerp(B.ant, f); cSun.copy(A.sun).lerp(B.sun, f); cGlow.copy(A.glow).lerp(B.glow, f);
    cHs.copy(A.hs).lerp(B.hs, f); cHg.copy(A.hg).lerp(B.hg, f);
    const sunI = A.sunI + (B.sunI - A.sunI) * f, hemiI = A.hemiI + (B.hemiI - A.hemiI) * f;
    night = A.night + (B.night - A.night) * f;
    // 阴天、下雨：天色和光线变灰变暗；闪电时整片天亮一下
    const WX = G.weather, cl = WX.cloud, fl = WX.flash;
    if (cl > 0.001) {
      const lum = 0.2 + 0.8 * (1 - night);
      gTop.setRGB(0.28, 0.325, 0.4).multiplyScalar(lum);
      gHor.setRGB(0.456, 0.486, 0.531).multiplyScalar(lum);
      cTop.lerp(gTop, cl * 0.9); cHor.lerp(gHor, cl * 0.86); cAnt.lerp(gHor, cl * 0.86);
      cSun.lerp(gHor, cl * 0.45); cGlow.lerp(gHor, cl * 0.45); cHs.lerp(gHor, cl * 0.4);
    }
    if (fl > 0) { cTop.lerp(flashC, fl * 0.55); cHor.lerp(flashC, fl * 0.45); cAnt.lerp(flashC, fl * 0.45); }
    nightEff = Math.max(night, cl * 0.5);
    const a = ((t - 5.6) / 13) * Math.PI;
    sunDir.set(Math.cos(a), Math.sin(a), 0.3).normalize();
    lightDir.copy(sunDir);
    if (lightDir.y < 0) lightDir.negate();
    const li = sunI * smoothstep(0, 0.12, Math.abs(sunDir.y));
    if (lightDir.y < 0.35) { const h = Math.hypot(lightDir.x, lightDir.z) || 1; lightDir.x *= 0.936 / h; lightDir.z *= 0.936 / h; lightDir.y = 0.35; }
    // 白天阳光比天光强得多（影子才清楚）；夜里只剩一点月光，主要靠路灯、车灯和窗户
    sun.color.copy(cSun); sun.intensity = li * (2.7 - 2.4 * night) * (1 - (0.94 - 0.14 * smoothstep(0.1, 0.5, sunDir.y)) * cl);      // 阴天太阳低的时候几乎透不过来
    U.uSunDir.value.copy(lightDir); U.uSunC.value.copy(cSun).multiplyScalar(sun.intensity);
    // 眼睛适应暗处：夜里曝光调高一些
    renderer.toneMappingExposure = 0.8 + 0.55 * nightEff;
    hemi.color.copy(cHs); hemi.groundColor.copy(cHg); hemi.intensity = hemiI * (0.32 + 0.22 * night) * (1 - 0.18 * cl) + fl * 1.6;
    const f0 = G.focus;
    sun.position.set(f0.x + lightDir.x * 200, lightDir.y * 200, f0.z + lightDir.z * 200);
    sun.target.position.set(f0.x, 0, f0.z);
    sun.target.updateMatrixWorld();
    cFog.copy(cHor).lerp(cTop, 0.25);
    scene.fog.color.copy(cFog);
    renderer.setClearColor(cFog);
    const su = skyM.uniforms;
    su.uTop.value.copy(cTop); su.uHor.value.copy(cHor); su.uBot.value.copy(cHor).multiplyScalar(0.55);
    // 太阳低的时候，地面反上来的光是灰蒙蒙的，不是地平线那道橙红（不然米色的楼会被染成砖红）
    { const w = 1 - smoothstep(0.25, 0.6, sunDir.y), r = (cTop.r + cHor.r + cAnt.r) / 3, g = (cTop.g + cHor.g + cAnt.g) / 3, b = (cTop.b + cHor.b + cAnt.b) / 3, m = (r + g + b) / 3; gTop.setRGB(lerp(m, r, 0.35) * 0.3, lerp(m, g, 0.35) * 0.3, lerp(m, b, 0.35) * 0.3); su.uBot.value.lerp(gTop, w); }
    su.uSun.value.copy(sunDir); su.uSunCol.value.copy(cGlow);
    // 空气的颜色和天空用同一组数（太阳光晕的强弱和 skyMat 里一样）
    cTop.toArray(AIR, 0); cHor.toArray(AIR, 3); sunDir.toArray(AIR, 6);
    gHor.copy(cGlow).multiplyScalar((0.35 + 0.65 * (1 - nightEff)) * (1 - 0.9 * cl)).toArray(AIR, 9);
    { const m = Math.hypot(sunDir.x, sunDir.z) || 1; AIR[16] = sunDir.x / m; AIR[17] = sunDir.z / m; } cAnt.toArray(AIR, 18);
    airMid(AIR.subarray(0, 3), AIR.subarray(3, 6), AIR.subarray(18, 21), 1 - smoothstep(0.3, 0.75, sunDir.y), AIR, 21);
    // 阴天的云底：skyMat 里云的平均颜色
    gHor.setRGB(1, 1, 1).lerp(cGlow, 0.55).multiplyScalar(0.52).lerp(gTop.copy(cHor).multiplyScalar(1.1), 0.25 + 0.35 * cl)
      .lerp(gTop.setRGB(0.01, 0.012, 0.025), nightEff * 0.9).multiplyScalar(1 - 0.5 * cl).toArray(AIR, 12);
    AIR[15] = 0.9 * cl;
    const wu = W.water.uniforms;
    wu.uSky.value.copy(cHor); wu.uTop.value.copy(cTop); wu.uSun.value.copy(sunDir); wu.uSunCol.value.copy(cGlow);
    U.uNight.value = nightEff;
    U.uLights.value = 0.25 + nightEff;
    CAR_LIGHT.night = nightEff;
    W.lampHeadMat.color.copy(lampOff).lerp(lampOn, nightEff);
    for (const s of W.signMats) s.mat.emissiveIntensity = s.neon ? 0.3 + nightEff * 1.1 : 0.12 + nightEff * 0.75;
    // 湿路面反光、路灯光池和车灯照地（湿的时候更亮）、雨里看得没那么远
    U.uSkyH.value.copy(cHor).lerp(cAnt, 0.5);
    U.uWet.value = WX.wet;
    U.uCloud.value = cl;
    U.uPool.value = nightEff * (1 + 0.7 * WX.wet);
    U.uHead.value = nightEff * (1 + 0.5 * WX.wet);
    scene.fog.near = U.fogNear.value = 70 - 30 * WX.rain;
    // 待在高楼、山上的家里：从窗户看出去要看得见整座城、整片海
    const hi = G.estate && G.estate.at && G.estate.at.base > 20 ? 1.75 : 1;
    scene.fog.far = U.fogFar.value = q.fog * hi * (1 - 0.35 * WX.rain);
    WX.render(nightEff);
  };
  const advanceTime = (dt, fast) => {
    const t = G.time % 24, isNight = t >= 20 || t < 5;
    G.time = (G.time + (dt / (isNight ? 15 : 30)) * (fast ? 24 : G.clockK ?? 1)) % 24;      // clockK：任务里让时钟走慢点，天色不会中途变样
  };

  // ---------- 每帧 ----------
  const syncPlayer = () => {
    const pc = G.playerCar, ch = G.player, p = G.playerPos, v = G.playerVel;
    if (pc) { p.x = pc.x; p.y = pc.y; p.z = pc.z; v.x = pc.vx; v.z = pc.vz; }
    else { p.x = ch.x; p.y = ch.y; p.z = ch.z; v.x = ch.vx; v.z = ch.vz; }
  };
  let areaT = 0;
  const step = (dt, st) => {
    G.clock += dt;
    U.uTime.value = SEA.t = G.clock;
    G.prompt = '';
    G.claimed = false;
    const play = G.state === 'play';
    let ctl = play && !G.busy ? st : NEUTRAL;
    G.raw = st;
    // 对话字幕：按 E 跳到下一句，这次按键就不再用来接任务、开车库
    if (G.hud.sayTick(dt, ctl.action || (play && !!st.action && document.body.classList.contains('cine')))) ctl = Object.assign({}, ctl, { action: false });
    G.inp = ctl;
    G.arms.update(dt, ctl);
    if (G.state !== 'title') G.pc.update(dt, ctl);
    syncPlayer();
    G.rooms.update(dt);
    G.traffic.drive(dt);
    const n = dt > 1 / 50 ? 2 : 1, sdt = dt / n;
    for (let k = 0; k < n; k++) {
      for (const c of G.cars) c.update(sdt, G);
      collideCars(G.cars, G);
      G.fleet.step(sdt);
    }
    G.pc.carry();
    syncPlayer();
    G.fleet.update(dt);
    G.gang.update(dt);
    for (const ch of G.chars) {
      if (ch === G.player || ch.state === 'seated') continue;
      if (ch.kind === 'giver') {
        if (ch.state === 'down' || ch.state === 'getup') updatePed(ch, dt, G);
        else if (ch.state !== 'idle') { ch.state = 'idle'; ch.speed = 0; }
        continue;
      }
      updatePed(ch, dt, G);
    }
    carCharCollisions(G.cars, G.chars, G);
    W.street.update(dt, G);
    G.missions.update(dt); G.scenes.update(dt);
    G.story.update(dt);
    G.nav.update(dt);
    G.shark.update(dt);
    if (G.state === 'play') {
      updateWanted(dt);
      G.garage.update(dt, ctl);
      G.shop.update(dt, ctl, st);
      G.estate.update(dt, ctl);
      G.dealer.update(dt, ctl);
      G.phone.update(dt, st);
      // 快喷车行：喷漆、修车、清通缉（接任务的提示优先）
      const gz = W.places.garage, p = G.playerPos;
      if (G.playerCar && !G.claimed && !G.hud.talking && d2(p.x, p.z, gz.x, gz.z) < gz.r * gz.r) {
        G.prompt = `${G.touchHint('E')}喷漆换色、修好车、甩掉通缉（$300）`;
        if (ctl.action) {
          const car = G.playerCar;
          if (G.save.money < 300) G.hud.toast('钱不够，喷一次要 $300', 'warn');
          else if (G.wanted >= 1 && G.policeSeen) G.hud.toast('警察正盯着你，先甩开视线再来！', 'warn');
          else {
            G.addMoney(-300);
            car.setPaint(respray(car.type, car.paint));
            G.arms.shots.dropCar(car);
            car.hp = car.t.hp;
            G.setWanted(0); G.maxStars = 0;
            G.sfx.cash();
            G.hud.toast('焕然一新！警察认不出这辆车了');
            G.flash();
          }
        }
      }
      // 回血
      const aid = G.save.bag.sk.aid, rg = G.buff.regen > 0;
      if (G.clock - G.lastHurt > (rg ? 2.5 : aid ? 4.5 : 6) && G.playerHP < 100) G.playerHP = Math.min(100, G.playerHP + 5 * (aid ? 1.6 : 1) * (rg ? 2 : 1) * dt);
      if (G.playerCar && Math.abs(G.playerCar.vf) * 3.6 >= 200) G.achieve('speed200');
      areaT -= dt;
      if (areaT <= 0) { areaT = 0.5; G.hud.area(onFreeway(p.x, p.z, p.y) ? '晚霞快速路' : districtAt(p.x, p.z)); }
    }
    if (G.state === 'play') G.missions.again(ctl);
    G.weather.update(dt);
    G.wetGrip = 1 - 0.22 * G.weather.wet;
    G.ramCool -= dt;
    G.shake = damp(G.shake, 0, 5, dt);
    G.hurtFlash = damp(G.hurtFlash, 0, 2.5, dt);
    G.focus.x = G.state === 'title' ? S.x : G.playerPos.x;
    G.focus.z = G.state === 'title' ? S.z : G.playerPos.z;
    G.peds.update(dt, Math.round(q.peds * (1 - night * 0.4) * (1 - 0.45 * G.weather.rain)));
    G.traffic.update(dt, q.traffic);
    saveT -= dt;
    if (saveT < 0 && saveT > -1) { saveT = -2; G.persist(); }
  };

  // 海面网格跟着镜头；浪的大小跟着天气
  const seaTo = p => {
    SEA.cx = p.x; SEA.cz = p.z;
    G.swellK = (G.swellK || 0) + ((G.surge || 0) - (G.swellK || 0)) * 0.03; SEA.swell = W.seaU.uSwell.value = 1 + 0.9 * G.weather.rain + G.swellK;      // surge：有的任务里浪更大
    W.seaU.uRain.value = G.weather.rain;
    W.moveSea(p);
  };
  // 闪光灯
  G.flash = () => { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); };
  // 借主画面拍一张：镜头挪到 v 画一帧，抄进小画布（监控照片、手机相机）。放在画正式那一帧之前叫，屏幕上看不出来
  G.snap = (v, cv, settle = 0) => {
    const F = G.focus, S = { p: camera.position.clone(), q: camera.quaternion.clone(), f: camera.fov, a: camera.aspect, x: F.x, z: F.z }, w = cv.width, h = cv.height, el = renderer.domElement, k = renderer.getPixelRatio(), s = Math.min(1, el.width / w, el.height / h), pw = Math.floor(w * s), ph = Math.floor(h * s);
    if (camera.view && camera.view.enabled) camera.clearViewOffset(); camera.position.set(v.x, v.y, v.z); camera.lookAt(v.lx, v.ly, v.lz); camera.fov = v.fov || 45; camera.aspect = w / h; camera.updateProjectionMatrix();
    if (v.far) { F.x = v.lx; F.z = v.lz; applySky(); } updateFrustum(); U.uCam.value.copy(camera.position); seaTo(camera.position); visuals(0);
    for (let i = 0; i < settle; i++) { G.people.t -= 0.1; G.people.render(G.chars, camera); }      // 刚摆出来的人：让姿势走到位
    cullChunks(camera.position, scene.fog.far); renderer.setScissorTest(true); renderer.setViewport(0, 0, pw / k, ph / k); renderer.setScissor(0, 0, pw / k, ph / k); renderer.render(scene, camera);
    cv.getContext('2d').drawImage(el, 0, el.height - ph, pw, ph, 0, 0, w, h); renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight);
    camera.position.copy(S.p); camera.quaternion.copy(S.q); camera.fov = S.f; camera.aspect = S.a; camera.updateProjectionMatrix(); if (v.far) { F.x = S.x; F.z = S.z; applySky(); } updateFrustum(); U.uCam.value.copy(camera.position); seaTo(camera.position);
  };
  const visuals = dt => {
    const cp = camera.position, far2 = (U.fogFar.value / airDensity(cp.y, 1.5) + 4) ** 2;
    let siren = false, hl = 0;
    for (const c of G.cars) {
      const dd = d2(c.x, c.z, cp.x, cp.z);
      const vis = dd < far2;
      c.mesh.visible = vis;
      if (!vis) continue;
      c.sync();
      if (c.siren) siren = true;
      const s = Math.sin(c.h), co = Math.cos(c.h), hood = c.t.len * 0.36;
      if (dt > 0 && dd < 150 * 150) {
        const hpf = c.hp / c.t.hp;
        if (c.exploded) { if (Math.random() < dt * 3) G.fx.smoke(c.x, c.y + 1, c.z, 0.8, 1.3); }
        else if (c.dead) {
          if (Math.random() < dt * 40) G.fx.fire(c.x + s * hood, c.y + 0.9, c.z + co * hood);
          if (Math.random() < dt * 12) G.fx.smoke(c.x + s * hood, c.y + 1.4, c.z + co * hood, 0.85, 1.2);
        } else if (hpf < 0.45 && Math.random() < dt * 30 * (0.45 - hpf)) G.fx.smoke(c.x + s * hood, c.y + 0.95, c.z + co * hood, (0.45 - hpf) * 2);
        // 轮胎印、漂移烟
        if (dd < 90 * 90) {
          const sk = c.grounded && ((Math.abs(c.slip) > 3.2 && c.speed > 5) || (c.ctl.hb && c.speed > 5 && !!c.driver));
          G.fx.skidMark(c, sk);
          if (c.sl) { const k = clamp(Math.abs(c.slip) / 12, 0.25, 1), w = c.t.wid / 2 - 0.2; for (const q of [-w, w]) for (let n = dt * (45 + 90 * k); n > Math.random(); n--) G.fx.tyre(c.x - s * hood + co * q, c.y, c.z - co * hood - s * q, c.vx, c.vz, k); }
          else if (sk && c === G.playerCar && Math.random() < dt * 20) G.fx.dust(c.x - s * hood, c.y, c.z - co * hood, 0.85, 0.85, 0.85, 1);
        }
      }
      if (nightEff > 0.05 && hl < HL_MAX && !c.dead && (c.driver || c === G.playerCar) && dd < 160 * 160) {
        const L = c.t.len / 2 + 5;
        // 光斑贴着前面的路面：高度取那里的地面，跟车身一起俯仰、侧倾（山路上不会插进坡里或者悬空）
        const hx = c.x + s * L, hz = c.z + co * L;
        hlObj.position.set(hx, (c.y > 0.5 || c.tpitch ? groundAt(hx, hz, false, c.y) : c.y) + 0.06, hz);
        hlObj.rotation.set(c.tpitch, c.h, c.troll || 0);
        hlObj.scale.set(5.6, 1, 10.5);
        hlObj.updateMatrix();
        headlights.setMatrixAt(hl++, hlObj.matrix);
      }
    }
    headlights.count = hl;
    headlights.instanceMatrix.needsUpdate = true;
    flashPolice(G.clock, siren);
    G.wheels.update(G.cars, dt, camera);
    G.fleet.vdt = dt; G.fleet.view(camera);
    G.people.render(G.chars, camera);
    G.arms.render(dt);
    G.rooms.view(dt, camera);
    G.dealer.view(dt, camera);
    G.fx.update(dt);
    W.animate(dt, G.clock);
    sky.position.copy(cp);
    G.fx.setScale((innerHeight * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360)));
    const hurt = G.hurtFlash * 0.75 + (G.state === 'play' && G.playerHP < 30 ? 0.3 + 0.12 * Math.sin(G.clock * 6) : 0);
    $('hurt').style.opacity = hurt.toFixed(3);
  };

  // 声音：玩家的车、附近三辆车的发动机（远近、左右、多普勒）、警笛、轮胎、风雨
  const audio = (dt, live) => {
    const pc = G.playerCar, cp = camera.position, me = camera.matrixWorld.elements;
    const rx = me[0], rz = me[2], rl = Math.hypot(rx, rz) || 1;
    const panOf = (x, z, d) => (d < 0.5 ? 0 : clamp(((x - cp.x) * rx + (z - cp.z) * rz) / (rl * d), -1, 1) * 0.8);
    const vrOf = (c, d) => (d < 0.5 ? 0 : (c.vx * (cp.x - c.x) + c.vz * (cp.z - c.z)) / d);
    let siren = 0, yelp = false, sirenPan = 0, sirenPitch = 1;
    for (const c of G.cars) {
      if (!c.siren || c.dead) continue;
      const d = dist(c.x, c.z, cp.x, cp.z), k = 1 - d / 160;
      if (k > siren) { siren = k; sirenPan = panOf(c.x, c.z, d); sirenPitch = 343 / (343 - clamp(vrOf(c, d), -60, 60)); }
      if (d < 24) yelp = true;
    }
    for (const c of G.fleet.cops) if (c.siren && !c.dead) { const d = dist(c.x, c.z, cp.x, cp.z), k = 1 - d / 220; if (k > siren) { siren = k; sirenPan = panOf(c.x, c.z, d); sirenPitch = 343 / (343 - clamp(vrOf(c, d), -60, 60)); } }
    let skid = 0, wind = 0, player = null;
    if (pc && !pc.dead && G.state !== 'title') {
      if (pc.grounded && !pc.isBoat) skid = clamp((Math.abs(pc.slip) - 2.5) / 6, 0, 1) + (pc.ctl.hb && pc.speed > 4 ? 0.5 : 0);
      wind = clamp(pc.speed / 55, 0, 1);
      player = { id: pc.id, eng: pc.t.eng, vf: pc.sl ? Math.max(15, pc.speed * 1.2) : pc.vf, max: pc.t.max, thr: pc.ctl.thr, hb: pc.ctl.hb, grounded: pc.grounded, warm: !!pc.engineWarm, boat: !!pc.isBoat };
    }
    // 附近有人开的车（最近三辆，70 米内）
    const near = [];
    for (const c of G.cars) {
      if (c === pc || c.dead || !c.driver || c.active === false) continue;
      const d = Math.hypot(c.x - cp.x, (c.y || 0) - cp.y, c.z - cp.z);
      if (d < 70) near.push({ c, d });
    }
    for (const c of G.boats) {
      if (c === pc || c.dead || !c.driver || c.far || !c.t.eng) continue;
      const d = Math.hypot(c.x - cp.x, c.y - cp.y, c.z - cp.z) * (c.t.sail ? 1.6 : 0.8);
      if (d < 70) near.push({ c, d });
    }
    near.sort((a, b) => a.d - b.d);
    const traffic = near.slice(0, 3).map(({ c, d }) => ({ id: c.id, eng: c.t.eng, vf: c.vf, max: c.t.max, thr: c.ctl.thr, hb: c.ctl.hb, grounded: c.grounded, d, pan: panOf(c.x, c.z, d), vr: vrOf(c, d) }));
    G.sfx.frame({
      dt: live ? dt : 0, paused: !live, player, traffic,
      siren: G.state === 'title' ? siren * 0.3 : siren, sirenPan, sirenPitch, yelp,
      skid: Math.min(1, skid), wind, rain: G.weather.rain, wet: G.weather.wet,
      // 海浪声：离海岸线越近越响
      sea: clamp(1 - Math.min(Math.abs(cp.x + 66), Math.abs(cp.z - 996), Math.abs(cp.z + 915), Math.abs(cp.x - 1850)) / 130, 0, 1) || (offshore(cp.x, cp.z) > 0 ? 0.8 : 0),
    });
    // 电台只在车里放；暂停时也接着放，方便在设置里试音量
    G.radio.update(!!pc && G.state === 'play'); G.juke.update();
  };

  // ---------- 界面：开始、暂停、地图、设置 ----------
  // 菜单开着时，方向键、空格、Tab 留给菜单（调滑块、切换按钮）
  const menuSync = () => { G.input.menu = G.paused || G.garageOpen || G.settingsOpen; };
  // 打开地图时放开鼠标，方便在地图上点导航点；关上再锁回去
  const toggleMap = on => {
    G.mapOpen = on;
    $('bigmap').classList.toggle('show', on);
    if (on) G.input.unlock();
    else if (!G.paused) G.input.tryLock();
  };
  const pause = on => {
    if (on) {
      if (G.paused || G.state === 'title') return;
      G.garage.show(false); G.shop.hide(); G.phone.hide();
      G.paused = true;
      toggleMap(false);
      $('storyLine').textContent = G.story.status();
      $('pause').classList.add('show');
      G.input.unlock();
      menuSync();
      G.persist();
    } else {
      openSettings(false);
      G.paused = false;
      $('pause').classList.remove('show');
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      menuSync();
      G.input.tryLock();
      G.sfx.resume();
    }
  };
  G.input.onUnlock = () => { if (G.state !== 'title' && !G.paused && !G.mapOpen && !G.garageOpen && !G.settingsOpen && !G.busy && !G.phone.on) pause(true); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state !== 'title') pause(true); });
  const startBtn = $('startBtn');
  startBtn.addEventListener('click', () => {
    if (G.state !== 'title') return;
    openSettings(false);
    G.sfx.init();
    startBtn.blur();
    document.body.classList.add('playing');
    $('title').classList.add('gone');
    G.state = 'play';
    G.input.enabled = true;
    G.input.tryLock();
    G.cam.yaw = G.player.h; G.cam.pitch = 0.3;
    G.cam.startBlend();
    G.hud.banner('晚霞湾', G.story.done ? '彩色光柱是接活的联系人，开车时可以换电台听歌。' : '白色光柱是主线剧情，彩色光柱是接活的联系人。', '#ff6a4d', 4.5);
    areaT = 0;
  });
  $('resumeBtn').addEventListener('click', () => pause(false));
  $('mapClose').addEventListener('click', () => toggleMap(false));
  // 大地图：点一下设导航点，点在导航点上取消
  $('bigc').addEventListener('click', e => {
    if (!G.mapOpen || G.state !== 'play') return;
    const w = G.hud.bigToWorld(e.clientX, e.clientY);
    if (!w) return;
    const on = G.nav.setWaypoint(w.x, w.z, w.tol);
    G.sfx.blip();
    G.hud.toast(on ? '导航点已设好，跟着路线走' : '已取消导航点');
  });

  // ---------- 设置 ----------
  // 车辆受损：正常 / 低（只影响玩家正在开的车）
  const DMG = { normal: 0.55, low: 0.25 };
  G.dmgMul = DMG[G.save.damage] || DMG.normal;
  const setPanel = $('settings'), setBox = setPanel.querySelector('.panel');
  setBox.tabIndex = -1;
  const segs = Array.from(setPanel.querySelectorAll('.seg'));
  const volRanges = Array.from(setPanel.querySelectorAll('input[data-vol]'));
  const sensR = $('sensR');
  const showRange = r => {
    r.style.setProperty('--p', (((r.value - r.min) / (r.max - r.min)) * 100).toFixed(1) + '%');
    const out = r.parentElement.querySelector('output');
    if (out) out.textContent = r === sensR ? r.value + '%' : r.value;
  };
  const armReset = on => {
    const rb = $('resetBtn');
    rb.dataset.armed = on ? '1' : '';
    rb.textContent = on ? '再点一次确认清除' : '清除存档，重新开始';
  };
  const syncSettings = () => {
    for (const r of volRanges) { r.value = Math.round(G.save.vol[r.dataset.vol] * 100); showRange(r); }
    sensR.value = Math.round(G.save.sens * 100); showRange(sensR);
    const cur = { quality: qName, damage: G.save.damage, weather: G.save.weather };
    for (const sg of segs) for (const btn of sg.querySelectorAll('button')) btn.setAttribute('aria-pressed', String(btn.dataset.v === cur[sg.dataset.set]));
    fullText();
    armReset(false);
  };
  function openSettings(on) {
    if (on === G.settingsOpen) return;
    G.settingsOpen = on;
    setPanel.classList.toggle('show', on);
    menuSync();
    if (on) {
      syncSettings();
      G.input.unlock();
      setBox.scrollTop = 0;
      setBox.focus({ preventScroll: true });
    } else {
      armReset(false);
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      const back = G.paused ? $('setBtn') : G.state === 'title' ? $('titleSet') : null;
      if (back) back.focus({ preventScroll: true });
    }
  }
  $('setBtn').addEventListener('click', () => openSettings(true));
  $('titleSet').addEventListener('click', () => openSettings(true));
  $('setClose').addEventListener('click', () => openSettings(false));
  setPanel.addEventListener('click', e => { if (e.target === setPanel) openSettings(false); });
  // 音量：拖动时马上生效，松手时放一下声音试听
  const preview = k => {
    const x = G.sfx;
    if (!x.ready) return;
    if (k === 'radio') [523, 659, 784].forEach((f, i) => x.tone(f, 0.3, 0.12, 'triangle', i * 0.1, 0, x.radioBus));
    else if (k === 'amb') x.burst(650, 1.2, 0.6, 'lowpass', x.ambBus);
    else x.cash();
  };
  for (const r of volRanges) {
    r.addEventListener('input', () => {
      G.save.vol[r.dataset.vol] = r.value / 100;
      showRange(r);
      G.sfx.init();
      G.sfx.setVolumes(G.save.vol);
    });
    r.addEventListener('change', () => { preview(r.dataset.vol); G.persist(); });
  }
  sensR.addEventListener('input', () => { G.save.sens = sensR.value / 100; G.cam.sens = G.save.sens; showRange(sensR); });
  sensR.addEventListener('change', () => G.persist());
  for (const sg of segs) {
    sg.addEventListener('click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const v = btn.dataset.v, k = sg.dataset.set;
      if (k === 'quality') { if (v !== qName) applyQuality(v); }
      else if (k === 'damage') { G.save.damage = v; G.dmgMul = DMG[v]; }
      else if (k === 'weather' && v !== G.save.weather) {
        G.save.weather = v;
        G.weather.setMode(v);
        // 固定晴天、雨天时立刻换过去，不用等云慢慢聚起来
        if (v !== 'auto') G.weather.force(v);
      }
      for (const x of sg.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === btn));
      G.sfx.blip();
      G.persist();
    });
  }
  // 清除存档：音量、画质这些设置保留；主线、车库、钱从头开始
  $('resetBtn').addEventListener('click', () => {
    if (!$('resetBtn').dataset.armed) { armReset(true); return; }
    const keep = {};
    for (const k of ['quality', 'damage', 'vol', 'weather', 'sens', 'radio']) keep[k] = G.save[k];
    Object.assign(G.save, defaultSave(), keep);
    G.arms.S = G.save.weapons; G.arms.select('fist'); G.hud.result(null); G.missions.redo = null;
    G.shop.hide(); dress(); G.radio.unlock({});
    G.missions.cancel();
    G.nav.waypoint = null;
    G.garage.show(false);
    G.phone.hide(); G.phone.jobs.length = 0;
    for (const c of G.cars) if (c.kind === 'owned') c.kind = 'stolen';
    for (const b of G.boats.slice()) if (b.own) G.fleet.remove(b);
    if (G.state !== 'title') {
      if (G.playerCar) G.pc.exit(true);
      G.pc.spawn(S.x, S.z, S.h);
      G.setWanted(0); G.playerHP = 100;
      G.cam.yaw = S.h;
    }
    G.persist();
    G.hud.toast('存档已清除');
    openSettings(false);
    if (G.paused) pause(false);
  });
  // 全屏：只能在点击里请求，页面框架不允许时隐藏按钮或提示
  const fullBtn = $('fullBtn');
  const fullText = () => { fullBtn.textContent = document.fullscreenElement ? '退出全屏' : '进入全屏'; };
  if (!document.fullscreenEnabled) fullBtn.closest('.srow').style.display = 'none';
  fullBtn.addEventListener('click', () => {
    const fail = () => { fullBtn.textContent = '这里不能全屏，可以按 F11'; };
    try {
      if (document.fullscreenElement) { const pr0 = document.exitFullscreen(); if (pr0 && pr0.catch) pr0.catch(() => {}); }
      else { const pr0 = document.documentElement.requestFullscreen(); if (pr0 && pr0.catch) pr0.catch(fail); }
    } catch (e) { fail(); }
  });
  document.addEventListener('fullscreenchange', fullText);
  // 桌面版（Electron）才有「退出游戏」
  if (window.desktop && window.desktop.quit) {
    const qb = $('quitBtn');
    qb.hidden = false;
    qb.addEventListener('click', () => { G.persist(); window.desktop.quit(); });
  }
  window.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' && !document.body.classList.contains('touch')) { document.body.classList.add('touch'); G.input.touchMode = true; }
  }, { passive: true });

  // 热重载：保存进度、时间与位置
  const hotApi = window.claude && window.claude.hot;
  if (hotApi && hotApi.snapshot) {
    hotApi.snapshot(() => ({ save: G.save, time: G.time, pos: { x: G.playerPos.x, z: G.playerPos.z, h: G.playerCar ? G.playerCar.h : G.player.h } }));
  }

  // ---------- 启动 ----------
  if (hot.pos && Number.isFinite(hot.pos.x)) G.pc.spawn(hot.pos.x, hot.pos.z, hot.pos.h || 0);
  else G.pc.spawn(S.x, S.z, S.h);
  syncPlayer();
  G.focus.x = S.x; G.focus.z = S.z;
  G.cam.orbit(0, S.x, S.z);
  updateFrustum();
  for (let i = 0; i < q.traffic; i++) G.traffic.spawn(false, true);
  for (let i = 0; i < 2; i++) G.traffic.spawn(true, true);
  for (let i = 0; i < q.peds; i++) G.peds.spawn(true);
  applySky();
  updateEnv();
  G.arms = new Arsenal(G, scene);
  G.rooms = new Rooms(G, scene, W);
  G.rooms.staff = new Staff(G);
  G.story.settle();
  G.estate = new Estate(G); G.garage.fit();
  for (const s of G.save.garage.back || []) G.garage.keep(s, 0);
  delete G.save.garage.back;
  G.shop = new Shop(G);
  G.dealer = new Dealer(G, scene, W, q.shadows);
  G.ach = ACH; G.ui = { map: toggleMap, settings: openSettings, pause };
  G.phone = new Phone(G); G.fleet.own();

  const isTouchUI = () => document.body.classList.contains('touch');
  // 标题画面：用镜头平移把起点放到面板以外的可见区域中央，开始游戏后慢慢回正
  const titlePanel = $('tp');
  let voX = 0, voY = 0;
  const viewOffset = dt => {
    const W = innerWidth, H = innerHeight;
    let tx = 0, ty = 0;
    if (G.state === 'title' && titlePanel) {
      const r = titlePanel.getBoundingClientRect();
      if (r.width < W * 0.8) tx = W / 2 - (r.right + W) / 2;
      else ty = H / 2 - Math.max(80, r.top) / 2;
    } else if (G.phone.on) tx = G.phone.reach / 2;      // 手机在右边：画面往左让
    else if (G.shop.open) tx = -$('shop').getBoundingClientRect().right / 2;      // 价目单挡住左边：画面往右让
    const k = dt > 0 ? 1 - Math.exp(-2.5 * dt) : 1;
    voX += (tx - voX) * k; voY += (ty - voY) * k;
    if (Math.abs(voX) + Math.abs(voY) > 0.5) camera.setViewOffset(W, H, voX, voY, W, H);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  };
  let jumpLabel = '', inCarUI = false;
  let last = performance.now(), ftAcc = 0, ftN = 0;
  const frame = now => {
    requestAnimationFrame(frame);
    const rdt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const st = G.input.read();
    // Esc 先关最上面的一层：设置 → 车库 → 地图 → 暂停
    if (st.pause) {
      if (G.settingsOpen) openSettings(false);
      else if (G.garageOpen) G.garage.show(false);
      else if (G.shop.open) G.shop.hide();
      else if (G.mapOpen) toggleMap(false);
      else if (G.state === 'play' || G.paused) pause(!G.paused);
    } else if (st.map && G.state === 'play' && !G.paused && !G.garageOpen && !G.busy) { G.phone.hide(); toggleMap(!G.mapOpen); }
    const running = !G.paused && !G.mapOpen && !G.garageOpen;
    // 换电台（只在车里）
    if (st.radio && running && G.state === 'play' && G.playerCar && !G.arms.aimKey) {
      G.sfx.init();
      const i = G.radio.next();
      G.save.radio = i;
      if (i < 0) G.hud.radio('', '');
      G.persist();
    }
    const dying = G.state === 'busted' || G.state === 'wasted';
    if (running) {
      const dt = rdt * (dying ? 0.45 : G.arms.wheel ? 0.2 : 1);      // 开着武器轮盘时放慢
      if (dt > 0) step(dt, st);
      advanceTime(rdt, st.time && G.state === 'play');
      if (dying) {
        G.deathT -= rdt;
        if (G.deathT < 0.7) $('fade').classList.add('on');
        if (G.deathT <= 0) respawn();
      }
    }
    applySky();
    // 天色变化明显（或者过了 2.5 秒）就重画环境图
    {
      const su = skyM.uniforms, sig = su.uTop.value.r + su.uTop.value.g * 3 + su.uHor.value.b * 2 + su.uSunCol.value.r + U.uCloud.value + U.uNight.value * 2;
      if (now - envAt > 2500 || Math.abs(sig - envSig) > 0.06) { envSig = sig; updateEnv(); }
    }
    if (G.state === 'title') G.cam.orbit(rdt, S.x, S.z);
    else if (running) G.cam.update(rdt, G.state !== 'play' ? NEUTRAL : G.arms.wheel || G.busy ? Object.assign({}, st, { lookX: 0, lookY: 0, zoom: 0 }) : st, dying);
    viewOffset(rdt);
    updateFrustum();
    U.uCam.value.copy(camera.position);
    seaTo(camera.position);
    visuals(running ? rdt : 0);
    G.hud.update(rdt);
    G.arms.hud.update(rdt);
    audio(rdt, running || G.state === 'title');
    if (!!G.playerCar !== inCarUI) { inCarUI = !!G.playerCar; document.body.classList.toggle('incar', inCarUI); }
    if (isTouchUI()) {
      const lbl = G.playerCar ? '手刹' : '跳';
      if (lbl !== jumpLabel) { jumpLabel = lbl; $('btnJump').textContent = lbl; }
    }
    // 帧率低时自动降低分辨率。要在画这一帧之前改：改画布大小会清空画面，画完再改就会黑一帧
    ftAcc += rdt; ftN++;
    if (ftAcc > 2.5) {
      const avg = ftAcc / ftN;
      if (avg > 1 / 38 && pr > 0.7) { pr = Math.max(0.7, pr - 0.15); resize(); }
      else if (avg < 1 / 56 && pr < prMax) { pr = Math.min(prMax, pr + 0.1); resize(); }
      ftAcc = 0; ftN = 0;
    }
    cullChunks(camera.position, scene.fog.far);
    G.dealer.mirror(renderer, scene, camera);
    renderer.render(scene, camera);
  };
  // 预热：第一次画到某种材质、模型、贴图时，显卡要现编译、现上传，画面会顿一下。
  // 所以载入时先把全部材质编译好，再用很小的画面在各个地区各画一眼（路口、海滩、住宅区、仓库、码头、三种别墅的前后）
  const warmUp = () => {
    const p0 = camera.position.clone(), q0 = camera.quaternion.clone(), f0 = { x: G.focus.x, z: G.focus.z };
    applySky(); updateEnv();
    renderer.compile(scene, camera);
    const V = [[500, 330, 560, 330], [662, 350, 700, 330], [60, 520, 130, 560], [900, 460, 960, 500], [1000, 250, 1060, 250], [500, 900, 560, 860], [720, 460, 720, 300], [-60, 250, -140, 300], [320, 990, 360, 1060]].map(v => [v[0], 3, v[1], v[2], 4, v[3]]);
    for (let k = 0; k < 3; k++) {
      const v = W.L.hill.villas.find(o => o.k === k);
      if (!v) continue;
      const F = villaFrame(v), at = (a, b, c, d) => { const p = F.W(a, b), q = F.W(c, d); V.push([p[0], v.y + 4, p[1], q[0], v.y + 2, q[1]]); };
      at(-12, v.end + 6, 0, v.end - 12); at(8, -12, 0, 8);
    }
    V.push([24, 3, 238, 42, 3, 218]);      // 名车馆门口
    renderer.setViewport(0, 0, 64, 36); G.rooms.warm(true); G.fleet.warm(true); G.dealer.warm(true); G.people.warm(true);
    G.shark.mesh.visible = true; G.shark.mesh.position.set(-90, 1, 270);
    for (const [x, y, z, lx, ly, lz] of V) {
      camera.position.set(x, y, z); camera.lookAt(lx, ly, lz);
      G.focus.x = x; G.focus.z = z; applySky();       // 阴影跟着过去，投影用的材质也一起编译
      updateFrustum();
      U.uCam.value.copy(camera.position);
      seaTo(camera.position);
      cullChunks(camera.position, scene.fog.far);
      renderer.render(scene, camera);
    }
    renderer.setViewport(0, 0, innerWidth, innerHeight); G.rooms.warm(false); G.fleet.warm(false); G.dealer.warm(false); G.people.warm(false);
    camera.position.copy(p0); camera.quaternion.copy(q0);
    G.shark.reset();
    G.focus.x = f0.x; G.focus.z = f0.z; applySky();
  };
  warmUp();
  G.rooms.load(); G.dealer.load();      // 店铺的房间、名车馆在后台载入
  // 枪声的波形、还没出现过的车型趁空闲先准备好，免得第一次遇到时卡一下
  const rest = Object.keys(VT), guns = WAVES.slice(), prep = () => { const w = guns.shift(), k = w ? '' : rest.pop(); if (w) makeWave(w); else if (k) { const m = carModel(k, VT[k]); prepSeat(m, VT[k].style); prepRay(m); } if (w || k) setTimeout(prep, w ? 120 : 250); };
  setTimeout(prep, 1200);
  last = performance.now();
  requestAnimationFrame(frame);
  // 测试用：不画画面，直接把模拟往前推 dt 秒（自动化测试检查车流、行人用）
  G.__visuals = visuals; G.__seaTo = seaTo;
  G.__step = (dt, inp) => step(dt, inp ? Object.assign({}, NEUTRAL, inp) : NEUTRAL);
  startBtn.disabled = false;
  startBtn.textContent = '进入晚霞湾';
  document.body.classList.add('ready');
}

const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready(start);
else start((hot && hot.data) || {});
