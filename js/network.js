// 按城市规划搭出道路网：不规则网格上的街道和大道、过河的桥、港口的路、东郊公路、盘山路、高架快速路、清水河渠底的维修通道
import { RoadNet, setNet } from './roads.js';
import { XL, ZL, NX, NZ, PROFILE, CITY, hasV, hasH, isBridge } from './city.js';
import { HILL_ROADS, HILL, spline, profile } from './terrain.js';
import { addFreeway, FWY_SPLITS } from './freeway.js';
import { addChannel, CHAN_SPLITS } from './channel.js';

export function buildNet() {
  const net = new RoadNet();
  const ids = new Map();
  const at = (i, j) => {
    const k = i + ',' + j;
    if (!ids.has(k)) ids.set(k, net.node(XL[i].x, ZL[j].z, 0, { gi: i, gj: j }));
    return ids.get(k);
  };
  for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) {
    if (hasV(i, j)) net.edge(at(i, j), at(i, j + 1), XL[i].p, { name: XL[i].name || '', axis: 'v', gi: i, gj: j });
  }
  // 东西向的路：快速路和匝道落地的地方、河道维修坡道的路口在路中间切出丁字路口
  // （维修坡道口 drive：路面不断开、不画停止线，像路边开出去的一个车道口）
  const tees = new Map();
  for (let j = 0; j <= NZ; j++) for (let i = 0; i < NX; i++) {
    if (!hasH(i, j)) continue;
    const o = { name: ZL[j].name || '', axis: 'h', gi: i, gj: j, bridge: isBridge(i, j) };
    const k = i + ',' + j, splits = [];
    for (const x of FWY_SPLITS[k] || []) splits.push({ x, o: { tee: true } });
    for (const x of CHAN_SPLITS[k] || []) splits.push({ x, o: { tee: true, drive: true } });
    splits.sort((a, b) => a.x - b.x);
    let prev = at(i, j);
    for (const s of splits) {
      const n = net.node(s.x, ZL[j].z, 0, s.o);
      tees.set(s.x + ',' + ZL[j].z, n);
      net.edge(prev, n, ZL[j].p, o);
      prev = n;
    }
    net.edge(prev, at(i + 1, j), ZL[j].p, o);
  }
  // 东郊公路：晚霞大道出了东环大道继续往东，略带弯，到地图边上是个掉头的地方
  const jE = ZL.findIndex(l => l.name === '晚霞大道');
  const z = ZL[jE].z, x0 = XL[NX].x;
  const pts = [[x0, 0, z]];
  for (let x = x0 + 24; x < CITY.exitX - 10; x += 24) pts.push([x, 0, z - 9 * Math.sin(Math.min(1, (x - x0) / 120) * Math.PI / 2) * Math.min(1, (x - x0) / 120)]);
  const ex = CITY.exitX - 18, ez = pts[pts.length - 1][2];
  pts.push([ex, 0, ez]);
  const exit = net.node(ex, ez, 0, { exit: true });
  net.edge(at(NX, jE), exit, PROFILE.rural, { name: '东郊公路', pts });
  net.exit = exit;
  net.gridNode = (i, j) => ids.get(i + ',' + j);
  addHillRoads(net, at);
  addFreeway(net, (x, z) => tees.get(x + ',' + z));
  addChannel(net, (x, z) => tees.get(x + ',' + z));
  net.finalize();
  setNet(net);
  return net;
}

// 北部山区的盘山路：控制点连成样条，高度按地形取、限坡；路口和断头路附近放平
function addHillRoads(net, at) {
  const named = {};
  net.hillNodes = named;
  for (const R of HILL_ROADS) {
    const xz = spline(R.pts, 6);
    const end = ref => {
      if (ref.startsWith('grid ')) { const [i, j] = ref.slice(5).split(',').map(Number); return { id: at(i, j), y: 0 }; }
      if (named[ref] !== undefined) return { id: named[ref], y: net.nodes[named[ref]].y };
      return { id: null, name: ref, y: null };
    };
    const A = end(R.from), B = end(R.to);
    const pr = profile(xz, A.y, B.y, HILL.flatJ, R.end ? HILL.flatEnd : HILL.flatJ);
    const n = xz.length;
    if (A.id === null) A.id = named[A.name] = net.node(xz[0][0], xz[0][1], pr.y[0], { hill: A.name });
    if (B.id === null) B.id = named[B.name] = net.node(xz[n - 1][0], xz[n - 1][1], pr.y[n - 1], { hill: B.name });
    const pts = xz.map((p, i) => [p[0], pr.y[i], p[1]]);
    net.edge(A.id, B.id, PROFILE.hill, { name: R.name, pts, hill: true });
  }
}
