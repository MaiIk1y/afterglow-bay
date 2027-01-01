"""造船的底层工具：船壳放样、甲板、船舱、栏杆、座椅、发动机，环境光遮蔽烘焙，打包。

坐标和游戏一致：+z 船头，+y 上，+x 左舷；y = 0 是水线，z = 0 在船中间。单位米。
每个面有颜色和材质编号；游戏里的着色器（js/boats.js）按编号决定怎么画。
"""
import inspect
import json
import math
import struct
from contextlib import contextmanager

import numpy as np

# 材质：胶衣（亮）、哑光塑料、柚木甲板、深色玻璃、不锈钢、橡胶、灯、船壳（按高度分成防污漆、腰线、主色）、
# 主色、副色、布（副色）、上清漆的木头、普通布料、仪表屏幕、碳纤维 / 黑亮漆、集装箱（波纹铁皮）、池水
GEL, MATT, TEAK, GLASS, CHROME, RUB, LIGHT, HULL, PA, PB, CLOTH, WOOD, FAB, SCREEN, CARB, CONT, WATER, CLEAR = range(18)
WHITE, OFF, GREY, DARK, BLACK, TAN = 0xf4f4f0, 0xe6e4dc, 0x9aa0a4, 0x3a3e44, 0x17181a, 0xc9b088


def lin(h):
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


class Model:
    def __init__(s, lod=0):
        s.lod, s.parts, s.mirror, s.T, s.meta, s.hull = lod, [], False, [np.eye(4)], {}, None

    # ---- 变换、左右对称 ----
    @contextmanager
    def sym(s):
        old, s.mirror = s.mirror, True
        try: yield
        finally: s.mirror = old

    @contextmanager
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1):
        def rot(a, i, j):
            m = np.eye(4); c, q = math.cos(a), math.sin(a); m[i, i] = m[j, j] = c; m[i, j] = -q; m[j, i] = q; return m
        M = np.eye(4); M[:3, 3] = (x, y, z)
        M = M @ rot(ry, 2, 0) @ rot(rx, 1, 2) @ rot(rz, 0, 1) @ np.diag([sc, sc, sc, 1])
        s.T.append(s.T[-1] @ M)
        try: yield
        finally: s.T.pop()

    def add(s, V, F, c, m=GEL, sm=35, flip=False):
        V = np.asarray(V, float).reshape(-1, 3)
        V = (np.c_[V, np.ones(len(V))] @ s.T[-1].T)[:, :3]
        F = [tuple(f) for f in F if len(set(f)) > 2]
        if flip: F = [f[::-1] for f in F]
        s.parts.append((V, F, c, m, sm))
        if s.mirror: s.parts.append((V * [-1, 1, 1], [f[::-1] for f in F], c, m, sm))

    # ---- 基本形体 ----
    def hexa(s, P, c, m=GEL, r=0.0, seg=2, sm=35):
        """八个角：底面四个（逆时针，从上往下看是 x0z0 x1z0 x1z1 x0z1），再顶面四个。r 是倒角半径。"""
        F = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        if r > 0 and s.lod == 0:
            import bmesh
            bm = bmesh.new(); vs = [bm.verts.new(p) for p in P]; [bm.faces.new([vs[i] for i in f]) for f in F]
            bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r, offset_type='OFFSET', segments=seg, profile=0.5, affect='EDGES', clamp_overlap=True)
            bm.verts.index_update(); V = [tuple(v.co) for v in bm.verts]; F = [tuple(v.index for v in f.verts) for f in bm.faces]; bm.free()
            s.add(V, F, c, m, 60)
        else: s.add(P, F, c, m, sm)

    def box(s, x0, x1, y0, y1, z0, z1, c, m=GEL, r=0.0, seg=2):
        s.hexa([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1), (x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], c, m, r, seg)

    def cushion(s, x0, x1, y0, y1, z0, z1, c, m=FAB, r=0.05): s.box(x0, x1, y0, y1, z0, z1, c, m, min(r, (y1 - y0) * 0.45, (x1 - x0) * 0.45, (z1 - z0) * 0.45), 3)

    def loft(s, R, c, m=GEL, sm=35, closed=False, cap0=False, cap1=False, flip=False):
        """一圈圈截面连起来。R[i][k]；朝外的一面由顺序决定，反了就 flip。"""
        R = np.asarray(R, float); n, k = R.shape[:2]; F = []
        for i in range(n - 1):
            for j in range(k if closed else k - 1):
                a, b = i * k + j, i * k + (j + 1) % k
                F.append((a, b, b + k, a + k))
        if cap0: F.append(tuple(range(k - 1, -1, -1)))
        if cap1: F.append(tuple((n - 1) * k + j for j in range(k)))
        s.add(R.reshape(-1, 3), F, c, m, sm, flip)

    def strip(s, A, B, c, m=GEL, sm=35, flip=False): s.loft([A, B], c, m, sm, flip=flip)

    def tube(s, P, r, c, m=CHROME, n=8, closed=False, caps=True, sm=60):
        """沿折线扫一根圆管；r 可以是每个点一个半径。"""
        P = np.asarray(P, float); N = len(P); n = n if s.lod == 0 else max(3, n // 2); r = np.broadcast_to(np.asarray(r, float), (N,))
        D = np.empty_like(P)
        for i in range(N):
            a, b = P[(i - 1) % N] if closed or i else P[i], P[(i + 1) % N] if closed or i < N - 1 else P[i]
            u, v = P[i] - a, b - P[i]; u = u / (np.linalg.norm(u) + 1e-9); v = v / (np.linalg.norm(v) + 1e-9); d = u + v; D[i] = d / (np.linalg.norm(d) + 1e-9)
        h = np.array([0, 1.0, 0]) if abs(D[0][1]) < 0.9 else np.array([1.0, 0, 0]); u = np.cross(h, D[0]); u /= np.linalg.norm(u); R = []
        for i in range(N):
            u = u - D[i] * (u @ D[i]); u /= np.linalg.norm(u) + 1e-9; v = np.cross(D[i], u)
            R.append([P[i] + r[i] * (math.cos(6.28318 * k / n) * u + math.sin(6.28318 * k / n) * v) for k in range(n)])
        if closed: R.append(R[0])
        s.loft(R, c, m, sm, True, caps and not closed, caps and not closed)

    def rod(s, p, q, r, c=0xd8dcdf, m=CHROME, n=6): s.tube([p, q], r, c, m, n)

    def lathe(s, x, y, z, prof, c, m=GEL, n=16, sm=40, axis='y'):
        """回转体：prof = [(半径, 高)…] 从下往上。axis：y 竖着，z 朝船头，x 朝左舷。"""
        n = n if s.lod == 0 else max(5, n // 2); R = []
        for r, h in prof:
            q = []
            for k in range(n):
                a = 6.28318 * k / n; u, v = r * math.cos(a), r * math.sin(a)
                q.append((x + u, y + h, z - v) if axis == 'y' else (x + u, y + v, z + h) if axis == 'z' else (x + h, y + u, z + v))
            R.append(q)
        s.loft(R, c, m, sm, True, True, True)

    def ball(s, x, y, z, rx, ry, rz, c, m=GEL, n=14, k=8):
        n, k = (n, k) if s.lod == 0 else (max(6, n // 2), max(4, k // 2)); R = []
        for j in range(k + 1):
            a = -math.pi / 2 + math.pi * j / k; R.append([(x + rx * math.cos(a) * math.cos(6.28318 * i / n), y + ry * math.sin(a), z - rz * math.cos(a) * math.sin(6.28318 * i / n)) for i in range(n)])
        s.loft(R, c, m, 80, True)

    # ---- 平面形状（左右对称，用半宽表示）----
    def deck(s, z0, z1, xl, xr, y, c, m=GEL, dz=0.5, nx=6, sm=30, under=False):
        """甲板：每个 z 处从 xr(z) 到 xl(z)（左舷是正），高度 y(z) 或 y(x, z)。"""
        n = max(1, round((z1 - z0) / (dz if s.lod == 0 else dz * 3))); nx = nx if s.lod == 0 else max(1, nx // 3)
        f = lambda g, *a: g(*a) if callable(g) else g
        two = callable(y) and sum(p.default is p.empty for p in inspect.signature(y).parameters.values()) == 2; R = []
        for i in range(n + 1):
            z = z0 + (z1 - z0) * i / n; a, b = f(xr, z), f(xl, z); R.append([(q, y(q, z) if two else f(y, z), z) for q in (a + (b - a) * j / nx for j in range(nx + 1))])
        s.loft(R, c, m, sm, flip=not under)


# ---------- 平面轮廓：直的两边，前头圆尖，后头小圆角 ----------
def plan(z0, z1, w, fl=1.0, pf=2.0, qf=2.0, rr=0.2, n=26):
    """从后面正中沿左舷走到最前面正中的半圈点 (x, z)，按弧长均匀分布。"""
    P = [(0, z0)] + [(w - rr + rr * math.sin(a), z0 + rr - rr * math.cos(a)) for a in np.linspace(0, math.pi / 2, 6)]
    P += [(w * max(0, 1 - t ** pf) ** (1 / qf), z1 - fl + fl * t) for t in np.sin(np.linspace(0, math.pi / 2, 40))]
    P = np.array(P); d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; q = np.linspace(0, d[-1], n)
    return np.c_[np.interp(q, d, P[:, 0]), np.interp(q, d, P[:, 1])]


class House:
    """船舱：从平面轮廓往上放样，前后可以斜、两边可以往里收。窗是贴在外面一点点的深色玻璃带。"""

    def __init__(s, m, z0, z1, w, y0, y1, fl=1.4, pf=2.0, qf=2.0, rr=0.25, rf=0.6, rb=0.0, tum=0.06, n=30):
        s.m, s.y0, s.y1, s.z0, s.z1, s.rf, s.rb, s.tum, s.w = m, y0, y1, z0, z1, rf, rb, tum, w
        s.pl = plan(z0, z1, w, fl, pf, qf, rr, n if m.lod == 0 else 12)

    def pt(s, u, v, off=0.0):
        n = len(s.pl) - 1; k = u * n; x, z = np.interp(k, range(n + 1), s.pl[:, 0]), np.interp(k, range(n + 1), s.pl[:, 1])
        k2 = min(n, k + 0.5); k1 = max(0, k - 0.5); dx, dz = np.interp(k2, range(n + 1), s.pl[:, 0]) - np.interp(k1, range(n + 1), s.pl[:, 0]), np.interp(k2, range(n + 1), s.pl[:, 1]) - np.interp(k1, range(n + 1), s.pl[:, 1])
        l = math.hypot(dx, dz) + 1e-9; nx, nz = dz / l, -dx / l
        h = s.y1 - s.y0; f = (z - s.z0) / (s.z1 - s.z0); z2 = z + s.rb * h * v * (1 - f) - s.rf * h * v * f; x2 = x * (1 - s.tum * v * h / max(s.w, 0.1))
        return (x2 + nx * off, s.y0 + h * v, z2 + nz * off)

    def wall(s, c=WHITE, m=GEL, v0=0.0, v1=1.0, nv=3, u0=0.0, u1=1.0, off=0.0, sm=40):
        n = max(2, int(len(s.pl) * (u1 - u0))); nv = nv if s.m.lod == 0 else 1
        with s.m.sym(): s.m.loft([[s.pt(u0 + (u1 - u0) * i / (n - 1), v0 + (v1 - v0) * j / nv, off) for i in range(n)] for j in range(nv + 1)], c, m, sm, flip=True)

    def glass(s, u0, u1, v0, v1, off=0.012, slant=0.0, c=0x0c1116):
        """一条窗：slant 让前边斜着切。四周有一圈细边。"""
        n = max(3, int(len(s.pl) * (u1 - u0)) + 2); A, B = [], []
        for i in range(n):
            t = i / (n - 1); u = u0 + (u1 - u0) * t; A.append(s.pt(u, v0, off)); B.append(s.pt(min(u1, max(u0, u - slant * (0 if t < 0.5 else 1) * (t - 0.5) * 2)), v1, off))
        with s.m.sym(): s.m.strip(A, B, c, GLASS, 60, flip=True)

    def roof(s, c=WHITE, m=GEL, over=0.12, t=0.1, r=0.04, v=1.0, back=0.0, front=0.0, cam=0.03):
        """带檐的顶板。over 往外挑多少，back / front 前后再多挑一点（后面常常罩着后甲板）。"""
        n = len(s.pl); P = np.array([s.pt(i / (n - 1), v) for i in range(n)]); y = P[0, 1]; Q = np.array([s.pt(i / (n - 1), v, over) for i in range(n)])
        zm = (P[:, 2].min() + P[:, 2].max()) / 2; hl = (P[:, 2].max() - P[:, 2].min()) / 2; f = (Q[:, 2] - zm) / hl; Q[:, 2] += np.where(f > 0, front * f, back * f); Q[0, 0] = Q[-1, 0] = 0
        slab(s.m, Q[:, [0, 2]], y, y + t, c, m, r, cam)
        return Q[:, [0, 2]], y + t


def slab(m, H, y0, y1, c, mt=GEL, r=0.03, cam=0.0, bottom=True, top=None):
    """半圈轮廓 H（后中 → 左舷 → 前中）拉成一块板，上下边缘是圆的。top 给顶面另一种 (颜色, 材质)。"""
    H = np.asarray(H, float); n = len(H); r = min(r, (y1 - y0) / 2); d = np.gradient(H, axis=0); l = np.hypot(d[:, 0], d[:, 1]) + 1e-9; N = np.c_[d[:, 1] / l, -d[:, 0] / l]; N[0] = (0, -1); N[-1] = (0, 1)
    q = [(r, 0), (r * 0.3, r * 0.3), (0, r), (0, y1 - y0 - r), (r * 0.3, y1 - y0 - r * 0.3), (r, y1 - y0)] if m.lod == 0 else [(0, 0), (0, y1 - y0)]
    R = [[(max(0, H[i, 0] - N[i, 0] * a), y0 + b, H[i, 1] - N[i, 1] * a) for i in range(n)] for a, b in q]
    with m.sym(): m.loft(R, c, mt, 50, flip=True)
    w = H[:, 0].max()
    for k, (row, up) in enumerate(((R[-1], True), (R[0], False))):
        if not up and not bottom: continue
        cc, mm = top if up and top else (c, mt); L = np.array(row); g = 5 if m.lod == 0 else 2; rows = []
        for i in range(n): rows.append([(L[i, 0] * (1 - 2 * j / g), L[i, 1] + (cam * (1 - ((1 - 2 * j / g) * L[i, 0] / w) ** 2) if up else 0), L[i, 2]) for j in range(g + 1)])
        m.loft(rows, cc, mm, 30, flip=not up)


# ---------- 船壳 ----------
class Hull:
    """t 从 0（船尾板）到 1（船头）。b 甲板边的半宽，sh 舷高，k 龙骨深，cb / ch 折角线的半宽和高度。round 给圆舭的船（帆船、渔船）。"""

    def __init__(s, L, B, sh=(0.8, 1.2), dr=0.5, tr=0.9, t0=0.45, p=2.3, q=1.25, cr=0.84, chh=(0.0, 0.45), flare=1.25, kt=0.55, kp=3.0, rnd=0.0, sag=0.0, stern=0.0):
        s.L, s.B, s.sh_, s.dr, s.tr, s.t0, s.p, s.q, s.cr, s.chh, s.fl, s.kt, s.kp, s.rnd, s.sag, s.stern = L, B, sh, dr, tr, t0, p, q, cr, chh, flare, kt, kp, rnd, sag, stern

    def z(s, t): return -s.L / 2 + s.L * t
    def t(s, z): return (z + s.L / 2) / s.L

    def b(s, z):
        t = min(max(s.t(z), 0), 1); f = 1 - (1 - s.tr) * (1 - t / s.t0) ** 2 if t < s.t0 else max(0, 1 - ((t - s.t0) / (1 - s.t0)) ** s.p) ** (1 / s.q)
        return s.B / 2 * f

    def sh(s, z):
        t = min(max(s.t(z), 0), 1); a, b = s.sh_; return a + (b - a) * t ** 2.1 - s.sag * math.sin(math.pi * t)

    def k(s, z):
        t = min(max(s.t(z), 0), 1); a = 0 if t < s.kt else ((t - s.kt) / (1 - s.kt)) ** s.kp
        d = -s.dr + (s.stern * (1 - t / 0.35) ** 2 if s.stern and t < 0.35 else 0)
        return d + (s.sh(z) - d) * a

    def sect(s, z, nb=3, ns=7):
        """一侧的截面：龙骨 → 折角 → 舷边。"""
        b, sh, k = s.b(z), s.sh(z), s.k(z); t = s.t(z)
        if s.rnd:
            n = nb + ns; return [(b * (1 - (1 - i / n) ** s.rnd) ** (1 / s.rnd) * (1 if i else 0), k + (sh - k) * (i / n) ** 1.35, z) for i in range(n + 1)]
        ch = mix(s.chh[0], s.chh[1], ss(0.35, 1.0, t)); ch = max(min(ch, sh - 0.05), k + 0.01) if t < 0.995 else sh; cb = b * s.cr * (1 - 0.55 * ss(0.55, 1, t))
        P = [(cb * i / nb, k + (ch - k) * (i / nb) ** (1 + 0.25 * ss(0.4, 1, t)), z) for i in range(nb + 1)]
        f = mix(1.0, s.fl, ss(0.3, 0.95, t)); return P + [(cb + (b - cb) * (i / ns) ** f, ch + (sh - ch) * i / ns, z) for i in range(1, ns + 1)]

    def build(s, m, c=WHITE, mt=HULL, n=34, transom=True, zs=None, ns=7):
        m.hull = s; n = n if m.lod == 0 else 12; ns = ns if m.lod == 0 else 3
        zs = zs or [s.z(1 - (1 - i / n) ** 1.25 if i else 0) for i in range(n + 1)]
        with m.sym(): m.loft([s.sect(z, 3 if m.lod == 0 else 1, ns) for z in zs], c, mt, 24)
        if transom:
            S = s.sect(min(zs), 3 if m.lod == 0 else 1, ns); m.loft([[(x * f, y, z) for x, y, z in S] for f in (1, 0, -1)], c, mt, 30, flip=False)

    def hw(s, y, z, off=0.05):
        """高度 y 处船壳里面的半宽。"""
        P = np.array(s.sect(z)); return max(0.0, float(np.interp(y, P[:, 1], P[:, 0])) - off)

    def liner(s, m, zs, top, y0, c=OFF, mt=GEL, dy=0.0, nv=4):
        """舱里的侧壁：从 top(z)（半宽）往下贴着船壳到 y0。"""
        zs = zs if m.lod == 0 else zs[::3] + [zs[-1]] if isinstance(zs, list) else zs[::3]; R = []
        for j in range(nv + 1): R.append([(min(top(z), s.hw(s.sh(z) + dy + (y0 - s.sh(z) - dy) * j / nv, z)), s.sh(z) + dy + (y0 - s.sh(z) - dy) * j / nv, z) for z in zs])
        with m.sym(): m.loft(R, c, mt, 40)

    def band(s, m, z0, z1, f0, f1, c=0x0c1116, mt=GLASS, off=0.012, n=16, taper=0.0):
        """贴在船壳外面的一条：f0、f1 是高度占舷高的比例（水线到舷边）。taper 前后收尖。"""
        n = n if m.lod == 0 else 5; A, B = [], []
        for i in range(n + 1):
            t = i / n; z = z0 + (z1 - z0) * t; sh = s.sh(z); a, b = sh * f0, sh * f1; q = taper * max(0, abs(t - 0.5) * 2 - 0.7) / 0.3; mid = (a + b) / 2; a += (mid - a) * q; b += (mid - b) * q
            A.append((s.hw(a, z, -off), a, z)); B.append((s.hw(b, z, -off), b, z))
        with m.sym(): m.strip(A, B, c, mt, 60, flip=False)

    def cap(s, m, z, y, c=WHITE, mt=GEL, n=10):
        """船尾板上沿到鼓起来的甲板之间的缝。"""
        b = s.b(z); X = [b * (2 * i / n - 1) for i in range(n + 1)]; m.strip([(x, y(x, z), z) for x in X], [(x, s.sh(z) - 0.02, z) for x in X], c, mt)

    def rub(s, m, z0, z1, c=DARK, mt=RUB, r=0.035, dy=-0.04, n=30, out=0.0):
        """舷边一圈护舷条。"""
        n = n if m.lod == 0 else 10; zs = np.linspace(z0, z1, n + 1)
        with m.sym(): m.tube([(s.b(z) + out, s.sh(z) + dy, z) for z in zs], r, c, mt, 6)


# ---------- 船上常见的零件 ----------
def rail(m, P, h=0.62, r=0.016, posts=1.1, mid=1, base=True, c=0xd8dcdf):
    """不锈钢栏杆：P 是甲板上的折线，立柱每隔 posts 米一根，中间拉 mid 道细杆。"""
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; at = lambda q: np.array([np.interp(q, d, P[:, i]) for i in range(3)])
    n = max(1, round(d[-1] / posts)); up = np.array([0, h, 0]); rr = r if m.lod == 0 else r * 1.6
    m.tube(P + up, rr, c, CHROME, 6)
    if m.lod: n = max(1, n // 2)
    for i in range(n + 1): m.rod(at(d[-1] * i / n), at(d[-1] * i / n) + up, rr * 0.9, c, CHROME, 5)
    if m.lod == 0: [m.tube(P + up * (k + 1) / (mid + 1), r * 0.55, c, CHROME, 4) for k in range(mid)]


def cleat(m, x, y, z, s=0.14, ry=0):
    if m.lod: return
    with m.at(x, y, z, ry): m.rod((0, 0.05, -s), (0, 0.05, s), 0.014); m.rod((0, 0, -s * 0.35), (0, 0.05, -s * 0.35), 0.014); m.rod((0, 0, s * 0.35), (0, 0.05, s * 0.35), 0.014)


def fender(m, x, y, z, r=0.1, h=0.55, c=0x1f3556):
    m.lathe(x, y - h, z, [(r * 0.3, 0), (r * 0.8, 0.04), (r, 0.11), (r, h - 0.11), (r * 0.8, h - 0.04), (r * 0.3, h)], c, MATT, 12); m.rod((x, y, z), (x, y + 0.4, z), 0.008, 0xe8e6da, FAB, 4)


def helm(m, x, y, z, r=0.17, tilt=0.6, c=BLACK, spokes=3):
    """方向盘（朝船尾）。"""
    n = 20 if m.lod == 0 else 8
    with m.at(x, y, z, rx=-tilt):
        m.tube([(r * math.cos(6.28318 * i / n), r * math.sin(6.28318 * i / n), 0) for i in range(n)], 0.014, c, RUB, 6, closed=True)
        if m.lod == 0: [m.rod((0, 0, 0.02), (r * math.cos(1.5708 + i * 6.28318 / spokes), r * math.sin(1.5708 + i * 6.28318 / spokes), 0), 0.010, 0xd8dcdf) for i in range(spokes)]; m.lathe(0, 0, -0.01, [(0.05, 0), (0.05, 0.03), (0.02, 0.09)], DARK, MATT, 12, axis='z')


def chair(m, x, y, z, w=0.52, c=WHITE, c2=DARK, back=0.62, h=0.42, ry=0):
    """驾驶椅：立柱、坐垫、包着人的靠背、扶手。朝 +z。"""
    with m.at(x, y, z, ry):
        m.lathe(0, 0, 0, [(0.16, 0), (0.16, 0.02), (0.05, 0.05), (0.05, h - 0.08)], 0xd8dcdf, CHROME, 12); m.box(-w * 0.42, w * 0.42, h - 0.1, h - 0.03, -0.22, 0.2, c2, MATT, 0.02)
        m.cushion(-w / 2, w / 2, h - 0.04, h + 0.1, -0.24, 0.27, c); m.hexa([(-w / 2, h + 0.06, -0.33), (w / 2, h + 0.06, -0.33), (w / 2, h + 0.06, -0.18), (-w / 2, h + 0.06, -0.18), (-w * 0.44, h + back, -0.44), (w * 0.44, h + back, -0.44), (w * 0.44, h + back, -0.33), (-w * 0.44, h + back, -0.33)], c, FAB, 0.045, 3)
        with m.sym(): m.cushion(w / 2 - 0.02, w / 2 + 0.06, h + 0.18, h + 0.24, -0.24, 0.12, c2, FAB, 0.025); m.box(w / 2 + 0.0, w / 2 + 0.03, h + 0.02, h + 0.19, -0.2, -0.14, 0xd8dcdf, CHROME)


def sofa(m, x0, x1, y, z0, z1, side, c=WHITE, h=0.42, d=0.14, base=OFF, back=0.36):
    """靠一边的长沙发：side 是靠背在哪边（'x+' 'x-' 'z+' 'z-'）。坐垫一块块分开。"""
    m.box(x0, x1, y, y + h - 0.12, z0, z1, base, GEL, 0.02); L = (z1 - z0) if side[0] == 'x' else (x1 - x0); n = max(1, round(L / 0.75)) if m.lod == 0 else 1
    for i in range(n):
        a, b = i / n, (i + 1) / n; g = 0.008
        if side[0] == 'x':
            q0, q1 = z0 + (z1 - z0) * a + g, z0 + (z1 - z0) * b - g; bx = (x1 - d, x1) if side == 'x+' else (x0, x0 + d); sx = (x0, x1 - d) if side == 'x+' else (x0 + d, x1)
            m.cushion(sx[0], sx[1], y + h - 0.12, y + h + 0.02, q0, q1, c); m.cushion(bx[0], bx[1], y + h - 0.02, y + h + back, q0, q1, c)
        else:
            q0, q1 = x0 + (x1 - x0) * a + g, x0 + (x1 - x0) * b - g; bz = (z1 - d, z1) if side == 'z+' else (z0, z0 + d); sz = (z0, z1 - d) if side == 'z+' else (z0 + d, z1)
            m.cushion(q0, q1, y + h - 0.12, y + h + 0.02, sz[0], sz[1], c); m.cushion(q0, q1, y + h - 0.02, y + h + back, bz[0], bz[1], c)


def table(m, x, y, z, w, d, h=0.7, c=0x8a5a34, mt=WOOD):
    m.box(x - w / 2, x + w / 2, y + h - 0.045, y + h, z - d / 2, z + d / 2, c, mt, 0.018); m.lathe(x, y, z, [(0.2, 0), (0.2, 0.02), (0.05, 0.05), (0.045, h - 0.04)], 0xd8dcdf, CHROME, 12)


def lounger(m, x, y, z, w=0.7, L=1.95, c=WHITE, ry=0):
    """躺椅：床面、斜起来的头枕。头朝 −z。"""
    with m.at(x, y, z, ry):
        m.box(-w / 2, w / 2, 0.16, 0.22, -L / 2, L / 2, 0x9a7048, TEAK); [m.box(a, a + 0.05, 0, 0.16, b, b + 0.05, 0x8a6240, WOOD) for a in (-w / 2 + 0.04, w / 2 - 0.09) for b in (-L / 2 + 0.1, L / 2 - 0.15)]
        m.cushion(-w / 2 + 0.02, w / 2 - 0.02, 0.22, 0.32, -L / 2 + 0.62, L / 2 - 0.02, c); m.hexa([(-w / 2 + 0.02, 0.23, -L / 2 + 0.05), (w / 2 - 0.02, 0.23, -L / 2 + 0.05), (w / 2 - 0.02, 0.22, -L / 2 + 0.6), (-w / 2 + 0.02, 0.22, -L / 2 + 0.6), (-w / 2 + 0.02, 0.62, -L / 2 - 0.02), (w / 2 - 0.02, 0.62, -L / 2 - 0.02), (w / 2 - 0.02, 0.32, -L / 2 + 0.6), (-w / 2 + 0.02, 0.32, -L / 2 + 0.6)], c, FAB, 0.035, 3)


def outboard(m, x, y, z, s=1.0, c=BLACK, m2=CARB, trim=0.0):
    """舷外机：罩子、支架、立柱、下壳、螺旋桨。(x, y, z) 是船尾板上沿的安装点，机头朝后（−z）。"""
    with m.at(x, y, z, rx=trim, sc=s):
        prof = [(-0.10, 0.13, 0.12, 0.25), (0.02, 0.19, 0.30, 0.30), (0.20, 0.21, 0.34, 0.33), (0.40, 0.20, 0.33, 0.32), (0.55, 0.16, 0.26, 0.24), (0.62, 0.08, 0.13, 0.10)]; R = []
        for y0, w, f, b in prof: k = 20 if m.lod == 0 else 8; R.append([(w * np.sign(math.cos(a)) * abs(math.cos(a)) ** 0.7, y0 + 0.16, -0.34 - (b if math.sin(a) > 0 else f * 0.8) * np.sign(math.sin(a)) * abs(math.sin(a)) ** 0.8) for a in (6.28318 * i / k for i in range(k))])
        m.loft(R, c, m2, 45, True, True, True)
        m.box(-0.10, 0.10, -0.55, 0.12, -0.50, -0.20, c, m2, 0.04); m.box(-0.13, 0.13, -0.12, 0.10, -0.2, 0.06, DARK, MATT, 0.02); m.box(-0.05, 0.05, -0.95, -0.5, -0.5, -0.24, c, m2, 0.03)
        m.box(-0.14, 0.14, -0.66, -0.63, -0.62, -0.22, c, m2); m.lathe(0, -0.92, -0.66, [(0.03, 0), (0.07, 0.12), (0.075, 0.3), (0.03, 0.46)], c, m2, 12, axis='z'); m.hexa([(-0.012, -1.16, -0.42), (0.012, -1.16, -0.42), (0.012, -1.16, -0.32), (-0.012, -1.16, -0.32), (-0.02, -0.96, -0.5), (0.02, -0.96, -0.5), (0.02, -0.96, -0.26), (-0.02, -0.96, -0.26)], c, m2)
        if m.lod == 0:
            for k in range(3):
                with m.at(0, -0.92, -0.70, rz=k * 2.0944): m.hexa([(-0.01, 0.03, -0.03), (0.01, 0.03, -0.03), (0.03, 0.03, 0.03), (0.0, 0.03, 0.03), (-0.07, 0.17, -0.03), (-0.05, 0.17, -0.03), (0.07, 0.17, 0.03), (0.05, 0.17, 0.03)], 0xb8bcc0, CHROME)


def light(m, x, y, z, c, r=0.03): m.ball(x, y, z, r, r, r, c, LIGHT, 8, 6)


def dome(m, x, y, z, r=0.28, h=0.24): m.lathe(x, y, z, [(r * 0.75, 0), (r, 0.03), (r, h * 0.45), (r * 0.82, h * 0.8), (r * 0.4, h * 0.98), (0.01, h)], WHITE, GEL, 20)


def steps(m, x0, x1, z0, z1, y0, y1, n, c=0xb0946a, mt=TEAK, solid=False, body=WHITE):
    """从 (z0, y0) 上到 (z1, y1) 的 n 级楼梯。solid：下面是实心的。"""
    n = n if m.lod == 0 else max(2, n // 3); s = 1 if z1 > z0 else -1; d = abs(z1 - z0) / n
    for i in range(n):
        a, b = sorted((z0 + s * d * i, z0 + s * d * (i + 1.12))); y = y0 + (y1 - y0) * (i + 1) / (n + 1)
        if solid: m.box(x0, x1, y0, y - 0.03, a, max(z0, z1) if s > 0 else b, body) if s > 0 else m.box(x0, x1, y0, y - 0.03, min(z0, z1), b, body)
        m.box(x0, x1, y - 0.035, y, a, b, c, mt)
    if not solid:
        for x in (x0, x1): m.hexa([(x - 0.025, y0, z0), (x + 0.025, y0, z0), (x + 0.025, y0, z0 + s * 0.25), (x - 0.025, y0, z0 + s * 0.25), (x - 0.025, y1 - 0.02, z1 - s * 0.25), (x + 0.025, y1 - 0.02, z1 - s * 0.25), (x + 0.025, y1 - 0.02, z1), (x - 0.025, y1 - 0.02, z1)], body) if s > 0 else None


# ---------- 法线、细分、遮蔽、打包 ----------
def tess(V, F, mx):
    """四边形太大就切成小格，环境光遮蔽才有地方存。"""
    V = [np.asarray(v) for v in V]; out = []; ed = {}
    def cut(a, b, n):
        k = (min(a, b), max(a, b), n)
        if k not in ed: ids = [k[0]] + [len(V) + i for i in range(n - 1)] + [k[1]]; V.extend([V[k[0]] + (V[k[1]] - V[k[0]]) * (i / n) for i in range(1, n)]); ed[k] = ids
        return ed[k] if a < b else ed[k][::-1]
    for f in F:
        if len(f) != 4: out.append(f); continue
        l = [np.linalg.norm(V[f[(i + 1) % 4]] - V[f[i]]) for i in range(4)]; nu, nv = max(1, math.ceil(max(l[0], l[2]) / mx)), max(1, math.ceil(max(l[1], l[3]) / mx))
        if nu * nv == 1 or nu * nv > 900: out.append(f); continue
        A, B, C, D = cut(f[0], f[1], nu), cut(f[3], f[2], nu), cut(f[0], f[3], nv), cut(f[1], f[2], nv); G = [A]
        for j in range(1, nv):
            row = [C[j]]
            for i in range(1, nu): t = i / nu; V.append(V[C[j]] + (V[D[j]] - V[C[j]]) * t); row.append(len(V) - 1)
            G.append(row + [D[j]])
        G.append(B); out += [(G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]) for j in range(nv) for i in range(nu)]
    return np.array(V), out


def tris(V, F):
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    T = []
    for f in F:
        if len(f) == 3: T.append((f, (0, 1, 2)))
        elif len(f) == 4: T += [(f, (0, 1, 2)), (f, (0, 2, 3))] if np.linalg.norm(V[f[0]] - V[f[2]]) <= np.linalg.norm(V[f[1]] - V[f[3]]) else [(f, (0, 1, 3)), (f, (1, 2, 3))]
        else: T += [(f, t) for t in tessellate_polygon([[Vector(V[i]) for i in f]])]
    return T


def orient(m, k=26, rays=14, far=60.0, log=None):
    """游戏里只画朝外的一面。每个部件抽一些点，往正反两面各打一把射线，看哪一面露在外头（射线能飞出去）：
    反了就整个翻过来，两面都露着的薄片（挡风玻璃、帆、旗子）两面都画。"""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    AV, AF = [], []
    for V, F, *_ in m.parts: o = len(AV); AV += [tuple(v) for v in V]; AF += [tuple(q + o for q in f) for f in F]
    ray = BVHTree.FromPolygons(AV, AF).ray_cast; rng = np.random.default_rng(5); i = np.arange(rays) + 0.5; r = np.sqrt(i / rays); ph = i * 2.399963; H = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1); out = []
    for V, F, c, mt, sm in m.parts:
        T = np.array([(V[f[a]], V[f[b]], V[f[d]]) for f, (a, b, d) in tris(V, F)]) if len(F) else np.zeros((0, 3, 3))
        if not len(T): continue
        g = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ar = np.linalg.norm(g, axis=1); ok = ar > 1e-10
        # 三角形的朝向按面自己的绕向算（和 bake 里一样）
        fn = np.array([sum((np.cross(V[f[q]] - V[f[0]], V[f[q + 1]] - V[f[0]]) for q in range(1, len(f) - 1)), np.zeros(3)) for f, _ in tris(V, F)]); s = np.sign((g * fn).sum(1)); s[s == 0] = 1; g = g * s[:, None]
        if not ok.any(): continue
        pick = rng.choice(len(T), k, p=ar * ok / (ar * ok).sum()); op = [0, 0]
        for t in pick:
            u, v = rng.random(2); u, v = (1 - u, 1 - v) if u + v > 1 else (u, v); p = T[t, 0] + u * (T[t, 1] - T[t, 0]) + v * (T[t, 2] - T[t, 0]); n = g[t] / ar[t]
            h = np.array([1.0, 0, 0]) if abs(n[0]) < 0.7 else np.array([0, 1.0, 0]); a = np.cross(h, n); a /= np.linalg.norm(a); b = np.cross(n, a)
            for sd, e in ((1, 0), (-1, 1)):
                o = Vector(p + n * sd * 0.004)
                for w in H @ np.stack([a, b, n * sd]): op[e] += ray(o, Vector(w), far)[3] is None
        A, B = op[0] / (k * rays), op[1] / (k * rays); rev = [f[::-1] for f in F]; sheet = min(A, B) > 0.03 and min(A, B) > 0.10 * max(A, B)
        if sheet: out += [(V, F, c, mt, sm), (V, rev, c, mt, sm)]
        else: out.append((V, rev if B > A else F, c, mt, sm))
        if log is not None and (sheet or B > A): log.append((mt, round(A, 2), round(B, 2), 'both' if sheet else 'flip', len(F), tuple(np.round(V.mean(0), 2))))
    m.parts = out
    return m


def bake(m, mx=0.6, rays=36, dmax=2.4, sea=True, lift=0.012):
    """展开成三角形顶点：位置、法线（按夹角平滑）、颜色、材质、遮蔽。返回一组数组。"""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    P, N, C, M = [], [], [], []; AV, AF = [], []
    for V, F, c, mt, sm in m.parts:
        if m.lod == 0: V, F = tess(V, F, mx)
        fn, key = [], {}
        for f in F:
            a = np.zeros(3)
            for i in range(1, len(f) - 1): a = a + np.cross(V[f[i]] - V[f[0]], V[f[i + 1]] - V[f[0]])
            fn.append(a)
        q = [tuple(k) for k in np.round(V * 2000).astype(int)]
        for i, f in enumerate(F):
            for v in f: key.setdefault(q[v], set()).add(i)
        cs = math.cos(math.radians(sm)); col = lin(c); un = [a / (np.linalg.norm(a) + 1e-12) for a in fn]
        fi = {id(f): i for i, f in enumerate(F)}
        for f, t in tris(V, F):
            i = fi[id(f)]
            if np.linalg.norm(fn[i]) < 1e-9: continue
            a, b, d = (V[f[k]] for k in t); g = np.cross(b - a, d - a)
            if g @ fn[i] < 0: t = t[::-1]
            if np.linalg.norm(g) < 1e-9: continue
            for k in t:
                n = np.zeros(3)
                for j in key[q[f[k]]]:
                    if un[i] @ un[j] >= cs: n = n + fn[j]
                P.append(V[f[k]]); N.append(n / (np.linalg.norm(n) + 1e-12)); C.append(col); M.append(mt)
        o = len(AV); AV += [tuple(v) for v in V]; AF += [tuple(k + o for k in f) for f in F]
    P, N, C, M = map(np.array, (P, N, C, M)); ray = BVHTree.FromPolygons(AV, AF).ray_cast
    i = np.arange(rays) + 0.5; r = np.sqrt(i / rays); ph = i * 2.399963; H = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - r * r)], 1); cache, ao = {}, np.ones(len(P)); cen = P.reshape(-1, 3, 3).mean(1)
    for k in range(len(P)):
        n = N[k]; e = cen[k // 3] - P[k]; o = P[k] + e * min(0.25, 0.03 / (np.linalg.norm(e) + 1e-6)) + n * lift; q = (tuple(np.round(o * 60).astype(int)), tuple(np.round(n * 6).astype(int)))
        if q not in cache:
            h = np.array([1.0, 0, 0]) if abs(n[0]) < 0.7 else np.array([0, 1.0, 0]); t = np.cross(h, n); t /= np.linalg.norm(t); W = H @ np.stack([t, np.cross(n, t), n]); occ, ov = 0.0, Vector(o)
            for w in W:
                d = ray(ov, Vector(w), dmax)[3]
                if d is not None: f = 1 - d / dmax; occ += f * (2 - f)
            cache[q] = 1 - occ / rays
        ao[k] = cache[q]
    return P, N, C, M, ao


def pack(B, scale):
    """去重，压紧：位置 int16（× scale 米）、法线 int8×3、材质 u8、颜色 u8×3（开方）、遮蔽 u8；索引。返回 (头, 字节)。"""
    P, N, C, M, ao = B
    V = np.c_[np.round(P / scale), np.round(N * 127), M, np.round(np.sqrt(np.clip(C, 0, 1)) * 255), np.round(ao * 255)].astype(int); assert abs(V[:, :3]).max() < 32767
    U, inv = np.unique(V, axis=0, return_inverse=True); inv = inv.reshape(-1, 3); inv = inv[(inv[:, 0] != inv[:, 1]) & (inv[:, 1] != inv[:, 2]) & (inv[:, 0] != inv[:, 2])].reshape(-1)
    # 顶点按第一次用到的顺序排，显卡缓存更好用
    _, first = np.unique(inv, return_index=True); order = inv[np.sort(first)]; new = np.full(len(U), -1); new[order] = np.arange(len(order)); U, inv = U[order], new[inv]
    big = len(U) > 65535; raw = b''.join([U[:, :3].astype(np.int16).tobytes(), b'\0\0' * (len(U) % 2), U[:, 3:6].astype(np.int8).tobytes(), U[:, 6:7].astype(np.uint8).tobytes(), U[:, 7:10].astype(np.uint8).tobytes(), U[:, 10:11].astype(np.uint8).tobytes(), inv.astype(np.uint32 if big else np.uint16).tobytes()])
    return dict(nv=len(U), ni=len(inv), big=int(big)), raw + b'\0' * (-len(raw) % 4)


def read(path):
    """write 的反过来：{名字: (元数据, [每级 (头, 字节)])}。"""
    D = open(path, 'rb').read(); n = struct.unpack('<I', D[:4])[0]; head = json.loads(D[4:4 + n]); data = D[4 + n:]; ends = sorted([h['o'] for m in head.values() for h in m['lod']] + [len(data)]); out = {}
    for k, m in head.items():
        m = dict(m); lods = m.pop('lod'); out[k] = (m, [({a: v for a, v in h.items() if a != 'o'}, data[h['o']:ends[ends.index(h['o']) + 1]]) for h in lods])
    return out


def write(path, models):
    """models = {名字: (元数据, [每级 (头, 字节)])}。文件：头长 u32、JSON 头、数据。"""
    head, data = {}, b''
    for n, (meta, lods) in models.items():
        L = []
        for h, raw in lods: L.append(dict(h, o=len(data))); data += raw
        head[n] = dict(meta, lod=L)
    j = json.dumps(head, ensure_ascii=False, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<I', len(j)) + j + data); return len(j) + len(data) + 4
