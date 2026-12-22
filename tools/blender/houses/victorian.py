"""六号：维多利亚式两层木屋。尖四坡顶加一面陡山墙，左边通高的三面凸窗，右边车木柱门廊，花格、托架、鱼鳞瓦山花。"""
from math import atan2, cos, pi, radians, sin, tan

from kit import *
from parts import *
from roofs import *
from body import *

SPEC = dict(cn='维多利亚式木屋', W=9.0, D=10.8, w=(8.0, 10.4), d=(8.8, 12.4), floors=2, roof='shingle')


def edge_post(m, x, z, y0, y1, ang, w=0.055, t=0.03):
    """凸窗转角的竖木条，朝向两面墙的角平分线。"""
    if m.lod == 2:
        return
    F = Frame((x, 0, z), (cos(ang), 0, -sin(ang)))
    m.box(F, -w, w, y0, y1, -0.03, t, TRIM, 'UDB')


def make(lod=0):
    m = Mesh(SPEC['W'], SPEC['D'], lod)
    W, D = 4.5, 5.4
    F0, F1, YW, P = 0.76, 3.95, 6.45, 37
    T = tan(radians(P))
    m.floor = [F0, F1]
    zm = 3.3                         # 主屋正墙
    zw, zb = 4.2, 5.05               # 翼房的侧墙到这里、凸窗正面
    x0, x1 = -4.2, 0.0               # 翼房
    q = zb - zw
    yb = YW - 0.18                   # 山花底下的檐底高度
    dh = lambda a, b, w=0.85, h=1.7, n=1, g=(1, 1), **k: Op(a, b, w, h, window, units=((1, 'dh', g),) * n, trim='vict', **k)
    l, u = F0 + 0.6, F1 + 0.55
    fb = 0.62                        # 砖基座高

    # ---- 主屋 ----
    walls(m, -W, W, -D, zm, fb, YW, {
        'R': [dh(1.5, l), dh(3.7, l), dh(6.6, l + 0.5, 0.7, 1.1), dh(1.5, u, h=1.55), dh(4.1, u + 0.3, 0.6, 1.0), dh(6.8, u, h=1.55)],
        'L': [dh(1.7, l + 0.4, 0.8, 1.2), dh(4.2, l), dh(6.6, l), dh(1.8, u, h=1.55), dh(4.4, u + 0.3, 0.6, 1.0), dh(6.8, u, h=1.55)],
        'B': [dh(1.5, l + 0.45, 1.6, 1.15, 2), Op(4.4, F0, 0.95, 2.1, door, style='half', trim='vict'), dh(7.2, l), dh(1.6, u, h=1.55), dh(4.5, u + 0.25, 0.65, 1.1), dh(7.3, u, h=1.55)],
    }, only='RLB')
    wall(m, front(x1, zm), W - x1, YW, [Op(1.1, F0, 1.35, 2.62, door, style='craft', transom=0.42, sides=(0.0, 0.3), trim='vict'), dh(3.3, l, 0.9, 1.8), dh(1.1, u, h=1.5), dh(3.3, u, h=1.5)], WALL, None, fb if lod else F0 - 0.1)
    wall(m, front(-W, zm), x0 + W, YW, [], WALL, None, fb)
    # 砖基座
    for F, L in ((right(W, zm), zm + D), (back(W, -D), 2 * W), (left(-W, -D), zm + D), (front(-W, zm), x0 + W), (left(x0, zm), zw - zm)):
        m.quad(F, [(-0.03, 0, 0.03), (L + 0.03, 0, 0.03), (L + 0.03, fb, 0.03), (-0.03, fb, 0.03)], MASON)
    water_table(m, -W, W, -D, zm, fb, 'RLB', cuts={'B': [(3.8, 5.0)]})
    corners4(m, -W, W, -D, zm, fb + 0.14, YW - 0.2, ('BL', 'BR', 'FR', 'FL'))
    belt(m, -W, W, -D, zm, F1 - 0.42, 'RLB', 0.2)

    # ---- 翼房和通高的凸窗 ----
    wall(m, left(x0, zm), zw - zm, YW, [], WALL, None, fb)
    wall(m, right(x1, zw), zw - zm, YW, [], WALL, None, F0 - 0.1)
    s2 = 0.70710678
    La = q / s2
    faces = [(Frame((x0, 0, zw), (s2, 0, s2)), La), (front(x0 + q, zb), x1 - x0 - 2 * q), (Frame((x1 - q, 0, zb), (s2, 0, -s2)), La)]
    for i, (F, L) in enumerate(faces):
        if i == 1:
            ops = [dh(L / 2, l, 1.75, 1.8, 2), dh(L / 2, u, 1.75, 1.5, 2)]
        else:
            ops = [dh(L / 2, l, 0.66, 1.8, side=0.08), dh(L / 2, u, 0.66, 1.5, side=0.08)]
        wall(m, F, L, yb, ops, WALL, None, fb)
        m.quad(F, [(-0.0124, 0, 0.03), (L + 0.0124, 0, 0.03), (L + 0.0124, fb, 0.03), (-0.0124, fb, 0.03)], MASON)
        if lod < 2:
            m.box(F, -0.01, L + 0.01, fb, fb + 0.12, 0, 0.045, TRIM, 'BLR')
            m.box(F, -0.01, L + 0.01, F1 - 0.42, F1 - 0.2, 0, 0.035, TRIM, 'BLR')
            m.box(F, -0.02, L + 0.02, F1 - 0.2, F1 - 0.16, 0, 0.075, TRIM, 'BLR')
            m.box(F, 0, L, yb - 0.2, yb, 0, 0.035, TRIM, 'BLRU')
        if lod == 0:                 # 两层窗之间的镶板
            n = 3 if i == 1 else 1
            for k in range(n):
                a0, a1 = L * k / n + 0.16, L * (k + 1) / n - 0.16
                m.ring(F, a0, a1, F1 - 0.08, F1 + 0.36, 0.04, 0, 0.018, TRIM)
    for x, z, a in ((x0, zw, -3 * pi / 8), (x0 + q, zb, -pi / 8), (x1 - q, zb, pi / 8), (x1, zw, 3 * pi / 8)):
        edge_post(m, x, z, fb + 0.12, yb, a)
    # 山花：鱼鳞瓦
    Lb = x1 - x0
    G = front(x0, zb)
    wall(m, G, Lb, YW, [Op(Lb / 2, YW + 0.32, 0.62, 0.82, window, units=((1, 'fix', (1, 1)),), trim='vict')], WALL2, gable_top(Lb, YW, T), YW - 0.02)
    m.box(G, 0, Lb, yb - 0.02, YW + 0.02, 0, 0.05, TRIM, 'BLR')
    ceiling(m, x0, x1, zw, zb, yb)
    if lod == 0:
        m.box(G, -0.03, Lb + 0.03, YW + 0.02, YW + 0.06, 0, 0.1, TRIM, 'B')
        n = 13
        for k in range(n):           # 一排小方齿
            a = Lb * (k + 0.5) / n
            m.box(G, a - 0.045, a + 0.045, YW - 0.07, YW + 0.02, 0.05, 0.085, TRIM, 'BU')
    for x, sg in ((x0 + 0.05, -1), (x1 - 0.05, 1)):       # 切角下面的吊托
        with m.rigid(x, zw):
            if lod < 2:
                scroll_bracket(m, front(x, zw - 0.0, yb), q - 0.05, 0.55, 0.07)

    # ---- 门廊 ----
    zp = 5.2
    yc = 3.36
    slab(m, x1, W, zm, zp, F0 - 0.02, 0.14, DECK, TRIM, 'UFRL')
    m.pad(x1, W, zm, zp, F0 - 0.02)
    # 门廊下的木格栅
    for F, L in ((front(x1, zp - 0.12), W - x1), (right(W - 0.12, zp - 0.12), zp - 0.12 - zm), (left(x1 + 0.03, zw), zp - 0.12 - zw)):
        m.quad(F, [(0, 0, 0), (L, 0, 0), (L, F0 - 0.16, 0), (0, F0 - 0.16, 0)], DARK)
        if lod == 0:
            H = F.move(0, 0, 0.02)
            n = int(L / 0.2)
            for k in range(n + 1):
                a = L * k / n
                m.box(H, a - 0.02, a + 0.02, 0.02, F0 - 0.16, 0, 0.02, TRIM, 'BUD')
            for j in range(3):
                m.box(H, 0, L, 0.08 + j * 0.19, 0.12 + j * 0.19, 0.02, 0.035, TRIM, 'BLR')
    ceiling(m, x1, W, zm, zp - 0.1, yc)
    px = [x1 + 0.12, 1.95, W - 0.14]
    zz = zp - 0.14
    for x in px:
        post(m, x, zz, F0 - 0.02, yc - 0.12, 0.062, style='turned')
        m.solid(x - 0.08, x + 0.08, zz - 0.08, zz + 0.08, yc)
    post(m, W - 0.14, zm + 0.08, F0 - 0.02, yc - 0.12, 0.062, style='turned')
    beam_x(m, x1, W, zz, yc - 0.12, yc + 0.1, 0.15)
    beam_z(m, W - 0.14, zm, zz, yc - 0.12, yc + 0.1, 0.15)
    spindles(m, px[0] + 0.06, px[1] - 0.06, zz, yc - 0.4, yc - 0.12)
    spindles(m, px[1] + 0.06, px[2] - 0.06, zz, yc - 0.4, yc - 0.12)
    spindles(m, zz - 0.06, zm + 0.14, W - 0.14, yc - 0.4, yc - 0.12, 'z')
    if lod < 2:
        for x, sg in ((px[0], 1), (px[1], -1), (px[1], 1), (px[2], -1)):
            with m.rigid(x, zz):
                F = Frame((x + sg * 0.06, yc - 0.4, zz), (0, 0, -sg))
                scroll_bracket(m, F, 0.36, 0.36, 0.035)
    railing(m, (px[1] + 0.07, zz), (px[2] - 0.07, zz), 0.86, F0 - 0.02, kind='turned', gap=0.14, bal=0.04)
    railing(m, (W - 0.14, zz - 0.07), (W - 0.14, zm + 0.14), 0.86, F0 - 0.02, kind='turned', gap=0.14, bal=0.04)
    railing(m, (px[0], zw), (px[0], zz - 0.07), 0.86, F0 - 0.02, kind='turned', gap=0.14, bal=0.04)
    m.solid(px[0] - 0.08, px[0] + 0.08, zw, zz, F0 + 0.86)
    m.solid(px[1], W, zz - 0.08, zz + 0.08, F0 + 0.86)
    m.solid(W - 0.22, W - 0.06, zm, zz, F0 + 0.86)
    ze = steps(m, 0.3, 1.8, zp, F0 - 0.02, 5, 0.28, TRIM, tread=DECK)
    for x in (0.26, 1.84):           # 台阶两边的木扶手和灯柱
        with m.rigid(x, None):
            if lod < 2:
                m.bar((x, F0 + 0.82, zp - 0.05), (x, 0.96, ze - 0.05), 0.075, 0.05, TRIM)
                m.bar((x, F0 + 0.06, zp - 0.05), (x, 0.2, ze - 0.05), 0.05, 0.05, TRIM)
                n = 7 if lod == 0 else 4
                for k in range(1, n):
                    f = k / n
                    z = zp - 0.05 + (ze - zp) * f
                    y = lambda a, b: a + (b - a) * f
                    m.box(WORLD, x - 0.018, x + 0.018, y(F0 + 0.06, 0.2), y(F0 + 0.8, 0.94), z - 0.018, z + 0.018, TRIM, 'UD')
            m.box(WORLD, x - 0.06, x + 0.06, 0, 1.04, ze - 0.1, ze + 0.02, TRIM, 'D')
            if lod == 0:
                m.box(WORLD, x - 0.085, x + 0.085, 1.04, 1.08, ze - 0.125, ze + 0.045, TRIM)
            m.solid(x - 0.07, x + 0.07, zp, ze + 0.02, 1.1)
    pendant(m, (1.05, yc, zm + 0.95), 0.2, 1.0)
    mat_rug(m, 0.95, zm + 0.45, F0 - 0.02, 0.8)
    m.box(front(x1, zm), 0, W - x1, 0, F0 - 0.1, 0, 0.01, DARK, 'BUDLR') if lod == 0 else None

    # ---- 屋顶 ----
    S = shed_roof(m, x1, W, (0, 0, 1), zp, yc + 0.1, zp - zm, 20, oe=0.32, og=0.2, eb='box', ends=(False, True), hv=0.15, fas=0.15, cheek=((WALL2, yc), (WALL2, yc)))
    r = hip_roof(m, -W, W, -D, zm, YW, P, oe=0.42, eb='box')
    d = Lb / 2 + 0.15
    q2 = gable_roof(m, x0, x1, zm, zb, YW, P, 'z', oe=0.42, og=0.38, eb='box', ends=(False, True), inner=(d, 0), hv=0.22)
    # 山墙尖上的扇形花板
    with m.rigid(x0 + Lb / 2, zb):
        H = front(x0 + Lb / 2, zb + 0.33, q2['yr'])
        if lod < 2:
            w = 0.95
            m.prism(H, [(-w, -w * T - 0.22), (w, -w * T - 0.22), (0, -0.22)][::1], -0.02, 0.01, TRIM, 'FB')
            if lod == 0:
                for k in range(7):
                    a = pi * (k + 0.5) / 7
                    e = 0.52
                    m.bar(H.at(0.1 * cos(a), -w * T - 0.2 + 0.1 * sin(a), 0.02), H.at(e * 1.2 * cos(a) * (0.62 + 0.38 * abs(cos(a))), -w * T - 0.2 + e * sin(a) * 0.8, 0.02), 0.03, 0.03, WALL2, up=H.n)
        finial(m, H.at(0, 0.05, 0.03), 0.62, 0.05)
    finial(m, (r['cx'], r['yr'] + 0.05, r['cz'] + r['rz']), 0.7, 0.055)
    if r['rz'] > 0.2 or r['rx'] > 0.2:
        finial(m, (r['cx'] - r['rx'], r['yr'] + 0.05, r['cz'] - r['rz']), 0.7, 0.055)
    Bk, Ff = r['F']['B'], r['F']['F']
    downspout(m, Bk, -W + 0.3, 0.42); downspout(m, Bk, W - 0.3, 0.42); downspout(m, Ff, W - 0.3, 0.42, 4.35, kick=False)
    downspout(m, S, W - 0.04, 0.32, 0.12, -0.02)
    chimney(m, 2.0, 2.75, -2.3, -1.6, YW + 1.2, r['yr'] + 0.35, MASON, 3)
    if lod == 0:
        vent_pipe(m, Bk.at(-1.0, 1.4, 0.03)); vent_pipe(m, Bk.at(1.2, 2.0, 0.03), 0.28, 0.035)
    with m.anc(z=float(m.gz(-1.0))):
        meter(m, right(W, zm).move(5.3, 0.0))
    # 后门的小台子
    zz2 = -D
    slab(m, W - 5.1, W - 3.7, zz2 - 1.1, zz2, F0 - 0.02, 0.7, DECK, TRIM, 'UBLR')
    m.pad(W - 5.1, W - 3.7, zz2 - 1.1, zz2, F0 - 0.02)
    m.solid(W - 5.1, W - 3.7, zz2 - 1.1, zz2, F0 - 0.1)
    for k in range(3):               # 从小台子侧面下去的三级木台阶
        y = (F0 - 0.02) * (3 - k) / 4
        m.box(WORLD, W - 3.7 + 0.28 * k, W - 3.7 + 0.28 * (k + 1), 0, y, zz2 - 1.0, zz2 - 0.02, TRIM, 'LDU')
        m.box(WORLD, W - 3.7 + 0.28 * k, W - 3.7 + 0.28 * (k + 1) + 0.02, y - 0.035, y + 0.004, zz2 - 1.02, zz2 - 0.02, DECK, 'L')
        m.pad(W - 3.7 + 0.28 * k, W - 3.7 + 0.28 * (k + 1), zz2 - 1.0, zz2, y)

    # ---- 碰撞 ----
    m.solid(-W, W, -D, zm, YW + 1.6)
    m.solid(x0, x1, zm, zw, YW + 1.0)
    m.solid(x0 + q * 0.6, x1 - q * 0.6, zw, zb, YW + 1.0)
    m.solid(x1, W, zm, zp + 0.2, yc + 0.8, yc - 0.1)
    # ---- 墙根的灌木 ----
    planting(m, front(0, zb + 0.03), -3.3, -0.95, 0.34, 13)
    planting(m, front(0, zp), 2.05, 4.3, 0.36, 14)
    planting(m, right(W, 0), -2.6, 1.6, 0.4, 15)
    m.info = dict(path=(1.05, ze, 1.5))
    return m
