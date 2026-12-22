"""房屋零件：窗（窗套、窗扇、窗棂、玻璃、窗台）、大门、车库门、百叶窗板、栏杆、柱子、壁灯、烟囱……

洞口用 Op 描述：a 是洞口中线沿墙的位置，b 是下沿离墙根的高度；零件自己的坐标原点在洞口下沿正中、外墙面上。
细节分三级：m.lod 0 近处，1 中距离（窗洞不凹进去，细条画宽、颜色取混合后的），2 远处（只剩窗的轮廓）。
叠在一起的薄片，中距离至少错开 8 毫米、远处 5 厘米，不然深度精度不够会闪。
"""
from math import cos, pi, radians, sin

import numpy as np

from kit import (ALU, CONC, DARK, DECK, DOOR, GARAGE, GLASS, GROOVE, GUTT, LAMP, MASON, METAL, MUNT, ROOF, SASH, SHUT, SLAT, SOFF, SOLAR, STEEL, TILE, TRIM, UP,
                 VENT, WALL, WALL2, WORLD, LEAF, SOIL, Frame, unit)


class Op:
    def __init__(s, a, b, w, h, fn, hole=True, **kw):
        s.a, s.b, s.w, s.h, s.fn, s.hole, s.kw = a, b, w, h, fn, hole, kw

    def build(s, m, F, wm):
        s.fn(m, F, s.w, s.h, wm, **s.kw)


# ---------- 玻璃 ----------
def _win(m):
    k = m.nwin
    m.nwin += 1
    assert k < 220
    return GLASS + k


def _up(m, F):
    """窗洞下沿离它所在那层楼板多高（m.floor 可以是一个数，也可以是各层楼板高度的列表）。"""
    y = float(F.at(0, 0)[1])
    fl = m.floor if isinstance(m.floor, (list, tuple)) else [m.floor]
    return y - max([f for f in fl if f <= y + 0.12] or [min(fl)])


def pane(m, F, a0, a1, b0, b1, c, wid, hw, dark=False):
    y0 = _up(m, F)
    P = [(a0, b0, c), (a1, b0, c), (a1, b1, c), (a0, b1, c)]
    m.add(F.pts(P), [0, 1, 2, 3], DARK if dark else wid, None, [[(hw, p[0], y0 + p[1]) for p in P]])


def pane_poly(m, F, pts, c, wid, hw):
    y0 = _up(m, F)
    P = [(a, b, c) for a, b in pts]
    Q, K = [], []
    for i in range(1, len(P) - 1):
        Q.append((0, i, i + 1, i + 1))
        K.append([(hw, P[k][0], y0 + P[k][1]) for k in (0, i, i + 1, i + 1)])
    m.add(F.pts(P), Q, wid, None, K)


def plate(m, F, a0, a1, b0, b1, c, mat):
    """一块朝外的平板。"""
    m.quad(F, [(a0, b0, c), (a1, b0, c), (a1, b1, c), (a0, b1, c)], mat)


def bars(m, F, a0, a1, b0, b1, grid, c=0.02, w=0.021):
    """中距离的窗棂：比真的宽一倍、颜色和玻璃混合过的平条。"""
    nx, ny = grid[0], grid[1]
    for i in range(1, nx):
        x = a0 + (a1 - a0) * i / nx
        plate(m, F, x - w, x + w, b0, b1, c, MUNT)
    for j in range(1, ny):
        y = b0 + (b1 - b0) * j / ny
        plate(m, F, a0, a1, y - w, y + w, c, MUNT)


def reveal(m, F, w, h, d, mat, bottom=True):
    a = w / 2
    q = [[(-a, h, -d), (a, h, -d), (a, h, 0), (-a, h, 0)], [(-a, 0, -d), (-a, h, -d), (-a, h, 0), (-a, 0, 0)], [(a, 0, -d), (a, 0, 0), (a, h, 0), (a, h, -d)]]
    if bottom:
        q.append([(-a, 0, 0), (a, 0, 0), (a, 0, -d), (-a, 0, -d)])
    for p in q:
        m.quad(F, p, mat)


# ---------- 窗套、窗台 ----------
def casing(m, F, w, h, style, wm, sill=True, side=0.095):
    a = w / 2
    lod = m.lod
    if style == 'none':
        return
    if lod == 2:
        return
    if style == 'stucco':
        if sill:
            if lod:
                m.box(F, -a - 0.05, a + 0.05, -0.08, 0, 0, 0.06, wm, 'BLR')
            else:
                m.sweep(F.move(0, 0), [(-0.09, 0), (0.012, 0), (0.0, 0.065), (-0.03, 0.075), (-0.075, 0.06)], -a - 0.06, a + 0.06, wm)
        return
    s = side
    if lod == 1:
        m.ring(F, -a - s, a + s, -0.06 if sill else 0, h + s * 1.2, (s, s, 0.06 if sill else 1e-9, s * 1.2), 0, 0.035, TRIM, inner=False)
        if sill:
            m.box(F, -a - s - 0.03, a + s + 0.03, -0.06, 0, 0.035, 0.08, TRIM, 'BLR')
        return
    t = 0.022
    if style == 'plain':
        m.ring(F, -a - s, a + s, -s if not sill else 0, h + s, (s, s, s if not sill else 1e-9, s), 0, t, TRIM)
        for sg in (-1, 1):       # 窗套内侧的小斜边
            pass
        m.box(F, -a - s - 0.015, a + s + 0.015, h + s, h + s + 0.02, 0, t + 0.02, TRIM, 'B')
    elif style == 'craft':
        m.box(F, -a - s, -a, 0, h, 0, t, TRIM, 'BUD')
        m.box(F, a, a + s, 0, h, 0, t, TRIM, 'BUD')
        m.box(F, -a - s - 0.045, a + s + 0.045, h, h + 0.14, 0, t + 0.01, TRIM, 'B')
        m.box(F, -a - s - 0.075, a + s + 0.075, h + 0.14, h + 0.168, 0, t + 0.04, TRIM, 'B')
    elif style == 'vict':
        m.box(F, -a - s, -a, 0, h, 0, t, TRIM, 'BUD')
        m.box(F, a, a + s, 0, h, 0, t, TRIM, 'BUD')
        for sg in (-1, 1):
            c = sg * (a + s / 2)
            m.box(F, c - 0.025, c + 0.025, 0.12, h - 0.12, t, t + 0.012, TRIM, 'BUD')
            m.box(F, c - s / 2 - 0.006, c + s / 2 + 0.006, h - 0.1, h, t, t + 0.016, TRIM, 'BU')
        m.box(F, -a - s, a + s, h, h + 0.15, 0, t + 0.006, TRIM, 'BU')
        m.sweep(F, [(h + 0.15, 0), (h + 0.23, 0), (h + 0.215, 0.1), (h + 0.19, 0.105), (h + 0.165, 0.055)], -a - s - 0.06, a + s + 0.06, TRIM)
    if sill:
        e = a + s + 0.03
        m.sweep(F, [(-0.05, 0), (0.0, 0), (-0.012, 0.07), (-0.05, 0.07)], -e, e, TRIM)
        m.box(F, -a - s, a + s, -0.05 - 0.085, -0.05, 0, t - 0.004, TRIM, 'BU')


# ---------- 窗扇 ----------
def sash(m, F, a0, a1, b0, b1, c, wid, hw, grid=(1, 1), t=0.045, d=0.032, mat=SASH, lod=0):
    """一扇窗：四边木框、玻璃、窗棂。"""
    ts = (t, t, t * 1.25, t) if not isinstance(t, tuple) else t
    m.ring(F, a0, a1, b0, b1, ts, c - d, c, mat, outer=False)
    x0, x1, y0, y1 = a0 + ts[0], a1 - ts[1], b0 + ts[2], b1 - ts[3]
    g = c - d * 0.7
    pane(m, F, x0, x1, y0, y1, g, wid, hw)
    nx, ny = grid
    q = 0.0095
    for i in range(1, nx):
        x = x0 + (x1 - x0) * i / nx
        m.box(F, x - q, x + q, y0, y1, g, c - 0.006, mat, 'BUD')
    for j in range(1, ny):
        y = y0 + (y1 - y0) * j / ny
        m.box(F, x0, x1, y - q, y + q, g, c - 0.008, mat, 'BLR')


def window(m, F, w, h, wm, units=((1, 'dh', (1, 1)),), trim='plain', rd=None, sill=True, shut=None, mull=0.07, box=False, grille=False, side=0.095):
    """窗：units = [(相对宽度, 'dh' 上下推拉 | 'fix' 固定 | 'case' 平开, 窗棂格数)…] 从左到右。"""
    wid = _win(m)
    a = w / 2
    lod = m.lod
    if rd is None:
        rd = 0.17 if trim in ('stucco', 'none') else 0.085
    if lod == 2:
        # 远处：一圈浅色边框加一块玻璃
        s = side + 0.02 if trim not in ('stucco', 'none') else 0.05
        mt = TRIM if trim not in ('stucco', 'none') else SASH
        plate(m, F, -a - s, a + s, -s, h + s, 0.04, mt)
        pane(m, F, -a + 0.03, a - 0.03, 0.03, h - 0.03, 0.1, wid, a)
        if shut:
            sw = shut if not isinstance(shut, bool) else 0.42
            for sg in (-1, 1):
                x = sg * (a + s + sw / 2)
                plate(m, F, x - sw / 2, x + sw / 2, 0, h, 0.09, SHUT)
        return
    casing(m, F, w, h, trim, wm, sill, side)
    tot = sum(u[0] for u in units)
    if lod == 1:
        inner = -0.0
        x = -a
        for k, (rw, kind, gr) in enumerate(units):
            x1 = x + w * rw / tot
            m.ring(F, x, x1, 0, h, 0.05, 0, 0.02, SASH, inner=False, outer=False)
            p0, p1 = x + 0.05, x1 - 0.05
            pane(m, F, p0, p1, 0.05, h - 0.05, 0.01, wid, a)
            if kind == 'dh':
                plate(m, F, p0, p1, h * 0.5 - 0.025, h * 0.5 + 0.025, 0.02, SASH)
                bars(m, F, p0, p1, h * 0.5 + 0.025, h - 0.05, gr)
                bars(m, F, p0, p1, 0.05, h * 0.5 - 0.025, gr if len(gr) < 3 else (1, 1))
            elif kind == 'case':
                xm = (p0 + p1) / 2
                plate(m, F, xm - 0.035, xm + 0.035, 0.05, h - 0.05, 0.02, SASH)
                bars(m, F, p0, xm - 0.035, 0.05, h - 0.05, gr)
                bars(m, F, xm + 0.035, p1, 0.05, h - 0.05, gr)
            else:
                bars(m, F, p0, p1, 0.05, h - 0.05, gr)
            x = x1
    else:
        reveal(m, F, w, h, rd, wm if trim in ('stucco', 'none') else TRIM)
        back = -rd + 0.055          # 窗框正面的深度
        x = -a
        for k, (rw, kind, gr) in enumerate(units):
            x1 = x + w * rw / tot
            l = mull / 2 if k else 0
            r = mull / 2 if k < len(units) - 1 else 0
            if r:
                m.box(F, x1 - r, x1 + r, 0, h, -rd, back + 0.025, SASH if trim in ('stucco', 'none') else TRIM, 'BUD')
            p0, p1 = x + l, x1 - r
            j = 0.028
            m.ring(F, p0, p1, 0, h, j, -rd, back, SASH, outer=False)
            q0, q1 = p0 + j, p1 - j
            if kind == 'dh':
                mid = h * 0.5
                sash(m, F, q0, q1, mid - 0.02, h - j, back - 0.004, wid, a, gr)
                sash(m, F, q0, q1, j, mid + 0.02, back - 0.036, wid, a, (gr[0], gr[1]) if len(gr) < 3 else (1, 1))
                m.box(F, -0.03 + (q0 + q1) / 2, 0.03 + (q0 + q1) / 2, mid + 0.02, mid + 0.035, back - 0.03, back - 0.012, METAL, 'BD')
            elif kind == 'case':
                xm = (q0 + q1) / 2
                sash(m, F, q0, xm, j, h - j, back - 0.004, wid, a, gr)
                sash(m, F, xm, q1, j, h - j, back - 0.004, wid, a, gr)
            else:
                sash(m, F, q0, q1, j, h - j, back - 0.004, wid, a, gr, t=0.05)
            x = x1
    if shut:
        sw = shut if not isinstance(shut, bool) else 0.42
        s = side if trim not in ('stucco', 'none') else 0.02
        for sg in (-1, 1):
            x = sg * (a + s + 0.012 + sw / 2)
            shutter(m, F, x - sw / 2, x + sw / 2, -0.01, h + 0.01)
    if grille and lod == 0:
        iron_grille(m, F, -a - 0.03, a + 0.03, -0.02, h + 0.02)
    if box:
        flower_box(m, F, -a - 0.02, a + 0.02)


def shutter(m, F, a0, a1, b0, b1, mat=SHUT):
    """百叶窗板：四边框、中横档、斜的叶片。"""
    mid = b0 + (b1 - b0) * 0.46
    if m.lod:
        # 实心板，叶片那两块颜色深一点
        m.box(F, a0, a1, b0, b1, 0, 0.035, mat, 'BD')
        for lo, hi in ((b0 + 0.09, mid - 0.035), (mid + 0.035, b1 - 0.07)):
            plate(m, F, a0 + 0.06, a1 - 0.06, lo, hi, 0.045, SLAT)
        return
    t, d = 0.05, 0.034
    m.ring(F, a0, a1, b0, b1, (t, t, 0.08, 0.06), 0, d, mat)
    m.box(F, a0 + t, a1 - t, mid - 0.03, mid + 0.03, 0, d, mat, 'BLR')
    P, Q = [], []
    for lo, hi in ((b0 + 0.08, mid - 0.03), (mid + 0.03, b1 - 0.06)):
        n = max(3, int((hi - lo) / 0.052))
        for k in range(n):
            y0, y1 = lo + (hi - lo) * k / n, lo + (hi - lo) * (k + 1) / n
            i = len(P)
            P += [(a0 + t, y0, 0.028), (a1 - t, y0, 0.028), (a1 - t, y1, 0.008), (a0 + t, y1, 0.008), (a0 + t, y0, 0.004), (a1 - t, y0, 0.004)]
            Q += [(i, i + 1, i + 2, i + 3), (i + 4, i + 5, i + 1, i)]
    m.add(F.pts(P), Q, mat)


def iron_grille(m, F, a0, a1, b0, b1, c=0.1):
    """锻铁窗花：竖条、两道横条、贴墙的支脚。"""
    for y in (b0 + 0.08, (b0 + b1) / 2, b1 - 0.08):
        m.box(F, a0, a1, y - 0.008, y + 0.008, c - 0.012, c, METAL)
        for x in (a0, a1):
            m.box(F, x - 0.008, x + 0.008, y - 0.008, y + 0.008, 0, c, METAL, 'BF')
    n = max(3, int((a1 - a0) / 0.13))
    for k in range(n + 1):
        x = a0 + (a1 - a0) * k / n
        m.box(F, x - 0.007, x + 0.007, b0, b1, c - 0.005, c + 0.009, METAL)


def flower_box(m, F, a0, a1):
    m.box(F, a0, a1, -0.36, -0.14, 0.02, 0.24, TRIM, 'B' if m.lod else 'BU')
    if m.lod == 0:
        m.quad(F, [(a0 + 0.02, -0.17, 0.22), (a1 - 0.02, -0.17, 0.22), (a1 - 0.02, -0.17, 0.02), (a0 + 0.02, -0.17, 0.02)], SOIL)
    leaf_strip(m, F, a0 + 0.05, a1 - 0.05, -0.16, 0.13, 0.14)


_rng = np.random.default_rng(7)


def leaf_strip(m, F, a0, a1, b, c, r):
    """一溜矮花草：几个压扁的疙瘩。"""
    n = max(2, int((a1 - a0) / (r * (1.1 if m.lod == 0 else 2.0))))
    for k in range(n):
        a = a0 + (a1 - a0) * (k + 0.5) / n
        blob(m, F.at(a, b + r * 0.35, c), r * (0.85 + 0.3 * _rng.random()), 0.8)


def blob(m, c, r, sy=0.85, mat=LEAF, seed=None):
    """一团灌木：低面数的球，半径加些起伏。"""
    seg, rows = ((9, 5), (6, 3), (5, 3))[m.lod]
    g = _rng if seed is None else np.random.default_rng(seed)
    P = []
    for i in range(rows + 1):
        ph = pi * i / rows - pi / 2
        for k in range(seg):
            t = 2 * pi * (k + 0.5 * (i % 2)) / seg
            q = r * (0.82 + 0.36 * g.random()) if 0 < i < rows else r * 0.9
            P.append((c[0] + q * cos(ph) * cos(t), c[1] + q * sy * sin(ph), c[2] - q * cos(ph) * sin(t)))
    P = np.array(P)
    Q = []
    for i in range(rows):
        for k in range(seg):
            j = (k + 1) % seg
            Q.append((i * seg + k, i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k))
    N = (P - np.asarray(c)) / np.array([1, sy, 1])
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    m.add(P, Q, mat, N[np.array(Q)])


# ---------- 拱形的洞口 ----------
def arch_pts(w, h, n, rise=None):
    """拱的轮廓：从右起拱点到左起拱点。rise 是拱高（默认半圆）。返回 [(a, b)…]，h 是拱顶高度。"""
    a = w / 2
    r = a if rise is None else rise
    if rise is None or abs(rise - a) < 1e-6:
        return [(a * cos(pi * k / n), h - a + a * sin(pi * k / n)) for k in range(n + 1)]
    R = (a * a + r * r) / (2 * r)
    t = np.arcsin(a / R)
    return [(R * sin(t - 2 * t * k / n), h - R + R * cos(t - 2 * t * k / n)) for k in range(n + 1)]


def arch_fill(m, F, w, h, wm, rd, rise=None, n=12, c=0.0, bottom=True, mat_in=None):
    """把方洞补成拱洞：两边的三角墙面，加上洞壁。c 是墙面深度，rd 是洞壁进深。"""
    A = arch_pts(w, h, n, rise)
    a = w / 2
    mi = wm if mat_in is None else mat_in
    P, Q = [], []
    for k, (x, y) in enumerate(A):
        P += [(x, y, c), (x, h, c)]
        if k:
            i = 2 * k
            Q.append((i, i - 2, i - 1, i + 1))
    m.add(F.pts(P), Q, wm)
    P, Q, N = [], [], []
    b0 = A[0][1]
    cen = np.array([0, A[0][1] if rise is None else h - (a * a + rise * rise) / (2 * rise)])
    for k, (x, y) in enumerate(A):
        P += [(x, y, c), (x, y, c - rd)]
        if k:
            i = 2 * k
            Q.append((i, i + 1, i - 1, i - 2))
    nn = lambda k: F.pts([(cen[0] - A[k][0], cen[1] - A[k][1], 0)])[0] - F.o
    for k in range(1, len(A)):
        p, q = unit(nn(k)), unit(nn(k - 1))
        N.append((p, p, q, q))
    m.add(F.pts(P), Q, mi, N)
    m.quad(F, [(-a, 0, c - rd), (-a, b0, c - rd), (-a, b0, c), (-a, 0, c)], mi)
    m.quad(F, [(a, 0, c - rd), (a, 0, c), (a, b0, c), (a, b0, c - rd)], mi)
    if bottom:
        m.quad(F, [(-a, 0, c), (a, 0, c), (a, 0, c - rd), (-a, 0, c - rd)], mi)
    return A


def arch_window(m, F, w, h, wm, grid=(2, 3), rd=0.2, sill=True, surround=0.0, rise=None):
    """拱窗：外墙退进去，木框、竖向窗棂、扇形上亮。"""
    wid = _win(m)
    a = w / 2
    if m.lod == 2:
        A = arch_pts(w, h, 4, rise)
        pane_poly(m, F, [(-a, 0), (a, 0)] + A, 0.06, wid, a)
        return
    n = (18 if w > 1.6 else 12) if m.lod == 0 else 6
    A = arch_pts(w, h, n, rise)
    c = 0.0
    if m.lod == 0:
        arch_fill(m, F, w, h, wm, rd, rise, n)
        c = -rd + 0.05
    out = [(-a, 0), (a, 0)] + A
    t = 0.055
    k = (a - t) / a
    zero = np.array([0.0, 0.0])
    inn = [(-a + t, t), (a - t, t)] + [(x * k, A[0][1] + (y - A[0][1]) * (1 - t / max(h - A[0][1], 1e-3))) for x, y in A]
    cf = c + 0.01 if m.lod == 0 else 0.02
    P, Q = [(x, y, cf) for x, y in out] + [(x, y, cf) for x, y in inn], []
    L = len(out)
    for i in range(L):
        j = (i + 1) % L
        if np.hypot(out[i][0] - out[j][0], out[i][1] - out[j][1]) < 1e-6:
            continue
        Q.append((i, j, L + j, L + i))
    m.add(F.pts(P), Q, SASH)
    if m.lod == 0:         # 木框内侧的厚度
        P = [(x, y, z) for z in (c + 0.01, c - 0.013) for x, y in inn]
        Q = [(i, (i + 1) % L, L + (i + 1) % L, L + i) for i in range(L) if np.hypot(inn[i][0] - inn[(i + 1) % L][0], inn[i][1] - inn[(i + 1) % L][1]) > 1e-6]
        m.add(F.pts(P), Q, SASH)
    pane_poly(m, F, inn, c - 0.012 if m.lod == 0 else 0.01, wid, a)
    if m.lod == 0:
        q = 0.011
        spring = A[0][1]
        for i in range(1, grid[0]):
            x = -a + w * i / grid[0]
            top = spring + (h - spring) * np.sqrt(max(0, 1 - (x / a) ** 2)) - t * 0.6
            m.box(F, x - q, x + q, t, top, c - 0.012, c + 0.004, SASH, 'BUD')
        for j in range(1, grid[1] + 1):
            y = spring * j / grid[1]
            qq = q * (1.8 if j == grid[1] else 1)
            m.box(F, -a + t, a - t, y - qq, y + qq, c - 0.012, c + 0.006, SASH, 'BLR')
    else:
        spring = A[0][1]
        for i in range(1, grid[0]):
            x = -a + w * i / grid[0]
            plate(m, F, x - 0.021, x + 0.021, t, spring + (h - spring) * np.sqrt(max(0, 1 - (x / a) ** 2)) - t * 0.6, 0.02, MUNT)
        for j in range(1, grid[1] + 1):
            y = spring * j / grid[1]
            plate(m, F, -a + t, a - t, y - 0.021, y + 0.021, 0.02, MUNT)
    if sill:
        casing(m, F, w, h, 'stucco', wm)
    if surround and m.lod == 0:
        # 一圈凸出的石膏线
        s = surround
        o = [(x * (a + s) / a, spring_y(A, y, s, h)) for x, y in A]
        P, Q = [], []
        for i, (p, q_) in enumerate(zip(A, o)):
            P += [(p[0], p[1], 0.03), (q_[0], q_[1], 0.03), (q_[0], q_[1], 0), (p[0], p[1], 0)]
            if i:
                k = 4 * i
                Q += [(k, k - 4, k - 3, k + 1), (k + 1, k - 3, k - 2, k + 2), (k + 3, k - 1, k - 4, k)]
        m.add(F.pts(P), Q, TRIM)


def spring_y(A, y, s, h):
    b = A[0][1]
    return b + (y - b) * (h - b + s) / max(h - b, 1e-3)


# ---------- 门 ----------
def panels(m, F, a0, a1, b0, b1, c, rects, mat, dp=0.012, bv=0.018, raise_=True, glass=()):
    """带凹凸镶板的门板：rects 是每块镶板 (a0, a1, b0, b1)；glass 里的编号装玻璃。"""
    A = sorted({a0, a1} | {v for r in rects for v in r[:2]})
    B = sorted({b0, b1} | {v for r in rects for v in r[2:]})
    P, Q = [], []
    for i in range(len(A) - 1):
        for j in range(len(B) - 1):
            x, y = (A[i] + A[i + 1]) / 2, (B[j] + B[j + 1]) / 2
            if any(r[0] < x < r[1] and r[2] < y < r[3] for r in rects):
                continue
            k = len(P)
            P += [(A[i], B[j], c), (A[i + 1], B[j], c), (A[i + 1], B[j + 1], c), (A[i], B[j + 1], c)]
            Q.append((k, k + 1, k + 2, k + 3))
    m.add(F.pts(P), Q, mat)
    for n, (x0, x1, y0, y1) in enumerate(rects):
        lv = [(0, c), (bv, c - dp)]
        if raise_ and n not in glass:
            lv += [(bv + 0.012, c - dp), (bv + 0.034, c - 0.002)]
        P, Q = [], []
        for e, d in lv:
            P += [(x0 + e, y0 + e, d), (x1 - e, y0 + e, d), (x1 - e, y1 - e, d), (x0 + e, y1 - e, d)]
        for k in range(len(lv) - 1):
            for i in range(4):
                j = (i + 1) % 4
                Q.append((4 * k + i, 4 * k + j, 4 * k + 4 + j, 4 * k + 4 + i))
        k = 4 * (len(lv) - 1)
        if n in glass:
            m.add(F.pts(P), Q, mat)
            e, d = lv[-1]
            pane(m, F, x0 + e, x1 - e, y0 + e, y1 - e, d, glass[n], (a1 - a0) / 2)
        else:
            Q.append((k, k + 1, k + 2, k + 3))
            m.add(F.pts(P), Q, mat)


def knob(m, F, a, b, c, lever=False):
    if m.lod:
        return
    G = Frame(F.at(a, b, c), F.u, -F.n)       # 轴朝外
    G = Frame(F.at(a, b, c), F.v, F.n)
    m.box(F, a - 0.028, a + 0.028, b - 0.1, b + 0.1, c, c + 0.006, METAL, 'B')
    m.lathe(G, [(0.012, 0), (0.012, 0.03), (0.028, 0.042), (0.03, 0.058), (0.016, 0.07)], 8, METAL, False, True)


def door(m, F, w, h, wm, style='six', sides=(0, 0), transom=0.0, trim='craft', rd=0.1, mat=DOOR, swing=1, step=True):
    """入户门：门框、门扇、可选的侧窗和上亮、把手、门槛。w、h 是整个洞口。"""
    wid = _win(m)
    a = w / 2
    if m.lod == 2:
        plate(m, F, -a - 0.1, a + 0.1, 0, h + 0.1, 0.04, TRIM)
        plate(m, F, -a + sides[0], a - sides[1], 0, h - transom, 0.1, mat)
        return
    casing(m, F, w, h, trim, wm, sill=False, side=0.11)
    d0 = 0.0
    if m.lod == 0:
        reveal(m, F, w, h, rd, wm if trim in ('stucco', 'none') else TRIM, bottom=False)
        d0 = -rd
        m.box(F, -a, a, 0, 0.025, -rd - 0.02, 0.05, STEEL if step else CONC, 'BLR')
    j = 0.045
    x0, x1, y1 = -a + sides[0], a - sides[1], h - transom
    # 门框、侧窗的竖梃、上亮的横档
    ft = d0 + 0.05
    m.box(F, -a, a, h - j, h, d0, ft, TRIM, 'BUR' + 'L') if m.lod == 0 else None
    for x, w_ in [(-a, 1), (a, -1)]:
        m.box(F, min(x, x + w_ * j), max(x, x + w_ * j), 0, h, d0, ft, TRIM, 'BUD')
    if sides[0]:
        m.box(F, x0 - j / 2, x0 + j / 2, 0, y1, d0, ft, TRIM, 'BUD')
        side_lite(m, F, -a + j, x0 - j / 2, 0, y1, d0 + 0.03, wid, a)
    if sides[1]:
        m.box(F, x1 - j / 2, x1 + j / 2, 0, y1, d0, ft, TRIM, 'BUD')
        side_lite(m, F, x1 + j / 2, a - j, 0, y1, d0 + 0.03, wid, a)
    if transom:
        m.box(F, -a + j, a - j, y1 - j / 2, y1 + j / 2, d0, ft, TRIM, 'BLR')
        pane(m, F, -a + j, a - j, y1 + j / 2, h - j, d0 + 0.015, wid, a)
    l = x0 + (j if not sides[0] else j / 2)
    r = x1 - (j if not sides[1] else j / 2)
    t = y1 - (j if not transom else j / 2)
    c = d0 + 0.03
    leaf(m, F, l, r, 0.03, t, c, style, wid, mat)
    knob(m, F, (r - 0.07) if swing > 0 else (l + 0.07), 1.0, c)


def side_lite(m, F, a0, a1, b0, b1, c, wid, hw):
    if m.lod:
        pane(m, F, a0, a1, 0.35, b1 - 0.05, c, wid, hw)
        m.quad(F, [(a0, 0, c), (a1, 0, c), (a1, 0.35, c), (a0, 0.35, c)], TRIM)
        return
    e = 0.035
    panels(m, F, a0, a1, b0, b1, c, [(a0 + e, a1 - e, 0.1, 0.55), (a0 + e, a1 - e, 0.65, b1 - 0.08)], TRIM, glass={1: wid})


def leaf(m, F, l, r, b0, t, c, style, wid, mat=DOOR):
    """门扇。"""
    w, h = r - l, t - b0
    if m.lod:
        m.quad(F, [(l, b0, c), (r, b0, c), (r, t, c), (l, t, c)], mat)
        if style in ('craft', 'half', 'french'):
            lo = b0 + h * (0.72 if style == 'craft' else 0.45 if style == 'half' else 0.12)
            pane(m, F, l + 0.12, r - 0.12, lo, t - 0.13, c + 0.01, wid, w / 2)
        return
    s = 0.105
    X = lambda f: l + w * f
    if style == 'six':
        c0, c1 = l + w / 2 - 0.05, l + w / 2 + 0.05
        R = []
        for (y0, y1) in ((b0 + 0.2, b0 + 0.78), (b0 + 0.93, b0 + 1.56), (b0 + 1.67, t - 0.11)):
            R += [(l + s, c0, y0, y1), (c1, r - s, y0, y1)]
        panels(m, F, l, r, b0, t, c, R, mat)
    elif style == 'craft':
        n, g = 3, 0.05
        W = (r - l - 2 * s - (n - 1) * g) / n
        R = [(l + s + k * (W + g), l + s + k * (W + g) + W, t - 0.48, t - 0.12) for k in range(n)]
        R += [(l + s, l + w / 2 - 0.04, b0 + 0.18, t - 0.66), (l + w / 2 + 0.04, r - s, b0 + 0.18, t - 0.66)]
        panels(m, F, l, r, b0, t, c, R, mat, raise_=False, glass={0: wid, 1: wid, 2: wid})
        m.box(F, l + 0.05, r - 0.05, t - 0.585, t - 0.55, c, c + 0.04, mat, 'B')
        for k in range(7):
            x = l + 0.09 + (w - 0.18) * k / 6
            m.box(F, x - 0.02, x + 0.02, t - 0.62, t - 0.585, c, c + 0.025, mat, 'BU')
    elif style == 'half':
        R = [(l + s, l + w / 2 - 0.05, b0 + 0.2, b0 + 0.82), (l + w / 2 + 0.05, r - s, b0 + 0.2, b0 + 0.82), (l + s, r - s, b0 + 0.98, t - 0.12)]
        panels(m, F, l, r, b0, t, c, R, mat, glass={2: wid})
    elif style == 'french':
        R = [(l + s, r - s, b0 + 0.24, t - 0.12)]
        panels(m, F, l, r, b0, t, c, R, mat, glass={0: wid})
        x0, x1, y0, y1 = l + s + 0.018, r - s - 0.018, b0 + 0.258, t - 0.138
        q = 0.009
        m.box(F, (x0 + x1) / 2 - q, (x0 + x1) / 2 + q, y0, y1, c - 0.012, c - 0.002, mat, 'BUD')
        for k in range(1, 5):
            y = y0 + (y1 - y0) * k / 5
            m.box(F, x0, x1, y - q, y + q, c - 0.012, c - 0.003, mat, 'BLR')
    elif style == 'plank':
        n = 6
        for k in range(n):
            x0, x1 = l + w * k / n, l + w * (k + 1) / n
            m.box(F, x0 + 0.004, x1 - 0.004, b0, t, c - 0.012, c, mat, 'BUD')
        m.quad(F, [(l, b0, c - 0.012), (r, b0, c - 0.012), (r, t, c - 0.012), (l, t, c - 0.012)], DARK)
        for y in (b0 + 0.35, t - 0.45):
            m.box(F, l + 0.02, r - 0.18, y - 0.025, y + 0.025, c, c + 0.01, METAL, 'B')
        m.box(F, l + w / 2 - 0.13, l + w / 2 + 0.13, b0 + 1.42, b0 + 1.72, c, c + 0.02, METAL, 'B')
        pane(m, F, l + w / 2 - 0.1, l + w / 2 + 0.1, b0 + 1.45, b0 + 1.69, c + 0.022, wid, w / 2)
        for k in range(1, 4):
            x = l + w / 2 - 0.1 + 0.2 * k / 4
            m.box(F, x - 0.006, x + 0.006, b0 + 1.45, b0 + 1.69, c + 0.02, c + 0.034, METAL, 'BUD')


def arch_door(m, F, w, h, wm, rd=0.28, style='plank', rise=None):
    """拱形门洞里的木门。"""
    wid = _win(m)
    a = w / 2
    if m.lod == 2:
        A = arch_pts(w, h, 4, rise)
        m.add(F.pts([(x, y, 0.06) for x, y in [(-a, 0), (a, 0)] + A]), [(0, i, i + 1, i + 1) for i in range(1, len(A) + 1)], DOOR)
        return
    n = (18 if w > 1.6 else 12) if m.lod == 0 else 6
    A = arch_pts(w, h, n, rise)
    c = 0.01
    if m.lod == 0:
        arch_fill(m, F, w, h, wm, rd, rise, n, bottom=False)
        c = -rd + 0.05
        m.box(F, -a, a, 0, 0.025, -rd - 0.02, 0.03, CONC, 'BLR')
    pts = [(-a, 0.0), (a, 0.0)] + A
    P = F.pts([(x, y, c - 0.014 if m.lod == 0 else c) for x, y in pts])
    m.add(P, [(0, i, i + 1, i + 1) for i in range(1, len(pts) - 1)], DARK if m.lod == 0 else DOOR)
    if m.lod:
        return
    t = 0.07
    k = (a - t) / a
    inn = [(x * k, A[0][1] + (y - A[0][1]) * (1 - t / (h - A[0][1]))) for x, y in A]
    P, Q = [], []
    for i, (p, q) in enumerate(zip([(a, 0)] + A + [(-a, 0)], [(a - t, 0)] + inn + [(-a + t, 0)])):
        P += [(p[0], p[1], c + 0.03), (q[0], q[1], c + 0.03), (q[0], q[1], c - 0.014)]
        if i:
            e = 3 * i
            Q += [(e, e + 1, e - 2, e - 3), (e + 1, e + 2, e - 1, e - 2)]
    m.add(F.pts(P), Q, SASH)
    nb = 7
    b = a - t
    for i in range(nb):
        x0, x1 = -b + 2 * b * i / nb + 0.004, -b + 2 * b * (i + 1) / nb - 0.004
        f = lambda x: A[0][1] + (h - t - A[0][1]) * np.sqrt(max(0, 1 - (x / b) ** 2))
        y0, y1 = f(x0), f(x1)
        m.prism(F, [(x0, 0.03), (x1, 0.03), (x1, y1), (x0, y0)], c - 0.014, c, DOOR, 'F')
    for y in (0.4, A[0][1] - 0.1):
        m.box(F, -b, b * 0.72, y - 0.03, y + 0.03, c, c + 0.012, METAL, 'B')
        m.lathe(Frame(F.at(b * 0.72, y, c), F.v, F.n), [(0.05, 0), (0.05, 0.012)], 8, METAL, False, True)
    y = 1.5
    m.box(F, -0.13, 0.13, y - 0.02, y + 0.28, c, c + 0.02, METAL, 'B')
    pane(m, F, -0.1, 0.1, y + 0.01, y + 0.25, c + 0.021, wid, a)
    for i in range(1, 4):
        x = -0.1 + 0.2 * i / 4
        m.box(F, x - 0.006, x + 0.006, y + 0.01, y + 0.25, c + 0.02, c + 0.034, METAL, 'BUD')
    knob(m, F, b - 0.1, 1.02, c)


def french_doors(m, F, w, h, wm, trim='plain', rd=0.1, n=2):
    """对开（或推拉）玻璃门。"""
    wid = _win(m)
    a = w / 2
    if m.lod == 2:
        plate(m, F, -a - 0.08, a + 0.08, 0, h + 0.08, 0.04, TRIM)
        pane(m, F, -a + 0.05, a - 0.05, 0.05, h - 0.05, 0.1, wid, a)
        return
    casing(m, F, w, h, trim, wm, sill=False, side=0.1)
    d0 = 0.0
    if m.lod == 0:
        reveal(m, F, w, h, rd, wm if trim in ('stucco', 'none') else TRIM, bottom=False)
        d0 = -rd
        m.box(F, -a, a, 0, 0.025, -rd - 0.02, 0.04, STEEL, 'BLR')
    j = 0.04
    m.ring(F, -a, a, 0, h, (j, j, 1e-9, j), d0, d0 + 0.05, SASH, outer=False)
    for k in range(n):
        x0, x1 = -a + j + (w - 2 * j) * k / n, -a + j + (w - 2 * j) * (k + 1) / n
        if m.lod == 0:
            leaf(m, F, x0 + 0.003, x1 - 0.003, 0.03, h - j, d0 + 0.03, 'french', wid, SASH)
        else:
            m.ring(F, x0, x1, 0, h - j, (0.09, 0.09, 0.2, 0.1), 0, 0.025, SASH, outer=False, inner=False)
            pane(m, F, x0 + 0.09, x1 - 0.09, 0.2, h - j - 0.1, 0.015, wid, a)
            bars(m, F, x0 + 0.09, x1 - 0.09, 0.2, h - j - 0.1, (2, 5), 0.025, 0.017)
    knob(m, F, 0.07, 1.0, d0 + 0.03)


def slider(m, F, w, h, wm, trim='plain', rd=0.1):
    """后院的推拉玻璃门：两扇，细框。"""
    window(m, F, w, h, wm, units=((1, 'fix', (1, 1)), (1, 'fix', (1, 1))), trim=trim, rd=rd, sill=False)


def garage(m, F, w, h, wm, cols=8, style='panel', lites=False, trim='plain', rd=0.14, side=0.12):
    """车库卷门：四段门板，每段一排镶板；可选最上一段带小玻璃窗。"""
    wid = _win(m)
    a = w / 2
    if m.lod == 2:
        plate(m, F, -a - 0.1, a + 0.1, 0, h + 0.12, 0.04, TRIM)
        plate(m, F, -a, a, 0, h, 0.1, GARAGE)
        if lites:
            pane(m, F, -a + 0.15, a - 0.15, h * 0.75 + 0.14, h - 0.12, 0.16, wid, a)
        return
    if trim != 'none':
        casing(m, F, w, h, trim, wm, sill=False, side=side)
    c = 0.0
    if m.lod == 0:
        reveal(m, F, w, h, rd, wm if trim in ('none', 'stucco') else TRIM, bottom=False)
        c = -rd + 0.03
        plate(m, F, -a, a, 0, h, c - 0.02, GROOVE)
    else:
        c = 0.012
        plate(m, F, -a, a, 0, h, c, GARAGE)
    n = 4
    H = h / n
    for r in range(n):
        y0, y1 = H * r + (0.012 if r == 0 else 0.004), H * (r + 1) - 0.004
        gl = lites and r == n - 1
        if m.lod == 1:
            q = cols // 2 if style == 'carriage' else cols
            for k in range(q):
                x0, x1 = -a + w * k / q + 0.07, -a + w * (k + 1) / q - 0.07
                if gl:
                    pane(m, F, x0, x1, y0 + 0.1, y1 - 0.1, c + 0.01, wid, a)
            if r < n - 1:
                plate(m, F, -a, a, y1 - 0.018, y1 + 0.018, c + 0.01, GROOVE)
            continue
        q = cols
        e = 0.06
        W = (w - 0.02) / q
        if style == 'modern':
            R = []
        else:
            R = [(-a + 0.01 + W * k + e, -a + 0.01 + W * (k + 1) - e, y0 + 0.085, y1 - 0.085) for k in range(q)]
        panels(m, F, -a + 0.01, a - 0.01, y0, y1, c, R, GARAGE, dp=0.012, bv=0.02, raise_=not gl, glass={k: wid for k in range(q)} if gl else {})
        m.quad(F, [(-a + 0.01, y1, c), (a - 0.01, y1, c), (a - 0.01, y1, c - 0.02), (-a + 0.01, y1, c - 0.02)], GARAGE)
        if style == 'modern' and lites:
            pass
    if m.lod == 0:
        if style == 'carriage':       # 仿马车房大门：贴上去的竖框和铁件
            for k in range(3):
                x = -a + 0.01 + (w - 0.02) * k / 2
                x = min(max(x, -a + 0.06), a - 0.06)
                m.box(F, x - 0.05, x + 0.05, 0.02, h - 0.01, c, c + 0.016, GARAGE, 'BUD')
            for sg in (-1, 1):
                for y in (0.35, h - 0.62):
                    x = sg * (a - 0.02)
                    m.box(F, min(x, x - sg * 0.42), max(x, x - sg * 0.42), y, y + 0.05, c + 0.016, c + 0.026, METAL, 'B')
                m.box(F, sg * 0.1 - 0.014, sg * 0.1 + 0.014, 0.95, 1.2, c + 0.016, c + 0.045, METAL, 'B')
        else:
            m.box(F, -0.09, 0.09, 0.27, 0.3, c, c + 0.03, METAL, 'B')


def louver(m, F, w, h, wm, trim=TRIM):
    """山墙上的通风百叶。F 原点在下沿正中。"""
    a = w / 2
    if m.lod == 2:
        plate(m, F, -a, a, 0, h, 0.05, VENT)
        return
    t = 0.07
    m.ring(F, -a, a, 0, h, t, 0, 0.035, trim, inner=m.lod == 0)
    if m.lod:
        plate(m, F, -a + t, a - t, t, h - t, 0.012, VENT)
        return
    m.quad(F, [(-a + t, t, 0.003), (a - t, t, 0.003), (a - t, h - t, 0.003), (-a + t, h - t, 0.003)], DARK)
    n = max(3, int((h - 2 * t) / 0.055))
    for k in range(n):
        y = t + (h - 2 * t) * k / n
        s = (h - 2 * t) / n
        m.quad(F, [(-a + t, y, 0.03), (a - t, y, 0.03), (a - t, y + s * 0.72, 0.006), (-a + t, y + s * 0.72, 0.006)], trim)


def round_vent(m, F, r, seg=16):
    """圆形或八角形通风窗。"""
    G = Frame(F.o, F.v, F.n)
    if m.lod:
        m.lathe(G, [(r, 0), (r, 0.03)], 8, TRIM)
        m.poly([G.at(r * cos(2 * pi * k / 8) * 0.78, 0.045 if m.lod == 1 else 0.08, -r * sin(2 * pi * k / 8) * 0.78) for k in range(8)], VENT)
        m.poly([G.at(r * cos(2 * pi * k / 8), 0.03, -r * sin(2 * pi * k / 8)) for k in range(8)], TRIM)
        return
    m.lathe(G, [(r, 0), (r, 0.04), (r - 0.07, 0.04), (r - 0.075, 0.004)], seg, TRIM)
    m.poly([G.at((r - 0.07) * cos(2 * pi * k / seg), 0.004, -(r - 0.07) * sin(2 * pi * k / seg)) for k in range(seg)], DARK)
    n = 6
    q = r - 0.075
    for k in range(n):
        y = -q + 2 * q * (k + 0.1) / n
        x = np.sqrt(max(0.0, q * q - (y + q / n) ** 2))
        m.quad(F, [(-x, y, 0.032), (x, y, 0.032), (x, y + 1.5 * q / n, 0.008), (-x, y + 1.5 * q / n, 0.008)], TRIM)


# ---------- 栏杆、柱子、台阶 ----------
def railing(m, p0, p1, h=0.9, y=0.0, mat=TRIM, gap=0.115, bal=0.034, top=(0.09, 0.045), kind='square'):
    """直栏杆：p0、p1 是 (x, z)，y 是脚下地面高度。"""
    A, B = np.array([p0[0], y, p0[1]], float), np.array([p1[0], y, p1[1]], float)
    L = float(np.linalg.norm(B - A))
    F = Frame(A, B - A)
    if m.lod == 2:
        m.box(F, 0, L, 0.1, h - 0.1, -0.02, 0.02, VENT if mat == TRIM else mat, 'UDLR')       # 镂空的栏杆，远处颜色取中间
        m.box(F, 0, L, h - 0.1, h, -0.03, 0.03, mat, 'DLR')
        return
    m.box(F, 0, L, h - top[1], h, -top[0] / 2, top[0] / 2, mat, 'LR')
    m.box(F, 0, L, 0.08, 0.13, -0.025, 0.025, mat, 'LR')
    if m.lod == 0:
        m.box(F, 0, L, h - top[1] - 0.03, h - top[1], -0.022, 0.022, mat, 'LRU')
    n = max(1, int(round(L / (gap if m.lod == 0 else gap * 2))))
    q = bal / 2
    for k in range(n):
        x = L * (k + 0.5) / n
        if m.lod == 1:
            m.box(F, x - q, x + q, 0.13, h - top[1], -q, q, mat, 'UDLR')
        elif kind == 'turned':
            m.lathe(F.move(x, 0.13), [(q, 0), (q, 0.12), (q * 0.6, 0.15), (q * 1.25, 0.32), (q * 0.7, h - 0.42), (q * 1.1, h - 0.36), (q, h - 0.33), (q, h - 0.13 - top[1] - 0.03)], 5, mat)
        else:
            m.box(F, x - q, x + q, 0.13, h - top[1] - 0.03, -q, q, mat, 'UD')


def iron_rail(m, p0, p1, h=1.0, y=0.0, bow=0.0, gap=0.12):
    """锻铁栏杆：细圆条，中间一圈小装饰。"""
    A, B = np.array([p0[0], y, p0[1]], float), np.array([p1[0], y, p1[1]], float)
    L = float(np.linalg.norm(B - A))
    F = Frame(A, B - A)
    if m.lod == 2:
        m.box(F, 0, L, h - 0.05, h, -0.02, 0.02, METAL, 'LR')
        return
    m.box(F, 0, L, h - 0.02, h + 0.012, -0.025, 0.025, METAL, 'LR')
    m.box(F, 0, L, 0.07, 0.09, -0.012, 0.012, METAL, 'LR')
    if m.lod == 0:
        m.box(F, 0, L, h - 0.16, h - 0.145, -0.01, 0.01, METAL, 'LR')
    n = max(1, int(round(L / (gap if m.lod == 0 else gap * 2))))
    for k in range(n + 1):
        x = L * k / n
        q = 0.016 if k in (0, n) or m.lod else 0.0085
        m.box(F, x - q, x + q, 0 if k in (0, n) else 0.08, h - 0.02, -q, q, METAL, 'UD' + ('LR' if m.lod else ''))
        if m.lod == 0 and k < n and k % 2 == 0:
            c = x + L / n / 2
            G = Frame(F.at(c, h - 0.082, 0), F.v, F.n)
            m.lathe(G, [(0.036, -0.006), (0.05, 0.0), (0.036, 0.006), (0.036, -0.006)], 6, METAL)


def post(m, x, z, y0, y1, r=0.075, mat=TRIM, style='square'):
    """廊柱：方柱（柱脚柱头各一圈线脚）、车木柱、收分的木柱。"""
    F = WORLD.move(x, 0, z)
    with m.rigid(x, z):
        if m.lod == 2:
            m.box(F, -r, r, y0, y1, -r, r, mat, 'UD')
        elif style == 'square':
            m.box(F, -r, r, y0, y1, -r, r, mat, 'UD')
            q = r + 0.025
            m.box(F, -q, q, y0, y0 + 0.16, -q, q, mat, 'D')
            m.box(F, -q, q, y1 - 0.09, y1, -q, q, mat, 'U')
            if m.lod == 0:
                m.box(F, -r - 0.012, r + 0.012, y1 - 0.2, y1 - 0.17, -r - 0.012, r + 0.012, mat)
        elif style == 'taper':
            m.frustum(F, (0, y0 + 0.07, 0), (r * 1.35, r * 1.35), (0, y1 - 0.1, 0), (r * 0.9, r * 0.9), mat, 'UD')
            m.box(F, -r * 1.55, r * 1.55, y0, y0 + 0.07, -r * 1.55, r * 1.55, mat, 'D')
            m.box(F, -r * 1.2, r * 1.2, y1 - 0.1, y1, -r * 1.2, r * 1.2, mat, 'U')
            if m.lod == 0:
                m.box(F, -r * 1.02, r * 1.02, y1 - 0.17, y1 - 0.145, -r * 1.02, r * 1.02, mat)
        elif style == 'turned':
            seg = 10 if m.lod == 0 else 6
            H = y1 - y0
            m.box(F, -r, r, y0, y0 + 0.8, -r, r, mat, 'D')
            m.box(F, -r, r, y1 - 0.42, y1, -r, r, mat, 'U')
            a, b = y0 + 0.8, y1 - 0.42
            prof = [(r, a), (r * 1.05, a + 0.03), (r * 0.62, a + 0.06), (r * 0.7, a + 0.1), (r * 1.0, a + 0.2), (r * 0.92, a + 0.34), (r * 0.66, b - 0.2), (r * 0.62, b - 0.12), (r * 0.95, b - 0.09), (r * 0.62, b - 0.05), (r, b - 0.02), (r, b)] if m.lod == 0 else [(r * 0.8, a), (r, a + 0.2), (r * 0.65, b)]
            m.lathe(F, prof, seg, mat)
        elif style == 'round':
            seg = 14 if m.lod == 0 else 8
            m.lathe(F, [(r * 1.35, y0), (r * 1.35, y0 + 0.05), (r * 1.2, y0 + 0.09), (r * 1.02, y0 + 0.12), (r, y0 + 0.6), (r * 0.84, y1 - 0.17), (r * 0.98, y1 - 0.14), (r * 0.98, y1 - 0.11), (r * 0.86, y1 - 0.1), (r * 1.18, y1 - 0.055)] if m.lod == 0 else [(r * 1.2, y0), (r, y0 + 0.1), (r * 0.85, y1 - 0.06)], seg, mat)
            m.box(F, -r * 1.3, r * 1.3, y1 - 0.055, y1, -r * 1.3, r * 1.3, mat, 'U')


def pier(m, x, z, y0, y1, r, mat=MASON, cap=True):
    """砖石墩子，上面一块压顶石。"""
    F = WORLD.move(x, 0, z)
    with m.rigid(x, z):
        m.box(F, -r, r, y0, y1, -r, r, mat, 'UD')
        if cap:
            q = r + 0.045
            if m.lod == 0:
                m.frustum(F, (0, y1 + 0.05, 0), (q, q), (0, y1 + 0.08, 0), (r * 0.8, r * 0.8), CONC, 'D')
                m.box(F, -q, q, y1, y1 + 0.05, -q, q, CONC, 'U')
            else:
                m.box(F, -q, q, y1, y1 + 0.07, -q, q, CONC)


def steps(m, x0, x1, z0, y, n, run=0.29, mat=CONC, tread=None, cheek=None, dirz=1):
    """往前（+z）下的台阶：从 z0、高 y 下到地面，n 级（算上最上面平台那一级的踢面）。"""
    F = WORLD
    rise = y / n
    for k in range(n - 1):
        top = y - rise * (k + 1)
        z1 = z0 + run * (k + 1)
        zb = z0 + run * k
        m.box(F, x0, x1, 0, top, zb, z1, mat, 'BD' + ('U' if tread and m.lod == 0 else ''))
        if tread and m.lod == 0:
            m.box(F, x0 - 0.02, x1 + 0.02, top - 0.035, top + 0.004, zb, z1 + 0.025, tread, 'B')
    if cheek is not None:
        L = run * (n - 1)
        for sg, x in ((-1, x0), (1, x1)):
            a, b = (x - 0.24, x) if sg < 0 else (x, x + 0.24)
            m.box(F, a, b, 0, y * 0.98, z0, z0 + L * 0.55, cheek, 'BD')
            m.box(F, a, b, 0, y * 0.5, z0 + L * 0.55, z0 + L + 0.05, cheek, 'BD')
            for (p, q, h) in ((z0, z0 + L * 0.55 + 0.03, y * 0.98), (z0 + L * 0.55, z0 + L + 0.08, y * 0.5)):
                m.box(F, a - 0.03, b + 0.03, h, h + 0.05, p, q, CONC, 'D')
    m.pad(x0, x1, z0, z0 + run * (n - 1), 0.0)      # 先占位，下面按级改高度
    m.pads.pop()
    for k in range(n - 1):
        m.pad(x0, x1, z0 + run * k, z0 + run * (k + 1), y - rise * (k + 1))
    return z0 + run * (n - 1)


def handrail(m, x, z0, z1, y0, y1, h=0.88):
    """台阶边的铁扶手。"""
    if m.lod == 2:
        return
    with m.rigid(x, None):
        for z, y in ((z0, y0), (z1, y1)):
            m.box(WORLD, x - 0.016, x + 0.016, y, y + h, z - 0.016, z + 0.016, METAL, 'D')
        m.bar((x, y0 + h, z0), (x, y1 + h, z1), 0.04, 0.03, METAL)
        m.bar((x, y0 + 0.12, z0), (x, y1 + 0.12, z1), 0.02, 0.02, METAL)
        if m.lod == 0:
            n = max(2, int(abs(z1 - z0) / 0.13))
            for k in range(1, n):
                f = k / n
                z, y = z0 + (z1 - z0) * f, y0 + (y1 - y0) * f
                m.box(WORLD, x - 0.008, x + 0.008, y + 0.12, y + h, z - 0.008, z + 0.008, METAL, 'UD')


def brace(m, F, reach, drop, w=0.09, mat=TRIM):
    """山墙檐口下的斜撑：竖木、横木、斜木。F 原点在墙面上，c 朝外。"""
    if m.lod == 2:
        return
    m.box(F, -w / 2, w / 2, -drop, 0, 0, w, mat, 'B')
    m.box(F, -w / 2, w / 2, -w, 0, w, reach, mat, 'B')
    m.bar(F.at(0, -drop + 0.06, w * 0.6), F.at(0, -w * 0.7, reach - 0.08), w * 0.85, w * 0.85, mat, up=F.v)


def scroll_bracket(m, F, reach, drop, w=0.055, mat=TRIM):
    """维多利亚式的曲线托架。"""
    if m.lod == 2:
        return
    n = 7 if m.lod == 0 else 3
    G = Frame(F.at(-w / 2, 0, 0), F.n, F.v)      # a = 朝外，b = 向上，法线朝 +u 的反面
    # 外轮廓：上边、墙边和一条凹弧线，拆成一片片四边形
    pts = [(reach - reach * (1 - cos(pi / 2 * k / n)) * 0.92, -drop * sin(pi / 2 * k / n)) for k in range(n + 1)]
    for k in range(n):
        (x0, y0), (x1, y1) = pts[k], pts[k + 1]
        inner0, inner1 = max(0.0, x0 - reach * 0.55), max(0.0, x1 - reach * 0.55)
        pl = [(inner0, y0), (inner1, y1), (x1, y1), (x0, y0)]
        m.prism(G, pl, -w, 0, mat, 'FB')
    m.box(F, -w / 2 - 0.01, w / 2 + 0.01, -0.03, 0, 0, reach + 0.02, mat)
    m.box(F, -w / 2 - 0.01, w / 2 + 0.01, -drop - 0.03, 0, 0, 0.025, mat)


# ---------- 灯、杂项 ----------
def lantern(m, F, b, c=0.0, s=1.0, lamp=True):
    """门边的壁灯：底板、弯臂、玻璃灯罩、小尖顶。"""
    p = F.at(0, b, c + 0.13 * s)
    if lamp:
        m.lamps.append(p + F.n * 0.05)
    if m.lod == 2:
        return
    G = Frame(p, F.u, F.v)
    if m.lod:
        m.box(G, -0.05 * s, 0.05 * s, -0.11 * s, 0.11 * s, -0.05 * s, 0.05 * s, LAMP)
        return
    m.box(F, -0.045 * s, 0.045 * s, b - 0.11 * s, b + 0.11 * s, c, c + 0.012, METAL, 'B')
    m.box(F, -0.01, 0.01, b + 0.115 * s, b + 0.135 * s, c, c + 0.13 * s, METAL, 'B')
    m.frustum(G, (0, -0.1 * s, 0), (0.038 * s, 0.038 * s), (0, 0.07 * s, 0), (0.056 * s, 0.056 * s), LAMP)
    for a in (-1, 1):
        for d in (-1, 1):
            m.bar(G.at(a * 0.04 * s, -0.1 * s, d * 0.04 * s), G.at(a * 0.058 * s, 0.07 * s, d * 0.058 * s), 0.009, 0.009, METAL)
    m.box(G, -0.045 * s, 0.045 * s, -0.115 * s, -0.1 * s, -0.045 * s, 0.045 * s, METAL)
    m.frustum(G, (0, 0.07 * s, 0), (0.075 * s, 0.075 * s), (0, 0.13 * s, 0), (0.012, 0.012), METAL)


def pendant(m, p, drop=0.35, s=1.0):
    """门廊顶下吊着的灯。"""
    p = np.asarray(p, float)
    m.lamps.append(p - UP * (drop + 0.12))
    if m.lod == 2:
        return
    F = Frame(p, (1, 0, 0))
    if m.lod == 0:
        m.box(F, -0.006, 0.006, -drop, 0, -0.006, 0.006, METAL, 'UD')
        m.box(F, -0.05, 0.05, -0.02, 0, -0.05, 0.05, METAL, 'U')
        m.frustum(F, (0, -drop - 0.02, 0), (0.1 * s, 0.1 * s), (0, -drop + 0.05, 0), (0.02, 0.02), METAL)
        for a in (-1, 1):
            for d in (-1, 1):
                m.box(F, a * 0.08 * s - 0.006, a * 0.08 * s + 0.006, -drop - 0.24, -drop - 0.02, d * 0.08 * s - 0.006, d * 0.08 * s + 0.006, METAL, 'U')
        m.box(F, -0.09 * s, 0.09 * s, -drop - 0.26, -drop - 0.24, -0.09 * s, 0.09 * s, METAL)
    m.box(F, -0.07 * s, 0.07 * s, -drop - 0.24, -drop - 0.03, -0.07 * s, 0.07 * s, LAMP)


def chimney(m, x0, x1, z0, z1, y0, y1, mat=MASON, pots=2, shoulder=None, cap='corbel', skip=''):
    """烟囱：筒身、挑出的几皮砖、压顶、陶烟管。shoulder = (肩高, 下面加宽多少)。"""
    F = WORLD
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    top = y1 - 0.24
    if shoulder:
        ys, e = shoulder
        m.box(F, x0, x1, y0, ys, z0 - e, z1 + e, mat, 'UD' + skip)
        m.hexa(np.array([(x0, ys, z0 - e), (x1, ys, z0 - e), (x1, ys + e * 1.3, z0), (x0, ys + e * 1.3, z0),
                         (x0, ys, z1 + e), (x1, ys, z1 + e), (x1, ys + e * 1.3, z1), (x0, ys + e * 1.3, z1)]), mat, 'UD' + skip)
        y0 = ys + e * 1.3
    m.box(F, x0, x1, y0, top, z0, z1, mat, 'UD' + skip)
    if m.lod == 2:
        m.box(F, x0 - 0.05, x1 + 0.05, top, y1, z0 - 0.05, z1 + 0.05, CONC)
        return
    if cap == 'corbel':
        for k, e in enumerate((0.03, 0.06)):
            m.box(F, x0 - e, x1 + e, top + 0.075 * k, top + 0.075 * (k + 1), z0 - e, z1 + e, mat, 'U')
        e = 0.05
        m.hexa(np.array([(x0 - e, top + 0.15, z0 - e), (x1 + e, top + 0.15, z0 - e), (x1 - 0.08, y1, z0 + 0.08), (x0 + 0.08, y1, z0 + 0.08),
                         (x0 - e, top + 0.15, z1 + e), (x1 + e, top + 0.15, z1 + e), (x1 - 0.08, y1, z1 - 0.08), (x0 + 0.08, y1, z1 - 0.08)]), CONC, 'D')
        n = 10 if m.lod == 0 else 6
        for k in range(pots):
            t = (k + 0.5) / pots
            px, pz = (cx, z0 + (z1 - z0) * t) if z1 - z0 > x1 - x0 else (x0 + (x1 - x0) * t, cz)
            m.lathe(F.move(px, y1 - 0.02, pz), [(0.12, 0), (0.105, 0.24), (0.125, 0.26), (0.125, 0.3), (0.095, 0.3), (0.09, 0.12)], n, TILE)
            m.poly([F.at(px + 0.095 * cos(2 * pi * i / 8), y1 + 0.12, pz - 0.095 * sin(2 * pi * i / 8)) for i in range(8)], DARK)
    else:
        # 西班牙式：四面开小拱洞的帽子，上面铺瓦
        h = 0.34
        m.box(F, x0 - 0.05, x1 + 0.05, top, top + 0.06, z0 - 0.05, z1 + 0.05, mat)
        for ax in (x0, x1 - 0.12):
            for az in (z0, z1 - 0.12):
                m.box(F, ax, ax + 0.12, top + 0.06, top + h, az, az + 0.12, mat, 'UD')
        if x1 - x0 > 0.7:
            for az in (z0, z1 - 0.12):
                m.box(F, cx - 0.05, cx + 0.05, top + 0.06, top + h, az, az + 0.12, mat, 'UD')
        m.box(F, x0 + 0.13, x1 - 0.13, top + 0.06, top + h, z0 + 0.13, z1 - 0.13, DARK, 'UD')
        m.box(F, x0 - 0.06, x1 + 0.06, top + h, top + h + 0.05, z0 - 0.06, z1 + 0.06, mat, '')
        e = 0.1
        m.hexa(np.array([(x0 - e, top + h + 0.05, z0 - e), (x1 + e, top + h + 0.05, z0 - e), (cx + 0.1, top + h + 0.27, cz - 0.02), (cx - 0.1, top + h + 0.27, cz - 0.02),
                         (x0 - e, top + h + 0.05, z1 + e), (x1 + e, top + h + 0.05, z1 + e), (cx + 0.1, top + h + 0.27, cz + 0.02), (cx - 0.1, top + h + 0.27, cz + 0.02)]), ROOF, '')


def meter(m, F):
    """侧墙上的电表箱和穿线管。"""
    if m.lod:
        return
    m.box(F, -0.16, 0.16, 1.15, 1.75, 0, 0.12, STEEL, 'B')
    m.box(F, -0.13, 0.13, 1.2, 1.42, 0.12, 0.13, STEEL, 'B')
    G = Frame(F.at(0, 1.6, 0.12), F.v, F.n)
    m.lathe(G, [(0.085, 0), (0.085, 0.05), (0.06, 0.08)], 10, STEEL, False, True)
    m.tube(F.at(0.06, 0.05, 0.05), F.at(0.06, 1.15, 0.05), 0.024, 6, STEEL)
    m.tube(F.at(-0.05, 1.75, 0.05), F.at(-0.05, 2.9, 0.05), 0.024, 6, STEEL)


def hose(m, F):
    """水龙头和盘着的水管。"""
    if m.lod:
        return
    G = Frame(F.at(0, 0.75, 0.05), F.v, F.n)
    m.lathe(G, [(0.17, 0), (0.17, 0.05), (0.12, 0.05), (0.12, 0), (0.17, 0)], 14, LEAF)
    m.box(F, -0.03, 0.03, 0.72, 0.78, 0, 0.12, METAL, 'B')


def mat_rug(m, x, z, y, w=0.75, d=0.45):
    if m.lod == 0:
        with m.rigid(x, z):
            m.box(WORLD, x - w / 2, x + w / 2, y, y + 0.015, z - d / 2, z + d / 2, DARK, 'D')


# ---------- 拱廊 ----------
def arch_open(m, F, w, h, wm, thick=0.28, rise=None):
    """墙上一个穿透的拱洞。"""
    if m.lod == 2:
        return
    arch_fill(m, F, w, h, wm, thick, rise, 12 if m.lod == 0 else 6, bottom=False)


def arcade(m, F, L, H, arches, wm=WALL, thick=0.28, top=None, b0=0.0, itop=None, sill=None):
    """拱廊的墙：外皮、内皮、拱洞的洞壁。arches = [(中心 a, 下沿 b, 宽, 高)…]；sill：下沿高于地面的洞口加窗台石。"""
    from kit import wall
    if m.lod == 2:
        # 远处：柱间留空，只画拱脚以上的横墙和柱子
        xs = [0.0]
        for a, b, w, h in sorted(arches):
            m.box(F, xs[-1], a - w / 2, b0, H, -thick, 0, wm, 'BLRUD')
            m.box(F, a - w / 2, a + w / 2, b + h - w * 0.18, H, -thick, 0, wm, 'BLRU')
            if b > b0 + 0.1:
                m.box(F, a - w / 2, a + w / 2, b0, b, -thick, 0, wm, 'BLRD')
            xs.append(a + w / 2)
        m.box(F, xs[-1], L, b0, H, -thick, 0, wm, 'BLRUD')
        if top:            # 斜的上沿那一块
            m.poly(F.pts([(0, H, 0), (L, H, 0)] + [(a, b, 0) for a, b in top[::-1] if b > H + 0.01]), wm)
        return
    keep = m.lod
    ops = [Op(a, b, w, h, arch_open, thick=thick) for a, b, w, h in arches]
    m.lod = 0          # 中距离也要真的开洞
    lod1 = keep == 1
    try:
        m.lod = 0
        cell = 0.8 if not lod1 else 3.0
        if lod1:
            for o in ops:
                o.fn = _arch_open1
        wall(m, F, L, H, ops, wm, top, b0, cell)
        G = Frame(F.at(L, 0, -thick), -F.u, F.v)
        inner = [Op(L - a, b, w, h, _arch_in, coarse=lod1) for a, b, w, h in arches]
        t2 = None if top is None else [(L - a, b) for a, b in top[::-1]]
        wall(m, G, L, H, inner, wm, t2, b0, cell)
    finally:
        m.lod = keep
    if sill:
        for a, b, w, h in arches:
            if b > b0 + 0.15:
                m.box(F.move(a, b), -w / 2, w / 2, 0, 0.05, -thick - 0.03, 0.03, sill, 'LR')


def _arch_open1(m, F, w, h, wm, thick):
    arch_fill(m, F, w, h, wm, thick, None, 6, bottom=False)


def _arch_in(m, F, w, h, wm, coarse):
    A = arch_pts(w, h, 6 if coarse else 12)
    P, Q = [], []
    for k, (x, y) in enumerate(A):
        P += [(x, y, 0), (x, h, 0)]
        if k:
            i = 2 * k
            Q.append((i, i - 2, i - 1, i + 1))
    m.add(F.pts(P), Q, wm)


def clay_vents(m, F, b, n=3, gap=0.26, r=0.075):
    """山墙尖上露出的几根陶管（西班牙式的通风口）。"""
    for k in range(n):
        a = (k - (n - 1) / 2) * gap
        y = b + (0.16 if n == 3 and k == 1 else 0)
        G = Frame(F.at(a, y, 0), F.v, F.n)
        if m.lod == 0:
            m.lathe(G, [(r, 0), (r, 0.09), (r - 0.016, 0.09), (r - 0.016, 0.01)], 10, TILE)
            m.poly([G.at((r - 0.016) * cos(2 * pi * i / 10), 0.012, -(r - 0.016) * sin(2 * pi * i / 10)) for i in range(10)], DARK)
        elif m.lod == 1:
            m.box(F, a - r, a + r, y - r, y + r, 0, 0.05, DARK, 'B')


def spindles(m, x0, x1, z, y0, y1, axis='x', mat=TRIM):
    """门廊横梁下的一排小车木柱（花格）。"""
    A = np.array([x0, y0, z], float) if axis == 'x' else np.array([z, y0, x0], float)
    B = np.array([x1, y0, z], float) if axis == 'x' else np.array([z, y0, x1], float)
    L = float(np.linalg.norm(B - A))
    F = Frame(A, B - A)
    h = y1 - y0
    if m.lod == 2:
        m.box(F, 0, L, 0, h, -0.02, 0.02, VENT if mat == TRIM else mat, 'LRUD')
        return
    m.box(F, 0, L, 0, 0.045, -0.03, 0.03, mat, 'LR')
    m.box(F, 0, L, h - 0.03, h, -0.03, 0.03, mat, 'LR')
    n = max(2, int(round(L / (0.1 if m.lod == 0 else 0.2))))
    for k in range(n):
        a = L * (k + 0.5) / n
        if m.lod:
            m.box(F, a - 0.015, a + 0.015, 0.045, h - 0.03, -0.012, 0.012, mat, 'LRUD')
        else:
            m.lathe(F.move(a, 0.045), [(0.011, 0), (0.017, 0.03), (0.01, 0.05), (0.019, (h - 0.075) / 2), (0.01, h - 0.125), (0.017, h - 0.105), (0.011, h - 0.075)], 5, mat)


def finial(m, p, h=0.6, r=0.05, mat=TRIM):
    """屋脊尖上的小葫芦。"""
    if m.lod == 2:
        return
    F = Frame(p, (1, 0, 0))
    m.lathe(F, [(r, -0.25), (r, 0.05), (r * 1.7, 0.08), (r * 0.7, 0.14), (r * 1.9, h * 0.42), (r * 0.6, h * 0.62), (r * 0.95, h * 0.7), (0.004, h)] if m.lod == 0 else [(r, -0.2), (r * 1.4, h * 0.4), (0.004, h)], 8 if m.lod == 0 else 5, mat)


def solar(m, F, a, b, nx, ny, pw=1.0, ph=1.65, t=0.035):
    """屋面上的一片太阳能板（可选件：有的房子装，有的不装）。F 是坡面坐标框，(a, b) 是左下角。"""
    if m.lod == 2:
        return
    g = 0.02
    for i in range(nx):
        for j in range(ny):
            x, y = a + i * (pw + g), b + j * (ph + g)
            c = t + 0.09
            if m.lod:
                m.box(F, x, x + pw, y, y + ph, t, c + 0.035, SOLAR, 'BD')
                continue
            m.ring(F, x, x + pw, y, y + ph, 0.022, c, c + 0.038, ALU)
            m.quad(F, [(x + 0.02, y + 0.02, c + 0.033), (x + pw - 0.02, y + 0.02, c + 0.033), (x + pw - 0.02, y + ph - 0.02, c + 0.033), (x + 0.02, y + ph - 0.02, c + 0.033)], SOLAR)
    if m.lod == 0:
        for j in range(ny):
            for f in (0.25, 0.75):
                y = b + j * (ph + g) + ph * f
                m.box(F, a - 0.06, a + nx * (pw + g) + 0.04, y - 0.02, y + 0.02, t, t + 0.09, ALU, 'B')


def planting(m, F, a0, a1, r=0.34, seed=1, depth=0.95):
    """墙根的花坛：一条土，后排高、前排矮的灌木。F 是墙的坐标框，a0..a1 沿墙的范围。"""
    g = np.random.default_rng(seed)
    n = 5
    P = [(a0 - 0.05, 0.075, 0.02), (a1 + 0.05, 0.075, 0.02), (a1 + 0.05, 0.075, depth), (a0 - 0.05, 0.075, depth)]
    m.add(F.pts(P)[::-1], [0, 1, 2, 3], SOIL)
    rows = [(0.36 if r < 0.3 else 0.42, r, 1.55)] if m.lod == 2 else [(0.42, r, 1.25), (0.76, r * 0.58, 1.5)]
    for c, q, gap in rows:
        a = a0 + q * 0.7
        while a < a1 - q * 0.5:
            s = q * (0.8 + 0.45 * g.random()) * (1.15 if m.lod == 2 else 1)
            x, _, z = F.at(a, 0, c + 0.08 * (g.random() - 0.5))
            with m.rigid(float(x), float(z)):
                blob(m, (x, 0.05 + s * 0.62, z), s, 0.78 + 0.25 * g.random(), LEAF, int(g.integers(1 << 30)))
            a += s * gap * (1 if m.lod == 0 else 1.25 if m.lod == 1 else 2.0) * (0.85 + 0.5 * g.random())
