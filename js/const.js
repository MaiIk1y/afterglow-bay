// 固定地标：栈桥、摩天轮、地图边界、特技跳台（城市道路和街区见 city.js）
export const PIER = { x0: -150, x1: -40, z0: 540, z1: 564, rampX: -52, h: 1.2 };
export const PLAT = { x0: -205, x1: -150, z0: 514, z1: 590 };
export const WHEEL = { x: -180, z: 552, y: 21, r: 17 };
export const BOUNDS = { x0: -68, x1: 1300, z0: -380, z1: 995 };

// 特技跳台：起点、朝向、长、宽、高
export const RAMPS = [
  { x: -32, z: 330, dx: 0, dz: 1, len: 14, wid: 7, h: 2.8 },
  { x: -36, z: 60, dx: 0, dz: 1, len: 12, wid: 7, h: 2.4 },
  { x: 1225, z: 250, dx: 0, dz: 1, len: 14, wid: 8, h: 3.2 },
];
