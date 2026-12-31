// 给手机网站拍照：在真的游戏里（高画质）按固定机位一张张拍，存成 png，再用 pack.py 缩小压成 js/photos/*.webp。
// 用法：node tools/photos/shoot.cjs <输出目录> <cars|boats|homes|biz|places|wall|story> [名字,名字…] [第几份/共几份]
//   需要 playwright 和它的 Chromium；three.js 用 THREE_JS 指定的文件，默认 desktop/node_modules 里那份
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../..'), { SETS } = require('./shots.cjs');
const THREE_JS = process.env.THREE_JS || path.join(ROOT, 'desktop/node_modules/three/build/three.min.js');
const [, , out, set, only = '', part = '1/1'] = process.argv;
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.webp': 'image/webp', '.png': 'image/png', '.css': 'text/css' };
const W = +(process.env.W || 1120), H = +(process.env.H || 700), Q = process.env.Q || 'high';

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = http.createServer((q, r) => {
    const f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0])).replace(/^\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  });
  await new Promise(k => srv.listen(0, '127.0.0.1', k));
  const url = `http://127.0.0.1:${srv.address().port}`, t0 = Date.now(), say = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1), ...a);
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H } }); p.setDefaultTimeout(110000);
  p.on('pageerror', e => say('PAGEERROR', e.message));
  await p.route('**/*', r => { const u = r.request().url(); if (u.includes('three.min.js')) return r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(THREE_JS) }); return u.startsWith(url) ? r.continue() : r.abort(); });
  const S = SETS[set], save = { quality: Q, weather: 'clear', money: 9e7, prop: { homes: ['studio', 'beach', 'loft', 'house', 'sky', 'cliff', 'ridge', 'pent'], biz: [], boats: [], last: '', acc: 0 } };
  await p.addInitScript(s => localStorage.setItem('afterglow-bay-v1', s), JSON.stringify(save));
  await p.goto(url + '/index.html'); await p.waitForSelector('#startBtn:not([disabled])');
  await p.evaluate(() => {
    const G = window.__game, r = G.renderer, rr = r.render.bind(r); G.__draw = 0; r.setPixelRatio = () => {};
    { const ss = r.setSize.bind(r); let done = ''; r.setSize = (w, h, f) => { if (done === w + 'x' + h) return; done = w + 'x' + h; ss(w, h, f); }; }
    r.render = (s, c) => { if (s !== G.scene) return rr(s, c); if (G.__draw > 0) { G.__draw--; rr(s, c); } };
  });
  await p.click('#startBtn'); await p.waitForFunction(() => window.__game && window.__game.player);
  await p.evaluate(() => {
    const G = window.__game; G.paused = true; document.querySelectorAll('#hud,#pause,.overlay').forEach(e => (e.style.display = 'none'));
    window.st = (n, inp, dt = 1 / 60) => { for (let i = 0; i < n; i++) { G.__step(dt, inp || {}); G.fx.update(dt); } };
    window.vis = (n = 10) => { const pn = performance.now; let fk = window.__fk || pn.call(performance); performance.now = () => fk; for (let i = 0; i < n; i++) { fk += 1000 / 60; G.__step(1 / 60, {}); G.cam.update(1 / 60, { lookX: 0, lookY: 0 }); G.camera.updateMatrixWorld(true); G.__seaTo(G.camera.position); G.__visuals(1 / 60); } performance.now = pn; window.__fk = Math.max(fk, pn.call(performance)); };
    window.at = (x, z, h = 0, y) => { if (G.playerCar) G.pc.exit(true); G.pc.spawn(x, z, h); if (y !== undefined) G.player.y = y; G.cam.yaw = h; };
    window.wait = async (ok, ms = 60000) => { const t = performance.now(); while (!ok() && performance.now() - t < ms) await new Promise(k => setTimeout(k, 100)); return !!ok(); };
  });
  const run = (code, arg) => p.evaluate(([code, arg]) => (new Function('G', 'arg', 'return (async()=>{' + code + '})()'))(window.__game, arg), [code, arg]);
  await run(`await wait(() => G.rooms.ready && G.dealer.ready); G.traffic.update = () => {}; G.peds.timer = 1e9; G.fleet.traffic = () => {}; G.player.hideBody = true; for (const c of G.peds.peds.slice()) if (c.kind === 'ped') G.peds.remove(c); vis(30);`);
  say('开局好');
  let L = await S.list(run); const [i, n] = part.split('/').map(Number);
  if (only) { const w = only.split(','); L = L.filter(s => w.some(k => ('-' + s.name + '-').includes('-' + k + '-'))); }
  L = L.filter((_, k) => k % n === i - 1);
  for (const s of L) {
    const cam = await run(s.code), c = Array.isArray(cam) ? cam : s.cam;
    await p.evaluate(async c => {
      const G = window.__game, C = G.camera; G.player.hideBody = true;
      C.fov = c[6] || 50; C.position.set(c[0], c[1], c[2]); C.lookAt(c[3], c[4], c[5]); C.updateProjectionMatrix(); C.updateMatrixWorld(true); G.__seaTo(C.position); G.__visuals(0);
      for (let i = 0; i < 40; i++) G.dealer.mirror(G.renderer, G.scene, C);
      G.__draw = 2; const t = performance.now(); while (G.__draw > 0 && performance.now() - t < 90000) await new Promise(r => setTimeout(r, 30));
    }, c);
    const f = path.join(out, s.name + '.png');
    for (let k = 0; k < 4; k++) { await p.screenshot({ path: f, timeout: 100000 }); if (fs.statSync(f).size > 60000) break; await p.evaluate(async () => { const G = window.__game; G.__draw = 2; const t = performance.now(); while (G.__draw > 0 && performance.now() - t < 60000) await new Promise(r => setTimeout(r, 30)); }); }
    say(s.name);
  }
  await b.close(); srv.close();
})().catch(e => { console.log('FAIL', String(e.stack || e).slice(0, 900)); process.exit(1); });
