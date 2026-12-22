"""五号：地中海式两层住宅。白灰墙、低缓的四坡陶瓦顶；左边凸出的翼房，右边三连拱的门廊，廊顶是带铁栏杆的露台。"""
from math import radians, tan

from kit import *
from parts import *
from roofs import *
from body import *

SPEC = dict(cn='地中海式两层住宅', W=10.4, D=9.8, w=(9.2, 12.0), d=(8.0, 11.9), floors=2, roof='tile')


def make(lod=0):
    m = Mesh(SPEC['W'], SPEC['D'], lod)
    W, D = 5.2, 4.9
    F0, F1, YW, P = 0.36, 3.5, 6.1, 19
    m.floor = [F0, F1]
    zm = 3.2                       # 主屋正墙
    x0, x1 = -4.95, -0.85          # 翼房
    cas = lambda a, b, w=1.05, h=1.35, g=(2, 3), **k: Op(a, b, w, h, window, units=((1, 'case', g),), trim='stucco', **k)
    u, l = F1 + 0.85, F0 + 0.85
    # ---- 主屋 ----
    walls(m, -W, W, -D, zm, 0, YW, {
        'R': [cas(1.6, l), cas(4.2, l + 0.45, 0.65, 0.9, (1, 2)), cas(6.6, l, 1.3, 1.35), cas(1.8, u, shut=0.4), cas(4.4, u + 0.4, 0.6, 0.85, (1, 2)), cas(6.6, u, shut=0.4)],
        'L': [cas(1.6, l), cas(4.4, l, 1.3, 1.35), cas(6.9, l, 0.8, 1.35, (1, 3)), cas(1.8, u, shut=0.4), cas(4.6, u, 0.9), cas(6.9, u + 0.35, 0.6, 0.9, (1, 2))],
        'B': [cas(1.6, l, 1.3), Op(5.2, F0 - 0.05, 2.6, 2.2, french_doors, trim='stucco', rd=0.18, n=3), cas(8.7, l, 1.3), cas(1.7, u, shut=0.4), cas(5.2, u, 1.3), cas(8.7, u, shut=0.4)],
    }, only='RLB')
    Lr = W - x1
    dr = 1.42                      # 大门中心（离翼房右墙）
    wall(m, front(x1, zm), Lr, YW, [
        Op(dr, F0, 1.15, 2.35, arch_door), cas(4.2, l - 0.1, 1.5, 1.5, (3, 3)),
        Op(dr, F1 - 0.04, 1.25, 2.12, french_doors, trim='stucco', rd=0.16), Op(4.2, F1 - 0.04, 1.25, 2.12, french_doors, trim='stucco', rd=0.16)], WALL, None, 0)
    wall(m, front(-W, zm), x0 + W, YW, [], WALL, None, 0)

    # ---- 翼房 ----
    Lb = x1 - x0
    G = front(x0, D)
    aw = lambda a: Op(a, F0 + 0.12, 0.88, 2.2, arch_window, grid=(2, 3), rd=0.2, sill=True)
    wall(m, G, Lb, YW, [aw(0.78), aw(Lb / 2), aw(Lb - 0.78),
                        Op(Lb / 2, F1 - 0.02, 1.5, 2.15, french_doors, trim='stucco', rd=0.18, n=2), cas(0.62, u + 0.1, 0.5, 1.1, (1, 3)), cas(Lb - 0.62, u + 0.1, 0.5, 1.1, (1, 3))], WALL, None, 0)
    wall(m, left(x0, zm), D - zm, YW, [cas((D - zm) / 2, l, 0.7, 1.35, (1, 3))], WALL, None, 0)
    wall(m, right(x1, D), D - zm, YW, [cas((D - zm) / 2, u, 0.7, 1.2, (1, 3))], WALL, None, 0)
    # 腰线：翼房的正面和左面、主屋的侧后
    for F, L in ((G, Lb), (left(x0, zm), D - zm)):
        m.box(F, -0.04 if L > 3 else 0, L + 0.04, F1 - 0.24, F1 - 0.08, 0, 0.045, TRIM, 'BLR' if lod else 'B')
    belt(m, -W, W, -D, zm, F1 - 0.24, 'RLB', 0.16, 0.045, cap=False)
    # 中间的小铁阳台
    with m.rigid(x0 + Lb / 2, D):
        cx = x0 + Lb / 2
        m.box(WORLD, cx - 1.05, cx + 1.05, F1 - 0.16, F1 - 0.04, D, D + 0.62, TRIM, 'B')
        if lod < 2:
            for sg in (-0.75, 0.75):
                scroll_bracket(m, front(cx + sg, D, F1 - 0.16), 0.5, 0.42, 0.1)
        y = F1 - 0.04
        iron_rail(m, (cx - 1.0, D + 0.57), (cx + 1.0, D + 0.57), 0.98, y)
        iron_rail(m, (cx - 1.0, D), (cx - 1.0, D + 0.57), 0.98, y)
        iron_rail(m, (cx + 1.0, D + 0.57), (cx + 1.0, D), 0.98, y)

    # ---- 拱廊和露台 ----
    yt = F1 - 0.1
    c1, c2 = dr + 1.78, dr + 3.56
    aw_, ah = 1.42, 2.36
    arcade(m, front(x1, D - 0.05), Lr, yt, [(dr, F0 - 0.02, aw_, ah), (c1, F0 - 0.02, aw_, ah), (c2, F0 - 0.02, aw_, ah)], thick=0.32)
    Ls = D - 0.05 - zm
    arcade(m, right(W, D - 0.05), Ls, yt, [(Ls / 2, F0 - 0.02, 0.94, ah - 0.16)], thick=0.32)
    slab(m, x1, W - 0.02, zm, D - 0.07, F0 - 0.02, 0.34, TILE, None, 'UFR')
    m.pad(x1, W, zm, D - 0.05, F0 - 0.02)
    ceiling(m, x1, W - 0.3, zm, D - 0.35, yt - 0.16)
    zf = D - 0.05
    m.box(WORLD, x1, W + 0.05, yt - 0.1, yt + 0.06, zm, zf + 0.05, TRIM, 'LB' + ('' if lod < 2 else 'D'))       # 檐口线脚
    if lod == 0:
        m.box(WORLD, x1, W + 0.1, yt + 0.06, yt + 0.1, zm, zf + 0.1, TRIM, 'LBU')
    F = Frame((x1, yt + 0.1, zf + 0.1), (1, 0, 0), (0, 0, -1))
    m.quad(F, [(0, 0, 0), (W + 0.1 - x1, 0, 0), (W + 0.1 - x1, zf + 0.1 - zm, 0), (0, zf + 0.1 - zm, 0)], TILE)
    ty = yt + 0.1
    for x, z in ((x1 + 0.17, zf - 0.13), (W - 0.13, zf - 0.13), (x1 + 0.1 + Lr / 2, zf - 0.13)):
        with m.rigid(x, z):
            m.box(WORLD, x - 0.16, x + 0.16, ty, ty + 0.98, z - 0.16, z + 0.16, WALL, 'UD')
            m.box(WORLD, x - 0.2, x + 0.2, ty + 0.98, ty + 1.05, z - 0.2, z + 0.2, TRIM)
    xm = x1 + 0.1 + Lr / 2
    iron_rail(m, (x1 + 0.33, zf - 0.13), (xm - 0.16, zf - 0.13), 0.95, ty)
    iron_rail(m, (xm + 0.16, zf - 0.13), (W - 0.29, zf - 0.13), 0.95, ty)
    iron_rail(m, (W - 0.13, zf - 0.29), (W - 0.13, zm), 0.95, ty)
    ax = x1 + dr
    ze = steps(m, ax - 1.0, ax + 1.0, zf, F0 - 0.02, 3, 0.32, CONC, tread=TILE)
    pendant(m, (ax, yt - 0.16, (zm + zf) / 2), 0.25, 1.1)
    lantern(m, front(ax - 0.95, zm), 2.0); lantern(m, front(ax + 0.95, zm), 2.0)
    mat_rug(m, ax, zm + 0.45, F0 - 0.02, 0.9)
    with m.rigid(ax, zm):             # 大门的石雕门套
        if lod == 0:
            A = arch_pts(1.15, 2.35, 14)
            O = arch_pts(1.15 + 0.36, 2.35 + 0.18, 14)
            H = front(ax, zm, F0)
            A, O = [(A[0][0], 0)] + A + [(A[-1][0], 0)], [(O[0][0], 0)] + O + [(O[-1][0], 0)]
            V, Q = [], []
            for i, (p, q) in enumerate(zip(A, O)):
                V += [(p[0], p[1], 0.05), (q[0], q[1], 0.05), (q[0], q[1], 0), (p[0], p[1], 0)]
                if i:
                    k = 4 * i
                    Q += [(k, k - 4, k - 3, k + 1), (k + 1, k - 3, k - 2, k + 2), (k + 3, k - 1, k - 4, k)]
            m.add(H.pts(V), Q, TRIM)

    # ---- 屋顶 ----
    kw = dict(oe=0.5, style='tile', eb='open', corbel=True, rmat=SASH, rafters=0.6, rows=1)
    r = hip_roof(m, -W, W, -D, zm, YW, P, **kw)
    hip_end(m, x0, x1, zm, D, YW, P, **kw)
    B = r['F']['B']
    downspout(m, B, -W + 0.3, 0.5); downspout(m, B, W - 0.3, 0.5); downspout(m, r['F']['F'], W - 0.3, 0.5, yt + 0.25, kick=False)
    chimney(m, 2.6, 3.5, -2.2, -1.5, YW + 0.6, r['yr'] + 0.62, WALL, cap='arch')
    if lod == 0:
        vent_pipe(m, B.at(1.4, 1.6, 0.05)); vent_pipe(m, B.at(-2.4, 2.0, 0.05), 0.26, 0.035)
    with m.anc(z=float(m.gz(-1.0))):
        meter(m, right(W, zm).move(5.3, 0.05))
    slab(m, -2.6, 2.6, -D - 2.0, -D, 0.2, 0.2, TILE, CONC, 'UBLR')
    m.pad(-2.6, 2.6, -D - 2.0, -D, 0.2)

    # ---- 碰撞 ----
    m.solid(-W, W, -D, zm, YW + 0.8)
    m.solid(x0, x1, zm, D, YW + 0.6)
    t = 0.32
    e = [x1, x1 + dr - aw_ / 2, x1 + dr + aw_ / 2, x1 + c1 - aw_ / 2, x1 + c1 + aw_ / 2, x1 + c2 - aw_ / 2, x1 + c2 + aw_ / 2, W]
    for k in range(0, 8, 2):
        m.solid(e[k], e[k + 1], zf - t, zf, yt)
    zc = zf - Ls / 2
    m.solid(W - t, W, zc + 0.47, zf, yt); m.solid(W - t, W, zm, zc - 0.47, yt)
    m.solid(x1, W, zm, zf + 0.1, ty + 1.0, 2.75)
    # ---- 墙根的灌木 ----
    planting(m, front(0, D), -4.85, -1.05, 0.24, 11, 0.8)
    planting(m, front(0, D - 0.05), 2.1, 5.0, 0.27, 12, 0.85)
    m.info = dict(path=(ax, ze, 1.7))
    return m
