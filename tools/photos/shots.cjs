// 每一组照片的机位。name 是文件名；code 在页面里跑（摆好东西、定好时间），返回 [x,y,z, 看向 x,y,z, 视角]；不返回就用 cam。
const J = JSON.stringify;

// ---------- 车：停在名车馆的转盘上 ----------
const cars = {
  list: async run => {
    const L = await run(`const { CARS } = await import('/js/dealer.js'), { paintsOf } = await import('/js/vehicles.js'); G.time = 14; at(24.5, 226.5, Math.PI / 2); vis(60); return CARS.map(([k]) => [k, paintsOf(k)]).flatMap(([k, P]) => P.map((c, i) => [k, i, c]));`);
    return L.map(([k, i, c]) => ({ name: `car-${k}-${i}`, code: `
      const { HALL } = await import('/js/dealersite.js'), { toWorld } = await import('/js/indoor.js'), HUB = toWorld(HALL, ...HALL.hub), A = 0.30, D = G.dealer; at(HUB[0] - 9, HUB[1] + 9, 1.57);
      D.setHub('${k}', ${c}); vis(4); D.rot = Math.atan2(-Math.cos(A), Math.sin(A)) + 0.66; D.hub.h = D.rot; D.goal = null; D.drag = 0; D.view(0, G.camera);
      const L = D.hub.t.len, d = 3.2 + L * 0.66, y = HALL.base + 0.02; return [HUB[0] - Math.cos(A) * d, y + 1.30, HUB[1] + Math.sin(A) * d, HUB[0], y + 0.62, HUB[1], 36];` }));
  },
};

// ---------- 船：停在金沙滩外面的海上，傍晚的太阳照着 ----------
// 机位：船头方向偏多少、离多远（船长的倍数）、多高、看多高、视角
const BOAT = {
  jetski: [0.75, 1.05, 1.15, 0.45, 40], dinghy: [0.75, 1.05, 1.6, 0.35, 40], runabout: [0.70, 1.02, 1.9, 0.5, 40], classic: [0.72, 1.02, 2.0, 0.5, 40], console: [0.72, 1.02, 2.6, 1.0, 40], gofast: [0.60, 0.92, 2.5, 0.7, 40],
  sailer: [0.85, 1.42, 2.4, 6.0, 60], trawler: [0.75, 1.16, 3.4, 2.8, 44], cruiser: [0.70, 1.02, 3.4, 1.9, 40], superyacht: [0.62, 0.98, 8.0, 5.2, 40],
};
const boats = {
  list: async run => {
    const L = await run(`const { BT } = await import('/js/boats.js'); G.time = 15.6; return ${J(Object.keys(BOAT))}.flatMap(k => BT[k].p.map((_, i) => [k, i, BT[k].len]));`);
    return L.map(([k, i, len]) => { const [a, d, y, ly, fov] = BOAT[k]; return { name: `boat-${k}-${i}`, code: `
      if (window.__b) G.fleet.remove(window.__b); const X = ${k === 'superyacht' ? -340 : -300}, Z = 330, az = -Math.PI / 2 - 0.25, h = az - ${a}; at(X - 30, Z, 0, -1); G.player.swim = true;
      window.__b = G.fleet.add('${k}', X, Z, h, { paint: ${i}, kind: 'traffic' }); vis(30); const D = ${len} * ${d} + 1.2, b = window.__b; b.h = h;
      return [X + Math.sin(az) * D, -1.2 + ${y}, Z + Math.cos(az) * D, X, -1.2 + ${ly}, Z, ${fov}];` }; });
  },
};

// ---------- 房子：外面一张，屋里三张。屋里的机位是房间坐标：X 沿墙、Y 离窗多远、Z 离地多高 ----------
const HOME = {
  studio: { h: 16.6, out: [578, 4.2, 776, 617, 11, 806, 60], in: [[1.0, 4.0, 1.55, 5.6, 1.4, 0.95, 66], [6.4, 0.9, 1.6, 1.2, 4.6, 0.95, 66], [2.9, 3.9, 1.5, 4.3, 6.2, 1.2, 64]] },
  beach: { h: 16.6, out: [-14, 7, 512, 22, 13, 538, 58], in: [[5.3, 5.6, 1.5, 1.6, 0.6, 1.05, 66], [0.8, 1.0, 1.55, 5.0, 5.4, 0.9, 66], [8.7, 1.5, 1.55, 6.9, 6.4, 0.85, 66]] },
  loft: { h: 17.7, ih: 19.4, out: [462, 13, 742, 424, 17, 684, 56], in: [[10.8, 4.2, 1.7, 3.0, 2.0, 1.1, 68], [0.8, 5.4, 1.7, 8.0, 1.2, 1.2, 68], [8.35, 4.9, 1.65, 11.2, 8.4, 0.8, 68]] },
  house: { h: 9, out: [773, 2.8, 771, 789, 2.8, 752, 56], in: [[8.9, 1.0, 1.5, 1.2, 3.8, 1.0, 66], [1.0, 1.0, 1.55, 7.4, 6.2, 1.0, 66], [4.7, 5.6, 1.6, 1.6, 6.6, 0.8, 62]] },
  sky: { h: 16.4, out: [470, 30, 330, 424, 58, 232, 52], in: [[5.4, 5.9, 1.6, 2.2, 0.6, 1.1, 68], [0.8, 0.9, 1.6, 5.6, 5.2, 1.0, 68], [9.4, 1.5, 1.6, 8.0, 6.6, 0.9, 64]] },
  cliff: { h: 17.2, out: [-48, 21, -150, -20, 7, -122, 54], in: [[5.5, 8.6, 1.65, 7.2, 0.6, 1.2, 68], [1.2, 1.2, 1.6, 9.5, 7.6, 1.0, 68], [13.0, 1.6, 1.6, 11.4, 8.6, 0.9, 64]] },
  ridge: { h: 17.9, ih: 20.6, out: [384, 76, -276, 352, 55, -307, 52], in: [[5.5, 8.6, 1.65, 7.2, 0.6, 1.2, 68], [1.2, 1.2, 1.6, 9.5, 7.6, 1.0, 68], [13.0, 1.6, 1.6, 11.4, 8.6, 0.9, 64]] },
  pent: { h: 18.2, out: [300, 72, 392, 373, 82, 290, 52], in: [[5.4, 8.9, 1.65, 6.6, 0.6, 1.2, 70], [1.0, 1.0, 1.65, 9.4, 7.0, 1.0, 68], [14.7, 1.8, 1.6, 12.9, 8.8, 0.9, 64]] },
};
const homes = {
  list: async () => Object.entries(HOME).flatMap(([id, q]) => [
    { name: `home-${id}-0`, code: `const h = G.estate.by['${id}']; G.estate.drop(); G.time = ${q.h}; at(${q.out[0]}, ${q.out[2]}, 0); vis(40); const o = ${J(q.out)}; if (${q.rel ? 1 : 0}) return o; return o;` },
    ...q.in.map((c, i) => ({ name: `home-${id}-${i + 1}`, code: `
      const { toWorld } = await import('/js/indoor.js'), h = G.estate.by['${id}'], c = ${J(c)}; G.time = ${q.ih || q.h};
      if (G.estate.at !== h) { G.estate.drop(); at(h.out.x, h.out.z, 0, h.out.y); vis(4); G.estate.enter(h, true); for (let i = 0; i < 200 && !(G.estate.at === h && !G.estate.trip); i++) { vis(3); await new Promise(r => setTimeout(r, 30)); } vis(30); }
      G.time = ${q.ih || q.h}; vis(6); const [x, z] = toWorld(h, c[0], c[1]), [u, v] = toWorld(h, c[3], c[4]); return [x, h.base + c[2], z, u, h.base + c[5], v, c[6]];` })),
  ]),
};

// ---------- 小生意 ----------
const shopCam = (d, side = 0) => `
  const L = G.W.L.fronts.filter(o => ${J(d)}.includes(o.d)); L.sort((a, b) => Math.hypot(a.b.x - 500, a.b.z - 400) - Math.hypot(b.b.x - 500, b.b.z - 400));
  const { frontPt } = await import('/js/shops.js'); const q = L[${side}], c = q.a0 + q.sw / 2, [x, z] = frontPt(q.b, q.fid, c, 5.6), [u, v] = frontPt(q.b, q.fid, c, -0.5), [nx, nz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][q.fid];
  at(x + nx * 2, z + nz * 2, 0); vis(60); for (const o of G.cars) if (Math.hypot(o.x - u, o.z - v) < 16) o.x += 900; vis(10); return [x - nz * 1.9, 1.8, z + nx * 1.9, u, 2.0, v, 60];`;
const biz = {
  list: async () => [
    { name: 'biz-wash', code: 'G.time = 11;' + shopCam([5], 2) }, { name: 'biz-mart', code: 'G.time = 20.4;' + shopCam([1]) }, { name: 'biz-cafe', code: 'G.time = 9;' + shopCam([0]) },
    { name: 'biz-diner', code: 'G.time = 19.6;' + shopCam([13]) }, { name: 'biz-bar', code: 'G.time = 21.5;' + shopCam([31], 5) },
    { name: 'biz-wheel', code: 'G.time = 17.7; at(-90, 552, -1.57); vis(40); return [-118, 4.5, 596, -176, 17, 552, 56];' },
    { name: 'biz-port', code: 'G.time = 16.5; at(405, 994, 0); vis(40); return [388, 5.5, 988, 420, 1.5, 1004, 56];' },
  ],
};

// ---------- 打车去的地方、手机壁纸 ----------
const P = (name, h, x, z, cam) => ({ name: 'to-' + name, code: `G.time = ${h}; at(${x}, ${z}, 0); vis(50); return ${J(cam)};` });
const places = {
  list: async () => [
    P('pier', 17.6, -60, 552, [-40, 4, 590, -150, 12, 552, 58]), P('downtown', 17.3, 460, 300, [500, 16, 330, 400, 50, 250, 62]), P('lookout', 18.0, 300, -330, [330, 78, -330, 420, 40, 60, 60]),
    P('port', 9, 420, 860, [380, 14, 880, 470, 16, 960, 60]), P('suburb', 9.5, 800, 740, [764, 9, 776, 800, 3, 730, 60]), P('marina', 17.2, -60, 200, [-76, 7, 214, -190, 3, 196, 58]),
    P('dealer', 20.4, 10, 230, [6, 2.4, 214, 40, 3.4, 228, 62]), P('river', 17, 800, 1000, [786, 7, 1000, 806, 0, 1070, 60]), P('jet', 15.5, -60, 440, [-52, 3.4, 450, -90, 0, 438, 58]),
  ],
};
const wall = {
  list: async () => [
    { name: 'wall-0', code: 'G.time = 18.75; at(-60, 330, -1.57); vis(60); return [-20, 26, 700, -130, 14, 420, 62];' },
    { name: 'wall-1', code: 'G.time = 19.9; at(250, 430, 0); vis(60); return [250, 60, 520, 420, 62, 250, 60];' },
    { name: 'wall-2', code: 'G.time = 17.6; at(-130, 640, 0); vis(60); return [-96, 3.0, 668, -190, 12, 540, 60];' },
  ],
};
// ---------- 剧情：潮爷和大飞的合影，站在「夜潮号」船尾；晚霞日报第二幕用的三张（七号仓的火、傍晚的「夜潮号」、水面上的鳍） ----------
const story = {
  list: async () => [{ name: 'story-duo', code: `
    const { Plate } = await import('/js/act.js'), { CAST } = await import('/js/people/looks.js'), { Char } = await import('/js/people.js'), { fromBoat } = await import('/js/deck.js');
    G.time = 17.15; const X = -340, Z = 330, h = 1.15; at(X - 60, Z, 0, -1); G.player.swim = true;
    const b = G.fleet.add('superyacht', X, Z, h, { paint: 1, kind: 'traffic', lit: 1 }); vis(6); b.h = h; new Plate(G, b, '夜潮号');
    const put = (look, x, z, a) => { const c = new Char(look, 'giver'), w = fromBoat(b, x, z, { x: 0, z: 0 }); G.people.alloc(c); G.chars.push(c); c.place(w.x, w.z, h + Math.PI + a); c.y = b.y + 0.73; c.state = 'idle'; return c; };
    const p = put(CAST.chao, 0.30, -22.6, 0.22), q = put(CAST.boss, -0.33, -22.5, -0.3); vis(40); b.h = h; for (const [c, x, z] of [[p, 0.30, -22.6], [q, -0.33, -22.5]]) { const w = fromBoat(b, x, z, { x: 0, z: 0 }); c.x = w.x; c.z = w.z; c.y = b.y + 0.73; }
    const A = fromBoat(b, 0.62, -26.9, { x: 0, z: 0 }), L = fromBoat(b, 0, -21, { x: 0, z: 0 }); return [A.x, b.y + 2.55, A.z, L.x, b.y + 2.28, L.z, 40];` },
  { name: 'news-fire', code: `
    const { Pile, Act } = await import('/js/act.js'), A = { G, char: Act.prototype.char }, X = 310, Z = 899; G.time = 2.2; at(X - 40, Z - 30, 0.8); vis(40);
    const L = [new Pile(A, X - 15, Z - 5), new Pile(A, X + 13, Z - 8, true), new Pile(A, X + 3, Z + 15)]; for (const q of L) { q.blow(); G.arms.S && 0; } for (let i = 0; i < 260; i++) { for (const q of L) { q.t = 0; q.update(1 / 20); q.update(1 / 20); } vis(1); }
    return [X - 25, 1.7, Z - 13, X + 5, 3.9, Z + 3, 46];` },
  { name: 'news-tide', code: `
    const { Plate } = await import('/js/act.js'), { fromBoat } = await import('/js/deck.js'), X = -600, Z = 700, h = -1.884; G.time = 18.1; at(X + 90, Z, 0, -1); G.player.swim = true;
    const b = G.fleet.add('superyacht', X, Z, h, { paint: 1, kind: 'traffic', lit: 1 }); vis(30); b.h = h; new Plate(G, b, '夜潮号');
    const A = fromBoat(b, 15, -43, { x: 0, z: 0 }), L = fromBoat(b, 0, -9, { x: 0, z: 0 }); return [A.x, b.y + 4.6, A.z, L.x, b.y + 5.6, L.z, 44];` },
  { name: 'news-fin', code: `
    const { waterAt } = await import('/js/sea.js'), X = -500, Z = 330, ux = -0.987, uz = 0.16, k = 3; G.time = 18.3; at(X + 40, Z, 0, -1); G.player.swim = true; let t = 0;
    G.shark.play((dt, s) => { t += dt; const d = 26, e = -9 + t * 5; s.v = 7; s.h = Math.atan2(0.16, 0.987); s.x = X + ux * d + 0.16 * e; s.z = Z + uz * d + 0.987 * e; s.y = waterAt(s.x, s.z) - k * 0.5; s.pitch = 0; s.jaw = 0; s.bank = 0; G.wake.emit(s.x - 0.4, s.z - 2.5, 0.8, 2.8, 2.6, 0.55); }, k); vis(96);
    return [X, 1.0, Z, X + ux * 26, 0.55, Z + uz * 26, 40];` }],
};

exports.SETS = { cars, boats, homes, biz, places, wall, story };
