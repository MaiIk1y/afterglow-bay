# 头发：发帽（贴着头皮的一层，打底）+ 发片（一条条带透明贴图的窄片，按发型的梳理方向长出来）。帽子也在这里
import numpy as np
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw, ImageFilter
import human as h
import cloth as cl
from carkit import sstep, smin

AT = 1024            # 头发贴图边长


# ---------- 发际线 ----------
def head_center(L):
    return np.array([0, L['eye'][1] + 0.028, L['eye'][2] - 0.072])


def hairline(pos, L, kind='m'):
    """在发际线以上多少米（负的是没有头发的地方）"""
    c = head_center(L)
    x, y, z = np.abs(pos[..., 0]), pos[..., 1], pos[..., 2]
    ph = np.degrees(np.arctan2(x, z - c[2]))
    k = {
        'm': [0.066, 0.064, 0.060, 0.046, 0.020, -0.012, -0.004, -0.036, -0.066, -0.078],
        'f': [0.060, 0.057, 0.049, 0.034, 0.010, -0.016, -0.006, -0.038, -0.066, -0.076],
        'old': [0.098, 0.092, 0.080, 0.054, 0.020, -0.012, -0.004, -0.036, -0.062, -0.072],
        'mid': [0.076, 0.078, 0.076, 0.052, 0.020, -0.012, -0.004, -0.036, -0.066, -0.078],
    }[kind]
    yh = np.interp(ph, [0, 18, 36, 52, 68, 82, 96, 112, 140, 180], k) + L['eye'][1]
    return y - yh


# ---------- 贴图 ----------
# 上半张：8 列发丝（0-3 直发密，4-5 直发疏，6-7 卷发）；下半张左：发帽（上沿是发际线，往下变实）；
# 下半张右：短毛点、睫毛、纯色块
TILE = {f's{i}': (i * 128, 0, 128, 512) for i in range(8)}
TILE.update({'cap': (0, 512, 512, 512), 'fur0': (512, 512, 256, 256), 'fur1': (768, 512, 256, 256), 'lash': (512, 768, 512, 64), 'solid': (512, 896, 128, 128), 'streak': (640, 832, 384, 192)})


def uvt(tile, u, v, pad=2):
    x, y, w, ht = TILE[tile]
    return np.stack([(x + pad + np.asarray(u) * (w - 2 * pad)) / AT, (y + pad + np.asarray(v) * (ht - 2 * pad)) / AT], -1)


def atlas(path):
    """R：明暗，G：发丝左右倾斜（做法线用），A：透明"""
    S = 3
    r = np.random.default_rng(5)
    lum = np.full((AT * S, AT * S), 0.62, np.float32)
    alp = np.zeros((AT * S, AT * S), np.float32)

    def strands(tile, n, amp, wave, tip, w0, spread=0.46, base=0.75, var=0.33):
        x, y, w, ht = [q * S for q in TILE[tile]]
        im = Image.new('L', (w, ht), int(255 * 0.55))
        al = Image.new('L', (w, ht), 0)
        d, da = ImageDraw.Draw(im), ImageDraw.Draw(al)
        t = np.linspace(0, 1, 60)
        order = np.argsort(r.uniform(size=n))
        for i in order:
            x0 = 0.5 + r.uniform(-spread, spread)
            conv = 1 - 0.55 * t ** 2 * r.uniform(0.2, 1.0)
            ph, fr = r.uniform(0, 6.28), wave * r.uniform(0.8, 1.2)
            xs = 0.5 + (x0 - 0.5) * conv + amp * np.sin(t * fr * 6.28 + ph) * (0.15 + 0.85 * t) + r.normal() * 0.05 * t ** 2
            xs = np.clip(xs, 0.03, 0.97)
            end = np.clip(1 - abs(r.normal()) * tip, 0.3, 1.0)
            c = int(np.clip(255 * (base + r.normal() * var * 0.5), 60, 255))
            m = max(4, int(end * 60))
            for j in range(m - 1):
                ww = w0 * S * (1 - 0.75 * (j / m) ** 2.2) * r.uniform(0.9, 1.1)
                q = [xs[j] * w, t[j] * ht, xs[j + 1] * w, t[j + 1] * ht]
                d.line(q, fill=c, width=max(1, int(round(ww))))
                da.line(q, fill=255, width=max(1, int(round(ww))))
        lum[y:y + ht, x:x + w] = np.asarray(im, np.float32) / 255
        alp[y:y + ht, x:x + w] = np.asarray(al, np.float32) / 255
    for i in range(4):
        strands(f's{i}', 95, 0.012, 1.0, 0.16 + 0.05 * i, 2.6)
    for i in (4, 5):
        strands(f's{i}', 34, 0.02, 1.3, 0.3, 2.2)
    for i in (6, 7):
        strands(f's{i}', 60, 0.075, 3.6 + (i - 6), 0.22, 2.6, spread=0.36)

    def cap():
        x, y, w, ht = [q * S for q in TILE['cap']]
        im = Image.new('L', (w, ht), int(255 * 0.5))
        al = Image.new('L', (w, ht), 0)
        d, da = ImageDraw.Draw(im), ImageDraw.Draw(al)
        for i in range(5200):
            x0 = r.uniform(0, 1)
            a = r.uniform(-0.02, 1.0)
            ln = r.uniform(0.12, 0.35)
            dx = r.normal() * 0.012
            c = int(np.clip(255 * (0.72 + r.normal() * 0.17), 60, 255))
            q = [x0 * w, a * ht, (x0 + dx) * w, (a + ln) * ht]
            d.line(q, fill=c, width=int(1.4 * S))
            da.line(q, fill=255, width=int(1.4 * S))
        A = np.asarray(al, np.float32) / 255
        yy = np.linspace(0, 1, ht)[:, None]
        A = np.maximum(A * (yy > 0.0), (yy > 0.09).astype(np.float32))
        lum[y:y + ht, x:x + w] = np.asarray(im, np.float32) / 255
        alp[y:y + ht, x:x + w] = A
    cap()
    # 一块不透明的发丝条纹（马尾根部、发髻）
    x, y, w, ht = [q * S for q in TILE['streak']]
    im = Image.new('L', (w, ht), 120)
    d = ImageDraw.Draw(im)
    for i in range(1500):
        x0, a, ln = r.uniform(0, 1), r.uniform(-0.2, 1), r.uniform(0.2, 0.6)
        d.line([x0 * w, a * ht, (x0 + r.normal() * 0.02) * w, (a + ln) * ht], fill=int(np.clip(255 * (0.72 + r.normal() * 0.16), 60, 255)), width=int(1.5 * S))
    lum[y:y + ht, x:x + w] = np.asarray(im, np.float32) / 255
    alp[y:y + ht, x:x + w] = 1
    for nm, n in (('fur0', 5200), ('fur1', 2300)):
        x, y, w, ht = [q * S for q in TILE[nm]]
        im, al = Image.new('L', (w, ht), 140), Image.new('L', (w, ht), 0)
        d, da = ImageDraw.Draw(im), ImageDraw.Draw(al)
        for i in range(n):
            a, b, ang, ln = r.uniform(0, w), r.uniform(0, ht), r.normal() * 0.5, r.uniform(3, 8) * S
            q = [a, b, a + np.sin(ang) * ln, b + np.cos(ang) * ln]
            d.line(q, fill=int(np.clip(255 * (0.7 + r.normal() * 0.18), 60, 255)), width=int(1.7 * S))
            da.line(q, fill=255, width=int(1.7 * S))
        lum[y:y + ht, x:x + w] = np.asarray(im, np.float32) / 255
        alp[y:y + ht, x:x + w] = np.asarray(al, np.float32) / 255
    # 睫毛：根部在上沿，一根根往下变细
    x, y, w, ht = [q * S for q in TILE['lash']]
    al = Image.new('L', (w, ht), 0)
    da = ImageDraw.Draw(al)
    for i in range(58):
        x0 = (i + 0.5 + r.normal() * 0.2) / 58
        ln = r.uniform(0.65, 1.0)
        for j in range(12):
            t0, t1 = j / 12 * ln, (j + 1) / 12 * ln
            bx = lambda t: (x0 + (x0 - 0.5) * 0.10 * t * t + r.normal() * 0.0002) * w
            da.line([bx(t0), t0 * ht, bx(t1), t1 * ht], fill=255, width=max(1, int((3.4 * (1 - t0) + 0.8) * S)))
    A = np.asarray(al, np.float32) / 255
    A[:int(ht * 0.16)] = 1
    lum[y:y + ht, x:x + w] = 0.25
    alp[y:y + ht, x:x + w] = A
    x, y, w, ht = [q * S for q in TILE['solid']]
    lum[y:y + ht, x:x + w] = 1
    alp[y:y + ht, x:x + w] = 1
    # 缩小；透明处的颜色用周围的填上
    from scipy.ndimage import gaussian_filter
    lb = gaussian_filter(lum * alp, 6) / np.maximum(gaussian_filter(alp, 6), 1e-3)
    lum = np.where(alp > 0.5, lum, np.where(gaussian_filter(alp, 6) > 1e-3, lb, 0.6))
    gx = np.gradient(gaussian_filter(lum, 1.2), axis=1)
    tilt = np.clip(0.5 + gx * 5, 0, 1)
    f = lambda a: a.reshape(AT, S, AT, S).mean((1, 3))
    L_, G_, A_ = f(lum), f(tilt), f(alp)
    out = np.stack([L_, G_, np.zeros_like(L_), A_], -1)
    im = Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    im.save(path)
    return im


# ---------- 头部曲面 ----------
class Skull:
    def __init__(self, P, L, extra=None):
        """P：整个人的顶点（这张脸）；extra：头发要避开的其它点（衣服、肩膀）"""
        B = h.base()
        S = cl.Suit(('body',), 1)
        self.L = L
        self.V = S.at(P)
        self.F = S.F
        self.N = h.vnormals(self.V, S.F)
        self.c = head_center(L)
        ear = np.zeros(len(P))
        import facetex as ft
        m = ft.mask('ears')
        uv = B.VT[B.uvs['body']]
        t = ft.tile_uv(uv)
        k = m[np.clip((t[..., 1] * ft.TH).astype(int), 0, ft.TH - 1), np.clip((t[..., 0] * ft.TW).astype(int), 0, ft.TW - 1)] * ft.head_faces()[:, None]
        np.maximum.at(ear, B.faces['body'], k)
        self.ear = S.S @ ear
        self.top = P[:13380, 1].max()
        # 碰撞用的光滑头形：耳朵抹平
        lo = self.V[:, 1] > L['chin'][1] - 0.30
        keep = lo & (self.ear < 0.25)
        self.kv, self.kn = self.V[keep], self.N[keep]
        if extra is not None:
            self.kv, self.kn = np.concatenate([self.kv, extra[0]]), np.concatenate([self.kn, extra[1]])
        self.tree = cKDTree(self.kv)

    def near(self, p, k=6):
        d, i = self.tree.query(p, k=k)
        w = 1 / np.maximum(d, 1e-4) ** 2
        w /= w.sum(1, keepdims=True)
        n = np.einsum('ij,ijk->ik', w, self.kn[i])
        q = np.einsum('ij,ijk->ik', w, self.kv[i])
        n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        return q, n, np.einsum('ij,ij->i', p - q, n)

    def scalp(self, kind, lo=0.0):
        e = hairline(self.V, self.L, kind)
        return e, (e > lo) & (self.ear < 0.3) & (self.V[:, 1] > self.L['chin'][1] - 0.02)

    def roots(self, kind, n, seed, dens=None, lo=0.001):
        """头皮上均匀撒点（面积加权 + 互相推开）"""
        e, m = self.scalp(kind, lo)
        r = np.random.default_rng(seed)
        T = cl.tri(self.F)
        T = T[m[T].all(1)]
        a, b, c = self.V[T[:, 0]], self.V[T[:, 1]], self.V[T[:, 2]]
        ar = np.linalg.norm(np.cross(b - a, c - a), axis=1)
        if dens is not None:
            ar = ar * dens((a + b + c) / 3)
        k = r.choice(len(T), size=n * 6, p=ar / ar.sum())
        u, v = r.uniform(size=(2, n * 6))
        f = u + v > 1
        u, v = np.where(f, 1 - u, u), np.where(f, 1 - v, v)
        P = a[k] + (b[k] - a[k]) * u[:, None] + (c[k] - a[k]) * v[:, None]
        # 最远点采样，分布更匀
        w = np.ones(len(P)) if dens is None else np.maximum(dens(P), 0.05) ** 0.5
        pick = [0]
        d = np.linalg.norm(P - P[0], axis=1) * w
        for _ in range(n - 1):
            i = int(np.argmax(d))
            pick.append(i)
            d = np.minimum(d, np.linalg.norm(P - P[i], axis=1) * w)
        P = P[pick]
        return P, self.near(P, 3)[1]


# ---------- 长头发 ----------
def grow(sk, R, N, length, comb, lift, nseg=4, grav=0.0, noise=0.1, seed=1, stiff=0.6, fall=0.0, fix=None, smooth=0):
    """R 发根，N 法线，length 每根长度，comb(p, n) 梳理方向，lift(t) 离头皮的高度（数组：每根 × 段）"""
    r = np.random.default_rng(seed)
    n = len(R)
    pts = [R.copy()]
    p = R + N * 0.001
    d = None
    jit = r.normal(size=(n, 3)) * noise
    ds = (length / nseg)[:, None]
    for k in range(nseg):
        t = (k + 1) / nseg
        q, nn, dist = sk.near(p)
        c = comb(p, nn) + jit
        off = np.clip((dist - 0.03) / 0.04, 0, 1)[:, None]            # 离开头面以后不再贴着面走
        c = c - nn * np.einsum('ij,ij->i', c, nn)[:, None] * (1 - off)
        c = c / np.maximum(np.linalg.norm(c, axis=1, keepdims=True), 1e-9)
        d = c if d is None else d * stiff + c * (1 - stiff)
        d = d + np.array([0, -1.0, 0]) * (grav * t + fall)
        d = d / np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
        p = p + d * ds
        q, nn, dist = sk.near(p)
        want = lift(t)
        want = np.broadcast_to(want, (n,))
        push = np.where(dist < want, want - dist, np.where(dist > want + 0.012, 0.0, (want - dist) * 0.5))
        p = p + nn * push[:, None]
        if fix is not None:
            p = fix(p)
        pts.append(p.copy())
    S = np.stack(pts, 1)               # n × (nseg+1) × 3
    for _ in range(smooth):
        S[:, 1:-1] = S[:, 1:-1] * 0.5 + (S[:, :-2] + S[:, 2:]) * 0.25
    return S


def ribbons(sk, S, width, tiles, seed=1, taper=0.6, twist=0.15, dark=0.55, nb=0.55, v0=0.0, wtip=None, part=4):
    """一根根发丝路径 -> 窄片。S：n × m × 3。返回 dict(V, F, UV, N, C)，C 是明暗倍数（发根暗）"""
    r = np.random.default_rng(seed)
    n, m, _ = S.shape
    T = np.gradient(S, axis=1)
    T /= np.maximum(np.linalg.norm(T, axis=2, keepdims=True), 1e-9)
    q, nn, dist = sk.near(S.reshape(-1, 3))
    out = S - sk.c
    out /= np.maximum(np.linalg.norm(out, axis=2, keepdims=True), 1e-9)
    nn = nn.reshape(n, m, 3)
    w0 = np.clip((dist.reshape(n, m) - 0.02) / 0.05, 0, 1)[..., None]
    Nn = nn * (1 - w0) + out * w0
    Nn = Nn - T * np.einsum('ijk,ijk->ij', Nn, T)[..., None]
    Nn /= np.maximum(np.linalg.norm(Nn, axis=2, keepdims=True), 1e-9)
    Bn = np.cross(T, Nn)
    a = (r.normal(size=(n, 1, 1)) * twist)
    Bt = Bn * np.cos(a) + Nn * np.sin(a)
    t = np.linspace(0, 1, m)
    w = np.broadcast_to(np.asarray(width, float).reshape(-1, 1), (n, 1)) * (1 - taper * t[None, :] ** 2) * np.interp(t, [0, 0.12, 1], [0.8, 1, 1])[None, :]
    A, Bv = S - Bt * w[..., None] / 2, S + Bt * w[..., None] / 2
    # 中间略微拱起
    M = S + Nn * (w[..., None] * 0.10)
    V = np.stack([A, M, Bv], 2).reshape(-1, 3)
    ti = r.integers(0, len(tiles), size=n)
    fl = r.uniform(size=n) < 0.5
    UV = np.zeros((n, m, 3, 2))
    for k, tl in enumerate(tiles):
        s = ti == k
        for j, u in enumerate((0.02, 0.5, 0.98)):
            uu = np.where(fl[s], 1 - u, u)[:, None]
            UV[s, :, j] = uvt(tl, np.broadcast_to(uu, (s.sum(), m)), np.broadcast_to(v0 + (1 - v0) * t[None, :], (s.sum(), m)))
    sm = out * nb + Nn * (1 - nb)
    side = np.stack([-Bt * 0.35, Bt * 0, Bt * 0.35], 2)
    NN = sm[:, :, None, :] + side
    NN /= np.linalg.norm(NN, axis=3, keepdims=True)
    C = np.interp(t, [0, 0.35, 1], [dark, 0.95, 1.08])[None, :, None] * (1 + r.normal(size=(n, 1, 1)) * 0.10)
    C = np.broadcast_to(C, (n, m, 3))
    F = []
    for j in range(m - 1):
        for c in range(2):
            a0 = np.arange(n) * m * 3 + j * 3 + c
            F += [np.stack([a0, a0 + 1, a0 + 4], 1), np.stack([a0, a0 + 4, a0 + 3], 1)]
    F = np.concatenate(F)
    # 三角形朝外
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    bad = np.einsum('ij,ij->i', fn, NN.reshape(-1, 3)[F[:, 0]]) < 0
    F[bad] = F[bad][:, ::-1]
    return dict(V=V, F=F, UV=UV.reshape(-1, 2), N=NN.reshape(-1, 3), C=C.reshape(-1))


def cap(sk, kind, thick, tris=900, fade=0.045, dark=0.72, bump=0.0, seed=3, vmax=1.0, lo=-0.002):
    """发帽：头皮往外推 thick(p, e) 米；靠近发际线的地方贴图是稀疏的发丝，看起来有过渡"""
    e, m = sk.scalp(kind, -0.012)
    T = cl.tri(sk.F)
    pc = cl.Piece(sk.V, T, np.zeros((len(sk.V), 1)), dict(e=np.where(sk.ear > 0.3, -0.02, e), nx=sk.N[:, 0], ny=sk.N[:, 1], nz=sk.N[:, 2]))
    pc = pc.sub(m[T].any(1) & (sk.V[T][:, :, 1].min(1) > sk.L['chin'][1] - 0.02))
    pc = pc.keep_neg(-(pc.X['e'] - lo))
    # 只留最大的一块
    from scipy.sparse.csgraph import connected_components
    from scipy import sparse
    n = len(pc.V)
    A = sparse.coo_matrix((np.ones(len(pc.F) * 2), (np.r_[pc.F[:, 0], pc.F[:, 1]], np.r_[pc.F[:, 1], pc.F[:, 2]])), shape=(n, n))
    _, lab = connected_components(A, directed=False)
    big = np.argmax(np.bincount(lab))
    pc = pc.sub(lab[pc.F[:, 0]] == big)
    N = np.stack([pc.X['nx'], pc.X['ny'], pc.X['nz']], 1)
    N = cl.smooth(N, pc.F, 6)
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    th = thick(pc.V, pc.X['e'])
    if bump:
        r = np.random.default_rng(seed)
        g = r.normal(size=(400, 3))
        g = sk.c + g / np.linalg.norm(g, axis=1, keepdims=True) * 0.1
        dd = cKDTree(g).query(pc.V + N * 0.01, k=1)[0]
        th = th + bump * (1 - np.clip(dd / 0.012, 0, 1) ** 2) * sstep(0.0, 0.02, pc.X['e'])
    V = pc.V + N * th[:, None]
    d = geo_edge(pc)
    V2, F2 = cl.decimate(V, pc.F, tris, boundary=2.0, keep=False) if tris < len(pc.F) else (V, pc.F)
    A = cl.interp(V, np.concatenate([d[:, None], N], 1), V2, 4)
    N2 = h.vnormals(V2, F2)
    fn = np.einsum('ij,ij->i', N2, A[:, 1:4])
    if fn.mean() < 0:
        F2 = F2[:, ::-1]
        N2 = -N2
    ph = np.arctan2(V2[:, 0], V2[:, 2] - sk.c[2])
    # 正后方有接缝：把跨缝的三角形拆开
    tp = ph[F2]
    cross = (tp.max(1) - tp.min(1)) > np.pi
    F3 = F2.copy()
    V3, A3, N3, ph3 = [V2], [A], [N2], [ph]
    if cross.any():
        neg = np.unique(F2[cross][tp[cross] < 0])
        mp = {int(i): len(V2) + k for k, i in enumerate(neg)}
        V3.append(V2[neg]); A3.append(A[neg]); N3.append(N2[neg]); ph3.append(ph[neg] + 2 * np.pi)
        for f in np.nonzero(cross)[0]:
            F3[f] = [mp.get(int(i), int(i)) if ph[i] < 0 else int(i) for i in F2[f]]
    V2, A, N2, ph = np.concatenate(V3), np.concatenate(A3), np.concatenate(N3), np.concatenate(ph3)
    u = (ph + np.pi) / (2 * np.pi + 0.5)
    v = np.clip(A[:, 0] / fade * 0.16, 0, 0.16) + np.clip((A[:, 0] - fade) / 0.14, 0, 1) * 0.82
    C = np.full(len(V2), dark)
    return dict(V=V2, F=F3, UV=uvt('cap', np.clip(u, 0, 1), v * vmax), N=N2, C=C)


def geo_edge(pc):
    b = cl.boundary_verts(pc.F, len(pc.V))
    return cl.geo_dist(pc.V, pc.F, b, 0.25)


def join(ps):
    off, o = 0, {k: [] for k in ('V', 'F', 'UV', 'N', 'C', 'R')}
    for p in ps:
        for k in ('V', 'UV', 'N', 'C'):
            o[k].append(p[k])
        o['R'].append(p.get('R', np.zeros(len(p['V']), int)))
        o['F'].append(p['F'] + off)
        off += len(p['V'])
    return {k: np.concatenate(v) for k, v in o.items()}


def lashes(P, long=1.0, kinds=('1',)):
    """睫毛：底模自带的睫毛面片，贴上睫毛贴图"""
    B = h.base()
    import facetex as ft
    LL = ft.lid_loops()
    out = []
    for s in 'lr':
        cand = []
        for q in '12':
            F = B.faces[f'helper-{s}-eyelashes-{q}']
            vi = np.unique(F)
            cand.append((P[vi][:, 1].mean(), q))
        cand.sort(reverse=True)
        for rank, (_, q) in enumerate(cand):
            if rank == 1 and long < 1:
                continue
            F = B.faces[f'helper-{s}-eyelashes-{q}']
            vi, FF = cl.compact(F)
            V = P[vi]
            rim = P[np.concatenate([LL[s + '1'], LL[s + '2']])]
            d = cKDTree(rim).query(V)[0]
            v = np.clip(d / max(d.max(), 1e-6), 0, 1)
            x = V[:, 0]
            u = (x - x.min()) / (x.max() - x.min())
            T = cl.tri(FF)
            root = V - 0
            k = (0.8 if rank == 0 else 0.45) * long
            # 按长度系数缩短：往最近的眼睑点收
            i = cKDTree(rim).query(V)[1]
            V = rim[i] + (V - rim[i]) * k
            n = np.zeros_like(V); n[:, 2] = 1
            out.append(dict(V=V, F=T, UV=uvt('lash', u, v), N=n, C=np.ones(len(V)), R=np.ones(len(V), int)))
    return join(out)


# ---------- 各种发型 ----------
def _t(p, n):
    """切到头皮面上"""
    return p - n * np.einsum('ij,ij->i', p, n)[:, None]


def _u(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-9)


def topness(p, sk):
    """0 两侧和后面，1 头顶"""
    return sstep(sk.top - 0.062, sk.top - 0.030, p[:, 1])


def frontness(p, sk):
    return sstep(sk.c[2] - 0.03, sk.c[2] + 0.07, p[:, 2])


def whorl(p, sk):
    """从头顶后面的发旋往外散开的方向"""
    w = np.array([0.008, sk.top - 0.004, sk.c[2] - 0.045])
    d = p - w
    return _u(d)


def crop(sk, seed=1, ln=0.045, side=0.017, up=0.017, sweep=0.35, n=(300, 330), kind='m'):
    """短发：两侧推短，头顶留长，往前上方抓起来"""
    out = []
    out.append(cap(sk, kind, lambda p, e: (0.003 + 0.010 * topness(p, sk)) * sstep(-0.004, 0.018, e) + 0.0008, 1000, 0.022, 0.62))
    # 两侧和后脑：短，顺着往下
    R, N = sk.roots(kind, n[1], seed, lambda p: 1 - 0.85 * topness(p, sk))
    def cs(p, nn):
        w = whorl(p, sk)
        return _u(w * 0.6 + np.array([0, -0.9, -0.10]))
    L = side * (0.8 + 0.5 * sstep(sk.L['eye'][1], sk.top - 0.05, R[:, 1]))
    e = hairline(R, sk.L, kind)
    L = L * (0.55 + 0.45 * sstep(0.0, 0.03, e))
    S = grow(sk, R, N, L, cs, lambda t: 0.0035 + 0.0035 * t, 2, 0.0, 0.18, seed)
    out.append(ribbons(sk, S, 0.017, ['s0', 's1', 's2', 's3'], seed, 0.1, 0.12, 0.62, v0=0.62))
    # 头顶
    R, N = sk.roots(kind, n[0], seed + 1, lambda p: 0.03 + topness(p, sk))
    keep = topness(R, sk) > 0.05
    R, N = R[keep], N[keep]
    fr = frontness(R, sk)
    def ct(p, nn):
        f = frontness(p, sk)
        d = np.stack([np.full(len(p), sweep) + p[:, 0] * 2.0, 0.15 + 0.75 * f, 0.55 + 0.35 * (1 - f)], 1)
        return _u(d)
    L = ln * (0.7 + 0.45 * fr) * (0.6 + 0.4 * topness(R, sk))
    tt = topness(R, sk)
    S = grow(sk, R, N, L, ct, lambda t: (0.006 + up * np.sin(min(1.0, t * 1.15) * 1.5)) * (0.45 + 0.55 * tt), 4, 0.05, 0.28, seed + 2, 0.45)
    out.append(ribbons(sk, S, 0.019, ['s0', 's1', 's2', 's3'], seed, 0.35, 0.3, 0.5, v0=0.48))
    return join(out)


def sidepart(sk, seed=2, part=0.026, ln=0.075, n=(330, 330), kind='m', vol=0.012):
    """三七分短发"""
    out = [cap(sk, kind, lambda p, e: (0.004 + 0.007 * topness(p, sk)) * sstep(-0.004, 0.02, e) + 0.0008, 1000, 0.025, 0.62)]
    R, N = sk.roots(kind, n[1], seed, lambda p: 1 - 0.8 * topness(p, sk))
    def cs(p, nn):
        return _u(whorl(p, sk) * 0.4 + np.array([0, -0.9, -0.35]))
    e = hairline(R, sk.L, kind)
    L = 0.024 * (0.6 + 0.4 * sstep(0, 0.03, e)) * (1 + 0.5 * sstep(sk.L['eye'][1] + 0.02, sk.top - 0.05, R[:, 1]))
    S = grow(sk, R, N, L, cs, lambda t: 0.005 + 0.003 * t, 2, 0, 0.1, seed)
    out.append(ribbons(sk, S, 0.018, ['s0', 's1', 's2', 's3'], seed, 0.1, 0.1, 0.62, v0=0.6))
    R, N = sk.roots(kind, n[0], seed + 1, lambda p: 0.05 + topness(p, sk))
    R, N = R[topness(R, sk) > 0.05], N[topness(R, sk) > 0.05]
    sg = np.where(R[:, 0] > part, 1.0, -1.0)
    def ct(p, nn):
        d = np.stack([sg * 0.95, np.full(len(p), -0.05), -0.25 + 0.35 * frontness(p, sk)], 1)
        return _u(d)
    L = ln * np.where(sg > 0, 0.55, 1.0) * (0.8 + 0.3 * frontness(R, sk))
    tt = topness(R, sk)
    S = grow(sk, R, N, L, ct, lambda t: (0.006 + vol * np.sin(np.pi * min(1, 0.15 + t * 0.75))) * (0.6 + 0.4 * tt), 5, 0.12, 0.10, seed + 2, 0.4)
    out.append(ribbons(sk, S, 0.022, ['s0', 's1', 's2'], seed, 0.4, 0.12, 0.5))
    return join(out)


def buzz(sk, seed=3, top=0.006, side=0.0025, bump=0.0, kind='m', tris=1500):
    return join([cap(sk, kind, lambda p, e: (side + (top - side) * sstep(sk.top - 0.09, sk.top - 0.035, p[:, 1])) * sstep(-0.004, 0.012, e) + 0.0006, tris, 0.014, 0.8, bump, seed)])


def curlytop(sk, seed=4, n=820, ln=0.018, kind='m', side=0.004, vol=0.012):
    """短卷发：头顶一团小卷，两侧推短"""
    out = [cap(sk, kind, lambda p, e: (side + vol * topness(p, sk)) * sstep(-0.004, 0.014, e) + 0.0008, 1300, 0.016, 0.7, 0.004, seed)]
    R, N = sk.roots(kind, n, seed, lambda p: 0.05 + topness(p, sk))
    R, N = R[topness(R, sk) > 0.15], N[topness(R, sk) > 0.15]
    r = np.random.default_rng(seed)
    g = _u(r.normal(size=(len(R), 3)))
    S = grow(sk, R, N, ln * r.uniform(0.7, 1.3, len(R)), lambda p, nn: _u(g + nn * 0.6), lambda t: vol * 0.7 + 0.008 * np.sin(t * 3), 3, 0, 0.3, seed, 0.2)
    out.append(ribbons(sk, S, 0.014, ['s6', 's7'], seed, 0.0, 0.7, 0.7, v0=0.72))
    return join(out)


def oldman(sk, seed=5):
    """老人：头顶稀疏，两侧和后面还有"""
    out = [cap(sk, 'old', lambda p, e: 0.0045 * (1 - 0.8 * topness(p, sk)) * sstep(-0.004, 0.02, e) + 0.0006, 900, 0.03, 0.75)]
    R, N = sk.roots('old', 380, seed, lambda p: 1 - 0.8 * topness(p, sk))
    e = hairline(R, sk.L, 'old')
    def cs(p, nn):
        t = topness(p, sk)[:, None]
        return _u((whorl(p, sk) * 0.3 + np.array([0, -0.9, -0.45])) * (1 - t) + np.array([-0.8, 0, -0.5]) * t)
    S = grow(sk, R, N, 0.026 * (0.6 + 0.4 * sstep(0, 0.03, e)) * (1 + 0.8 * topness(R, sk)), cs, lambda t: 0.004 + 0.004 * t, 3, 0, 0.16, seed)
    out.append(ribbons(sk, S, 0.017, ['s4', 's5', 's1'], seed, 0.2, 0.15, 0.75, v0=0.4))
    return join(out)


def messy(sk, seed=6, ln=0.085, kind='m', n=(420, 330)):
    """中等长度、有点乱的卷直发，盖住耳朵上沿"""
    out = [cap(sk, kind, lambda p, e: (0.006 + 0.008 * topness(p, sk)) * sstep(-0.004, 0.02, e) + 0.0008, 1000, 0.025, 0.55)]
    R, N = sk.roots(kind, n[0] + n[1], seed)
    r = np.random.default_rng(seed)
    e = hairline(R, sk.L, kind)
    tt = topness(R, sk)
    def ct(p, nn):
        f = frontness(p, sk)[:, None]
        t = topness(p, sk)[:, None]
        base = whorl(p, sk) * 0.6 + np.array([0, -0.8, -0.35])
        tp = np.stack([0.7 * np.sign(R[:, 0] - 0.015), np.full(len(p), 0.05), -0.55 + 0.4 * f[:, 0]], 1)
        return _u(base * (1 - t) + tp * t)
    L = ln * (0.42 + 0.5 * tt) * (0.5 + 0.5 * sstep(0, 0.03, e)) * r.uniform(0.8, 1.15, len(R))
    S = grow(sk, R, N, L, ct, lambda t: (0.007 + 0.013 * np.sin(np.pi * min(1, 0.2 + t * 0.7))) * (0.6 + 0.5 * tt), 4, 0.15, 0.32, seed + 2, 0.4)
    out.append(ribbons(sk, S, 0.021, ['s0', 's1', 's2', 's3'], seed, 0.3, 0.3, 0.5, v0=0.35))
    return join(out)


def long_(sk, seed=7, ln=0.42, part=0.0, wave=0.0, n=330, kind='f', vol=0.009, tiles=('s0', 's1', 's2', 's3'), nseg=11, w=0.026, curl=0.0):
    """长发：从发缝往两边梳，沿着脸侧和脖子垂到肩膀、后背"""
    out = [cap(sk, kind, lambda p, e: 0.006 * sstep(-0.004, 0.025, e) + 0.0008, 1000, 0.022, 0.5)]
    R, N = sk.roots(kind, n, seed)
    r = np.random.default_rng(seed)
    e = hairline(R, sk.L, kind)
    sg = np.where(R[:, 0] > part, 1.0, -1.0)
    back = sstep(0.01, -0.05, R[:, 2] - sk.c[2])
    tt = topness(R, sk)
    ph = r.uniform(0, 6.28, len(R))
    edge = 0.0665 + r.uniform(0, 0.007, len(R))
    ey = sk.L['eye'][1]
    k = [0]

    def ct(p, nn):
        t = topness(p, sk)
        k[0] += 1
        low = sstep(ey + 0.015, ey - 0.045, p[:, 1])
        dx = sg * (0.95 * t + 0.22 * (1 - t)) * (1 - 0.75 * back)
        up = np.stack([dx, -0.35 - 0.9 * (1 - t), -0.55 * back - 0.30 * (1 - t) - 0.10], 1)
        # 过了耳朵：直着往下垂，稍微往脖子收
        rad = np.stack([p[:, 0], np.zeros(len(p)), p[:, 2] - (sk.c[2] - 0.012)], 1)
        rr = np.linalg.norm(rad, axis=1, keepdims=True)
        dn = np.array([0, -1.0, 0]) - rad / np.maximum(rr, 1e-6) * np.clip((rr - 0.082) * 9, -0.1, 0.5)
        d = up * (1 - low[:, None]) + dn * low[:, None]
        if wave:
            d = d + np.stack([np.sin(k[0] * 1.15 + ph), 0 * ph, np.cos(k[0] * 1.15 + ph)], 1) * wave * (low[:, None] * 0.8 + 0.2 * (1 - t)[:, None])
        return _u(d)

    def face(p):
        below = hairline(p, sk.L, kind) < 0.004
        m = (p[:, 2] > sk.c[2] + 0.01) & below & (np.abs(p[:, 0]) < edge) & (p[:, 1] > sk.L['chin'][1] - 0.03)
        p = p.copy()
        p[m, 0] = sg[m] * edge[m]
        return p
    L = ln * r.uniform(0.86, 1.04, len(R)) * (0.86 + 0.14 * sstep(0, 0.02, e))
    # 从头顶出发的要多走一段；后脑勺低处的少走一段，发梢才差不多齐
    L = L + 0.10 * (tt - 0.5) - 0.85 * np.clip(ey + 0.02 - R[:, 1], 0, 0.1)
    S = grow(sk, R, N, L, ct, lambda t: vol * (0.55 + 0.65 * tt) * (0.7 + 0.6 * min(1, t * 3)), nseg, 0.25, 0.07, seed + 2, 0.35, 0.0, face, 1)
    out.append(ribbons(sk, S, w, list(tiles), seed, 0.35, 0.16, 0.5))
    return join(out)


def bob(sk, seed=8, ln=0.21, kind='f', part=-0.02):
    return long_(sk, seed, ln, part, 0.0, 340, kind, 0.012, ('s0', 's1', 's2'), 8, 0.026)


def tied(sk, seed=9, tail='pony', kind='f'):
    """往后梳紧，扎成马尾或发髻"""
    ty = sk.L['eye'][1] + (0.020 if tail == 'pony' else 0.045)
    back = sk.kv[(np.abs(sk.kv[:, 0]) < 0.02) & (np.abs(sk.kv[:, 1] - ty) < 0.012)][:, 2].min()
    tie = np.array([0, ty, back - 0.012])
    out = [cap(sk, kind, lambda p, e: 0.0055 * sstep(-0.004, 0.018, e) + 0.0008, 1100, 0.020, 0.72)]
    R, N = sk.roots(kind, 330, seed)
    r = np.random.default_rng(seed)
    nseg = 7
    d0, d1 = _u(R - sk.c), _u((tie - sk.c)[None])[0]
    om = np.arccos(np.clip(d0 @ d1, -0.999, 0.999))
    reach = r.uniform(0.55, 1.0, len(R))
    P = np.zeros((len(R), nseg + 1, 3))
    P[:, 0] = R
    for i in range(1, nseg + 1):
        t = i / nseg * reach
        d = (np.sin((1 - t) * om)[:, None] * d0 + np.sin(t * om)[:, None] * d1) / np.sin(om)[:, None]
        p = P[:, i - 1] * 0 + sk.c + d * 0.10
        want = 0.0062 + 0.0022 * r.uniform(size=len(R)) + 0.004 * t * (t > 0.85)
        for _ in range(5):
            q, nn, dist = sk.near(p)
            p = p + nn * (want - dist)[:, None]
        P[:, i] = p
    out.append(ribbons(sk, P, 0.023, ['s0', 's1', 's2'], seed, 0.15, 0.05, 0.68))
    # 几根碎发
    r = np.random.default_rng(seed + 3)
    if tail == 'pony':
        m = 70
        a = r.uniform(0, 2 * np.pi, m)
        rr = 0.013 * np.sqrt(r.uniform(0, 1, m))
        nseg = 8
        P = np.zeros((m, nseg + 1, 3))
        L = r.uniform(0.24, 0.31, m)
        for i in range(nseg + 1):
            t = i / nseg
            sp = 0.7 + 1.9 * np.sin(np.pi * min(1, t * 0.75 + 0.05)) * (1 - 0.35 * t)
            cx = np.array([0.0, tie[1] + 0.012 + 0.012 * np.sin(t * 3) - 1.0 * t ** 1.35 * 0.9, tie[2] - 0.004 - 0.050 * np.sin(min(1, t * 1.6) * np.pi / 2) + 0.012 * t])
            P[:, i, 0] = cx[0] + np.cos(a) * rr * sp + r.normal(size=m) * 0.001
            P[:, i, 1] = tie[1] + 0.010 + (np.sin(min(1, t * 6) * 1.57) * 0.012) - t * L * 1.0 + np.sin(a) * rr * sp * (1 - t)
            P[:, i, 2] = cx[2] + np.sin(a) * rr * sp * 0.9
        out.append(ribbons(sk, P, 0.020, ['s0', 's1', 's2', 's3'], seed, 0.4, 0.5, 0.6, 0.3))
        out.append(tube([tie + [0, 0.006, 0.010], tie + [0, 0.012, -0.012]], [0.0135, 0.0135], 8, 1))
    else:
        # 发髻：一个绕起来的团
        th = np.linspace(0, 4 * np.pi, 34)
        rad = 0.027 * (1 - 0.35 * th / th[-1])
        c = tie + np.array([0, 0.012, -0.016])
        pts = np.stack([np.cos(th) * rad, np.sin(th) * rad, -0.020 * th / th[-1]], 1) + c
        out.append(tube(pts, np.full(len(pts), 0.0150), 8, 0, 'streak'))
    return join(out)


def afro(sk, seed=10, vol=0.055, n=1050, kind='f', w=0.021):
    """蓬松的卷发"""
    def th(p, e):
        d = _u(p - sk.c)
        return vol * (0.55 + 0.45 * np.clip(d[:, 1] + 0.35, 0, 1)) * sstep(-0.01, 0.045, e) + 0.001
    out = [cap(sk, kind, lambda p, e: th(p, e) * 0.72, 1700, 0.03, 0.55, 0.010, seed)]
    R, N = sk.roots(kind, n, seed)
    r = np.random.default_rng(seed)
    e = hairline(R, sk.L, kind)
    H = th(R, e) * r.uniform(0.62, 1.0, len(R))
    g = _u(r.normal(size=(len(R), 3)))
    d = _u(N * 0.8 + _u(R - sk.c) * 0.5)
    t1 = _u(np.cross(d, g))
    P = np.zeros((len(R), 4, 3))
    ln = 0.026
    for i in range(4):
        t = i / 3
        # 每一片都是一个小卷：先鼓出去再弯回来
        P[:, i] = R + d * (H * (0.74 + 0.30 * np.sin(np.pi * (0.12 + 0.76 * t))))[:, None] + t1 * ((t - 0.5) * ln) + np.array([0, -0.006, 0]) * t
    k = r.uniform(size=len(R))
    out.append(ribbons(sk, P, w, ['s6', 's7'], seed, 0.0, 0.7, 0.72, 0.8, v0=0.70))
    return join(out)


def perm(sk, seed=11, kind='f'):
    """老太太的短烫发"""
    return afro(sk, seed, 0.026, 900, kind, 0.019)


def tube(pts, rad, seg, region, tile='solid'):
    """沿折线的管子（发圈、发髻）"""
    pts = np.asarray(pts, float)
    m = len(pts)
    T = np.gradient(pts, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    ref = np.array([0.0, 0, 1.0]) if abs(T[0][2]) < 0.8 else np.array([0, 1.0, 0])
    A = _u(np.cross(T, ref))
    B_ = np.cross(T, A)
    a = np.linspace(0, 2 * np.pi, seg + 1)
    V = (pts[:, None] + (A[:, None] * np.cos(a)[None, :, None] + B_[:, None] * np.sin(a)[None, :, None]) * np.asarray(rad)[:, None, None])
    N = (A[:, None] * np.cos(a)[None, :, None] + B_[:, None] * np.sin(a)[None, :, None])
    F = []
    for i in range(m - 1):
        for j in range(seg):
            p, q = i * (seg + 1) + j, i * (seg + 1) + j + 1
            F += [[p, q, q + seg + 1], [p, q + seg + 1, p + seg + 1]]
    F = np.array(F)
    V, N = V.reshape(-1, 3), np.broadcast_to(N, (m, seg + 1, 3)).reshape(-1, 3)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if np.einsum('ij,ij->i', fn, N[F[:, 0]]).sum() < 0:
        F = F[:, ::-1]
    u = np.broadcast_to(np.linspace(0, 1, seg + 1), (m, seg + 1)).ravel()
    v = np.repeat((np.arange(m) * 0.17) % 1.0, seg + 1) if tile == 'solid' else np.repeat(np.linspace(0, 1, m), seg + 1)
    return dict(V=V, F=F, UV=uvt(tile, u, v), N=N, C=np.full(len(V), 0.9), R=np.full(len(V), region))


def beard(sk, P, L, layers=5, thick=0.0060, tris=560):
    """络腮胡：几层贴着脸的壳，贴短毛贴图，越外层越稀"""
    import facetex as ft
    m = ft.beard_mask(sk.V, L)
    front = (sk.V[:, 2] > sk.c[2] - 0.012) & (sk.ear < 0.25)
    T = cl.tri(sk.F)
    m = np.where(front, m, 0)
    pc = cl.Piece(sk.V, T, np.zeros((len(sk.V), 1)), dict(m=m, nx=sk.N[:, 0], ny=sk.N[:, 1], nz=sk.N[:, 2]))
    pc = pc.sub(m[T].max(1) > 0.2).keep_neg(-(pc.sub(m[T].max(1) > 0.2).X['m'] - 0.35))
    N = _u(np.stack([pc.X['nx'], pc.X['ny'], pc.X['nz']], 1))
    N = _u(cl.smooth(N, pc.F, 4))
    chin = sstep(L['mouth'][1] + 0.002, L['chin'][1] + 0.004, pc.V[:, 1]) * sstep(-0.045, 0.0, pc.V[:, 2] - L['chin'][2])
    th = thick * (0.30 + 0.85 * chin) * sstep(0.3, 0.75, pc.X['m'])
    V2, F2 = cl.decimate(pc.V, pc.F, tris, boundary=2.0, keep=False)
    A = cl.interp(pc.V, np.concatenate([N, th[:, None], pc.X['m'][:, None]], 1), V2, 3)
    n2 = _u(A[:, :3])
    fn = np.cross(V2[F2[:, 1]] - V2[F2[:, 0]], V2[F2[:, 2]] - V2[F2[:, 0]])
    if np.einsum('ij,ij->i', fn, n2[F2[:, 0]]).sum() < 0:
        F2 = F2[:, ::-1]
    ph = np.arctan2(V2[:, 0], V2[:, 2] - sk.c[2])
    u = (ph + 1.9) / 3.8
    v = (L['mouth'][1] + 0.075 - V2[:, 1]) / 0.17
    out = []
    for i in range(layers):
        t = (i + 0.35) / layers
        tl = 'fur0' if i < 3 else 'fur1'
        V = V2 + n2 * (A[:, 3] * t + 0.0015)[:, None] + np.array([0, -0.0035, 0.0010]) * (t * sstep(0.2, 0.8, A[:, 3] / thick))[:, None]
        out.append(dict(V=V, F=F2, UV=uvt(tl, np.clip(u + 0.013 * i, 0, 1), np.clip(v + 0.02 * i, 0, 1)), N=n2, C=np.full(len(V), 0.62 + 0.42 * t)))
    return join(out)


STYLES = {
    'm1': lambda s: crop(s),
    'm2': lambda s: sidepart(s, kind='mid'),
    'm3': lambda s: curlytop(s),
    'm4': lambda s: oldman(s),
    'm5': lambda s: messy(s),
    'm6': lambda s: crop(s, 21, 0.026, 0.013, 0.007, 0.05),
    'f1': lambda s: long_(s, 7, 0.40, 0.0),
    'f2': lambda s: tied(s, 9, 'pony'),
    'f3': lambda s: afro(s),
    'f4': lambda s: bob(s),
    'f5': lambda s: perm(s),
    'f6': lambda s: long_(s, 17, 0.37, -0.02, 0.42, 340, 'f', 0.013, ('s0', 's6', 's7', 's1'), 13, 0.030),
}
