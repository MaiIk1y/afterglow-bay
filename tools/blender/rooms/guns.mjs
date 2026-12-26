// 把游戏里的武器模型（js/guns.js）导出给 Blender 用：枪店的墙架和柜台里摆的就是这些。
// 用法：node guns.mjs <three.min.js 的路径> <输出.json>（three.js r128）
import { createRequire } from 'module';
import { writeFileSync } from 'fs';
import { resolve } from 'path';
const [, , three, out] = process.argv;
globalThis.window = globalThis; globalThis.self = globalThis;
window.THREE = createRequire(import.meta.url)(resolve(three));
const { gunGeo, GUN_IDS } = await import('../../../js/guns.js');
const R = {};
for (const id of GUN_IDS) {
  const g = gunGeo(id), q = {};
  for (const k of ['position', 'color', 'aM']) { const a = g.attributes[k]; if (a) q[k] = Array.from(a.array, v => +v.toFixed(4)); }
  R[id] = q; console.log(id, Object.keys(g.attributes).join(' '), g.attributes.position.count / 3, '面');
}
writeFileSync(out, JSON.stringify(R));
