// 按城市规划搭出道路网：不规则网格上的街道和大道、过河的桥、港口的路、东郊公路
import { RoadNet, setNet } from './roads.js';
import { XL, ZL, NX, NZ, PROFILE, CITY, hasV, hasH, isBridge } from './city.js';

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
  for (let j = 0; j <= NZ; j++) for (let i = 0; i < NX; i++) {
    if (hasH(i, j)) net.edge(at(i, j), at(i + 1, j), ZL[j].p, { name: ZL[j].name || '', axis: 'h', gi: i, gj: j, bridge: isBridge(i, j) });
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
  net.finalize();
  setNet(net);
  return net;
}
