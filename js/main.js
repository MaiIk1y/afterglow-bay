// 主程序：场景与灯光、各系统装配、游戏循环、昼夜、通缉、死亡与被捕、存档
import { U, skyMat, glowMat } from './materials.js';
import { buildWorld, districtAt, losBlocked } from './world.js';
import { Car, Wheels, collideCars, flashPolice, VT, respray } from './vehicles.js';
import { People, PedManager, updatePed, carCharCollisions, knockDown, flee } from './people.js';
import { Traffic } from './ai.js';
import { FX } from './fx.js';
import { Sfx } from './audio.js';
import { Input } from './input.js';
import { HUD } from './hud.js';
import { Missions } from './missions.js';
import { Nav } from './nav.js';
import { Player, CamRig, ejectChar } from './player.js';
import { clamp, damp, smoothstep, d2, dist, rand, pick, fmtMoney } from './util.js';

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
};
const NEUTRAL = {
  mx: 0, my: 0, thr: 0, steer: 0, sprint: false, jump: false, hb: false, lookX: 0, lookY: 0,
  jumpEdge: false, enter: false, action: false, horn: false, map: false, pause: false, cam: false, time: false,
};
const PARK_MIX = ['pebble', 'pebble', 'lumen', 'lumen', 'lumen', 'thunder', 'kestrel', 'mule', 'mule', 'hauler', 'taxi'];

// 一天的关键帧：时刻、天顶、地平线、日光色、日光强度、天光、地面反光、天光强度、夜晚程度
const KF = [
  [0, 0x070b1d, 0x1b2244, 0x8090c0, 0.28, 0x34406a, 0x1a1814, 0.55, 1],
  [4.8, 0x0b1230, 0x2a3058, 0x8a92c4, 0.3, 0x3a4470, 0x1c1a18, 0.55, 0.9],
  [5.8, 0x2b3f7a, 0xf0a383, 0xffb38a, 0.55, 0x8a8fb0, 0x4a3a30, 0.6, 0.45],
  [7, 0x4f93d8, 0xd5e6ef, 0xffe2c0, 0.88, 0xbfd8f0, 0x6a5a48, 0.7, 0],
  [12, 0x3a86e0, 0xc2e1f4, 0xfff6e8, 0.95, 0xc8e0f4, 0x707060, 0.68, 0],
  [16.3, 0x4b88cf, 0xf1d8b2, 0xffdfae, 0.92, 0xc8d8e8, 0x7a6450, 0.7, 0],
  [17.4, 0x5677b5, 0xffb780, 0xffb46e, 0.95, 0xb8b8d0, 0x7a5a44, 0.66, 0],
  [18.2, 0x3e4a8c, 0xff8a5c, 0xff8f55, 0.7, 0x9a8fb8, 0x6a4a3c, 0.6, 0.2],
  [19, 0x1d2458, 0xb85a78, 0xd07080, 0.4, 0x5a5a8a, 0x3a2a30, 0.56, 0.65],
  [20, 0x0b1030, 0x2b2a55, 0x8090c0, 0.28, 0x3a4470, 0x1c1a18, 0.55, 1],
  [24, 0x070b1d, 0x1b2244, 0x8090c0, 0.28, 0x34406a, 0x1a1814, 0.55, 1],
].map(k => ({ t: k[0], top: new T.Color(k[1]), hor: new T.Color(k[2]), sun: new T.Color(k[3]), sunI: k[4], hs: new T.Color(k[5]), hg: new T.Color(k[6]), hemiI: k[7], night: k[8] }));

function defaultSave() { return { money: 500, done: {}, best: {}, ach: {}, quality: null, sound: true, damage: 'normal' }; }
function loadSave() {
  const s = defaultSave();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      if (Number.isFinite(raw.money)) s.money = Math.max(0, raw.money);
      for (const k of ['done', 'best', 'ach']) if (raw[k] && typeof raw[k] === 'object') s[k] = raw[k];
      if (raw.quality === 'high' || raw.quality === 'low') s.quality = raw.quality;
      if (typeof raw.sound === 'boolean') s.sound = raw.sound;
      if (raw.damage === 'low' || raw.damage === 'normal') s.damage = raw.damage;
    }
  } catch (e) { /* 无法读取存档时从头开始 */ }
  return s;
}

function start(hot) {
  try { boot(hot || {}); }
  catch (e) {
    console.error(e);
    const b = $('startBtn');
    if (b) { b.disabled = true; b.textContent = '启动失败：' + ((e && e.message) || e); }
  }
}

function boot(hot) {
  const save = loadSave();
  if (hot.save && typeof hot.save === 'object') Object.assign(save, hot.save);
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (touch) document.body.classList.add('touch');
  let qName = save.quality || (touch || Math.min(innerWidth, innerHeight) < 560 ? 'low' : 'high');
  let q = Q[qName];

  // ---------- 渲染器、场景、灯光 ----------
  const canvas = $('gl');
  const renderer = new T.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' });
  const DPR = window.devicePixelRatio || 1;
  let prMax = Math.min(DPR, q.prCap || q.pr), pr = Math.min(DPR, q.pr);
  renderer.setPixelRatio(pr);
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = q.shadows;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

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
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const skyM = skyMat();
  const sky = new T.Mesh(new T.SphereGeometry(1500, 32, 16), skyM);
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky);

  const W = buildWorld(scene, qName);

  // ---------- 全局状态 ----------
  const G = {
    scene, camera, renderer, W, cars: [], chars: [],
    state: 'title', paused: false, mapOpen: false,
    save, time: Number.isFinite(hot.time) ? hot.time : 17.33, clock: 0,
    wanted: 0, policeSeen: false, alertT: 0, seeT: 0, evade: 0, bustT: 0, maxStars: 0,
    lastKnown: { x: 0, z: 0 }, playerPos: { x: 0, y: 0, z: 0 }, playerVel: { x: 0, z: 0 }, focus: { x: 0, z: 0 },
    playerHP: 100, lastHurt: -99, hurtFlash: 0, shake: 0, ramCool: 0,
    playerCar: null, lastCar: null, prompt: '', raceHold: false, inp: NEUTRAL, deathT: 0, fee: 0,
  };
  window.__game = G;
  G.sfx = new Sfx();
  G.sfx.on = save.sound !== false;
  G.input = new Input(canvas, $('touch'));
  if (touch) G.input.touchMode = true;
  G.people = new People(scene, 170);
  G.fx = new FX(scene);
  G.wheels = new Wheels(scene, 560);
  G.peds = new PedManager(G);
  G.traffic = new Traffic(G);
  G.cam = new CamRig(G, camera);
  G.pc = new Player(G);
  G.player = G.pc.ch;

  // 路边停着的车（含警局门口的警车、起点旁的车）
  const S = W.places.start;
  const startSpot = W.parking.find(p => p.start);
  for (const sp of W.parking) {
    if (!sp.start && startSpot && d2(sp.x, sp.z, startSpot.x, startSpot.z) < 49) continue;
    const type = sp.police ? 'police' : sp.start ? 'thunder' : pick(PARK_MIX);
    const car = new Car(scene, type, sp.start ? 0xff6a4d : undefined);
    car.reset(sp.x, sp.z, sp.h);
    car.kind = 'parked';
    G.cars.push(car);
  }
  G.missions = new Missions(G);
  G.nav = new Nav(G);
  G.hud = new HUD(G);

  // 夜里的车灯照地
  const HL_MAX = 44;
  const headlights = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), glowMat(U.uNight), HL_MAX);
  headlights.frustumCulled = false;
  const hlC = new T.Color(0.62, 0.55, 0.42);
  for (let i = 0; i < HL_MAX; i++) headlights.setColorAt(i, hlC);
  headlights.count = 0;
  scene.add(headlights);
  const hlObj = new T.Object3D();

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
      localStorage.setItem(KEY, JSON.stringify({ money: G.save.money, done: G.save.done, best: G.save.best, ach: G.save.ach, quality: G.save.quality, sound: G.save.sound, damage: G.save.damage }));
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
    if (G.lastCar === car) G.lastCar = null;
  };

  // ---------- 通缉 ----------
  const policeNear = (p, R) => {
    for (const c of G.cars) {
      if (!c.ai || !c.ai.police || c.dead) continue;
      const dd = d2(c.x, c.z, p.x, p.z);
      if (dd < R * R && (dd < 144 || !losBlocked(c.x, c.z, p.x, p.z))) return true;
    }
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
      G.lastKnown.x = G.playerPos.x; G.lastKnown.z = G.playerPos.z;
    }
    if (a < 1) { G.policeSeen = false; G.evade = 0; }
  };
  G.crime = type => {
    if (G.state !== 'play') return;
    const p = G.playerPos, near = policeNear(p, 50);
    const add = { hitped: near ? 1 : 0.35, hitcop: 1.2, jackcop: 1.2, carjack: near ? 1 : 0, stealcop: 1, ramcop: G.wanted < 1 ? 1 : 0.25, explode: near ? 1.5 : 1 }[type] || 0;
    if (add <= 0) return;
    const before = Math.floor(G.wanted);
    G.setWanted(Math.min(5, G.wanted + add));
    if (G.wanted >= 1) {
      G.alertT = Math.max(G.alertT, before >= 1 ? 2 : 3);
      G.lastKnown.x = p.x; G.lastKnown.z = p.z; G.policeSeen = true; G.evade = 0;
    }
  };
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
    if (G.policeSeen) { G.lastKnown.x = p.x; G.lastKnown.z = p.z; G.evade = 0; }
    else {
      G.evade += dt;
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
    let near = false;
    if (G.playerCar) {
      if (G.playerCar.speed < 1.5) {
        for (const c of G.cars) if (c.ai && c.ai.police && !c.dead && d2(c.x, c.z, p.x, p.z) < 36) { near = true; break; }
      }
      G.bustT = near ? G.bustT + dt : Math.max(0, G.bustT - dt * 2);
      if (G.bustT > 3.5) return busted();
    } else {
      for (const o of G.chars) if (o.kind === 'cop' && o.state === 'chase' && d2(o.x, o.z, p.x, p.z) < 1.8) { near = true; break; }
      G.bustT = near ? G.bustT + dt : Math.max(0, G.bustT - dt * 2);
      if (G.bustT > 1.8) return busted();
      for (const c of G.cars) if (c.ai && c.ai.police && !c.dead && c.speed < 3 && d2(c.x, c.z, p.x, p.z) < 256) G.traffic.dropOfficer(c);
    }
    if (G.bustT > 0.15) G.prompt = G.playerCar ? '被警车堵住了！快开走！' : '警察要抓住你了！快跑！';
  };

  // ---------- 受伤、死亡、被捕、重生 ----------
  G.hurt = d => {
    if (G.state !== 'play' || d <= 0) return;
    G.playerHP = Math.max(0, G.playerHP - d);
    G.lastHurt = G.clock;
    G.hurtFlash = Math.min(1, G.hurtFlash + d / 35);
    if (G.playerHP <= 0) wasted();
  };
  function endRun(kind, title, sub, color) {
    G.state = kind; G.deathT = 3.4; G.bustT = 0;
    if (G.missions.active) G.missions.cancel();
    G.hud.banner(title, sub, color, 3.2);
    G.sfx.fail();
  }
  function wasted() {
    if (G.playerCar && G.playerCar.exploded) G.pc.exit(true);
    if (!G.playerCar && G.player.state !== 'down') knockDown(G.player, 0, 0, 1.5, 9);
    G.fee = Math.min(G.save.money, 200);
    endRun('wasted', '你倒下了', `醒来时已在晚霞医院 · 医药费 ${fmtMoney(G.fee)}`, '#ff6a4d');
  }
  function busted() {
    G.fee = Math.min(G.save.money, 100 + Math.floor(G.wanted) * 150);
    if (G.playerCar) G.playerCar.ctl.hb = true;
    endRun('busted', '被捕了', `交了罚款 ${fmtMoney(G.fee)}，从警察局出来`, '#3b6bff');
  }
  function respawn() {
    const kind = G.state;
    const pl = kind === 'busted' ? W.places.police : W.places.hospital;
    if (G.playerCar) G.pc.exit(true);
    G.pc.spawn(pl.x, pl.z, pl.h);
    G.player.y = 0.15;
    G.addMoney(-G.fee);
    G.playerHP = 100; G.hurtFlash = 0;
    G.setWanted(0); G.maxStars = 0;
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
      a.damage((v - 4) * 2.4 / Math.sqrt(a.t.mass), G);
      b.damage((v - 4) * 2.4 / Math.sqrt(b.t.mass), G);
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
  G.onCharHit = (ch, car, sp) => {
    if (camDist(ch.x, ch.z) < 60) G.sfx.thud();
    if (ch === G.player) { G.hurt(sp * 2.4); return; }
    if (car === G.playerCar) G.crime(ch.kind === 'cop' ? 'hitcop' : 'hitped');
    for (const o of G.chars) if (o.kind === 'ped' && o !== ch && d2(o.x, o.z, ch.x, ch.z) < 400) flee(o, ch.x, ch.z, rand(4, 7));
  };
  G.onWrecked = car => {
    const d = car.driver;
    if (d && d !== G.player) ejectChar(d, car, false);
    if (car === G.playerCar) G.hud.toast('车着火了，快下车！', 'warn');
  };
  G.onExplode = car => {
    const x = car.x, y = car.y, z = car.z, dc = camDist(x, z);
    G.fx.explosion(x, y, z);
    if (dc < 260) G.sfx.boom();
    G.shake = Math.min(2, G.shake + Math.max(0, 1.6 - dc / 30));
    car.makeWreck();
    car.siren = false;
    if (car.kind !== 'mission') car.kind = 'wreck';
    const byPlayer = car === G.lastCar || (car.hitByPlayer && G.clock - car.hitByPlayer < 30);
    if (car === G.playerCar) { G.pc.exit(true); G.hurt(999); }
    for (const ch of G.chars) {
      if (ch.state === 'seated') continue;
      const dd = dist(ch.x, ch.z, x, z);
      if (dd > 8) continue;
      const k = 1 - dd / 8, nx = (ch.x - x) / (dd || 1), nz = (ch.z - z) / (dd || 1);
      if (ch === G.player) { if (G.state === 'play') G.hurt(75 * k); if (G.state !== 'play' && ch.state !== 'down') continue; }
      knockDown(ch, nx * 9 * k, nz * 9 * k, 4 + 5 * k, ch === G.player ? 1.4 : 2.6);
    }
    for (const c of G.cars) {
      if (c === car || !c.active) continue;
      const dd = dist(c.x, c.z, x, z);
      if (dd > 9) continue;
      const k = 1 - dd / 9, nx = (c.x - x) / (dd || 1), nz = (c.z - z) / (dd || 1);
      c.wake();
      c.vx += (nx * 10 * k) / c.t.mass; c.vz += (nz * 10 * k) / c.t.mass;
      c.av += (Math.random() - 0.5) * 3 * k;
      c.damage(65 * k, G);
    }
    if (byPlayer && G.state === 'play' && dist(x, z, G.playerPos.x, G.playerPos.z) < 90) G.crime('explode');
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
  G.onHonk = car => { if (camDist(car.x, car.z) < 35) G.sfx.horn(); };
  G.onScream = () => {};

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
    renderer.shadowMap.enabled = q.shadows;
    sun.castShadow = q.shadows;
    sun.shadow.mapSize.set(q.map, q.map);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
    prMax = Math.min(DPR, q.prCap || q.pr); pr = Math.min(DPR, q.pr);
    scene.fog.far = q.fog; U.fogFar.value = q.fog;
    resize();
    $('qualBtn').textContent = '画质：' + (name === 'high' ? '高' : '低');
    G.persist();
  };

  // ---------- 昼夜 ----------
  const sunDir = new T.Vector3(), lightDir = new T.Vector3();
  const cTop = new T.Color(), cHor = new T.Color(), cSun = new T.Color(), cHs = new T.Color(), cHg = new T.Color(), cFog = new T.Color();
  const lampOff = new T.Color(0x8a8a80), lampOn = new T.Color(0xfff1c8);
  let night = 0;
  const applySky = () => {
    const t = ((G.time % 24) + 24) % 24;
    let i = 0;
    while (i < KF.length - 2 && KF[i + 1].t <= t) i++;
    const A = KF[i], B = KF[i + 1];
    let f = (t - A.t) / (B.t - A.t);
    f = f * f * (3 - 2 * f);
    cTop.copy(A.top).lerp(B.top, f); cHor.copy(A.hor).lerp(B.hor, f); cSun.copy(A.sun).lerp(B.sun, f);
    cHs.copy(A.hs).lerp(B.hs, f); cHg.copy(A.hg).lerp(B.hg, f);
    const sunI = A.sunI + (B.sunI - A.sunI) * f, hemiI = A.hemiI + (B.hemiI - A.hemiI) * f;
    night = A.night + (B.night - A.night) * f;
    const a = ((t - 5.6) / 13) * Math.PI;
    sunDir.set(Math.cos(a), Math.sin(a), 0.3).normalize();
    lightDir.copy(sunDir);
    if (lightDir.y < 0) lightDir.negate();
    const li = sunI * smoothstep(0, 0.12, Math.abs(sunDir.y));
    if (lightDir.y < 0.35) { const h = Math.hypot(lightDir.x, lightDir.z) || 1; lightDir.x *= 0.936 / h; lightDir.z *= 0.936 / h; lightDir.y = 0.35; }
    sun.color.copy(cSun); sun.intensity = li;
    hemi.color.copy(cHs); hemi.groundColor.copy(cHg); hemi.intensity = hemiI;
    const f0 = G.focus;
    sun.position.set(f0.x + lightDir.x * 200, lightDir.y * 200, f0.z + lightDir.z * 200);
    sun.target.position.set(f0.x, 0, f0.z);
    sun.target.updateMatrixWorld();
    cFog.copy(cHor).lerp(cTop, 0.25);
    scene.fog.color.copy(cFog);
    renderer.setClearColor(cFog);
    const su = skyM.uniforms;
    su.uTop.value.copy(cTop); su.uHor.value.copy(cHor); su.uBot.value.copy(cHor).multiplyScalar(0.55);
    su.uSun.value.copy(sunDir); su.uSunCol.value.copy(cSun);
    const wu = W.water.uniforms;
    wu.uSky.value.copy(cHor); wu.uSun.value.copy(sunDir); wu.uSunCol.value.copy(cSun); wu.uFog.value.copy(cFog);
    U.uNight.value = night;
    U.uLights.value = 0.25 + night;
    W.lampHeadMat.color.copy(lampOff).lerp(lampOn, night);
    for (const s of W.signMats) s.mat.emissiveIntensity = s.neon ? 0.3 + night * 1.1 : 0.12 + night * 0.75;
  };
  const advanceTime = (dt, fast) => {
    const t = G.time % 24, isNight = t >= 20 || t < 5;
    G.time = (G.time + (dt / (isNight ? 15 : 30)) * (fast ? 24 : 1)) % 24;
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
    U.uTime.value = G.clock;
    G.prompt = '';
    const play = G.state === 'play';
    const ctl = play ? st : NEUTRAL;
    G.inp = ctl;
    if (G.state !== 'title') G.pc.update(dt, ctl);
    syncPlayer();
    G.traffic.drive(dt);
    const n = dt > 1 / 50 ? 2 : 1, sdt = dt / n;
    for (let k = 0; k < n; k++) {
      for (const c of G.cars) c.update(sdt, G);
      collideCars(G.cars, G);
    }
    syncPlayer();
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
    G.missions.update(dt);
    G.nav.update(dt);
    if (G.state === 'play') {
      updateWanted(dt);
      // 快喷车行：喷漆、修车、清通缉
      const gz = W.places.garage, p = G.playerPos;
      if (G.playerCar && d2(p.x, p.z, gz.x, gz.z) < gz.r * gz.r) {
        G.prompt = `${G.touchHint('E')}喷漆换色、修好车、甩掉通缉（$300）`;
        if (ctl.action) {
          const car = G.playerCar;
          if (G.save.money < 300) G.hud.toast('钱不够，喷一次要 $300', 'warn');
          else if (G.wanted >= 1 && G.policeSeen) G.hud.toast('警察正盯着你，先甩开视线再来！', 'warn');
          else {
            G.addMoney(-300);
            car.setPaint(respray(car.type, car.paint));
            car.hp = car.t.hp;
            G.setWanted(0); G.maxStars = 0;
            G.sfx.cash();
            G.hud.toast('焕然一新！警察认不出这辆车了');
            const fd = $('fade'); fd.classList.add('flash'); setTimeout(() => fd.classList.remove('flash'), 350);
          }
        }
      }
      // 回血
      if (G.clock - G.lastHurt > 6 && G.playerHP < 100) G.playerHP = Math.min(100, G.playerHP + 5 * dt);
      if (G.playerCar && Math.abs(G.playerCar.vf) * 3.6 >= 200) G.achieve('speed200');
      areaT -= dt;
      if (areaT <= 0) { areaT = 0.5; G.hud.area(districtAt(p.x, p.z)); }
    }
    G.ramCool -= dt;
    G.shake = damp(G.shake, 0, 5, dt);
    G.hurtFlash = damp(G.hurtFlash, 0, 2.5, dt);
    G.focus.x = G.state === 'title' ? S.x : G.playerPos.x;
    G.focus.z = G.state === 'title' ? S.z : G.playerPos.z;
    G.peds.update(dt, Math.round(q.peds * (1 - night * 0.4)));
    G.traffic.update(dt, q.traffic);
    saveT -= dt;
    if (saveT < 0 && saveT > -1) { saveT = -2; G.persist(); }
  };

  const visuals = dt => {
    const cp = camera.position, far2 = (U.fogFar.value + 40) ** 2;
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
          if (sk && c === G.playerCar && Math.random() < dt * 20) G.fx.dust(c.x - s * hood, c.y, c.z - co * hood, 0.85, 0.85, 0.85, 1);
        }
      }
      if (night > 0.05 && hl < HL_MAX && !c.dead && (c.driver || c === G.playerCar) && dd < 160 * 160) {
        const L = c.t.len / 2 + 5;
        hlObj.position.set(c.x + s * L, c.y + 0.06, c.z + co * L);
        hlObj.rotation.set(0, c.h, 0);
        hlObj.scale.set(5.6, 1, 10.5);
        hlObj.updateMatrix();
        headlights.setMatrixAt(hl++, hlObj.matrix);
      }
    }
    headlights.count = hl;
    headlights.instanceMatrix.needsUpdate = true;
    flashPolice(G.clock, siren);
    G.wheels.update(G.cars, dt);
    G.people.render(G.chars);
    G.fx.update(dt);
    W.animate(dt, G.clock);
    sky.position.copy(cp);
    G.fx.setScale((innerHeight * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360)));
    const hurt = G.hurtFlash * 0.75 + (G.state === 'play' && G.playerHP < 30 ? 0.3 + 0.12 * Math.sin(G.clock * 6) : 0);
    $('hurt').style.opacity = hurt.toFixed(3);
  };

  const audio = () => {
    const pc = G.playerCar, cp = camera.position;
    let siren = 0, yelp = false;
    for (const c of G.cars) {
      if (!c.siren || c.dead) continue;
      const d = dist(c.x, c.z, cp.x, cp.z);
      siren = Math.max(siren, 1 - d / 160);
      if (d < 24) yelp = true;
    }
    let rpm = 0, thr = 0, skid = 0, wind = 0;
    if (pc) {
      const r = Math.abs(pc.vf) / pc.t.max, gr = Math.min(4.99, r * 5);
      thr = Math.abs(pc.ctl.thr);
      rpm = 0.12 + (gr - Math.floor(gr)) * 0.62 + Math.min(1, gr) * 0.12 + (pc.speed < 1 ? thr * 0.35 : 0);
      if (pc.grounded) skid = clamp((Math.abs(pc.slip) - 2.5) / 6, 0, 1) + (pc.ctl.hb && pc.speed > 4 ? 0.5 : 0);
      wind = clamp(pc.speed / 55, 0, 1);
    }
    G.sfx.frame({ inCar: !!pc && G.state !== 'title', throttle: thr, rpm, siren: G.state === 'title' ? siren * 0.3 : siren, yelp, skid: Math.min(1, skid), wind });
  };

  // ---------- 界面：开始、暂停、地图 ----------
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
      G.paused = true;
      toggleMap(false);
      $('pause').classList.add('show');
      G.input.unlock();
      G.persist();
    } else {
      G.paused = false;
      $('pause').classList.remove('show');
      $('resetBtn').textContent = '清除存档，重新开始';
      $('resetBtn').dataset.armed = '';
      G.input.tryLock();
      G.sfx.resume();
    }
  };
  G.input.onUnlock = () => { if (G.state !== 'title' && !G.paused && !G.mapOpen) pause(true); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.state !== 'title') pause(true); });
  const startBtn = $('startBtn');
  startBtn.addEventListener('click', () => {
    if (G.state !== 'title') return;
    G.sfx.init();
    G.sfx.setOn(G.save.sound !== false);
    document.body.classList.add('playing');
    $('title').classList.add('gone');
    G.state = 'play';
    G.input.enabled = true;
    G.input.tryLock();
    G.cam.yaw = G.player.h; G.cam.pitch = 0.3;
    G.cam.startBlend();
    G.hud.banner('晚霞湾', '地图上的彩色光柱是任务联系人。也可以随便找辆车兜风。', '#ff6a4d', 4.5);
    areaT = 0;
  });
  $('resumeBtn').addEventListener('click', () => pause(false));
  $('qualBtn').addEventListener('click', () => applyQuality(qName === 'high' ? 'low' : 'high'));
  $('soundBtn').addEventListener('click', () => {
    G.save.sound = !(G.save.sound !== false);
    G.sfx.init(); G.sfx.setOn(G.save.sound);
    $('soundBtn').textContent = '声音：' + (G.save.sound ? '开' : '关');
    G.persist();
  });
  $('resetBtn').addEventListener('click', e => {
    const b = e.currentTarget;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = '再点一次确认清除'; return; }
    const keepQ = G.save.quality, keepS = G.save.sound, keepD = G.save.damage;
    Object.assign(G.save, defaultSave(), { quality: keepQ, sound: keepS, damage: keepD });
    G.missions.cancel();
    G.nav.waypoint = null;
    if (G.playerCar) G.pc.exit(true);
    G.pc.spawn(S.x, S.z, S.h);
    G.setWanted(0); G.playerHP = 100;
    G.cam.yaw = S.h;
    G.persist();
    G.hud.toast('存档已清除');
    pause(false);
  });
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
  // 车辆受损：正常 / 低（只影响玩家正在开的车）
  const DMG = { normal: 0.55, low: 0.25 };
  const dmgText = () => { $('dmgBtn').textContent = '车辆受损：' + (G.save.damage === 'low' ? '低' : '正常'); };
  G.dmgMul = DMG[G.save.damage] || DMG.normal;
  dmgText();
  $('dmgBtn').addEventListener('click', () => {
    G.save.damage = G.save.damage === 'low' ? 'normal' : 'low';
    G.dmgMul = DMG[G.save.damage];
    dmgText();
    G.persist();
  });
  // 全屏：只能在点击里请求，页面框架不允许时隐藏按钮或提示
  const fullBtn = $('fullBtn');
  const fullText = () => { fullBtn.textContent = document.fullscreenElement ? '退出全屏' : '全屏'; };
  if (!document.fullscreenEnabled) fullBtn.style.display = 'none';
  fullBtn.addEventListener('click', () => {
    const fail = () => { fullBtn.textContent = '这里不能全屏，可以按 F11'; };
    try {
      if (document.fullscreenElement) { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); }
      else { const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(fail); }
    } catch (e) { fail(); }
  });
  document.addEventListener('fullscreenchange', fullText);
  // 桌面版（Electron）才有「退出游戏」
  if (window.desktop && window.desktop.quit) {
    const qb = $('quitBtn');
    qb.hidden = false;
    qb.addEventListener('click', () => { G.persist(); window.desktop.quit(); });
  }
  $('qualBtn').textContent = '画质：' + (qName === 'high' ? '高' : '低');
  $('soundBtn').textContent = '声音：' + (G.save.sound !== false ? '开' : '关');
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
    }
    const k = dt > 0 ? 1 - Math.exp(-2.5 * dt) : 1;
    voX += (tx - voX) * k; voY += (ty - voY) * k;
    if (Math.abs(voX) + Math.abs(voY) > 0.5) camera.setViewOffset(W, H, voX, voY, W, H);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();
  };
  let jumpLabel = '';
  let last = performance.now(), ftAcc = 0, ftN = 0;
  const frame = now => {
    requestAnimationFrame(frame);
    const rdt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const st = G.input.read();
    if (G.state === 'play' || G.paused) {
      if (st.pause) { if (G.mapOpen) toggleMap(false); else pause(!G.paused); }
      else if (st.map && !G.paused) toggleMap(!G.mapOpen);
    }
    const running = !G.paused && !G.mapOpen;
    const dying = G.state === 'busted' || G.state === 'wasted';
    if (running) {
      const dt = rdt * (dying ? 0.45 : 1);
      if (dt > 0) step(dt, st);
      advanceTime(rdt, st.time && G.state === 'play');
      if (dying) {
        G.deathT -= rdt;
        if (G.deathT < 0.7) $('fade').classList.add('on');
        if (G.deathT <= 0) respawn();
      }
    }
    applySky();
    if (G.state === 'title') G.cam.orbit(rdt, S.x, S.z);
    else if (running) G.cam.update(rdt, G.state === 'play' ? st : NEUTRAL, dying);
    viewOffset(rdt);
    updateFrustum();
    U.uCam.value.copy(camera.position);
    visuals(running ? rdt : 0);
    G.hud.update(rdt);
    audio();
    if (isTouchUI()) {
      const lbl = G.playerCar ? '手刹' : '跳';
      if (lbl !== jumpLabel) { jumpLabel = lbl; $('btnJump').textContent = lbl; }
    }
    renderer.render(scene, camera);
    // 帧率低时自动降低分辨率
    ftAcc += rdt; ftN++;
    if (ftAcc > 2.5) {
      const avg = ftAcc / ftN;
      if (avg > 1 / 38 && pr > 0.7) { pr = Math.max(0.7, pr - 0.15); resize(); }
      else if (avg < 1 / 56 && pr < prMax) { pr = Math.min(prMax, pr + 0.1); resize(); }
      ftAcc = 0; ftN = 0;
    }
  };
  requestAnimationFrame(frame);
  startBtn.disabled = false;
  startBtn.textContent = '进入晚霞湾';
  document.body.classList.add('ready');
}

const hot = window.claude && window.claude.hot;
if (hot && hot.ready) hot.ready(start);
else start((hot && hot.data) || {});
