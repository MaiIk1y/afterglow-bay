"""把房屋模型烘焙、打包成 js/models/ 下的模块。
用法（blender 模块的 python）：python build.py bungalow [spanish villa_pavilion …]；villa_ 开头的是山上别墅，写成 villa-*.js
每栋三级细节：0 近处、1 中距离（阴影也用它）、2 远处。"""
import importlib
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import kit

OUT = os.path.join(HERE, '..', '..', '..', 'js', 'models')


def build(name, prefix='house', rays=(44, 28, 16)):
    mod = importlib.import_module(name)
    S = mod.SPEC
    d = dict(W=S['W'], D=S['D'], w=S['w'], d=S['d'], floors=S.get('floors', 1), roof=S['roof'], lod=[])
    for lod in (0, 1, 2):
        t = time.time()
        m = mod.make(lod)
        ao, lb = kit.bake(m, rays[lod])
        L = kit.pack(m, ao, lb)
        d['lod'].append(L)
        if lod == 0:
            d['solid'] = m.solids
            d['pad'] = m.pads
            for k, a in (('bed', 'beds'), ('pane', 'panes'), ('plant', 'plants'), ('water', 'waters'), ('fall', 'falls')):
                if getattr(m, a, None):
                    d[k] = getattr(m, a)
            d['lamp'] = [[float(v) for v in p] for p in m.lamps]
            for k, v in m.info.items():
                d[k] = [float(x) for x in v]
        print(f'{name} lod{lod}: {m.tris()} 三角形, {sum(len(v) for v in L.values() if isinstance(v, str)) / 1024:.0f} KB, {time.time() - t:.1f} 秒')
    p = os.path.join(OUT, f'{prefix}-{name.removeprefix("villa_")}.js')
    n = kit.js_module(p, f'{S["cn"]}（tools/blender/houses/{name}.py）', d)
    print(f'{p}: {n / 1024:.0f} KB')


if __name__ == '__main__':
    for n in sys.argv[1:]:
        build(n, 'villa' if n.startswith('villa') else 'house')
