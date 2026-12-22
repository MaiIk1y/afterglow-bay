# 成衣零件：把模拟好的布料变成游戏用的零件（减面、包边、领口、口袋、扣子），再合成一整套、算好环境光遮蔽
import numpy as np
from scipy.spatial import cKDTree
import human as h
import cloth as cl
from carkit import sstep

# 区域编号 = 调色板里的第几个颜色（游戏里每个人自己一套）
SKIN, TOP, BOT, SHOE, SOLE, ACC, TRIM, METAL, HAIR, HAT, EYE, LEG = range(12)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def x2(a, b):
    return a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]


def part(V, F, N, W, R, C=None, UV=None):
    n = len(V)
    return dict(V=np.asarray(V, float), F=np.asarray(F, np.int64), N=np.asarray(N, float), W=np.asarray(W, float),
                R=np.broadcast_to(np.asarray(R, int), (n,)).copy(), C=np.ones(n) if C is None else np.broadcast_to(np.asarray(C, float), (n,)).copy(),
                UV=np.zeros((n, 2)) if UV is None else UV)


def join(ps):
    ps = [p for p in ps if p is not None and len(p['F'])]
    off, o = 0, {k: [] for k in ('V', 'F', 'N', 'W', 'R', 'C', 'UV')}
    for p in ps:
        for k in o:
            o[k].append(p[k] + off if k == 'F' else p[k])
        off += len(p['V'])
    return {k: np.concatenate(v) for k, v in o.items()}


def compact(p):
    u, inv = np.unique(p['F'], return_inverse=True)
    q = {k: p[k][u] for k in p if k != 'F'}
    q['F'] = inv.reshape(-1, 3)
    return q


def reduce_(pc, tris, region, N=None, keep=False, bw=3.0, C=None):
    """布料 -> 零件：减面，法线用原来细网格的"""
    if N is None:
        N = pc.normals()
    if tris < len(pc.F):
        V, F = cl.decimate(pc.V, pc.F, tris, boundary=bw, keep=keep)
        A = cl.interp(pc.V, np.concatenate([N, pc.W], 1), V, 3)
        n, W = unit(A[:, :3]), A[:, 3:]
    else:
        V, F, n, W = pc.V, pc.F, N, pc.W
    W = np.maximum(W, 0)
    W = W / W.sum(1, keepdims=True)
    c = None if C is None else cl.interp(pc.V, C[:, None], V, 3)[:, 0]
    return part(V, F, n, W, region, c)


def loops(F):
    """边界环（有方向：沿着走时面在左手边）"""
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    S = set(map(tuple, E.tolist()))
    nx = {}
    for a, b in E.tolist():
        if (b, a) not in S:
            nx.setdefault(a, []).append(b)
    out = []
    while nx:
        a = next(iter(nx))
        lp = [a]
        c = a
        while c in nx:
            d = nx[c].pop()
            if not nx[c]:
                del nx[c]
            if d == a:
                break
            lp.append(d)
            c = d
        out.append(np.array(lp))
    return sorted(out, key=lambda q: -len(q))


def relax(pc, it=14, rad=0.03, inner=8):
    """把模拟后边缘的毛刺理顺：边界环沿自己平滑，附近一圈布面跟着抹平"""
    V = pc.V.copy()
    src = np.zeros(len(V), bool)
    for lp in loops(pc.F):
        q = V[lp]
        for _ in range(it):
            q = q * 0.5 + (np.roll(q, 1, 0) + np.roll(q, -1, 0)) * 0.25
        V[lp] = q
        src[lp] = True
    d = cl.geo_dist(pc.V, pc.F, src, rad * 1.5)
    w = np.clip(1 - d / rad, 0, 1)[:, None]
    L, has = h.laplace(pc.F, len(V))
    for _ in range(inner):
        Q = L @ V
        V = np.where(src[:, None], V, V + (Q - V) * w * 0.7)
    r = pc.copy()
    r.V = V
    return r


def loop_near(p, c, lps=None):
    """离 c 最近的那条边界环"""
    lps = lps or loops(p['F'])
    lps = [q for q in lps if len(q) > 5]
    return min(lps, key=lambda q: np.linalg.norm(p['V'][q].mean(0) - c))


def band(p, lp, prof, region, C=1.0, closed=True, smooth=2):
    """沿边界环扫出一条带子。prof：[(往布面里走多少, 沿法线多少), ...]，从外侧下沿绕到里面"""
    V, N, W = p['V'][lp], p['N'][lp], p['W'][lp]
    P = V.copy()
    n = len(lp)
    t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    if not closed:
        t[0], t[-1] = P[1] - P[0], P[-1] - P[-2]
    t = unit(t)
    d = unit(np.cross(N, t))
    for _ in range(smooth):
        d = unit(d + 0.5 * (np.roll(d, 1, 0) + np.roll(d, -1, 0)))
        N = unit(N + 0.5 * (np.roll(N, 1, 0) + np.roll(N, -1, 0)))
    m = len(prof)
    Q = np.stack([P + d * a + N * b for a, b in prof], 1)          # n × m × 3
    # 截面的法线
    pr = np.array(prof, float)
    g = np.gradient(pr, axis=0)
    g = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
    nr = np.stack([-g[:, 1], g[:, 0]], 1)
    # 朝外：第一段（布面外侧）法线应该朝 +N
    if nr[0, 1] < 0 or (nr[: max(1, m // 3), 1].mean() < 0):
        nr = -nr
    Nn = np.stack([unit(d * a + N * b) for a, b in nr], 1)
    F = []
    k = n if closed else n - 1
    for i in range(k):
        j = (i + 1) % n
        for q in range(m - 1):
            a, b, c, e = i * m + q, j * m + q, j * m + q + 1, i * m + q + 1
            F += [[a, b, c], [a, c, e]]
    F = np.array(F)
    Vv, Nv = Q.reshape(-1, 3), Nn.reshape(-1, 3)
    fn = np.cross(Vv[F[:, 1]] - Vv[F[:, 0]], Vv[F[:, 2]] - Vv[F[:, 0]])
    s = np.einsum('ij,ij->i', fn, Nv[F].mean(1))
    if s.sum() < 0:
        F = F[:, ::-1]
    c = np.broadcast_to(np.asarray(C, float), (m,)) if np.ndim(C) == 1 else np.full(m, C)
    return part(Vv, F, Nv, np.repeat(W, m, 0), region, np.tile(c, n))


def rib(w=0.018, lift=0.0018, thick=0.0022):
    return [(w, 0.0002), (w * 0.93, lift), (w * 0.5, lift * 1.35), (0.0006, lift), (-0.0010, 0.0), (0.0004, -thick), (w * 0.7, -thick * 1.2)]


def hem(w=0.020, lift=0.0008, thick=0.0020):
    return [(w, 0.0001), (w * 0.94, lift), (0.0006, lift * 1.2), (-0.0008, 0.0), (0.0006, -thick), (w * 0.9, -thick * 1.1)]


RIBC = np.array([0.72, 0.9, 1.0, 0.98, 0.8, 0.55, 0.4])
HEMC = np.array([0.70, 0.97, 1.0, 0.82, 0.55, 0.4])


def project(p_or_pc, pts, front=True):
    """把正面（或背面）看到的 (x, y) 点投到布料表面：返回位置、法线、权重"""
    V, F, N, W = p_or_pc
    s = 1 if front else -1
    m = N[:, 2] * s > 0.1
    T = cKDTree(V[m][:, :2])
    d, i = T.query(np.asarray(pts, float), k=4)
    w = 1 / np.maximum(d, 1e-4) ** 2
    w /= w.sum(1, keepdims=True)
    f = lambda A: np.einsum('ij,ijk->ik', w, A[m][i])
    q = f(V)
    q[:, :2] = np.asarray(pts, float)
    return q, unit(f(N)), f(W)


def inside(poly, P):
    """点在不在多边形里"""
    x, y = P[:, 0], P[:, 1]
    r = np.zeros(len(P), bool)
    for (x0, y0), (x1, y1) in zip(poly, np.roll(poly, -1, 0)):
        c = (y0 > y) != (y1 > y)
        r ^= c & (x < (x1 - x0) * (y - y0) / np.where(y1 == y0, 1e-12, y1 - y0) + x0)
    return r


def patch(src, poly, region, lift=0.0018, front=True, step=0.011, C=1.0, edge=0.72, border=0.0025, close=True):
    """贴在布面上的一块（口袋、翻领、门襟）：正面看是多边形 poly（逆时针），比布面高 lift，四周有小斜边"""
    poly = np.asarray(poly, float)
    # 边上加点
    E = []
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        k = max(1, int(np.ceil(np.linalg.norm(b - a) / step)))
        E += [a + (b - a) * i / k for i in range(k)]
    E = np.array(E)
    lo, hi = poly.min(0), poly.max(0)
    g = np.stack(np.meshgrid(np.arange(lo[0], hi[0], step), np.arange(lo[1], hi[1], step)), -1).reshape(-1, 2) + step / 3
    from scipy.spatial import Delaunay
    d = cKDTree(E).query(g)[0]
    g = g[inside(poly, g) & (d > step * 0.55)]
    P = np.concatenate([E, g])
    D = Delaunay(P).simplices
    D = D[inside(poly, P[D].mean(1))]
    a = P[D]
    ar = x2(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])
    D = D[np.abs(ar) > 1e-9]
    ar = ar[np.abs(ar) > 1e-9]
    D = np.where((ar > 0)[:, None] == front, D, D[:, ::-1])
    q, n, W = project(src, P, front)
    n0 = len(E)
    V = q + n * lift
    c = np.full(len(P), float(C))
    # 斜边：外圈再来一圈贴着布面
    ctr = poly.mean(0)
    t = unit(np.roll(E, -1, 0) - np.roll(E, 1, 0))
    o = np.stack([t[:, 1], -t[:, 0]], 1) * (1 if x2(poly, np.roll(poly, -1, 0)).sum() > 0 else -1)
    q2, n2, W2 = project(src, E + o * border, front)
    V2 = q2 - n2 * 0.0006
    F2 = []
    for i in range(n0):
        j = (i + 1) % n0
        F2 += [[i, len(P) + i, len(P) + j], [i, len(P) + j, j]]
    F2 = np.array(F2)
    Vv = np.concatenate([V, V2])
    out = np.concatenate([o, np.zeros((n0, 1))], 1)
    Nn = np.concatenate([n, unit(n2 * 0.5 + out)])
    fn = np.cross(Vv[F2[:, 1]] - Vv[F2[:, 0]], Vv[F2[:, 2]] - Vv[F2[:, 0]])
    F2 = np.where((np.einsum('ij,ij->i', fn, Nn[F2].mean(1)) < 0)[:, None], F2[:, ::-1], F2)
    return part(Vv, np.concatenate([D, F2]), Nn, np.concatenate([W, W2]), region, np.concatenate([c, np.full(n0, edge * C)]))


def ribbon(src, pts, width, region, lift=0.0016, front=True, C=1.0, thick=True):
    """沿正面看的折线 pts 贴一条带子（门襟、裤缝、包边）"""
    pts = np.asarray(pts, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    k = max(2, int(s[-1] / 0.012))
    u = np.linspace(0, s[-1], k)
    P = np.stack([np.interp(u, s, pts[:, i]) for i in range(2)], 1)
    t = unit(np.gradient(P, axis=0))
    o = np.stack([-t[:, 1], t[:, 0]], 1)
    prof = [(-width / 2 - 0.0012, -0.0006), (-width / 2, lift), (width / 2, lift), (width / 2 + 0.0012, -0.0006)]
    Vs, Ns, Ws = [], [], []
    for a, b in prof:
        q, n, W = project(src, P + o * a, front)
        Vs.append(q + n * b)
        side = np.concatenate([o * np.sign(a), np.zeros((k, 1))], 1)
        Ns.append(unit(n + side * (0.25 if b > 0 else 1.2)))
        Ws.append(W)
    m = len(prof)
    V = np.stack(Vs, 1).reshape(-1, 3)
    N = np.stack(Ns, 1).reshape(-1, 3)
    W = np.stack(Ws, 1).reshape(-1, Ws[0].shape[1])
    F = []
    for i in range(k - 1):
        for q in range(m - 1):
            a, b, c, e = i * m + q, i * m + q + 1, (i + 1) * m + q + 1, (i + 1) * m + q
            F += [[a, b, c], [a, c, e]]
    F = np.array(F)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    F = np.where((np.einsum('ij,ij->i', fn, N[F].mean(1)) < 0)[:, None], F[:, ::-1], F)
    return part(V, F, N, W, region, np.tile([0.65 * C, C, C, 0.65 * C], k))


def disc(src, xy, r, region, lift=0.003, front=True, seg=8, C=1.0):
    """扣子、铆钉、徽章"""
    a = np.linspace(0, 2 * np.pi, seg + 1)[:-1]
    q, n, W = project(src, [xy], front)
    q, n = q[0], n[0]
    x = unit(np.cross([0, 1.0, 0], n))
    y = np.cross(n, x)
    ring = lambda rr, up: q + (x[None] * np.cos(a)[:, None] + y[None] * np.sin(a)[:, None]) * rr + n * up
    V = np.concatenate([[q + n * lift], ring(r * 0.8, lift), ring(r, lift * 0.4), ring(r, -0.001)])
    rad = x[None] * np.cos(a)[:, None] + y[None] * np.sin(a)[:, None]
    N = np.concatenate([[n], np.tile(n, (seg, 1)), unit(rad + n * 0.5), rad])
    F = []
    for i in range(seg):
        j = (i + 1) % seg
        F += [[0, 1 + i, 1 + j]]
        for k in range(2):
            b, c = 1 + k * seg, 1 + (k + 1) * seg
            F += [[b + i, c + i, c + j], [b + i, c + j, b + j]]
    return part(V, F, N, np.repeat(W, len(V), 0), region, C)


def ring_band(p, y0, y1, region, lift=0.004, seg=56, C=1.0, back=None, cx=None):
    """绕腰一圈的带子（腰带、裤腰、罗纹下摆）：取高度 y0..y1 处布料的外轮廓往外推一点"""
    V, N, W = p['V'], p['N'], p['W']
    m = (V[:, 1] > min(y0, y1) - 0.03) & (V[:, 1] < max(y0, y1) + 0.03)
    c = np.array([0, 0, np.median(V[m][:, 2])]) if cx is None else np.array(cx)
    ph = np.linspace(-np.pi, np.pi, seg + 1)[:-1]
    prof = [(y0, -0.002), (y0, lift), ((y0 + y1) / 2, lift * 1.15), (y1, lift), (y1, -0.002)]
    Vs, Ns, Ws = [], [], []
    for y, up in prof:
        mm = np.abs(V[:, 1] - y) < 0.016
        q = V[mm]
        th = np.arctan2(q[:, 0] - c[0], q[:, 2] - c[2])
        r = np.hypot(q[:, 0] - c[0], q[:, 2] - c[2])
        R, WW = np.zeros(seg), np.zeros((seg, W.shape[1]))
        for i, a in enumerate(ph):
            dth = np.abs(np.angle(np.exp(1j * (th - a))))
            w = np.exp(-(dth / 0.10) ** 2) + 1e-9
            R[i] = max((r * w).sum() / w.sum(), r[dth < 0.09].max() if (dth < 0.09).any() else 0)
            WW[i] = (W[mm] * w[:, None]).sum(0) / w.sum()
        R = (np.roll(R, 1) + 2 * R + np.roll(R, -1)) / 4 + up
        Vs.append(np.stack([c[0] + np.sin(ph) * R, np.full(seg, y), c[2] + np.cos(ph) * R], 1))
        Ws.append(WW)
    out = np.stack([np.sin(ph), np.zeros(seg), np.cos(ph)], 1)
    s = 1 if y1 > y0 else -1
    Ns = [np.tile([0, -s, 0], (seg, 1)).astype(float), unit(out + np.array([0, -0.4 * s, 0])), out, unit(out + np.array([0, 0.4 * s, 0])), np.tile([0, s, 0], (seg, 1)).astype(float)]
    k = len(prof)
    Vv, Nv, Wv = np.stack(Vs, 1).reshape(-1, 3), np.stack(Ns, 1).reshape(-1, 3), np.stack(Ws, 1).reshape(-1, W.shape[1])
    F = []
    for i in range(seg):
        j = (i + 1) % seg
        for q in range(k - 1):
            a, b, c_, e = i * k + q, j * k + q, j * k + q + 1, i * k + q + 1
            F += [[a, b, c_], [a, c_, e]]
    F = np.array(F)
    fn = np.cross(Vv[F[:, 1]] - Vv[F[:, 0]], Vv[F[:, 2]] - Vv[F[:, 0]])
    if np.einsum('ij,ij->i', fn, Nv[F].mean(1)).sum() < 0:
        F = F[:, ::-1]
    return part(Vv, F, Nv, Wv, region, np.tile([0.5 * C, 0.9 * C, C, 0.95 * C, 0.6 * C], seg))


def grid(P, N, W, region, C=None, flip=False, wrap=False):
    """n × m 的点阵 -> 面片"""
    n, m, _ = P.shape
    V, Nn = P.reshape(-1, 3), N.reshape(-1, 3)
    F = []
    for i in range(n if wrap else n - 1):
        for j in range(m - 1):
            a, b, c, d = i * m + j, ((i + 1) % n) * m + j, ((i + 1) % n) * m + j + 1, i * m + j + 1
            F += [[a, b, c], [a, c, d]]
    F = np.array(F)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if np.einsum('ij,ij->i', fn, Nn[F].mean(1)).sum() < 0:
        F = F[:, ::-1]
    return part(V, F, Nn, W.reshape(-1, W.shape[-1]), region, None if C is None else np.asarray(C).reshape(-1))


# ---------- 皮肤 ----------
def skin(body, fn, inset=0.0, tris=None, level=0):
    """露在外面的皮肤：fn(坐标 dict, P, J) < 0 的部分"""
    S = body.suit(level, ('body',))
    c = body.coords(S.pr, S.W, body.J)
    N = h.vnormals(S.pr, S.F)
    pc = cl.Piece(S.pr, cl.tri(S.F), S.W, dict(nx=N[:, 0], ny=N[:, 1], nz=N[:, 2]))
    f = fn(c, S.pr, body.J)
    pc = pc.keep_neg(f)
    n = unit(np.stack([pc.X['nx'], pc.X['ny'], pc.X['nz']], 1))
    if tris and tris < len(pc.F):
        return reduce_(cl.Piece(pc.V - n * inset, pc.F, pc.W), tris, SKIN, n, bw=1.0)
    return part(pc.V - n * inset, pc.F, n, pc.W, SKIN)


# ---------- 环境光遮蔽 ----------
def ao(p, extra=None, rays=48, dist=0.35, eps=0.004, lo=0.0, seed=1):
    """逐顶点环境光遮蔽（余弦加权半球射线）"""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    V, F = p['V'], p['F']
    if extra is not None:
        F2 = np.concatenate([F, extra[1] + len(V)])
        V2 = np.concatenate([V, extra[0]])
    else:
        V2, F2 = V, F
    B = BVHTree.FromPolygons(V2.tolist(), F2.tolist(), all_triangles=True)
    g = (np.arange(rays) + 0.5) / rays
    ph = np.pi * (1 + 5 ** 0.5) * np.arange(rays)
    r = np.sqrt(g)
    L = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - g)], 1)
    N = p['N']
    a = np.where(np.abs(N[:, 1:2]) < 0.9, np.array([[0, 1.0, 0]]), np.array([[1.0, 0, 0]]))
    X = unit(np.cross(a, N))
    Y = np.cross(N, X)
    D = np.einsum('rk,vkc->vrc', L, np.stack([X, Y, N], 1))
    O = V + N * eps
    out = np.zeros(len(V))
    for i in range(len(V)):
        o = Vector(O[i])
        s = 0.0
        for d in D[i]:
            hit = B.ray_cast(o, Vector(d), dist)
            if hit[0] is None:
                s += 1
            else:
                s += min(1.0, hit[3] / dist) ** 0.7
        out[i] = s / rays
    # 沿网格平滑一点，去噪点（只在同一个零件里）
    Lp, has = h.laplace(p['F'], len(V))
    for _ in range(2):
        out = np.where(has, out * 0.5 + 0.5 * (Lp @ out), out)
    return np.clip(lo + (1 - lo) * out, 0, 1)
