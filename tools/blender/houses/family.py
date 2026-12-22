"""四号：带车库的两层住宅。左边双车位车库，楼上一间带山墙的房间压在车库上；右边石墩木柱的门廊；一道披檐横贯正面。"""
from math import radians, tan

from kit import *
from parts import *
from roofs import *
from body import *

SPEC = dict(cn='带车库的两层住宅', W=10.4, D=10.0, w=(9.4, 12.2), d=(8.2, 12.0), floors=2, roof='shingle')


def make(lod=0):
    m = Mesh(SPEC['W'], SPEC['D'], lod)
    W, D = 5.2, 5.0
    F0, F1, YW, P = 0.3, 3.15, 5.75, 25
    T = tan(radians(P))
    m.floor = [F0, F1]
    zm, zb, xg = 3.4, 4.15, 0.0           # 主屋正墙、楼上凸出的房间、车库右墙
    dh = lambda a, b, w=1.0, h=1.35, n=1, g=(2, 2), **k: Op(a, b, w, h, window, units=((1, 'dh', g),) * n, trim='craft', **k)
    u, l = F1 + 0.85, F0 + 0.8

    # ---- 主屋 ----
    side = gable_top(zm + D, YW, T)
    walls(m, -W, W, -D, zm, 0, YW, {
        'R': [dh(1.9, l, 1.0, 1.45), dh(4.3, l + 0.45, 0.8, 0.9, g=(1, 1)), dh(6.6, l, 1.8, 1.4, 2), dh(1.7, u), dh(4.3, u + 0.4, 0.65, 0.85, g=(1, 1)), dh(6.7, u)],
        'L': [Op(1.6, 0.12, 0.92, 2.05, door, style='half', trim='craft'), dh(4.0, l + 0.2, 0.9, 1.0), dh(1.8, u), dh(4.6, u + 0.35, 0.65, 0.9, g=(1, 1)), dh(6.8, u)],
        'B': [dh(1.6, l, 1.7, 1.4, 2), Op(4.6, F0 - 0.05, 2.5, 2.12, slider, trim='craft'), dh(8.4, l + 0.35, 1.2, 1.0, 2, (1, 1)), dh(1.6, u, 1.7, 1.3, 2), dh(5.0, u + 0.35, 0.7, 0.9, g=(1, 1)), dh(8.6, u, 1.7, 1.3, 2)],
    }, only='RLB', tops={'R': side, 'L': side})
    wall(m, front(xg, zm), W - xg, 3.75, [Op(1.3, F0, 1.62, 2.2, door, style='craft', sides=(0.34, 0.34), trim='craft'), dh(3.75, l - 0.05, 1.75, 1.5, 2)], WALL, None, 0)
    wall(m, front(-W, zm), 2 * W, YW, [dh(W + 1.45, u, 1.0, 1.35, shut=0.42), dh(W + 3.75, u, 1.0, 1.35, shut=0.42)], WALL, None, 3.55)
    foundation(m, -W, W, -D, zm, 0.24, 'RLB', vents=False, inset=-0.012)
    corners4(m, -W, W, -D, zm, 0.24, YW - 0.1, ('BL', 'BR', 'FR'))
    corner(m, -W, zm, 3.6, YW - 0.1, -1, 1)
    belt(m, -W, W, -D, zm, 3.0, 'RLB', 0.2)

    # ---- 车库 ----
    Lg = xg + W
    G = front(-W, D)
    wall(m, G, Lg, 2.9, [Op(Lg / 2, 0.04, 4.3, 2.16, garage, cols=8, lites=True, style='carriage', trim='craft')], WALL, None, 0)
    wall(m, left(-W, zm), D - zm, 2.9, [], WALL, None, 0)
    wall(m, right(xg, D), D - zm, 2.9, [], WALL, None, 0)
    # 门两边的石墙裙
    for a0, a1 in ((0, 0.3), (Lg - 0.3, Lg)):
        with m.rigid(-W + (0 if a0 < 1 else Lg), None):
            m.box(G, a0 - (0.05 if a0 < 1 else 0), a1 + (0.05 if a0 > 1 else 0), 0, 1.0, 0, 0.07, MASON, 'BD')
            m.box(G, a0 - (0.08 if a0 < 1 else 0), a1 + (0.08 if a0 > 1 else 0), 1.0, 1.06, 0, 0.1, CONC, 'BD')
    m.box(left(-W, zm), 0, D - zm, 0, 1.0, 0, 0.05, MASON, 'BD')
    m.box(left(-W, zm), 0, D - zm, 1.0, 1.06, 0, 0.08, CONC, 'BD')
    corner(m, -W, D, 1.06, 2.75, -1, 1); corner(m, xg, D, 1.06, 2.75, 1, 1, w=0.09)
    for a in (0.18, Lg - 0.18):
        with m.rigid(-W + a, D):
            lantern(m, G.move(a, 0), 1.9)

    # ---- 楼上凸出来的一间 ----
    x0, x1 = -W + 0.35, xg - 0.35
    Lb = x1 - x0
    wall(m, front(x0, zb), Lb, YW, [dh(Lb / 2, u - 0.05, 2.5, 1.45, 3)], WALL, None, 3.0)
    top = gable_top(Lb, YW, T)
    wall(m, front(x0, zb), Lb, YW, [Op(Lb / 2, YW + 0.3, 0.7, 0.42, louver)], WALL2, top, YW)
    m.box(front(x0, zb), -0.03, Lb + 0.03, YW - 0.12, YW + 0.1, 0, 0.035, TRIM, 'BLR')
    wall(m, right(x1, zb), zb - zm, YW, [], WALL, None, 3.0)
    wall(m, left(x0, zm), zb - zm, YW, [], WALL, None, 3.0)
    corner(m, x0, zb, 3.3, YW - 0.12, -1, 1); corner(m, x1, zb, 3.3, YW - 0.12, 1, 1)

    # ---- 门廊 ----
    yb = 2.72
    slab(m, xg, W, zm, D + 0.05, F0 - 0.02, 0.3, CONC, None, 'UFR')
    m.pad(xg, W, zm, D + 0.05, F0 - 0.02)
    ceiling(m, xg, W, zm, D, yb + 0.05)
    beam_x(m, xg, W, D - 0.13, yb - 0.16, yb + 0.2, 0.2)
    beam_z(m, W - 0.13, zm, D - 0.23, yb - 0.16, yb + 0.2, 0.2)
    for x in (2.55, W - 0.24):
        pier(m, x, D - 0.24, 0.0, 1.08, 0.22)
        post(m, x, D - 0.24, 1.15, yb - 0.16, 0.13, style='taper')
        m.solid(x - 0.24, x + 0.24, D - 0.48, D, 3.0)
    railing(m, (2.8, D - 0.2), (W - 0.48, D - 0.2), 0.88, F0 - 0.02)
    railing(m, (W - 0.2, D - 0.48), (W - 0.2, zm), 0.88, F0 - 0.02)
    m.solid(2.8, W - 0.4, D - 0.3, D - 0.12, F0 + 0.9)
    m.solid(W - 0.3, W - 0.1, zm, D - 0.4, F0 + 0.9)
    ze = steps(m, 0.42, 2.18, D + 0.05, F0 - 0.02, 2, 0.34, CONC)
    pendant(m, (1.3, yb + 0.05, zm + 0.85), 0.1, 0.9)
    mat_rug(m, 1.3, zm + 0.45, F0 - 0.02, 0.9)

    # ---- 屋顶 ----
    R = gable_roof(m, -W, W, -D, zm, YW, P, 'x', oe=0.5, og=0.4, eb='box', hv=0.2)
    # 披檐：正面一条，翼房从上面穿过
    run = D - zm
    py = 2.92
    S = shed_roof(m, -W, W, (0, 0, 1), D, py, run, 24, oe=0.42, og=0.28, eb='box', hv=0.17, fas=0.17, cheek=((WALL, 2.8), (WALL, 2.8)))
    m.box(front(-W, zm), 0, 2 * W, py + run * tan(radians(24)) - 0.02, py + run * tan(radians(24)) + 0.09, 0, 0.05, TRIM, 'BD')
    d = Lb / 2 + 0.15
    gable_roof(m, x0, x1, zm, zb, YW, P, 'z', oe=0.42, og=0.42, eb='box', ends=(False, True), inner=(d, 0), hv=0.2)
    for a in (0.12, Lb - 0.12, Lb / 2):
        y = YW + min(a, Lb - a) * T - 0.24
        with m.rigid(x0 + a, zb):
            brace(m, front(x0 + a, zb, y), 0.36, 0.4)
    FF, FB = R['F'][0], R['F'][1]
    downspout(m, FF, W - 0.35, 0.5, 3.75, kick=False); downspout(m, FB, -W + 0.3, 0.5); downspout(m, FB, W - 0.3, 0.5)
    downspout(m, S, W - 0.05, 0.42, 0.12, -0.02)
    chimney(m, 2.5, 3.5, -2.1, -1.5, YW + 1.0, R['yr'] + 0.7, MASON, 2)
    if lod == 0:
        vent_pipe(m, FB.at(2.0, 1.5, 0.03)); vent_pipe(m, FB.at(-1.6, 2.2, 0.03), 0.28, 0.035); box_vent(m, FB, 0.4, 3.0)
    solar(m, FF, 0.35, 0.55, 4, 2)
    with m.anc(z=float(m.gz(-1.0))):
        meter(m, left(-W, -D).move(2.75, 0.0))
    slab(m, -2.4, 2.2, -D - 2.2, -D, 0.16, 0.16, CONC, None, 'UBLR')
    m.pad(-2.4, 2.2, -D - 2.2, -D, 0.16)

    # ---- 碰撞 ----
    m.solid(-W, W, -D, zm, YW + 1.0)
    m.solid(-W, xg, zm, D, 3.5)
    m.solid(x0, x1, zm, zb, YW + 0.6, 2.9)
    m.solid(xg, W, zm, D + 0.3, 3.6, 2.6)
    # ---- 墙根的灌木 ----
    planting(m, front(0, D + 0.05), 2.45, 4.9, 0.33, 9)
    planting(m, right(W, 0), -2.8, 0.6, 0.38, 10)
    m.info = dict(path=(1.3, ze, 1.5), drive=(-W + Lg / 2, D, 4.6))
    return m
