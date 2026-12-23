"""房屋建模的底层工具：网格、坐标框、基本形体、带洞口的墙、环境光遮蔽烘焙、打包导出。

坐标（和游戏一致）：x 向右，y 向上，z 朝街（正面是 +z），单位米，原点在占地中心的地面上。

伸缩：每个地块的房子宽深不一样。每个顶点除了位置还带一个"锚点" (ax, az)，游戏里
    x' = x + ax * (sx - 1),  z' = z + az * (sz - 1)
同一扇窗、同一根柱子的顶点锚点相同，所以只会整体挪动、不会被拉扁；墙和屋面的锚点等于自己的位置，跟着伸缩。
"""
import base64
import os
import sys
from contextlib import contextmanager
from math import atan2, ceil, cos, floor, hypot, pi, radians, sin, sqrt, tan

import numpy as np

# 材质编号（和 js/materials.js 里 houseMat 的分支对应）；32 以上是玻璃，减去 32 就是窗号
WALL, WALL2, TRIM, ROOF, GUTT, CONC, MASON, DOOR, GARAGE, METAL, LAMP, DECK, DARK, SOFF, TILE, SHUT, SOLAR, ALU, STEEL, SASH, LEAF, SOIL = range(22)
# 中远档专用：比一个像素还细的东西画宽一点、颜色取和周围混合以后的样子，就不会闪成虚线。依次是窗板的叶片、车库门的横缝、窗棂、通风百叶
SLAT, GROOVE, MUNT, VENT = 22, 23, 24, 25
# 院子里的木栅栏：木纹竖着走、横着走；PALE 是栅栏远看的样子（和背后的草地混在一起的颜色）
WOOD, WOODH, PALE = 26, 27, 28
# 别墅：雪松木板（顺着 v 竖拼、横拼）、大块地砖
CEDAR, CEDARH, PAVE = 29, 30, 31
GLASS = 32
OPTIONAL = (SHUT, SLAT, SOLAR, ALU)      # 有的房子不装，烘焙时不能在墙上留下它们的影子

UP = np.array([0.0, 1.0, 0.0])


def unit(a):
    a = np.asarray(a, float)
    return a / (np.linalg.norm(a) + 1e-12)


class Frame:
    """局部坐标框：a 沿 u（面对墙时向右），b 沿 v（向上），c 沿 n（朝外）。u × v = n。"""

    def __init__(s, o, u, v=UP):
        s.o = np.asarray(o, float)
        s.u = unit(u)
        s.v = unit(v)
        s.n = np.cross(s.u, s.v)

    def pts(s, abc):
        q = np.asarray(abc, float).reshape(-1, 3)
        return s.o + q[:, :1] * s.u + q[:, 1:2] * s.v + q[:, 2:] * s.n

    def at(s, a, b, c=0.0):
        return s.o + s.u * a + s.v * b + s.n * c

    def move(s, a, b, c=0.0):
        return Frame(s.at(a, b, c), s.u, s.v)

    def turn(s, ang):
        """在墙面内转 ang（逆时针，从外面看）。"""
        return Frame(s.o, s.u * cos(ang) + s.v * sin(ang), s.v * cos(ang) - s.u * sin(ang))

    def swing(s, ang):
        """绕竖轴 v 转 ang（u 朝 −n 方向转为负）。"""
        return Frame(s.o, s.u * cos(ang) + s.n * sin(ang), s.v)

    def tip(s, ang):
        """绕 u 转 ang：v 朝 n 倒。"""
        return Frame(s.o, s.u, s.v * cos(ang) + s.n * sin(ang))


# 世界方向的四面墙：原点在墙的左下角（从外面看）
def front(x0, z, y=0.0):
    return Frame((x0, y, z), (1, 0, 0))


def back(x1, z, y=0.0):
    return Frame((x1, y, z), (-1, 0, 0))


def right(x, z1, y=0.0):
    return Frame((x, y, z1), (0, 0, -1))


def left(x, z0, y=0.0):
    return Frame((x, y, z0), (0, 0, 1))


WORLD = Frame((0, 0, 0), (1, 0, 0))


def lin(p0, a0, p1, a1):
    """锚点表：两端给定，中间线性，外面不变。"""
    if p0 > p1:
        p0, a0, p1, a1 = p1, a1, p0, a0
    return lambda p: np.interp(p, [p0, p1], [a0, a1])


def table(ps, vs):
    ps, vs = np.asarray(ps, float), np.asarray(vs, float)
    if ps[0] > ps[-1]:
        ps, vs = ps[::-1], vs[::-1]
    ps = np.maximum.accumulate(ps + np.arange(len(ps)) * 1e-7)
    return lambda p: np.interp(p, ps, vs)


_BOX_Q = {'F': (4, 5, 6, 7), 'B': (1, 0, 3, 2), 'R': (5, 1, 2, 6), 'L': (0, 4, 7, 3), 'U': (7, 6, 2, 3), 'D': (0, 1, 5, 4)}


class Mesh:
    def __init__(s, W, D, lod=0):
        s.W, s.D, s.lod = W, D, lod
        s.P, s.A, s.Q, s.M, s.N, s.K, s.T = [], [], [], [], [], [], []
        s.count = 0
        s.tag = 0              # 1 = 正在建门窗一类贴在墙上的零件
        s.gx = lin(-W / 2, -W / 2, W / 2, W / 2)
        s.gz = lin(-D / 2, -D / 2, D / 2, D / 2)
        s.nwin = 0
        s.gu = 0.02            # 玻璃上的窗内坐标存成一个字节，一格多少米
        s.floor = 0.0          # 当前楼层地面高度（窗后的房间从这里算起）
        s.solids, s.pads, s.lamps, s.beds = [], [], [], []
        s.info = {}

    # ---- 锚点 ----
    @contextmanager
    def anc(s, x=None, z=None):
        """x、z：数字 = 这一块整体跟着一个锚点走；函数 = 锚点表。"""
        ox, oz = s.gx, s.gz
        if x is not None:
            s.gx = x if callable(x) else (lambda p, c=float(x): np.full(np.shape(p), c))
        if z is not None:
            s.gz = z if callable(z) else (lambda p, c=float(z): np.full(np.shape(p), c))
        yield
        s.gx, s.gz = ox, oz

    def rigid(s, x=None, z=None):
        """在 (x, z) 处的小零件：锚点取当前表在那里的值。"""
        return s.anc(None if x is None else float(s.gx(x)), None if z is None else float(s.gz(z)))

    # ---- 加面 ----
    def add(s, P, Q, mat, N=None, K=None):
        P = np.asarray(P, float).reshape(-1, 3)
        Q = np.asarray(Q, int).reshape(-1, 4)
        if not len(Q):
            return
        s.P.append(P)
        s.A.append(np.stack([s.gx(P[:, 0]), s.gz(P[:, 2])], 1))
        s.Q.append(Q + s.count)
        s.M.append(np.full(len(Q), mat, int))
        s.N.append(np.full((len(Q), 4, 3), np.nan) if N is None else np.asarray(N, float).reshape(-1, 4, 3))
        s.K.append(np.zeros((len(Q), 4, 3)) if K is None else np.asarray(K, float).reshape(-1, 4, 3))
        s.T.append(np.full(len(Q), s.tag, int))
        s.count += len(P)

    def quad(s, F, abc, mat):
        s.add(F.pts(abc), [0, 1, 2, 3], mat)

    def poly(s, P, mat):
        """凸多边形（逆时针，从外面看）。"""
        n = len(P)
        q = []
        i = 1
        while i < n - 1:
            if i + 2 <= n - 1:
                q.append((0, i, i + 1, i + 2)); i += 2
            else:
                q.append((0, i, i + 1, i + 1)); i += 1
        s.add(P, q, mat)

    def box(s, F, a0, a1, b0, b1, c0, c1, mat, skip=''):
        P = F.pts([(a0, b0, c0), (a1, b0, c0), (a1, b1, c0), (a0, b1, c0), (a0, b0, c1), (a1, b0, c1), (a1, b1, c1), (a0, b1, c1)])
        s.add(P, [q for k, q in _BOX_Q.items() if k not in skip], mat)

    def hexa(s, P8, mat, skip=''):
        """八个角的实体，角的顺序同 box。"""
        s.add(P8, [q for k, q in _BOX_Q.items() if k not in skip], mat)

    def frustum(s, F, c0, half0, c1, half1, mat, skip=''):
        """上下大小不同的四棱台（沿 v）。c = (a, b, c) 中心，half = (半宽 a, 半宽 c)。"""
        (a, b, c), (ha, hc) = c0, half0
        (a2, b2, c2), (ha2, hc2) = c1, half1
        s.hexa(F.pts([(a - ha, b, c - hc), (a + ha, b, c - hc), (a2 + ha2, b2, c2 - hc2), (a2 - ha2, b2, c2 - hc2),
                      (a - ha, b, c + hc), (a + ha, b, c + hc), (a2 + ha2, b2, c2 + hc2), (a2 - ha2, b2, c2 + hc2)]), mat, skip)

    def prism(s, F, poly, c0, c1, mat, caps='FB', sides=True, skip=()):
        """把 (a, b) 平面里的凸多边形（逆时针）沿 n 拉伸。"""
        n = len(poly)
        # 顺时针给的多边形自动翻过来
        if sum(poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1] for i in range(n)) < 0:
            poly = list(poly)[::-1]
            skip = tuple((n - 2 - k) % n for k in skip)
        P0 = F.pts([(a, b, c0) for a, b in poly])
        P1 = F.pts([(a, b, c1) for a, b in poly])
        if sides:
            for i in range(n):
                if i in skip:
                    continue
                j = (i + 1) % n
                s.add([P0[i], P0[j], P1[j], P1[i]], [0, 1, 2, 3], mat)
        if 'F' in caps:
            s.poly(P1, mat)
        if 'B' in caps:
            s.poly(P0[::-1], mat)

    def sweep(s, F, prof, a0, a1, mat, caps='FB', skip=()):
        """沿墙拉一条线脚：截面 prof 是 (b 高, c 朝外) 的凸多边形，逆时针（从右端看）。"""
        G = Frame(F.at(0, 0, 0), F.v, F.n)
        s.prism(G, prof, a0, a1, mat, caps, True, skip)

    def ring(s, F, a0, a1, b0, b1, t, c0, c1, mat, inner=True, outer=True, front=True):
        """矩形边框：框宽 t（数字或 左右下上 四个），从 c0 到 c1。"""
        tl, tr, tb, tt = (t, t, t, t) if np.isscalar(t) else t
        o = [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]
        i = [(a0 + tl, b0 + tb), (a1 - tr, b0 + tb), (a1 - tr, b1 - tt), (a0 + tl, b1 - tt)]
        P = F.pts([(a, b, c1) for a, b in o] + [(a, b, c1) for a, b in i] + [(a, b, c0) for a, b in o] + [(a, b, c0) for a, b in i])
        q = []
        w = [tb, tr, tt, tl]
        for k in range(4):
            j = (k + 1) % 4
            if w[k] <= 1e-6:
                continue
            if front:
                q.append((k, j, 4 + j, 4 + k))
            if inner:
                q.append((4 + k, 4 + j, 12 + j, 12 + k))
            if outer:
                q.append((8 + k, 8 + j, j, k))
        s.add(P, q, mat)

    # ---- 回转体、圆管 ----
    def lathe(s, F, prof, seg, mat, cap0=False, cap1=False, arc=(0, 2 * pi)):
        """绕 v 轴转：prof = [(半径, 高)…] 从下往上。"""
        full = abs(arc[1] - arc[0] - 2 * pi) < 1e-6
        th = np.linspace(arc[0], arc[1], seg + 1)
        prof = np.asarray(prof, float)
        n = len(prof)
        P = np.zeros((n, seg + 1, 3))
        for i, (r, h) in enumerate(prof):
            P[i] = F.pts(np.stack([r * np.cos(th), np.full(seg + 1, h), -r * np.sin(th)], 1))
        # 每一段自己的法线，转折大的地方保持棱角
        d = np.diff(prof, axis=0)
        L = np.hypot(d[:, 0], d[:, 1]) + 1e-9
        nr, nh = d[:, 1] / L, -d[:, 0] / L
        nv = np.zeros((n - 1, 2, 2))
        for i in range(n - 1):
            for e, j in ((0, i - 1), (1, i + 1)):
                v = np.array([nr[i], nh[i]])
                if 0 <= j < n - 1:
                    w = np.array([nr[j], nh[j]])
                    if v @ w > 0.6:
                        v = v + w
                nv[i, e] = v / (np.linalg.norm(v) + 1e-9)
        Q, N = [], []
        dirs = F.pts(np.stack([np.cos(th), 0 * th, -np.sin(th)], 1)) - F.o
        for i in range(n - 1):
            for k in range(seg):
                Q.append((i * (seg + 1) + k, i * (seg + 1) + k + 1, (i + 1) * (seg + 1) + k + 1, (i + 1) * (seg + 1) + k))
                f = lambda e, k: unit(dirs[k] * nv[i, e, 0] + F.v * nv[i, e, 1])
                N.append((f(0, k), f(0, k + 1), f(1, k + 1), f(1, k)))
        s.add(P.reshape(-1, 3), Q, mat, N)
        if cap1:
            s.poly(P[-1][:-1] if full else P[-1], mat)
        if cap0:
            s.poly((P[0][:-1] if full else P[0])[::-1], mat)

    def tube(s, p0, p1, r, seg, mat, caps=False, r1=None):
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
        v = unit(p1 - p0)
        h = np.array([1.0, 0, 0]) if abs(v[0]) < 0.8 else np.array([0, 0, 1.0])
        u = unit(np.cross(v, h))
        s.lathe(Frame(p0, u, v), [(r, 0), (r if r1 is None else r1, float(np.linalg.norm(p1 - p0)))], seg, mat, caps, caps)

    def bar(s, p0, p1, w, h, mat, up=UP, skip=''):
        """两点之间的方木：w 水平宽，h 截面高（沿 up 的垂直分量）。"""
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
        d = p1 - p0
        L = float(np.linalg.norm(d))
        n = d / L
        u = unit(np.cross(up, n))
        F = Frame(p0, u, np.cross(n, u))
        s.box(F, -w / 2, w / 2, -h / 2, h / 2, 0, L, mat, skip)

    # ---- 面片 ----
    def patch(s, F, bs, aL, aR, mat, da=1.0, c=0.0, flip=False):
        """平面梯形网格：每个高度 b 处左右边界 aL(b)、aR(b)。"""
        w = max(aR(b) - aL(b) for b in bs)
        na = max(1, int(ceil(w / da)))
        P = [(aL(b) + (aR(b) - aL(b)) * i / na, b, c) for b in bs for i in range(na + 1)]
        Q = []
        for j in range(len(bs) - 1):
            for i in range(na):
                a = j * (na + 1) + i
                q = (a, a + 1, a + na + 2, a + na + 1)
                Q.append(q[::-1] if flip else q)
        s.add(F.pts(P), Q, mat)

    # ---- 碰撞、可走的地面、灯 ----
    def solid(s, x0, x1, z0, z1, h, y0=0.0):
        g = lambda f, v: [round(v, 3), round(float(f(v)), 3)]
        s.solids.append([g(s.gx, x0), g(s.gx, x1), g(s.gz, z0), g(s.gz, z1), round(h, 3), round(y0, 3)])

    def pad(s, x0, x1, z0, z1, y):
        g = lambda f, v: [round(v, 3), round(float(f(v)), 3)]
        s.pads.append([g(s.gx, x0), g(s.gx, x1), g(s.gz, z0), g(s.gz, z1), round(y, 3)])

    # ---- 合并 ----
    def arrays(s):
        return (np.concatenate(s.P), np.concatenate(s.A), np.concatenate(s.Q), np.concatenate(s.M), np.concatenate(s.N), np.concatenate(s.K))

    def tris(s):
        Q = np.concatenate(s.Q)
        return int(len(Q) * 2 - (Q[:, 2] == Q[:, 3]).sum())


# ---------- 带洞口的墙 ----------
def _cuts(lines, step, lo, hi):
    """把刻度线补密：相邻两条间隔不超过 step。"""
    v = sorted({round(x, 4) for x in lines if lo - 1e-6 <= x <= hi + 1e-6} | {round(lo, 4), round(hi, 4)})
    out = [v[0]]
    for a, b in zip(v[:-1], v[1:]):
        if b - a < 1e-3:
            continue
        n = max(1, int(ceil((b - a) / step - 1e-6)))
        out += [a + (b - a) * k / n for k in range(1, n + 1)]
    return out


def clip_top(poly, a, b, ta, tb):
    """凸多边形在直线 (a, ta)-(b, tb) 以下的部分。"""
    f = lambda p: ta + (tb - ta) * (p[0] - a) / (b - a) - p[1]
    out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]
        fp, fq = f(p), f(q)
        if fp >= -1e-9:
            out.append(p)
        if (fp > 1e-9 and fq < -1e-9) or (fp < -1e-9 and fq > 1e-9):
            t = fp / (fp - fq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def wall_anchor(m, F, L, ops, pad=0.13):
    """这面墙沿墙方向的锚点表：洞口（连窗套）整体平移，洞口之间伸缩。返回 (轴, 表, 每个洞口的锚点)。"""
    ax = 0 if abs(F.u[0]) > 0.5 else 2
    g = m.gx if ax == 0 else m.gz
    w = lambda u: F.o[ax] + u * F.u[ax]
    us, an, cs = [0.0], [float(g(w(0)))], {}
    for op in sorted(ops, key=lambda o: o.a):
        c = float(g(w(op.a)))
        cs[id(op)] = c
        if op.b > 90:
            continue
        a0, a1 = max(op.a - op.w / 2 - pad, us[-1] + 0.01), min(op.a + op.w / 2 + pad, L - 0.01)
        if a1 <= a0:
            continue
        us += [a0, a1]; an += [c, c]
    us.append(L); an.append(float(g(w(L))))
    return ax, table([w(u) for u in us], an), cs


def wall(m, F, L, H, ops=(), mat=WALL, top=None, b0=0.0, cell=0.8, extra=()):
    """一面墙。F 原点在左下角；ops 是洞口（parts.Op）；top = [(a, b)…] 是斜的上沿（山墙）。"""
    ops = list(ops)
    ax, tab, cs = wall_anchor(m, F, L, ops)
    lod = m.lod
    kw = {'x': tab} if ax == 0 else {'z': tab}
    cut = [op for op in ops if op.hole] if lod == 0 else []
    step = (cell, 1.8, 99)[lod]
    tops = top or [(0, H), (L, H)]
    tf = lambda a: float(np.interp(a, [t[0] for t in tops], [t[1] for t in tops]))
    A = [t[0] for t in tops] + list(extra)
    B = [b0, max(t[1] for t in tops)]
    if lod == 0:
        B += [b0 + 0.35, min(t[1] for t in tops) - 0.3] if H - b0 > 1.6 else []
    for op in cut:
        A += [op.a - op.w / 2, op.a + op.w / 2]
        B += [op.b, op.b + op.h]
        # 洞口外再加一圈刻度，窗台下、窗套边的阴影不会拖得太远
        A += [v for v in (op.a - op.w / 2 - 0.26, op.a + op.w / 2 + 0.26) if 0.1 < v < L - 0.1]
        B += [v for v in (op.b - 0.3, op.b + op.h + 0.26) if b0 + 0.1 < v < H - 0.1]
    A = _cuts(A, step, 0, L)
    B = _cuts(B, step, b0, max(t[1] for t in tops))
    P, Q, idx = [], [], {}

    def vid(a, b):
        k = (round(a, 4), round(b, 4))
        if k not in idx:
            idx[k] = len(P); P.append((a, b, 0))
        return idx[k]
    for i in range(len(A) - 1):
        a, b = A[i], A[i + 1]
        ta, tb = tf(a), tf(b)
        for j in range(len(B) - 1):
            c, d = B[j], B[j + 1]
            ca, cb = (a + b) / 2, (c + d) / 2
            if any(abs(ca - op.a) < op.w / 2 and op.b < cb < op.b + op.h for op in cut):
                continue
            if d <= min(ta, tb) + 1e-6:
                Q.append((vid(a, c), vid(b, c), vid(b, d), vid(a, d)))
            elif c < max(ta, tb) - 1e-6:
                pl = clip_top([(a, c), (b, c), (b, d), (a, d)], a, b, ta, tb)
                ids = [vid(*p) for p in pl]
                ids = [v for k, v in enumerate(ids) if v != ids[k - 1]]
                if len(ids) == 3:
                    Q.append((ids[0], ids[1], ids[2], ids[2]))
                elif len(ids) >= 4:
                    Q.append(tuple(ids[:4]))
                    if len(ids) == 5:
                        Q.append((ids[0], ids[3], ids[4], ids[4]))
    if Q:
        with m.anc(**kw):
            m.add(F.pts(P), Q, mat)
    old, m.tag = m.tag, 1
    for op in ops:
        c = cs[id(op)]
        with (m.anc(x=c) if ax == 0 else m.anc(z=c)):
            op.build(m, F.move(op.a, op.b), mat)
    m.tag = old


# ---------- 环境光遮蔽、门灯照亮 ----------
def face_normals(P, Q):
    C = P[Q]
    n = np.cross(C[:, 1] - C[:, 0], C[:, 2] - C[:, 0]) + np.cross(C[:, 2] - C[:, 0], C[:, 3] - C[:, 0])
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def bake(m, rays=40, dmax=3.2, ground=True):
    """每个面的每个角：环境光遮蔽（0–1）和门廊灯照到的亮度（0–1）。"""
    import bpy  # noqa: F401  先载入 bpy 才有 mathutils
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    P, A, Q, M, N, K = m.arrays()
    T = np.concatenate(m.T)
    polys = [tuple(q) if q[2] != q[3] else tuple(q[:3]) for q in Q.tolist()]
    opt = np.isin(M, OPTIONAL)

    def tree(keep):
        g = len(P)
        pl = [polys[k] for k in np.nonzero(keep)[0]]
        gp = [(-40, 0, -40), (-40, 0, 40), (40, 0, 40), (40, 0, -40)]
        return BVHTree.FromPolygons(P.tolist() + gp, pl + ([(g, g + 1, g + 2, g + 3)] if ground else [])).ray_cast, len(pl) if ground else -1
    # 哪些东西挡光：可选件自己看全部；别的面不算可选件（不装的时候墙上不能留影子）；
    # 中远档墙面格子大，门窗贴在墙上，也不算，不然一扇窗会把周围两米的墙都染黑
    trees = [tree(np.ones(len(Q), bool)), tree(~opt), tree(~opt & (T == 0))]
    kind = np.where(opt, 0, 1)
    if m.lod:
        kind[(T == 0) & np.isin(M, (WALL, WALL2, MASON, CONC))] = 2
    C = P[Q]
    fn = face_normals(P, Q)
    cen = C.mean(1)
    # 半球上的方向（余弦分布，固定的一组）
    i = np.arange(rays) + 0.5
    r = np.sqrt(i / rays); ph = i * 2.399963
    H = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1)
    cache, ao, lb = {}, np.ones((len(Q), 4)), np.zeros((len(Q), 4))
    lamps = [np.asarray(p, float) for p in m.lamps]
    for q in range(len(Q)):
        if M[q] >= GLASS:
            continue
        ray, gi = trees[kind[q]]
        n = fn[q]
        h = np.array([1.0, 0, 0]) if abs(n[0]) < 0.7 else np.array([0, 1.0, 0])
        t = unit(np.cross(h, n)); b = np.cross(n, t)
        W = H @ np.stack([t, b, n])
        last = 4 if Q[q, 2] != Q[q, 3] else 3
        for k in range(last):
            p = C[q, k]
            size = np.linalg.norm(cen[q] - p)
            # 采样点往面心挪、离开表面一点：贴在墙上的线脚、铰链这类几厘米厚的东西不会把一整片墙染黑
            o = p + (cen[q] - p) * min(0.3, 0.075 / (size + 1e-6)) + n * min(0.034, 0.004 + size * 0.05)
            key = (int(kind[q]), tuple(np.round(o * 80).astype(int)), tuple(np.round(n * 8).astype(int)))
            if key in cache:
                ao[q, k], lb[q, k] = cache[key]
                continue
            occ = 0.0
            ov = Vector(o)
            for w in W:
                loc, nn, idx, d = ray(ov, Vector(w), dmax)
                if loc is not None:
                    f = 1 - d / dmax
                    occ += (0.45 if idx == gi else 1.0) * f * (2 - f) if d < dmax else 0
            v = 1 - occ / rays
            L = 0.0
            for lp in lamps:
                dv = lp - o
                dd = float(np.linalg.norm(dv))
                cs = float(dv @ n) / (dd + 1e-6)
                if dd < 7 and cs > 0:
                    hit = ray(ov, Vector(dv / dd), dd - 0.14)
                    if hit[0] is None:
                        L += cs / (0.35 + dd * dd)
            cache[key] = (v, L)
            ao[q, k], lb[q, k] = v, L
        if last == 3:
            ao[q, 3], lb[q, 3] = ao[q, 2], lb[q, 2]
    lb = np.sqrt(np.clip(lb * 0.9, 0, 1))
    if m.lod:
        thin(m, ao, lb, (0, 0.05, 0.12)[m.lod])
    return ao, lb


def thin(m, ao, lb, lim):
    """中远档：比 lim 还薄的侧面、底面在屏幕上不到一个像素，和正面明暗不同就会闪成黑点。
    让它们用旁边大面的法线和遮蔽，看上去和大面一样亮。朝下的面最黑，放宽到两倍。"""
    P, A, Q, M, N, K = m.arrays()
    fn = face_normals(P, Q)
    _, vid = np.unique(np.round(P * 2000).astype(np.int64), axis=0, return_inverse=True)
    V = vid.reshape(-1)[Q]
    C = P[Q]
    e = np.linalg.norm(np.roll(C, -1, 1) - C, axis=2)            # 四条边的长度
    ok = (Q[:, 2] != Q[:, 3]) & np.isnan(N[:, 0, 0]) & (M < GLASS) & (M != LEAF)
    wa, wb = (e[:, 0] + e[:, 2]) / 2, (e[:, 1] + e[:, 3]) / 2
    th = np.minimum(wa, wb)
    lm = np.where(fn[:, 1] < -0.5, 2 * lim, lim)
    small = ok & (th < lm)
    edges = {}
    for f in np.nonzero(ok)[0]:
        for k in range(4):
            edges.setdefault(frozenset((int(V[f, k]), int(V[f, (k + 1) % 4]))), []).append((int(f), k))
    n = 0
    NN = N.copy()
    for f in np.nonzero(small)[0]:
        ks = (0, 2) if wa[f] > wb[f] else (1, 3)                 # 两条长边
        best = None
        for k in ks:
            for g, j in edges.get(frozenset((int(V[f, k]), int(V[f, (k + 1) % 4]))), ()):
                if g == f or (small[g] and not (fn[f, 1] < -0.5 and fn[g, 1] > -0.5)) or th[g] < 0.8 * th[f]:
                    continue
                # 优先朝外的大面，其次朝上的
                s = min(th[g], 0.5) * (1.0 if abs(fn[g, 1]) < 0.5 else 0.5)
                if best is None or s > best[0]:
                    best = (s, g, j, k)
        if best is None:
            continue
        _, g, j, k = best
        NN[f] = fn[g]
        k1, j1 = (k + 1) % 4, (j + 1) % 4
        a, b = (j, j1) if V[g, j] == V[f, k] else (j1, j)
        for arr in (ao, lb):
            arr[f, k] = arr[f, (k + 3) % 4] = arr[g, a]
            arr[f, k1] = arr[f, (k + 2) % 4] = arr[g, b]
        n += 1
    # 写回各块
    i = 0
    for b, q in enumerate(m.Q):
        m.N[b] = NN[i:i + len(q)]
        i += len(q)
    return n


# ---------- 打包 ----------
def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def oct8(N):
    """单位法线 → 八面体映射，两个 int8。"""
    n = N / (np.abs(N).sum(-1, keepdims=True) + 1e-12)
    u, v = n[..., 0], n[..., 2]
    w = n[..., 1] < 0
    su, sv = np.where(u >= 0, 1, -1), np.where(v >= 0, 1, -1)
    a = np.where(w, (1 - np.abs(v)) * su, u); b = np.where(w, (1 - np.abs(u)) * sv, v)
    return np.round(np.stack([a, b], -1) * 127).astype(np.int8)


def pack(m, ao, lb):
    """压紧存放（解包在 js/houses.js 的 unpackKit）：
    p 去重后的顶点（int16 毫米），按面里第一次出现的顺序排；ax、az 锚点编号，0 = 锚点就是自己的位置，其余查 tx、tz 表；
    q 每个角一个字节：离"下一个新顶点号"多远，0 就是新顶点，255 表示另查 qe；m 材质；n 前 ns 个面的法线（八面体映射）；
    k0 遮蔽；k1 门灯（kb 里标了的面才有）。玻璃面：k0 半宽、k1 离窗中心的距离、k2 离室内地面的高度，2 厘米一格（别墅 4 厘米）。"""
    P, A, Q, M, N, K = m.arrays()
    key = np.concatenate([np.round(P * 1000), np.round(A * 1000)], 1).astype(np.int64)
    uq, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    Q = inv[Q]
    # 去掉面积为零的面
    C = uq[Q][:, :, :3] / 1000.0
    ar = np.linalg.norm(np.cross(C[:, 1] - C[:, 0], C[:, 2] - C[:, 0]), axis=1) + np.linalg.norm(np.cross(C[:, 2] - C[:, 0], C[:, 3] - C[:, 0]), axis=1)
    ok = ar > 1e-6
    Q, M, N, K, ao, lb = Q[ok], M[ok], N[ok], K[ok], ao[ok], lb[ok]
    smooth = ~np.isnan(N[:, 0, 0])
    o = np.argsort(~smooth, kind='stable')     # 带法线的面排在前面
    Q, M, N, K, ao, lb, smooth = Q[o], M[o], N[o], K[o], ao[o], lb[o], smooth[o]
    ns = int(smooth.sum())
    # 顶点按第一次用到的顺序重排
    _, first = np.unique(Q.reshape(-1), return_index=True)
    order = Q.reshape(-1)[np.sort(first)]
    new = np.full(len(uq), -1)
    new[order] = np.arange(len(order))
    uq, Q = uq[order], new[Q]
    assert len(uq) < 65536, len(uq)
    hw, qc, qe = 0, np.zeros(Q.size, np.uint8), []
    for i, v in enumerate(Q.reshape(-1).tolist()):
        d = hw - v
        if d > 254:
            qc[i] = 255; qe.append(v)
        else:
            qc[i] = d
        if v == hw:
            hw += 1

    def anchors(pos, an):
        t, ix = np.unique(np.where(np.abs(pos - an) <= 1, 99999, an), return_inverse=True)
        t, ix = (t[:-1], np.where(ix == len(t) - 1, 0, ix + 1)) if len(t) and t[-1] == 99999 else (t, ix + 1)
        return t.astype(np.int16), ix
    (tx, ix), (tz, iz) = anchors(uq[:, 0], uq[:, 3]), anchors(uq[:, 2], uq[:, 4])
    big = max(len(tx), len(tz)) > 254
    glass = (M >= GLASS)[:, None]
    k0 = np.where(glass, np.clip(np.round(K[:, :, 0] / m.gu), 0, 255), np.clip(np.round(ao * 255), 0, 255)).astype(np.uint8)
    k1 = np.where(glass, np.clip(np.round(K[:, :, 1] / m.gu + 128), 0, 255), np.clip(np.round(lb * 255), 0, 255)).astype(np.uint8)
    k2 = np.where(glass, np.clip(np.round(K[:, :, 2] / m.gu), 0, 255), 0).astype(np.uint8)
    has = (k1.max(1) > 5) | glass[:, 0]
    t8 = np.uint16 if big else np.uint8
    return {
        'nv': len(uq), 'p': b64(uq[:, :3].astype(np.int16)), 'tx': b64(tx), 'tz': b64(tz), 'ax': b64(ix.astype(t8)), 'az': b64(iz.astype(t8)), 'big': int(big),
        'q': b64(qc), 'qe': b64(np.array(qe, np.uint16)), 'm': b64(M.astype(np.uint8)), 'ns': ns, 'n': b64(oct8(N[:ns])),
        'k0': b64(k0), 'kb': b64(np.packbits(has, bitorder='little')), 'k1': b64(k1[has]), 'k2': b64(k2[M >= GLASS]),
    }


def js_module(path, head, obj):
    """写成一个 js 模块：export default {...}。"""
    def f(v):
        if isinstance(v, dict):
            return '{' + ','.join(f'{k}:{f(x)}' for k, x in v.items()) + '}'
        if isinstance(v, (list, tuple)):
            return '[' + ','.join(f(x) for x in v) + ']'
        if isinstance(v, str):
            return "'" + v + "'"
        if isinstance(v, bool):
            return str(int(v))
        if isinstance(v, float):
            return f'{v:.3f}'.rstrip('0').rstrip('.') or '0'
        return str(v)
    with open(path, 'w', encoding='utf-8') as fp:
        fp.write(f'// 自动生成，不要手改：{head}\nexport default {f(obj)};\n')
    return os.path.getsize(path)
