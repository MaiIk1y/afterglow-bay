"""坡屋顶：双坡、四坡、单坡；挑檐（封檐板、檐底、天沟、落水管、露明椽子）、封山板、屋脊。

每片坡面用自己的坐标框：a 沿檐口（面对这一坡时向右），b 顺坡向上（墙线处为 0，挑檐为负），c 垂直屋面向外。
yw 是墙线处屋面板的高度，墙砌到这里为止。
瓦的花纹在着色器里按未伸缩的坐标画，这里只在檐口、屋脊、山墙边上做真的瓦片。
"""
from math import cos, hypot, pi, radians, sin, tan

import numpy as np

from kit import CONC, DARK, GUTT, METAL, ROOF, SOFF, STEEL, TRIM, UP, WALL, WALL2, WORLD, Frame, unit

TP = 0.24          # 筒瓦一列的宽度（着色器里同一个数）
TR = 0.40          # 筒瓦一行的长度


def slope(h, wall, yw, pitch):
    """朝 h 方向的一片坡：墙线在原点沿 h 方向 wall 处。a 等于世界坐标在 u 方向上的投影。"""
    h = unit(h)
    F = Frame(h * wall + UP * yw, np.cross(UP, h), -h * cos(pitch) + UP * sin(pitch))
    F.h, F.p, F.yw = h, pitch, yw
    F.H = Frame(F.o, F.u, UP)         # 同一条墙线上的竖直坐标框：(a, 高, 朝外)
    return F


def cover(m, F, bs, aL, aR, t, edge='ELR', da=1.3, mat=ROOF):
    """铺瓦的那一层：面、檐口边、两侧边。"""
    if m.lod == 2:
        bs = [bs[0], bs[-1]]; da = 99
    elif m.lod == 1:
        bs = [bs[0], (bs[0] + bs[-1]) / 2, bs[-1]]; da = 3
    if m.lod and t < 0.05:
        edge = ''          # 三厘米厚的瓦边中远处只会闪，省掉；封檐板、封山板加高到屋面，缝就看不见了
    m.patch(F, bs, aL, aR, mat, da, t)
    b0, b1 = bs[0], bs[-1]
    if 'E' in edge:
        m.patch(Frame(F.at(0, b0, 0), F.u, F.n), [0, t], lambda _: aL(b0), lambda _: aR(b0), mat, da)
    if 'L' in edge:
        m.quad(F, [(aL(b0), b0, 0), (aL(b0), b0, t), (aL(b1), b1, t), (aL(b1), b1, 0)], mat)
    if 'R' in edge:
        m.quad(F, [(aR(b0), b0, 0), (aR(b1), b1, 0), (aR(b1), b1, t), (aR(b0), b0, t)], mat)


def barrel(m, P0, P1, up, r0, r1, seg=6, mat=ROOF, end=True, thick=0.014, under=0.0):
    """一片筒瓦：P0 是下端。"""
    P0, P1 = np.asarray(P0, float), np.asarray(P1, float)
    d = unit(P1 - P0)
    n = unit(up - d * (up @ d))
    s = np.cross(n, d)
    th = np.linspace(0, pi, seg + 1)
    ring = lambda c, r: [c + s * r * cos(t) + n * r * sin(t) for t in th]
    nr = [s * cos(t) + n * sin(t) for t in th]
    A, B = ring(P0, r0), ring(P1, r1)
    Q, N = [], []
    k = seg + 1
    for i in range(seg):
        # s × n = −d，所以按 A→B 的方向排
        Q.append((i, k + i, k + i + 1, i + 1))
        N.append((nr[i], nr[i], nr[i + 1], nr[i + 1]))
    # 检查朝向：第一片的法线要朝外
    P = np.array(A + B)
    q = Q[0]
    f = np.cross(P[q[1]] - P[q[0]], P[q[2]] - P[q[0]])
    if f @ nr[0] < 0:
        Q = [q[::-1] for q in Q]; N = [x[::-1] for x in N]
    m.add(P, Q, mat, N)
    if under:           # 从下面看得见的那一段封上底
        e = P0 + d * min(under, float(np.linalg.norm(P1 - P0)))
        q = [P0 - s * r0, e - s * r0, e + s * r0, P0 + s * r0]
        f = np.cross(q[1] - q[0], q[2] - q[0])
        m.add(np.array(q if f @ n < 0 else q[::-1]), [0, 1, 2, 3], DARK)
    if end:
        if end == 'lip':
            thick = 0.028
        C = ring(P0, r0 - thick)
        P = np.array(A + C)
        Q = [(i, i + 1, k + i + 1, k + i) for i in range(seg)]
        f = np.cross(P[Q[0][1]] - P[Q[0][0]], P[Q[0][2]] - P[Q[0][0]])
        if f @ d > 0:
            Q = [q[::-1] for q in Q]
        m.add(P, Q, mat)
        if end == 'lip':
            return
        pl = [p + d * 0.02 for p in C]
        f = np.cross(pl[2] - pl[0], pl[4] - pl[0]) if seg >= 4 else np.cross(pl[1] - pl[0], pl[2] - pl[0])
        m.poly(pl if f @ d < 0 else pl[::-1], DARK)


def tile_eave(m, F, a0, a1, b0, t, rows=2):
    """檐口的头两排筒瓦（盖瓦），列的位置和着色器对齐。"""
    if m.lod:
        return
    # 行的分界也和着色器对齐：顺坡坐标 v = 点乘，取 TR 的整数倍
    v0 = float(F.at(0, 0, 0) @ F.v)
    k0, k1 = int(np.ceil(a0 / TP - 0.5)), int(np.floor(a1 / TP - 0.5))
    j = np.floor((v0 + b0 + 0.2) / TR) + 1
    bn = [b0 - 0.05] + [(j + i) * TR - v0 for i in range(rows)]
    for i in range(rows):
        lo, hi = bn[i] - (0.045 if i else 0), bn[i + 1]
        for k in range(k0, k1 + 1):
            a = (k + 0.5) * TP
            # 最后一排的上端沉进屋面，和着色器画的瓦接上
            barrel(m, F.at(a, lo, t + 0.012), F.at(a, hi, t - (0.012 if i < rows - 1 else 0.074)), F.n, 0.084, 0.072, 5, end='lip' if i else True, under=0 if i else 0.09)


def ridge(m, p0, p1, style, nl=None, nr=None, close=True):
    """屋脊、斜脊：p0（低端或起点）→ p1。瓦：一节节半圆脊瓦；油毡瓦：折成人字的盖瓦；nl、nr 是两侧坡面的法线。"""
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    L = float(np.linalg.norm(p1 - p0))
    d = (p1 - p0) / L
    up = unit((nl + nr) if nl is not None else UP - d * d[1])
    if m.lod == 2:
        return
    if style == 'tile':
        if m.lod == 1:
            barrel(m, p0 - up * 0.02, p1 - up * 0.02, up, 0.12, 0.12, 3, end=False)
            return
        n = max(1, int(round(L / 0.38)))
        for k in range(n):
            a, b = L * k / n - 0.045, L * (k + 1) / n
            barrel(m, p0 + d * a - up * 0.005, p0 + d * b - up * 0.028, up, 0.118, 0.1, 7, end=True)
        return
    # 人字盖瓦
    side = lambda n_: unit(np.cross(n_, d))
    sl, sr = side(nl), side(nr)
    if sl @ sr > 0 or True:
        sl = sl if sl @ up < 0 else -sl
        sr = sr if sr @ up < 0 else -sr
    w = 0.15
    n = 1 if m.lod else max(1, int(round(L / 0.24)))
    for k in range(n):
        a, b = L * k / n - (0.03 if k else 0), L * (k + 1) / n
        for s_, nn in ((sl, nl), (sr, nr)):
            e0, e1 = (0.02, 0.006) if m.lod == 0 else (0.015, 0.015)
            A, B = p0 + d * a, p0 + d * b
            q = [A + nn * 0 + up * e0, B + up * e1, B + s_ * w + nn * e1, A + s_ * w + nn * e0]
            f = np.cross(q[1] - q[0], q[2] - q[0])
            fl = f @ nn < 0
            m.add(np.array(q[::-1] if fl else q), [0, 1, 2, 3], ROOF)
            if m.lod == 0:
                lo = [A + s_ * w + nn * e0, B + s_ * w + nn * e1, B + s_ * w, A + s_ * w]
                f = np.cross(lo[1] - lo[0], lo[2] - lo[0])
                m.add(np.array(lo[::-1] if f @ s_ < 0 else lo), [0, 1, 2, 3], ROOF)
                fr = [A + up * e0, A + s_ * w + nn * e0, A + s_ * w, A]
                f = np.cross(fr[1] - fr[0], fr[2] - fr[0])
                m.add(np.array(fr[::-1] if f @ d > 0 else fr), [0, 1, 2, 3], ROOF)


GUT = [(-0.115, 0), (0, 0), (0, 0.112), (-0.03, 0.12), (-0.052, 0.098), (-0.115, 0.07)]


def eave(m, F, a0, a1, oe, style='box', ends=('gable', 'gable'), gutter=True, rafters=0.61, fas=0.19, w0=None, w1=None, t=0.035, rmat=TRIM, corbel=False, ret=(0, 0)):
    """一条檐口。ret：两端伸出墙外多少（山墙挑檐），箱形檐口要在那里封上背面。a0、a1 是挑檐外沿的两端；w0、w1 是墙的两端（四坡顶转角处檐底要切 45 度）。
    style：box 封檐板 + 平的檐底；open 露明椽子。"""
    H = F.H
    ye = -oe * tan(F.p)
    up = t + 0.012 if m.lod and t < 0.05 else 0.01
    w0 = a0 if w0 is None else w0
    w1 = a1 if w1 is None else w1
    if style == 'box':
        ys = ye - fas + 0.015
        if m.lod == 2:
            m.quad(H, [(a0, ys, 0), (a1, ys, 0), (a1, ys, oe), (a0, ys, oe)], SOFF)
            m.quad(H, [(a0, ye - fas, oe), (a1, ye - fas, oe), (a1, ye + up + 0.01, oe), (a0, ye + up + 0.01, oe)], TRIM)
            return ys
        m.patch(Frame(H.at(0, 0, oe), H.u, H.v), [ye - fas, ye + up], lambda _: a0, lambda _: a1, TRIM, 2.0 if m.lod == 0 else 9)
        m.quad(H, [(a0, ye - fas, oe - 0.02), (a1, ye - fas, oe - 0.02), (a1, ye - fas, oe), (a0, ye - fas, oe)], TRIM)
        # 檐底：朝下
        n = max(1, int((a1 - a0) / (0.9 if m.lod == 0 else 4)))
        P, Q = [], []
        for k in range(n + 1):
            f = k / n
            P += [(w0 + (w1 - w0) * f, ys, 0), (a0 + (a1 - a0) * f, ys, oe - 0.01)]
            if k:
                i = 2 * k
                Q.append((i - 2, i, i + 1, i - 1))
        m.add(H.pts(P), Q, SOFF)
        for e, a, sg in ((ends[0], a0, -1), (ends[1], a1, 1)):
            if e == 'gable':        # 檐口两头封上（三角形的侧板）
                pl = [(a, ye - fas, oe), (a, ye + 0.01, oe), (a, 0, 0), (a, ye - fas, 0)]
                m.quad(H, pl[::-1] if sg > 0 else pl, TRIM)
                g = ret[0] if sg < 0 else ret[1]
                if g > 0.02:        # 挑出墙外那一段的背面
                    q = [(a, ye - fas, 0), (a - sg * g, ye - fas, 0), (a - sg * g, 0, 0), (a, 0, 0)]
                    m.quad(H, q if sg > 0 else q[::-1], TRIM)
    else:
        be = -oe / cos(F.p)
        # 屋面板底下看得见的木板
        if m.lod < 2:
            n = max(1, int((a1 - a0) / (1.2 if m.lod == 0 else 5)))
            P = [(a0 + (a1 - a0) * k / n, b, -0.03) for b in (be, 0.05) for k in range(n + 1)]
            Q = [(k + 1, k, n + 1 + k, n + 2 + k) for k in range(n)]
            m.add(F.pts(P), Q, SOFF)
            m.quad(F, [(a0, be, -0.03), (a1, be, -0.03), (a1, be, up - 0.01), (a0, be, up - 0.01)], TRIM)
        else:
            m.quad(F, [(a1, be, -0.03), (a0, be, -0.03), (a0, 0.05, -0.03), (a1, 0.05, -0.03)], SOFF)
            m.quad(F, [(a0, be, -0.06), (a1, be, -0.06), (a1, be, up), (a0, be, up)], TRIM)
        if m.lod == 0 and rafters:
            n = max(1, int(round((w1 - w0 - 0.1) / rafters)))
            for k in range(n + 1):
                a = w0 + 0.05 + (w1 - w0 - 0.1) * k / n
                q = 0.036 if corbel else 0.024
                h = 0.12 if corbel else 0.115
                if corbel:       # 端头做成曲线的托木
                    G = Frame(F.at(a + q, 0, -0.03), -F.v, F.n)
                    L = -be - 0.03
                    pl = [(-0.05, -h), (L * 0.55, -h), (L * 0.78, -h * 0.78), (L * 0.93, -h * 0.5), (L, -h * 0.42), (L, 0), (-0.05, 0)]
                    m.prism(G, pl, 0, 2 * q, rmat, 'FB', True, (6,))
                else:
                    m.box(F, a - q, a + q, be + 0.04, 0.05, -0.03 - h, -0.03, rmat, 'F')
        ys = -0.03
    if gutter and m.lod < 2:
        y = ye + (0.0 if style == 'box' else -0.0)
        G = H.move(0, y, oe if style == 'box' else oe + 0.005)
        if m.lod == 0:
            m.sweep(G, GUT, a0, a1, GUTT, skip=(0,) if style == 'box' else ())
            m.quad(G, [(a0 + 0.02, 0.001, 0.1), (a1 - 0.02, 0.001, 0.1), (a1 - 0.02, 0.001, 0.014), (a0 + 0.02, 0.001, 0.014)], DARK)
        else:
            m.box(G, a0, a1, -0.11, up - 0.01, 0, 0.11, GUTT, 'B')
    return ys


def downspout(m, F, a, oe, y0=0.12, off=0.0, kick=True, style='box'):
    """落水管：从天沟斜着拐回墙面，贴墙下到地面，底下一个弯头。"""
    if m.lod == 2:
        return
    H = F.H
    ye = -oe * tan(F.p) - 0.11
    q0, q1 = 0.04, 0.03
    top = ye - 0.08
    wallc = 0.045 + off
    ybot = y0 - F.yw
    if m.lod:
        yb = ye              # 中距离不画斜着的那一节，管子直接伸进檐底
    elif oe > 0.12:
        c0 = oe + 0.055
        yb = top - (c0 - wallc) * 0.75
        m.box(H, a - q0, a + q0, top, ye + 0.02, c0 - q1, c0 + q1, GUTT, 'UD')
        m.hexa(H.pts([(a - q0, yb, wallc - q1), (a + q0, yb, wallc - q1), (a + q0, top, c0 - q1), (a - q0, top, c0 - q1),
                      (a - q0, yb, wallc + q1), (a + q0, yb, wallc + q1), (a + q0, top, c0 + q1), (a - q0, top, c0 + q1)]), GUTT, 'UD')
    else:
        yb = ye
    m.box(H, a - q0, a + q0, ybot, yb, wallc - q1, wallc + q1, GUTT, 'UD')
    if m.lod == 0:
        if kick:
            m.hexa(H.pts([(a - q0, ybot - 0.1, wallc + 0.1), (a + q0, ybot - 0.1, wallc + 0.1), (a + q0, ybot, wallc - q1), (a - q0, ybot, wallc - q1),
                          (a - q0, ybot - 0.06, wallc + 0.16), (a + q0, ybot - 0.06, wallc + 0.16), (a + q0, ybot, wallc + q1), (a - q0, ybot, wallc + q1)]), GUTT, 'U')
        for f in (0.22, 0.78):
            y = ybot + (yb - ybot) * f
            m.box(H, a - q0 - 0.018, a + q0 + 0.018, y - 0.012, y + 0.012, wallc - q1, wallc + q1 + 0.004, GUTT, 'B')


def rake(m, Fs, e, sg, og, half, oe, style='shingle', hv=0.2, t=0.035, eb='box', board=TRIM, fas=0.19):
    """山墙挑出的一侧：封山板、檐底。Fs = (两片坡面)；e 是山墙面的坐标，sg = ±1 朝外方向（沿屋脊轴的世界坐标）。"""
    F = Fs[0]
    axis = F.u * (1 if F.u @ np.abs(F.u) > 0 else -1)      # 屋脊方向的正轴
    out = axis * sg
    p = F.p
    yr = half * tan(p)
    ye = -oe * tan(p)
    E = e + sg * og
    # 山墙平面坐标框：n 朝外
    u = np.cross(UP, out)
    G = Frame(axis * E + UP * F.yw + (F.o - UP * F.yw - axis * (F.o @ axis)) * 0, u, UP)
    # 山墙面里横向坐标的零点放在屋脊下
    mid = ((Fs[0].o + Fs[1].o) / 2)
    mid = mid - axis * (mid @ axis) - UP * mid[1]
    G.o = G.o + mid
    rise = t / cos(p) if m.lod and t < 0.05 else 0.0       # 中远处瓦边省掉了，板子加高到屋面
    if m.lod == 2:
        k = rise + 0.02
        for s_ in (-1, 1):
            pl = [(s_ * (half + oe), ye - hv, 0), (0, yr - hv, 0), (0, yr + k, 0), (s_ * (half + oe), ye + k, 0)]
            m.quad(G, pl if s_ < 0 else [(0, yr - hv, 0), (half + oe, ye - hv, 0), (half + oe, ye + k, 0), (0, yr + k, 0)], board)
        # 挑出部分的底面
        for s_ in (-1, 1):
            a, b = (s_ * (half + oe), ye - 0.05), (0, yr - 0.05)
            pl = [(a[0], a[1], -og), (b[0], b[1], -og), (b[0], b[1], 0), (a[0], a[1], 0)]
            m.quad(G, pl if s_ < 0 else pl[::-1], SOFF)
        return G
    th = 0.028
    for s_ in (-1, 1):
        x0, x1 = s_ * (half + oe + 0.01), 0
        y0, y1 = -(oe + 0.01) * tan(p), yr
        pl = [(x0, y0 - hv), (x1, y1 - hv), (x1, y1 + rise), (x0, y0 + rise)]
        if s_ > 0:
            pl = [(x1, y1 - hv), (x0, y0 - hv), (x0, y0 + rise), (x1, y1 + rise)]
        m.prism(G, pl, -th, 0, board, 'FB')
        if m.lod == 0 and style != 'plain':          # 封山板上沿再加一条小线脚
            q = [(a, b + (hv - 0.055 if k in (0, 1) else 0)) for k, (a, b) in enumerate(pl)]
            m.prism(G, q, 0, 0.018, board, 'F')
        # 檐底（顺坡的木板）
        n = 4 if m.lod == 0 else 1
        ys = -0.03 / cos(p) if eb != 'box' else -0.06
        xs = [s_ * (half + (oe if eb != 'box' else 0)) * (1 - k / n) for k in range(n + 1)]
        P, Q = [], []
        for k, x in enumerate(xs):
            y = (half - abs(x)) * tan(p) + ys
            P += [(x, y, -og), (x, y, -th)]
            if k:
                i = 2 * k
                Q.append((i - 2, i, i + 1, i - 1) if s_ < 0 else (i, i - 2, i - 1, i + 1))
        m.add(G.pts(P), Q, SOFF)
    return G


def tile_rake(m, Fs, e, sg, og, half, oe, t):
    """瓦屋面的山墙边：一溜顺坡的筒瓦压边。"""
    if m.lod == 2:
        return
    for F in Fs:
        s_ = 1 if F.u @ np.abs(F.u) > 0 else -1
        a = s_ * (e + sg * (og - 0.05))
        b0, b1 = -oe / cos(F.p) - 0.05, half / cos(F.p)
        L = b1 - b0
        if m.lod == 1:
            barrel(m, F.at(a, b0, t), F.at(a, b1, t), F.n, 0.09, 0.09, 3, end=False, under=99)
            continue
        n = max(1, int(round(L / 0.38)))
        for k in range(n):
            barrel(m, F.at(a, b0 + L * k / n - (0.04 if k else 0), t + 0.018), F.at(a, b0 + L * (k + 1) / n, t - 0.004), F.n, 0.094, 0.08, under=9)


def gable_roof(m, x0, x1, z0, z1, yw, pitch, axis='x', oe=0.45, og=0.4, style='shingle', eb='box', ends=(True, True), gutter=(True, True),
               hv=0.2, t=0.035, board=TRIM, corbel=False, rafters=0.61, cap=True, fas=0.19, inner=(0, 0), rmat=TRIM):
    """双坡顶。axis 是屋脊方向；x0..z1 是墙的外皮。ends：两头是不是露出来的山墙；inner：不露的那头往里多伸多少。
    返回 dict：yr 屋脊高、F 两片坡（正向一侧在前）。"""
    p = radians(pitch)
    if axis == 'x':
        e0, e1, f0, f1 = x0, x1, z0, z1
        h = np.array([0, 0, 1.0])
    else:
        e0, e1, f0, f1 = z0, z1, x0, x1
        h = np.array([1.0, 0, 0])
    mid, half = (f0 + f1) / 2, (f1 - f0) / 2
    t = t if style != 'tile' else 0.06
    Fs = (slope(h, f1, yw, p), slope(-h, -f0, yw, p))
    E0 = e0 - (og if ends[0] else inner[0])
    E1 = e1 + (og if ends[1] else inner[1])
    br = half / cos(p)
    ov = 0.03 if style != 'tile' else 0.0
    be = -oe / cos(p) - ov
    ys = 0
    for k, F in enumerate(Fs):
        s_ = 1 if F.u @ np.abs(F.u) > 0 else -1
        a0, a1 = (E0, E1) if s_ > 0 else (-E1, -E0)
        en = ends if s_ > 0 else ends[::-1]
        r = 0.02 if style != 'tile' and not m.lod else 0.0
        A0, A1 = a0 - (r if en[0] else 0), a1 + (r if en[1] else 0)
        n = max(2, int((br - be) / 1.2))
        cover(m, F, [be + (br - be) * i / n for i in range(n + 1)], lambda b: A0, lambda b: A1, t, 'E' + ('L' if en[0] else '') + ('R' if en[1] else ''))
        if style == 'tile':
            tile_eave(m, F, A0 + (0.12 if en[0] else 0), A1 - (0.12 if en[1] else 0), be, t)
        w0, w1 = (e0, e1) if s_ > 0 else (-e1, -e0)
        ys = eave(m, F, a0, a1, oe, eb, tuple('gable' if q else 'none' for q in en), gutter[k], rafters, fas, None, None, t, rmat, corbel, (og if en[0] else 0, og if en[1] else 0))
    ee = [e0, e1]
    for k, sg in ((0, -1), (1, 1)):
        if ends[k]:
            rake(m, Fs, ee[k], sg, og, half, oe, style, hv, t, eb, board, fas)
            if style == 'tile':
                tile_rake(m, Fs, ee[k], sg, og, half, oe, t)
    yr = yw + half * tan(p)
    ax = np.abs(Fs[0].u)
    M = h * mid + UP * (yr + t / cos(p))
    if cap:
        ridge(m, M + ax * (E0 - 0.02), M + ax * (E1 + 0.02), style, Fs[0].n, Fs[1].n)
    return {'yr': yr, 'F': Fs, 'ys': ys + yw, 'mid': mid, 'half': half, 'p': p}


def hip_roof(m, x0, x1, z0, z1, yw, pitch, oe=0.5, style='shingle', eb='box', gutter=True, t=0.035, corbel=False, rafters=0.61, fas=0.19, rmat=TRIM, rows=2):
    """四坡顶：四面同一个坡度，屋脊沿长边。"""
    p = radians(pitch)
    t = t if style != 'tile' else 0.06
    X, Z = x1 - x0, z1 - z0
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    half = min(X, Z) / 2
    T = tan(p)
    yr = yw + half * T
    br = half / cos(p)
    ov = 0.03 if style != 'tile' else 0.0
    be = -oe / cos(p) - ov
    out = {}
    sides = [('F', (0, 0, 1), z1, x0, x1), ('R', (1, 0, 0), x1, -z1, -z0), ('B', (0, 0, -1), -z0, -x1, -x0), ('L', (-1, 0, 0), -x0, z0, z1)]
    for k, h, w, a0, a1 in sides:
        F = slope(np.array(h, float), w, yw, p)
        out[k] = F
        n = max(2, int((br - be) / 1.2))
        c = cos(p)
        aL = lambda b, a0=a0: a0 + b * c
        aR = lambda b, a1=a1: a1 - b * c
        cover(m, F, [be + (br - be) * i / n for i in range(n + 1)], aL, aR, t, 'E')
        if style == 'tile' and m.lod == 0:
            tile_eave(m, F, a0 - oe + 0.1, a1 + oe - 0.1, be, t, rows)
        eave(m, F, a0 - oe, a1 + oe, oe, eb, ('hip', 'hip'), gutter, rafters, fas, a0, a1, t, rmat, corbel)
    rx = max(0, (X - Z) / 2) if X >= Z else 0
    rz = max(0, (Z - X) / 2) if Z > X else 0
    up = t / cos(p)
    e = oe + ov
    for sx in (-1, 1):
        for sz in (-1, 1):
            c0 = np.array([cx + sx * (X / 2 + e), yw - e * T + up, cz + sz * (Z / 2 + e)])
            c1 = np.array([cx + sx * rx, yr + up, cz + sz * rz])
            n1, n2 = out['R' if sx > 0 else 'L'].n, out['F' if sz > 0 else 'B'].n
            ridge(m, c0, c1, style, n1, n2)
    if rx > 0.05:
        ridge(m, (cx - rx, yr + up, cz), (cx + rx, yr + up, cz), style, out['F'].n, out['B'].n)
    elif rz > 0.05:
        ridge(m, (cx, yr + up, cz - rz), (cx, yr + up, cz + rz), style, out['L'].n, out['R'].n)
    return {'yr': yr, 'F': out, 'p': p, 'cx': cx, 'cz': cz, 'rx': rx, 'rz': rz}


def hip_end(m, x0, x1, zm, z1, yw, pitch, oe=0.5, style='shingle', eb='box', gutter=True, t=0.035, corbel=False, rafters=0.61, fas=0.19, rmat=TRIM, rows=2):
    """从主屋（正墙 zm、同样坡度同样檐高）前坡上伸出来的四坡顶翼房，沿天沟线裁好，不往主屋里多画。"""
    p = radians(pitch)
    t = t if style != 'tile' else 0.06
    c, T = cos(p), tan(p)
    half = (x1 - x0) / 2
    br = half / c
    ov = 0.03 if style != 'tile' else 0.0
    be = -oe / c - ov
    n = max(2, int((br - be) / 1.2))
    bs = [be + (br - be) * i / n for i in range(n + 1)]
    k = 0.05
    out = {}
    for name, h, w, aL, aR, e in (
            ('F', (0, 0, 1), z1, lambda b: x0 + b * c, lambda b: x1 - b * c, (x0, x1, 'hip', 'hip')),
            ('R', (1, 0, 0), x1, lambda b: -z1 + b * c, lambda b: -zm + b * c + k, (-z1, -zm - oe * 2, 'hip', 'none')),
            ('L', (-1, 0, 0), -x0, lambda b: zm - b * c - k, lambda b: z1 - b * c, (zm + oe * 2, z1, 'none', 'hip'))):
        F = slope(np.array(h, float), w, yw, p)
        out[name] = F
        cover(m, F, bs, aL, aR, t, 'E')
        a0, a1 = aL(-oe / c), aR(-oe / c)
        if a1 - a0 < 0.1:
            continue
        if style == 'tile' and m.lod == 0:
            tile_eave(m, F, a0 + 0.1, a1 - 0.1, be, t, rows)
        w0 = a0 + (oe if e[2] == 'hip' else 0)
        w1 = a1 - (oe if e[3] == 'hip' else 0)
        eave(m, F, a0, a1, oe, eb, (e[2], e[3]), gutter, rafters, fas, w0, w1, t, rmat, corbel)
    yr = yw + half * T
    cx = (x0 + x1) / 2
    up = t / c
    e = oe + ov
    for sx in (-1, 1):
        ridge(m, (cx + sx * (half + e), yw - e * T + up, z1 + e), (cx, yr + up, z1 - half), style, out['R' if sx > 0 else 'L'].n, out['F'].n)
    if z1 - half - (zm - half) > 0.05:
        ridge(m, (cx, yr + up, z1 - half), (cx, yr + up, zm - half), style, out['L'].n, out['R'].n)
    return {'yr': yr, 'F': out, 'p': p}


def shed_roof(m, a0, a1, h, wall, yw, run, pitch, oe=0.35, og=0.25, style='shingle', eb='box', gutter=True, t=0.035, ends=(True, True), rafters=0.61, hv=0.17, fas=0.17, corbel=False, rmat=TRIM, cheek=(None, None)):
    """单坡（门廊、窗檐）：从 wall + 0 处的柱线往里升 run 米。a0、a1 沿檐口方向（面对时从左到右）。"""
    p = radians(pitch)
    t = t if style != 'tile' else 0.06
    F = slope(np.array(h, float), wall, yw, p)
    br = run / cos(p)
    ov = 0.03 if style != 'tile' else 0.0
    be = -oe / cos(p) - ov
    A0, A1 = a0 - (og if ends[0] else 0), a1 + (og if ends[1] else 0)
    n = max(1, int((br - be) / 1.2))
    cover(m, F, [be + (br - be) * i / n for i in range(n + 1)], lambda b: A0, lambda b: A1, t, 'E' + ('L' if ends[0] else '') + ('R' if ends[1] else ''))
    if style == 'tile':
        tile_eave(m, F, A0 + 0.05, A1 - 0.05, be, t)
    eave(m, F, A0, A1, oe, eb, tuple('gable' if q else 'none' for q in ends), gutter, rafters, fas, None, None, t, rmat, corbel, (og if ends[0] else 0, og if ends[1] else 0))
    H = F.H
    for on, a, sg in ((ends[0], A0, -1), (ends[1], A1, 1)):
        if not on:
            continue
        T = tan(p)
        k = t / cos(p) if m.lod and t < 0.05 else 0.0
        pl = [(a, -oe * T - hv, oe), (a, -oe * T + k, oe), (a, run * T + k, -run), (a, run * T - hv, -run)]
        P = H.pts(pl)
        m.add(P[::-1] if sg > 0 else P, [0, 1, 2, 3], TRIM)
        if m.lod < 2:
            G = [(a - sg * 0.03, y, c) for _, y, c in pl]
            P2 = H.pts(G)
            m.add(P2 if sg > 0 else P2[::-1], [0, 1, 2, 3], TRIM)
            q = [P[0], P[3], P2[3], P2[0]]
            m.add(np.array(q[::-1] if sg > 0 else q), [0, 1, 2, 3], TRIM)
        w = a - sg * og          # 挑出墙外这一条的底面
        q = [(w, be, -0.02), (a, be, -0.02), (a, br, -0.02), (w, br, -0.02)]
        m.quad(F, q[::-1] if sg > 0 else q, SOFF)
        if style == 'tile' and m.lod < 2:
            L = br - be
            n = 1 if m.lod else max(1, int(round(L / 0.38)))
            for k in range(n):
                barrel(m, F.at(a - sg * 0.05, be + L * k / n - 0.04, t + 0.018), F.at(a - sg * 0.05, be + L * (k + 1) / n, t - 0.004), F.n, 0.094, 0.08, 6 if m.lod == 0 else 3, under=9)
    # 侧面梁和屋面之间的三角形封板：cheek = (左, 右)，每个是 (材质, 从多高开始)
    for ck, a, sg in ((cheek[0], a0, -1), (cheek[1], a1, 1)):
        if ck:
            b0 = ck[1] - yw
            q = [(a, b0, 0), (a, b0, -run), (a, run * tan(p) - 0.01, -run), (a, -0.01, 0)]
            m.quad(H, q if sg > 0 else q[::-1], ck[0])
    F.br = br
    return F


def vent_pipe(m, p, h=0.32, r=0.042):
    """屋面上的排气管。"""
    if m.lod:
        return
    F = Frame(p, (1, 0, 0))
    m.lathe(F, [(r * 2.4, -0.06), (r * 1.15, 0.06), (r, 0.06), (r, h), (r * 0.8, h), (r * 0.8, h - 0.08)], 8, STEEL)


def box_vent(m, F, a, b, t=0.035):
    """屋面上的方形通风帽。"""
    if m.lod == 2:
        return
    m.box(F, a - 0.17, a + 0.17, b - 0.17, b + 0.17, t, t + 0.05, STEEL, 'B')
    m.box(F, a - 0.21, a + 0.21, b - 0.21, b + 0.19, t + 0.05, t + 0.12, STEEL, '')


def on_roof(F, a, b, t=0.035):
    return F.at(a, b, t)
