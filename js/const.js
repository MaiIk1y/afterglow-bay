// 城市尺寸与固定地标
export const N = 12;            // 每边街区数
export const P = 64;            // 街区间距（道路中线到中线，米）
export const RH = 8;            // 道路半宽
export const SIZE = N * P;      // 城市边长 768 米
export const LANE = 3.0;        // 行车道中心到道路中线的距离（右侧通行）
export const PARK_LAT = 6.5;    // 路边停车位置
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const rightOf = (dx, dz) => [-dz, dx];
export const nodeOk = (i, j) => i >= 0 && i <= N && j >= 0 && j <= N;

export const PIER = { x0: -150, x1: -40, z0: 540, z1: 564, rampX: -52, h: 1.2 };
export const PLAT = { x0: -205, x1: -150, z0: 514, z1: 590 };
export const WHEEL = { x: -180, z: 552, y: 21, r: 17 };
export const BOUNDS = { x0: -68, x1: 822, z0: -52, z1: 820 };

// 特技跳台：起点、朝向、长、宽、高
export const RAMPS = [
  { x: -32, z: 330, dx: 0, dz: 1, len: 14, wid: 7, h: 2.8 },
  { x: -36, z: 30, dx: 0, dz: 1, len: 12, wid: 7, h: 2.4 },
  { x: 800, z: 380, dx: 0, dz: 1, len: 14, wid: 8, h: 3.2 },
];
