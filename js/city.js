// 城市规划：不规则的道路网格（每条路的宽窄、车道数不同）、哪些路段不修（公园合并的大街区、河道两侧的断头路、
// 港口堆场）、每个街区的用途，以及地图边界。只有数据，没有渲染。
// 坐标：x 向东，z 向南（北 = −z），单位米。

// 道路断面：hw 半宽；lanes 每个方向各条车道中心到中线的距离（右侧通行）；park 路边停车的位置（0 = 不许停车）；
// edge 车道外侧白色边线的位置；v 速度等级（AI 的巡航速度乘它）
export const PROFILE = {
  street: { kind: 'street', hw: 8, lanes: [3.0], park: 6.5, edge: 5.2, v: 1 },
  avenue: { kind: 'avenue', hw: 11, lanes: [2.0, 5.4], park: 9.1, edge: 7.3, v: 1.15 },
  rural: { kind: 'rural', hw: 6, lanes: [2.0], park: 0, edge: 4.0, v: 1.45 },
  hill: { kind: 'hill', hw: 5.2, lanes: [1.8], park: 0, edge: 3.7, v: 0.85 },
  freeway: { kind: 'freeway', hw: 9.2, lanes: [2.6, 6.0], park: 0, edge: 7.9, v: 1.9 },
  ramp: { kind: 'ramp', hw: 4.4, lanes: [0], park: 0, edge: 1.9, v: 1.3, oneway: true },
  // 清水河渠底的维修通道（混凝土渠底本身，不画标线）
  channel: { kind: 'channel', hw: 3.0, lanes: [1.5], park: 0, edge: 2.4, v: 0.9 },
};
const S = PROFILE.street, A = PROFILE.avenue;

// 南北向道路（从西到东）和东西向道路（从北到南）
export const XL = [
  [0, A, '海滨大道'], [70, S], [134, S], [200, A, '中央大道'], [266, S], [330, S], [396, S], [462, A, '天际大道'],
  [528, S], [594, S], [660, A, '河西大道'], [760, A, '河东大道'], [836, S], [914, S], [992, S], [1070, S], [1146, A, '东环大道'],
].map(([x, p, name]) => ({ x, p, name }));
export const ZL = [
  [0, A, '山脚路'], [62, S], [126, S], [192, A, '北城大道'], [258, S], [322, S], [388, S], [454, A, '晚霞大道'],
  [518, S], [582, S], [646, A, '南城大道'], [710, S], [774, S], [840, A, '港口路'], [960, S, '码头路'],
].map(([z, p, name]) => ({ z, p, name }));
export const NX = XL.length - 1, NZ = ZL.length - 1;  // 街区列数、行数
export const RIVER_I = 10;                           // 河道占的那一列（河西大道和河东大道之间）
export const PORT_J = NZ - 1;                        // 最南一行是港口堆场

// 城市各处的边界
export const CITY = {
  x0: XL[0].x, x1: XL[NX].x, z0: ZL[0].z, z1: ZL[NZ].z,
  beachX: XL[0].x - XL[0].p.hw - 4,                  // 海滨大道西侧人行道外沿，再往西是沙滩
  eastX: XL[NX].x + XL[NX].p.hw + 4,                 // 东环大道东侧人行道外沿，再往东是郊外
  northZ: ZL[0].z - ZL[0].p.hw - 4,                  // 山脚路北侧人行道外沿，再往北是山
  portZ: ZL[PORT_J].z + ZL[PORT_J].p.hw,             // 港口路南边，再往南是港口
  quayZ: 995,                                         // 码头岸线（再往南是海）
  seaX: -66,                                          // 西海岸水线
  exitX: 1290,                                        // 东边出城的地方
};
// 河道：河西大道东侧人行道到河东大道西侧人行道之间
export const RIVER = {
  x0: XL[RIVER_I].x + XL[RIVER_I].p.hw + 4, x1: XL[RIVER_I + 1].x - XL[RIVER_I + 1].p.hw - 4,
  z0: CITY.z0 + ZL[0].p.hw + 4, z1: ZL[PORT_J].z - ZL[PORT_J].p.hw - 4,
};
// 河道里挖出来的混凝土排洪渠：两岸坡顶（栏杆）在 x0 / x1，坡脚在 t0 / t1，渠底比地面低 -y 米；
// 北头、南头各一道挡墙（z0 / z1），挡墙外面是平地（南头那块平地上是快速路落地的路堤）
const RCX = (XL[RIVER_I].x + XL[RIVER_I + 1].x) / 2;
export const CHANNEL = { cx: RCX, x0: RCX - 20, x1: RCX + 20, t0: RCX - 12.5, t1: RCX + 12.5, y: -5.5, z0: 20, z1: 780 };

// 不修的路段：v = 南北向（第 i 条竖线上，第 j 和 j+1 条横线之间），h = 东西向（第 j 条横线上，第 i 和 i+1 条竖线之间）
const CUT = new Set();
const cutV = (i, j) => CUT.add('v' + i + ',' + j), cutH = (i, j) => CUT.add('h' + i + ',' + j);
// 过河的桥只修在几条路上，其余东西向的路到河边就断了
const BRIDGE_J = new Set([0, 3, 5, 7, 9, 11, PORT_J, NZ]);
for (let j = 0; j <= NZ; j++) if (!BRIDGE_J.has(j)) cutH(RIVER_I, j);
// 海风公园：2×2 个街区合成一块
cutV(2, 8); cutV(2, 9); cutH(1, 9); cutH(2, 9);
// 港口：只有几条路通到码头路，其余的地方连成大堆场
const PORT_ROADS = new Set([0, 3, 7, 10, 11, 14, NX]);
for (let i = 0; i <= NX; i++) if (!PORT_ROADS.has(i)) cutV(i, PORT_J);
export const hasV = (i, j) => i >= 0 && i <= NX && j >= 0 && j < NZ && !CUT.has('v' + i + ',' + j);
export const hasH = (i, j) => i >= 0 && i < NX && j >= 0 && j <= NZ && !CUT.has('h' + i + ',' + j);
export const isBridge = (i, j) => i === RIVER_I && j > 0 && j < PORT_J && hasH(i, j);

// 街区用途
const SPECIAL = {
  '1,8': 'park', '2,8': 'park', '1,9': 'park', '2,9': 'park',
  '8,9': 'park', '3,11': 'park', '12,6': 'park', '14,10': 'park', '6,0': 'park',
  '5,7': 'plaza', '4,8': 'police', '7,7': 'hospital', '1,12': 'garage',
};
export function cellKind(i, j) {
  const s = SPECIAL[i + ',' + j];
  if (s) return s;
  if (j === PORT_J) return 'port';
  if (i === RIVER_I) return 'river';
  if (i === 0) return 'beach';
  if (i >= 3 && i <= 8 && j >= 2 && j <= 6) return 'downtown';
  if (i > RIVER_I) return j <= 4 ? 'ind' : 'res';
  return 'mid';
}
// 市中心最高的地方（楼越靠近这里越高）
export const CORE = { x: 396, z: 290 };

export const DNAME = {
  port: '旧港码头', beach: '金沙海滩', downtown: '天际中心', mid: '老城街区', res: '棕榈住宅区', ind: '东港工业区',
  park: '绿荫公园', plaza: '晚霞广场', police: '老城街区', hospital: '天际中心', garage: '旧港码头', river: '清水河',
};

// 二分查找：x 落在第几列街区（-1 = 城市西边外面，NX = 东边外面）
export function colAt(x) {
  if (x < XL[0].x) return -1;
  if (x >= XL[NX].x) return NX;
  let lo = 0, hi = NX;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (XL[m].x <= x) lo = m; else hi = m; }
  return lo;
}
export function rowAt(z) {
  if (z < ZL[0].z) return -1;
  if (z >= ZL[NZ].z) return NZ;
  let lo = 0, hi = NZ;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ZL[m].z <= z) lo = m; else hi = m; }
  return lo;
}
