"""三号：牧场式平房。长而矮的四坡顶，右边凸出双车位车库（人字顶），左边屋檐下一条浅门廊，砖墙裙、大窗带窗板。"""
from math import radians, tan

from kit import *
from parts import *
from roofs import *
from body import *

SPEC = dict(cn='牧场式平房', W=11.2, D=9.6, w=(10.0, 12.4), d=(8.2, 12.4), floors=1, roof='shingle')


def make(lod=0):
    m = Mesh(SPEC['W'], SPEC['D'], lod)
    W, D = 5.6, 4.8
    F0 = 0.2
    m.floor = F0
    YW, P = 2.95, 21
    T = tan(radians(P))
    zp = 4.2                 # 门廊外沿（主屋顶的檐墙线）
    zw = 2.75                # 退进去的正墙
    xg = 0.55                # 车库左墙
    dh = lambda a, w=1.5, h=1.15, b=1.05, g=(2, 2), n=2, **k: Op(a, b, w, h, window, units=((1, 'dh', g),) * n, trim='plain', **k)
    wb = 0.92                # 砖墙裙高
    yt = 2.62
    fops = [Op(1.86, 0.78, 2.4, 1.5, window, units=((0.45, 'dh', (1, 1)), (1, 'fix', (1, 1)), (0.45, 'dh', (1, 1))), trim='plain', shut=0.38),
            Op(5.15, F0, 1.42, 2.12, door, style='six', sides=(0.0, 0.38), trim='plain')]
    LF = xg + W
    # 正墙：下面砖，上面木板
    G = front(-W, zw)
    wall(m, G, LF, yt, fops, WALL, None, 0.0)
    # 砖墙裙贴在外面一层，窗下、门边断开
    def wains(F, L, cuts, h=wb, t=0.06):
        a = 0.0
        for c0, c1 in cuts + [(L, L)]:
            if c0 - a > 0.05:
                m.box(F, a, c0, 0, h, 0, t, MASON, 'BD')
                m.box(F, a, c0, h, h + 0.05, 0, t + 0.03, CONC, 'BD')
            a = c1
    wains(G, LF, [(0.56, 3.16), (4.33, 5.97)])
    m.box(G, 0.56, 3.16, 0, 0.6, 0, 0.06, MASON, 'BD')       # 大窗下矮一截
    m.box(G, 0.56, 3.16, 0.6, 0.65, 0, 0.09, CONC, 'BD')
    walls(m, -W, W, -D, zw, 0, YW, {'L': [dh(1.6), dh(4.4, 0.6, 0.75, 1.5, (1, 1), 1), dh(6.2, 0.95, 1.15, 1.05, (2, 2), 1)]}, WALL, 'L')
    walls(m, -W, W, -D, D, 0, YW, {
        'R': [dh(2.2, 0.9, 0.9, 1.25, (2, 2), 1), Op(4.1, 0.1, 0.92, 2.05, door, style='half', trim='plain'), dh(6.3), dh(8.4, 0.95, 1.15, 1.05, (2, 2), 1)],
        'B': [dh(1.6), Op(4.6, F0 - 0.05, 2.4, 2.1, slider), dh(7.4, 1.2, 0.9, 1.3), dh(9.8, 1.2)],
    }, WALL, 'RB')
    foundation(m, -W, W, -D, D, 0.18, 'RB', vents=False, inset=-0.012)
    corner(m, -W, zw, 0.0, YW - 0.2, -1, 1); corner(m, -W, -D, 0.18, YW - 0.2, -1, -1); corner(m, W, -D, 0.18, YW - 0.2, 1, -1)

    # ---- 车库 ----
    Lg = W - xg
    cg = Lg / 2
    Gg = front(xg, D)
    yb = 2.62
    wall(m, Gg, Lg, yb, [Op(cg, 0.04, 4.3, 2.15, garage, cols=8, lites=True, trim='plain')], WALL, None, 0)
    wains(Gg, Lg, [(cg - 2.15 - 0.13, cg + 2.15 + 0.13)])
    top = gable_top(Lg, YW, T)
    wall(m, Gg, Lg, YW, [Op(cg, 3.12, 0.62, 0.62, lambda m, F, w, h, wm: round_vent(m, F.move(0, h / 2), 0.3), hole=False)], WALL2, top, yb)
    m.box(Gg, -0.02, Lg + 0.02, yb - 0.03, yb + 0.15, 0, 0.03, TRIM, 'BLR')
    wall(m, left(xg, zw), D - zw, YW, [], WALL, None, 0)
    corner(m, xg, D, wb + 0.05, yb - 0.03, -1, 1); corner(m, W, D, wb + 0.05, yb - 0.03, 1, 1)
    for a in (cg - 2.15 - 0.34, cg + 2.15 + 0.34):
        with m.rigid(xg + a, D):
            lantern(m, Gg.move(a, 0), 1.85, 0.0, 1.1)

    # ---- 门廊 ----
    slab(m, -W, xg, zw, zp + 0.05, F0 - 0.02, 0.2, CONC, None, 'UFL')
    m.pad(-W, xg, zw, zp + 0.05, F0 - 0.02)
    ye = YW - 0.6 * T - 0.18
    beam_x(m, -W + 0.02, xg, zp - 0.12, ye - 0.14, ye + 0.12, 0.17)
    beam_z(m, -W + 0.12, zw, zp - 0.12, ye - 0.14, ye + 0.12, 0.17)
    ceiling(m, -W, xg, zw, zp, ye + 0.06)
    for x in (-W + 0.12, -W + 2.95, -0.35):
        post(m, x, zp - 0.12, F0 - 0.02, ye - 0.14, 0.07)
        if lod == 0:
            for sg in (-1, 1):
                if (x < -W + 0.2 and sg < 0):
                    continue
                m.bar((x + sg * 0.06, ye - 0.52, zp - 0.12), (x + sg * 0.42, ye - 0.15, zp - 0.12), 0.06, 0.06, TRIM)
        m.solid(x - 0.09, x + 0.09, zp - 0.21, zp - 0.03, ye)
    pendant(m, (-0.42, ye + 0.06, zw + 0.75), 0.1, 0.9)
    mat_rug(m, -0.65, zw + 0.5, F0 - 0.02)
    # 门廊边的砖砌花池
    with m.rigid(-W + 1.75, zp):
        x0, x1 = -W + 0.55, -W + 2.75
        z0, z1 = zp + 0.05, zp + 0.55
        m.box(WORLD, x0, x1, 0, 0.42, z0, z1, MASON, 'DU')
        m.ring(Frame((x0 - 0.02, 0.42, z1 + 0.02), (1, 0, 0), (0, 0, -1)), 0, x1 - x0 + 0.04, 0, z1 - z0 + 0.04, 0.12, 0, 0.05, CONC)
        F = Frame((x0, 0.4, z1), (1, 0, 0), (0, 0, -1))
        m.quad(F, [(0.05, 0.05, 0), (x1 - x0 - 0.05, 0.05, 0), (x1 - x0 - 0.05, z1 - z0 - 0.05, 0), (0.05, z1 - z0 - 0.05, 0)], SOIL)
        leaf_strip(m, front(x0, z0), 0.2, x1 - x0 - 0.2, 0.42, (z1 - z0) / 2, 0.2)
        m.solid(x0, x1, z0, z1, 0.6)

    # ---- 屋顶 ----
    r = hip_roof(m, -W, W, -D, zp, YW, P, oe=0.6, eb='box')
    half = Lg / 2
    d = half + 0.15
    q = gable_roof(m, xg, W, zp, D, YW, P, 'z', oe=0.6, og=0.4, eb='box', ends=(False, True), inner=(d, 0), hv=0.2, gutter=(False, False))
    downspout(m, r['F']['F'], -W + 0.12, 0.6)          # 贴着门廊的角柱下来
    downspout(m, r['F']['B'], -W + 0.3, 0.6); downspout(m, r['F']['B'], W - 0.3, 0.6)
    ry = lambda z: YW + (min(zp - z, z + D)) * T
    chimney(m, -1.9, -0.7, -1.1, -0.5, YW + 0.9, r['yr'] + 0.75, MASON, 2)
    if lod == 0:
        B = r['F']['B']
        vent_pipe(m, B.at(-2.0, 1.4, 0.03)); vent_pipe(m, B.at(2.8, 2.0, 0.03), 0.28, 0.035); box_vent(m, B, 0.6, 3.2)
    # 太阳能板：两排错开，躲开左边的斜脊和右边的天沟
    FF = r['F']['F']
    solar(m, FF, -4.2, 0.35, 4, 1); solar(m, FF, -2.66, 0.35 + 1.67, 4, 1)
    with m.anc(z=float(m.gz(-1.0))):
        meter(m, right(W, D).move(5.25, 0.0))
    slab(m, -1.0 - 1.6, 2.6, -D - 2.0, -D, 0.14, 0.14, CONC, None, 'UBLR')
    m.pad(-2.6, 2.6, -D - 2.0, -D, 0.14)

    # ---- 碰撞 ----
    m.solid(-W, W, -D, zw, YW + 0.8)
    m.solid(xg, W, zw, D, YW + 0.5)
    m.solid(-W, xg, zw, zp + 0.5, YW + 0.6, 2.4)
    # ---- 墙根的灌木 ----
    planting(m, left(-W, 0), -3.6, 2.2, 0.36, 8)
    m.info = dict(path=(-0.65, zp + 0.05, 1.3), drive=(xg + cg, D, 4.7))
    return m
