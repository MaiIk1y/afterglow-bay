"""打包所有的船 → js/models/boats.bin。用法（Blender 的 python）：python build.py [输出文件] [名字…]
每条船两级精度；4 个进程一起烘。"""
import os
import sys
import time
from multiprocessing import Pool

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np

import boats
from boatkit import *

BIG = dict(superyacht=(1.3, 4.0, 0.001), tug=(1.2, 3.0, 0.001), cargo=(7.0, 9.0, 0.004), bulk=(6.0, 8.0, 0.003), cruiser=(0.8, 3.0, 0.001), trawler=(0.7, 2.6, 0.001))


def job(a):
    import bpy      # bmesh、mathutils 要先有它
    name, lod = a; t = time.time(); mx, dmax, sc = BIG.get(name, (0.45, 1.6, 0.0005)); m = Model(lod); boats.BOATS[name](m); orient(m); B = bake(m, mx, 36 if lod == 0 else 24, dmax, lift=0.04 if name in BIG else 0.014); h, raw = pack(B, sc); L, W = boats.SIZE[name]
    meta = dict(m.meta, len=L, wid=W, s=sc, top=round(float(B[0][:, 1].max()), 2))
    if m.hull: H = m.hull; zs = np.linspace(-H.L / 2, H.L / 2, 17); meta.update(L=H.L, b=[round(float(H.b(z)), 3) for z in zs], sh=[round(float(H.sh(z)), 2) for z in zs], w=[[round(H.hw(-H.dr + 2.5 * H.dr * j / 7, z, 0), 3) for z in zs] for j in range(8)], dr=H.dr)
    return name, lod, meta, h, raw, len(B[0]) // 3, time.time() - t


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '../../../js/models/boats.bin'); names = sys.argv[2:] or list(boats.BOATS); res = {}
    todo = sorted([(n, l) for n in names for l in (0, 1)], key=lambda a: -(boats.SIZE[a[0]][0] if a[1] == 0 else 0))
    with Pool(4) as p:
        for n, l, meta, h, raw, nt, dt in p.imap_unordered(job, todo): res[n, l] = (meta, h, raw); print(f'{n:11s} lod{l} {nt:6d} tris {h["nv"]:6d} verts {len(raw) // 1024:5d} KB {dt:5.1f}s', flush=True)
    new = {n: (res[n, 0][0], [res[n, l][1:] for l in (0, 1)]) for n in names}; old = read(out) if sys.argv[2:] and os.path.exists(out) else {}   # 只重做几条的时候，别的船照原样留着
    models = {n: new.get(n) or old[n] for n in list(old) + [n for n in new if n not in old]}; print('total', write(out, models) // 1024, 'KB')
