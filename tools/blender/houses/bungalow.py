"""一号：工匠式平房。大人字顶朝街，右边一个套着的小人字顶门廊；毛石墩子上立着收分的木柱，露明椽子，山墙挑檐下有斜撑。"""
from math import radians, tan

from kit import *
from parts import *
from roofs import *
from body import *

SPEC = dict(cn='工匠平房', W=9.6, D=10.4, w=(8.0, 11.2), d=(8.4, 12.4), floors=1, fin=('shingle', 'lap'), roof='shingle')


def make(lod=0):
    m = Mesh(SPEC['W'], SPEC['D'], lod)
    W, D = 4.8, 5.2
    F0, YW, P = 0.52, 3.32, 23
    T = tan(radians(P))
    zf = 3.0                      # 门廊后面的正墙
    m.floor = F0
    b = F0 - 0.02
    dh = lambda a, w=0.95, h=1.4, y=1.12, g=(3, 2): Op(a, y, w, h, window, units=((1, 'dh', g),), trim='craft')
    ops = {
        'F': [Op(1.62, 1.02, 2.3, 1.5, window, units=((0.5, 'dh', (2, 2)), (1.0, 'fix', (1, 1)), (0.5, 'dh', (2, 2))), trim='craft'),
              Op(4.9, F0, 1.06, 2.14, door, style='craft', trim='craft'),
              Op(7.75, 1.1, 1.9, 1.42, window, units=((1, 'dh', (3, 2)), (1, 'dh', (3, 2))), trim='craft')],
        'R': [dh(1.5), Op(4.1, 1.75, 0.62, 0.78, window, units=((1, 'case', (1, 2)),), trim='craft'), dh(6.5)],
        'L': [dh(1.5), Op(4.2, 1.7, 1.5, 0.82, window, units=((1, 'fix', (3, 1)), (1, 'fix', (3, 1))), trim='craft'), dh(6.8)],
        'B': [Op(1.5, 1.45, 1.1, 1.05, window, units=((1, 'dh', (3, 2)),), trim='craft'),
              Op(3.6, F0, 0.98, 2.1, door, style='half', trim='craft'),
              Op(6.9, 1.12, 1.9, 1.4, window, units=((1, 'dh', (3, 2)), (1, 'dh', (3, 2))), trim='craft')],
    }
    yb = 3.12                     # 墙身和山墙瓦片之间的横板
    walls(m, -W, W, -D, zf, b, YW, {'R': ops['R'], 'L': ops['L']}, WALL, 'RL')
    walls(m, -W, W, -D, zf, b, yb, ops, WALL, 'FB')
    vent = lambda a: Op(a, 3.95, 0.95, 0.62, louver, hole=False)
    for k in 'FB':
        FR, L = sides(-W, W, -D, zf)[k]
        wall(m, FR, L, YW, [vent(L / 2 - (1.15 if k == 'F' else 0))], WALL2, gable_top(L, YW, T), yb)
        m.box(FR, -0.02, L + 0.02, yb - 0.02, yb + 0.16, 0, 0.032, TRIM, 'BLR')
    foundation(m, -W, W, -D, zf, b)
    water_table(m, -W, W, -D, zf, b - 0.02, cuts={'F': [(4.25, 5.55)], 'B': [(3.0, 4.2)]})
    corners4(m, -W, W, -D, zf, b + 0.12, yb)
    r = gable_roof(m, -W, W, -D, zf, YW, P, 'z', oe=0.62, og=0.55, eb='open', hv=0.21, gutter=(True, True))
    Fr, Fl = r['F']
    for s_ in (Fr, Fl):
        sg = 1 if s_ is Fr else -1
        for z in ((-D + 0.28,) if sg > 0 else (-D + 0.28, zf - 0.28)):
            downspout(m, s_, -sg * z, 0.62)
    # 大山墙挑檐下的斜撑
    for k, z, sg in (('F', zf, 1), ('B', -D, -1)):
        G = front(0, z) if sg > 0 else back(0, z)
        for x in (-4.35, 0, 4.35):
            y = YW + (W - abs(x)) * T - 0.12
            with m.rigid(x, z):
                brace(m, G.move(x * sg, y), 0.5, 0.52 if x else 0.6)

    # ---- 门廊 ----
    x0, x1, z1 = -1.55, 4.8, 5.2
    pw = 2.92
    cx = (x0 + x1) / 2
    hw = (x1 - x0) / 2
    slab(m, x0, x1, zf, z1, F0 - 0.02, 0.1, DECK, TRIM)
    m.pad(x0, x1, zf, z1, F0 - 0.02)
    # 裙墙（毛石），台阶处断开
    for G, L in ((front(x0, z1 - 0.06), x1 - x0), (right(x1 - 0.06, z1), z1 - zf), (left(x0 + 0.06, zf), z1 - zf)):
        m.patch(G, [0, F0 - 0.1], lambda _: 0, lambda _: L, MASON, 1.2 if lod == 0 else 9)
    piers = [(x0 + 0.2, z1 - 0.2), (1.62, z1 - 0.2), (x1 - 0.2, z1 - 0.2)]
    pt = F0 + 0.74
    for px, pz in piers:
        pier(m, px, pz, 0, pt, 0.24)
        post(m, px, pz, pt + 0.08, 2.6, 0.13, TRIM, 'taper')
        m.solid(px - 0.24, px + 0.24, pz - 0.24, pz + 0.24, 2.6)
    # 矮栏墙（瓦片贴面，木压顶）
    rh = F0 + 0.62
    xa, xb = piers[1][0] + 0.24, piers[2][0] - 0.24
    for (a0, a1, G) in ((xa, xb, None), (None, None, 1)):
        if G is None:
            m.box(WORLD, a0, a1, F0 - 0.02, rh, z1 - 0.32, z1 - 0.14, WALL2, 'LRUD')
            m.box(WORLD, a0, a1, rh, rh + 0.05, z1 - 0.36, z1 - 0.1, TRIM, 'LR')
            m.solid(a0, a1, z1 - 0.32, z1 - 0.14, rh + 0.05)
        else:
            px = piers[2][0]
            m.box(WORLD, px - 0.09, px + 0.09, F0 - 0.02, rh, zf, z1 - 0.48, WALL2, 'FBUD')
            m.box(WORLD, px - 0.13, px + 0.13, rh, rh + 0.05, zf, z1 - 0.48, TRIM, 'FB')
            m.solid(px - 0.09, px + 0.09, zf, z1 - 0.48, rh + 0.05)
            px = piers[0][0]
            m.box(WORLD, px - 0.09, px + 0.09, F0 - 0.02, rh, zf, z1 - 0.48, WALL2, 'FBUD')
            m.box(WORLD, px - 0.13, px + 0.13, rh, rh + 0.05, zf, z1 - 0.48, TRIM, 'FB')
            m.solid(px - 0.09, px + 0.09, zf, z1 - 0.48, rh + 0.05)
    # 梁、吊顶、门廊的小人字顶
    beam_x(m, x0 + 0.02, x1 - 0.02, z1 - 0.24, 2.6, pw, 0.22, skip='')
    for px in (x0 + 0.24, x1 - 0.24):
        beam_z(m, px, zf, z1 - 0.35, 2.6, pw, 0.22)
    ceiling(m, x0 + 0.1, x1 - 0.1, zf, z1 - 0.3, 2.74)
    G = front(x0, z1 - 0.14, 0)
    Lp = x1 - x0
    wall(m, G, Lp, pw, [Op(Lp / 2, 3.18, 1.5, 0.42, louver, hole=False)], WALL2, gable_top(Lp, pw, T), pw - 0.02)
    m.box(G, 0.02, Lp - 0.02, pw - 0.08, pw + 0.015, 0, 0.034, TRIM, 'BLR')
    q = gable_roof(m, x0, x1, zf, z1 - 0.14, pw, P, 'z', oe=0.5, og=0.5, eb='open', ends=(False, True), hv=0.2, inner=(0, 0))
    downspout(m, q['F'][0], -(zf + 0.09), 0.5)
    for x in (x0 + 0.24, cx, x1 - 0.24):
        y = pw + (hw - abs(x - cx)) * T - 0.12
        with m.rigid(x, z1):
            brace(m, G.move(x - x0, y), 0.46, 0.4 if x != cx else 0.5)
    # 台阶、门灯
    sx0, sx1 = x0 + 0.5, piers[1][0] - 0.26
    ze = steps(m, sx0, sx1, z1, F0 - 0.02, 4, 0.3, CONC, cheek=MASON)
    pendant(m, ((sx0 + sx1) / 2, 2.74, (zf + z1) / 2 - 0.1), 0.18)
    lantern(m, front(0, zf).move(0.95, 0), 1.95)
    mat_rug(m, 0.1, zf + 0.4, F0 - 0.02)
    # 后门的小台子
    slab(m, 0.3, 2.1, -D - 1.0, -D, F0 - 0.04, F0, CONC, CONC, 'UBLR')
    m.box(WORLD, 0.5, 1.9, 0, 0.24, -D - 1.3, -D - 1.0, CONC, 'DF')
    m.pad(0.3, 2.1, -D - 1.0, -D, F0 - 0.04)
    m.pad(0.5, 1.9, -D - 1.3, -D - 1.0, 0.24)

    # 烟囱、通风管、电表
    chimney(m, -2.35, -1.7, -1.3, -0.35, 3.9, 6.05, MASON, 2)
    if lod == 0:
        vent_pipe(m, Fr.at(3.2, 2.2, 0.03)); vent_pipe(m, Fl.at(-3.6, 1.2, 0.03), 0.28, 0.035)
        box_vent(m, Fr, 1.0, 3.6)
    with m.anc(z=float(m.gz(-0.9))):
        meter(m, right(W, zf).move(2.9, 0.3))
    # 碰撞
    m.solid(-W, W, -D, zf, YW + 0.8)
    m.solid(x0, x1, zf, z1 + 0.3, 4.2, 2.6)
    # ---- 墙根的灌木 ----
    planting(m, front(0, zf), -4.65, -1.75, 0.36, 3)
    planting(m, front(0, z1), 1.95, 4.5, 0.3, 4)
    planting(m, right(W, 0), -1.9, 0.6, 0.34, 5)
    m.info = dict(path=(( sx0 + sx1) / 2, ze, 1.5))
    return m
