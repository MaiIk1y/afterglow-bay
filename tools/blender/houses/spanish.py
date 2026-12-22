"""二号：西班牙式平房。白灰墙、陶瓦顶；左边一间朝街的山墙房带大拱窗，右边是三连拱的门廊，拱形木门。"""
from math import atan, degrees, radians, tan

from kit import *
from parts import *
from roofs import *
from body import *

SPEC = dict(cn='西班牙式平房', W=10.4, D=9.8, w=(8.9, 12.0), d=(8.0, 12.0), floors=1, roof='tile')


def make(lod=0):
    m = Mesh(SPEC['W'], SPEC['D'], lod)
    W, D = 5.2, 4.9
    F0 = 0.34
    m.floor = F0
    zm = 2.45                    # 主屋正墙
    xw = -0.85                   # 左翼的右墙
    zp = 4.65                    # 拱廊外皮
    yb = 3.3                     # 后墙、左翼墙高
    yf = 2.86                    # 拱廊墙高
    zr = (zm - D) / 2            # 屋脊
    yr = yb + (zr + D) * tan(radians(19))
    pf = degrees(atan((yr - yf) / (zp - zr)))
    Tf, Tb = tan(radians(pf)), tan(radians(19))
    roofy = lambda z: yf + (zp - z) * Tf          # 前坡在 z 处的高度
    cas = lambda a, w, h, b, g=(2, 3), **k: Op(a, b, w, h, window, units=((1, 'case', g),), trim='stucco', **k)

    # ---- 主屋 ----
    walls(m, -W, W, -D, zm, 0, yb, {
        'F': [Op(W + 0.25, F0, 1.08, 2.24, arch_door), cas(W + 3.2, 1.7, 1.3, 1.05, (2, 3))],
        'B': [Op(3.0, F0 - 0.1, 2.3, 2.15, french_doors, trim='stucco', rd=0.16), cas(6.1, 1.3, 1.1, 1.25), cas(8.7, 0.95, 1.1, 1.25)],
    }, only='B')
    wall(m, front(-W, zm), 2 * W, roofy(zm), [Op(W + 0.25, F0, 1.08, 2.24, arch_door), cas(W + 3.2, 1.7, 1.3, 1.05, (2, 3))], WALL, None, 0)
    # 右侧墙：主屋 + 门廊侧面的拱洞，上沿跟着两坡
    LR = zp + D
    wall(m, right(W, zm), zm + D, yb, [cas(1.5, 1.2, 1.2, 1.15), cas(3.9, 0.6, 0.7, 1.7, (1, 2)), cas(6.0, 1.2, 1.2, 1.15)], WALL,
         [(0, roofy(zm)), (zm - zr, yr), (zm + D, yb)], 0)
    # 左侧墙：主屋段是山墙，左翼段平直
    wall(m, left(-W, -D), zm + D, yb, [cas(1.5, 1.2, 1.2, 1.15), cas(4.6, 0.9, 1.1, 1.25)], WALL, [(0, yb), (zr + D, yr), (zm + D, yb + 0.05)], 0)
    wall(m, left(-W, zm), D - zm, yb, [cas(1.3, 0.85, 1.45, 1.05, (2, 3), grille=True)], WALL, None, 0)

    # ---- 左翼：朝街的山墙 ----
    LA = xw + W
    ph = 21
    top = gable_top(LA, yb, tan(radians(ph)))
    wall(m, front(-W, D), LA, yb, [Op(LA / 2, 0.95, 2.15, 1.98, arch_window, grid=(4, 2), rd=0.2, surround=0.13)], WALL, top, 0)
    wall(m, right(xw, D), D - zm, yb, [], WALL, None, 0)
    with m.rigid(-W + LA / 2, D):
        clay_vents(m, front(-W + LA / 2, D), yb + 0.2)

    # ---- 拱廊 ----
    La = W - xw
    c = La / 6
    arcade(m, front(xw, zp), La, yf, [(c + 0.05, F0, 1.45, 2.02), (3 * c, F0 + 0.62, 1.45, 1.4), (5 * c - 0.05, F0 + 0.62, 1.45, 1.4)], sill=TILE)
    Ls = zp - zm
    arcade(m, right(W, zp), Ls, yf, [(Ls / 2 - 0.05, F0 + 0.62, 1.3, 1.4)], top=[(0, yf), (Ls, roofy(zm))], sill=TILE)
    slab(m, xw, W - 0.02, zm, zp - 0.02, F0 - 0.02, 0.3, TILE, None, 'UF')
    m.pad(xw, W, zm, zp, F0 - 0.02)
    ceiling(m, xw, W - 0.28, zm, zp - 0.28, yf - 0.1)
    if lod == 0:                 # 露明的木梁
        for k in range(5):
            x = xw + 0.55 + (La - 1.2) * k / 4
            m.box(WORLD, x - 0.06, x + 0.06, yf - 0.26, yf - 0.1, zm, zp - 0.28, SASH, 'FBU')
    ax0 = xw + c + 0.05
    ze = steps(m, ax0 - 0.95, ax0 + 0.95, zp, F0 - 0.02, 3, 0.32, CONC, tread=TILE)
    pendant(m, (ax0, yf - 0.1, (zm + zp) / 2), 0.12, 0.9)
    lantern(m, front(ax0 + 0.98, zm), 2.02)
    mat_rug(m, ax0, zm + 0.45, F0 - 0.02)

    # ---- 屋顶：前坡一直盖到拱廊外面 ----
    oe, og = 0.34, 0.13
    Fr = shed_roof(m, xw, W, (0, 0, 1), zp, yf, zp - zr, pf, oe=oe, og=og, style='tile', eb='open', ends=(False, True), hv=0.13, gutter=True, corbel=True, rmat=SASH, rafters=0.55)
    F2 = slope((0, 0, 1), zm, roofy(zm), radians(pf))
    b2 = (zm - zr) / cos(radians(pf))
    cover(m, F2, [-0.35, b2 / 2, b2], lambda b: -W - og, lambda b: xw, 0.06, 'L')
    Fb = shed_roof(m, -W, W, (0, 0, -1), D, yb, zr + D, 19, oe=oe, og=og, style='tile', eb='open', ends=(True, True), hv=0.13, corbel=True, rmat=SASH, rafters=0.55)
    ridge(m, (-W - og - 0.02, yr + 0.066, zr), (W + og + 0.02, yr + 0.066, zr), 'tile', F2.n, Fb.n)
    # 主屋左山墙：前坡这一段的封檐和压边瓦
    G = left(-W - og, 0)
    if lod < 2:
        pl = [(zr, yr - 0.13), (zm + 0.2, roofy(zm + 0.2) - 0.13), (zm + 0.2, roofy(zm + 0.2) + 0.02), (zr, yr + 0.02)]
        m.prism(Frame((-W, 0, 0), (0, 0, 1)), pl, 0, og, TRIM, 'F')
        n = 1 if lod else 10
        for k in range(n):
            q0, q1 = b2 * k / n - (0.35 if k == 0 else 0.04), b2 * (k + 1) / n
            barrel(m, F2.at(-W - og + 0.05, q0, 0.078), F2.at(-W - og + 0.05, q1, 0.056), F2.n, 0.094, 0.08, 6 if lod == 0 else 3, under=9)
    d = ((yb + LA / 2 * tan(radians(ph))) - roofy(zm)) / Tf + 0.4
    gable_roof(m, -W, xw, zm, D, yb, ph, 'z', oe=oe, og=og, style='tile', eb='open', ends=(False, True), inner=(d, 0), gutter=(False, True), hv=0.13, corbel=True, rmat=SASH, rafters=0.55)
    if lod < 2:
        downspout(m, Fr, W - 0.22, oe, 0.12, 0.0)
        downspout(m, Fb, -W + 0.3, oe); downspout(m, Fb, W - 0.3, oe)

    # 烟囱、电表、后院小台子
    chimney(m, 2.5, 3.4, zr - 1.9, zr - 1.2, yb + 0.5, yr + 0.75, WALL, cap='arch')
    if lod == 0:
        vent_pipe(m, Fb.at(1.4, 1.6, 0.05)); vent_pipe(m, Fb.at(-3.0, 2.2, 0.05), 0.26, 0.035)
    with m.anc(z=float(m.gz(-1.9))):
        meter(m, right(W, zm).move(4.9, 0.05))
    slab(m, 0.7, 3.7, -D - 1.6, -D, 0.2, 0.2, TILE, CONC, 'UBLR')
    m.pad(0.7, 3.7, -D - 1.6, -D, 0.2)

    # ---- 碰撞 ----
    m.solid(-W, W, -D, zm, yb + 0.7)
    m.solid(-W, xw, zm, D, yb + 0.5)
    t = 0.3
    xs = [xw, xw + c + 0.05 - 0.725, xw + c + 0.05 + 0.725, xw + 3 * c - 0.725, xw + 3 * c + 0.725, xw + 5 * c - 0.05 - 0.725, xw + 5 * c - 0.05 + 0.725, W]
    m.solid(xs[0], xs[1], zp - t, zp, yf)
    m.solid(xs[2], xs[3], zp - t, zp, yf)
    m.solid(xs[3], W, zp - t, zp, F0 + 0.62)
    m.solid(xs[4], xs[5], zp - t, zp, yf)
    m.solid(W - t, W, zm, zp, F0 + 0.62)
    m.solid(W - 0.5, W, zp - 0.5, zp, yf)
    m.solid(xw, W, zm, zp + 0.3, yf + 1.0, 2.6)
    # ---- 墙根的灌木 ----
    planting(m, front(0, D), -5.0, -1.1, 0.32, 6)
    planting(m, front(0, zp), 1.45, 4.85, 0.33, 7)
    m.info = dict(path=(ax0, ze, 1.5))
    return m
