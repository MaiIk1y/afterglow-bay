# 男装：每个函数做一套，返回 Kit（见 kit.py 和 people/WARDROBE.md）
import numpy as np
from scipy.spatial import cKDTree
import cloth as cl
import garment as g
import human as h
import outfits as o
from carkit import sstep
from kit import Kit, body, once, jeans_bits
from garment import SKIN, TOP, BOT, SHOE, SOLE, ACC, TRIM, METAL  # noqa: F401


def m_tee(b=None):
    b = b or body('m')
    k = Kit(b)
    s = k.shoes('sneaker')
    jn = once('m_jeans', lambda: o.trousers(b, shoe=s))
    te = once('m_tee', lambda: o.top(b, start=2, sim=dict(col=jn, bend=0.12)))
    J = b.J
    k.cloth(te, TOP, 3600, 900, 190, [(J['neck_01'], 'rib', TOP, 0.019), ((0, 0.9, 0), 'hem', TOP, 0.02), (J['lowerarm_l'], 'hem', TOP, 0.02), (J['lowerarm_r'], 'hem', TOP, 0.02)])
    k.cloth(jn, BOT, 3800, 950, 200, [(J['foot_l'], 'hem', BOT, 0.02), (J['foot_r'], 'hem', BOT, 0.02)])
    jeans_bits(k, jn)
    k.hands(0.42)
    return k


# ---------- 本文件用的小工具 ----------
class Surf:
    """衣片表面：把任意点吸到布面上，取法线和权重"""

    def __init__(self, pc):
        from mathutils.bvhtree import BVHTree
        self.V, self.W, self.N = pc.V, pc.W, pc.normals()
        self.B = BVHTree.FromPolygons(pc.V.tolist(), pc.F.tolist(), all_triangles=True)
        self.T = cKDTree(pc.V)

    def snap(self, P):
        S = P.shape
        Q = np.array([self.B.find_nearest(p.tolist())[0] for p in P.reshape(-1, 3)])
        d, i = self.T.query(Q, k=6)
        w = 1 / np.maximum(d, 1e-4) ** 2
        w /= w.sum(1, keepdims=True)
        N = g.unit(np.einsum('ij,ijk->ik', w, self.N[i]))
        W = np.einsum('ij,ijk->ik', w, self.W[i])
        return Q.reshape(S), N.reshape(S), (W / W.sum(1, keepdims=True)).reshape(S[:-1] + (-1,))


def sheet(P, out, W, region, C, wrap=False):
    """点阵 -> 面片，法线按面重新算；out 只用来定正反面"""
    q = g.grid(P, g.unit(out), W, region, C, wrap=wrap)
    n = h.vnormals(q['V'], q['F'])
    if np.einsum('ij,ij->i', n, q['N']).sum() < 0:
        n = -n
    q['N'] = n
    return q


class Neck:
    """上衣领口那一圈：按绕脖子的角度 ph（0 正前，π 正后）取点，外加脖子皮肤半径"""

    def __init__(self, b, pc):
        J = b.J
        lps = [q for q in g.loops(pc.F) if len(q) > 5]
        lp = min(lps, key=lambda q: np.linalg.norm(pc.V[q].mean(0) - J['neck_01']))
        q = pc.V[lp]
        self.cz = (q[:, 2].max() + q[:, 2].min()) / 2
        ph = np.arctan2(q[:, 0], q[:, 2] - self.cz)
        o_ = np.argsort(ph)
        self.ph = ph[o_]
        self.r = np.hypot(q[:, 0], q[:, 2] - self.cz)[o_]
        self.y = q[o_, 1]
        S = b.suit(1, ('body',))
        P = S.pr
        self.sk = P[(np.abs(P[:, 1] - J['neck_01'][1]) < 0.12) & (np.hypot(P[:, 0], P[:, 2] - self.cz) < 0.11)]

    def at(self, ph, smooth=0.12):
        d = np.angle(np.exp(1j * (self.ph[None] - ph[:, None])))
        w = np.exp(-(d / smooth) ** 2) + 1e-12
        w /= w.sum(1, keepdims=True)
        rad = np.stack([np.sin(ph), np.zeros_like(ph), np.cos(ph)], 1)
        r, y = w @ self.r, w @ self.y
        p = np.array([0, 0, self.cz]) + rad * r[:, None]
        p[:, 1] = y
        return p, rad, r, y

    def clear(self, P, gap=0.004):
        """点不许扎进脖子：按高度和角度把半径顶出来"""
        S = P.shape
        P = P.reshape(-1, 3).copy()
        sph = np.arctan2(self.sk[:, 0], self.sk[:, 2] - self.cz)
        sr = np.hypot(self.sk[:, 0], self.sk[:, 2] - self.cz)
        for p in P:
            dx, dz = p[0], p[2] - self.cz
            r, a = np.hypot(dx, dz), np.arctan2(dx, dz)
            m = (np.abs(self.sk[:, 1] - p[1]) < 0.012) & (np.abs(np.angle(np.exp(1j * (sph - a)))) < 0.22)
            if m.any():
                need = sr[m].max() + gap
                if r < need:
                    p[0], p[2] = need * np.sin(a), self.cz + need * np.cos(a)
        return P.reshape(S)


def collar(k, nk, sf, nu, stand=0.028, fall=0.038, tip=0.058, region=TOP, lod='near'):
    """翻领：领座立起来，翻下来贴在肩上，前面两个尖角"""
    ph = np.linspace(0.09, 2 * np.pi - 0.09, nu)
    a = np.minimum(ph, 2 * np.pi - ph)          # 离正前方多远
    p, rad, r, y = nk.at(ph)
    up = np.array([0, 1.0, 0])
    hs = stand * (0.62 + 0.38 * sstep(0.2, 1.6, a))
    base_ = p - rad * 0.002 - up * 0.006
    top_ = nk.clear(p - rad * 0.006 + up * hs[:, None], 0.005)
    fold = top_ + rad * 0.0075 + up * 0.001
    # 外沿：背后盖住领座，前面斜着向下拉出尖角
    front = 1 - sstep(0.09, 1.25, a)
    lat = np.stack([np.cos(ph) * np.sign(np.pi - ph), np.zeros(nu), -np.sin(ph) * np.sign(np.pi - ph)], 1)
    w = fall * (1 - 0.2 * sstep(1.8, 3.1, a))
    e = p + rad * (w * (1 - front) * 0.80)[:, None] - up * (w * (1 - front) * 0.35)[:, None]
    e += (lat * 0.020 - up * tip + rad * 0.006) * front[:, None]
    q, n, W = sf.snap(e)
    edge = q + n * 0.0055
    mid = (fold + edge) / 2
    mq, mn, _ = sf.snap(mid)
    over = np.einsum('ij,ij->i', mid - mq, mn)
    mid = mid + mn * np.maximum(0.009 - over, 0.0)[:, None]
    under = q + n * 0.0012 + (fold - q) * 0.06
    if lod == 'near':
        rows, col = [base_, top_, fold, mid, edge, under], [0.7, 0.86, 1.0, 1.0, 0.97, 0.5]
    elif lod == 'mid':
        rows, col = [base_, fold, edge], [0.75, 1.0, 0.9]
    else:
        rows, col = [base_, fold, edge], [0.8, 1.0, 0.9]
    P = np.stack(rows, 1)
    out = np.stack([rad + up * 0.5] * len(rows), 1)
    Wn = sf.snap(p)[2]
    WW = np.stack([Wn] * (len(rows) - 1) + [W], 1)
    return sheet(P, out, WW, region, np.tile(col, (nu, 1)))


def add_collar(k, nk, sf, **kw):
    k.near.append(collar(k, nk, sf, 46, lod='near', **kw))
    k.mid.append(collar(k, nk, sf, 17, lod='mid', **kw))
    k.far.append(collar(k, nk, sf, 9, lod='far', **kw))


def smooth_tail(pc, J, col, it=60):
    """后下摆中缝容易被臀缝夹出一个瘪口：抹平，再保证盖在裤子外面"""
    pc = pc.copy()
    V = pc.V
    w = sstep(0.11, 0.05, np.abs(V[:, 0])) * sstep(J['thigh_l'][1] + 0.12, J['thigh_l'][1] + 0.05, V[:, 1]) * (V[:, 2] < 0)
    L, _ = h.laplace(pc.F, len(V))
    z = V[:, 2].copy()
    for _ in range(it):
        z = z + (L @ z - z) * w * 0.8
        # 只往外鼓，不往里收
        z = np.minimum(z, V[:, 2])
    T = cKDTree(col.V[:, :2][col.V[:, 2] < 0])
    zc = col.V[:, 2][col.V[:, 2] < 0]
    d, i = T.query(V[:, :2], k=8)
    lim = np.where(d < 0.02, zc[i], 9.0).min(1) - 0.006
    V[:, 2] = np.where((w > 0.3) & (lim < 8), np.minimum(z, lim), z)
    return pc


def puff(k, mid=0.0015, far=0.008):
    """刚加进去的布料：中远档面数少，稍微往外鼓一点，里面的裤子和肩膀才不会戳出来"""
    for lst, d in ((k.mid, mid), (k.far, far)):
        q = lst[-1]
        q['V'] = q['V'] + q['N'] * d


def soften_pits(pc, J, rad=0.085, it=40):
    """腋下厚布料容易挤出尖角和小黑洞：局部抹平"""
    pc = pc.copy()
    V = pc.V
    w = np.zeros(len(V))
    for s, sg in (('l', 1), ('r', -1)):
        c = J[f'upperarm_{s}'] + np.array([-0.01 * sg, -0.10, -0.01])
        d = V - c
        d[:, 2] *= 0.6
        w = np.maximum(w, sstep(rad, rad * 0.45, np.linalg.norm(d, axis=1)))
    L, _ = h.laplace(pc.F, len(V))
    for _ in range(it):
        V = V + (L @ V - V) * (w * 0.6)[:, None]
    pc.V = V
    return pc


def cover(pc, col, gap=0.007):
    """衣服下摆必须整个盖在裤腰外面：比裤子靠里的点沿半径顶出去"""
    pc = pc.copy()
    V = pc.V
    BI = h.BI
    tors = pc.W[:, [BI[f'{q}_{s}'] for q in ('upperarm', 'lowerarm', 'hand') for s in 'lr']].sum(1) < 0.3
    zc = (col.V[:, 2].max() + col.V[:, 2].min()) / 2
    ytop = col.V[:, 1].max()
    Q = col.V[col.V[:, 1] > ytop - 0.35]
    key = lambda P: np.stack([np.arctan2(P[:, 0], P[:, 2] - zc) * 0.15, P[:, 1]], 1)
    T = cKDTree(key(Q))
    idx = np.nonzero(tors & (V[:, 1] < ytop + 0.01))[0]
    rq = np.hypot(Q[:, 0], Q[:, 2] - zc)
    for i, nb in zip(idx, T.query_ball_point(key(V[idx]), 0.022)):
        if nb:
            r = np.hypot(V[i, 0], V[i, 2] - zc)
            need = rq[nb].max() + gap
            if r < need:
                V[i, 0] *= need / r
                V[i, 2] = zc + (V[i, 2] - zc) * need / r
    return pc


def arm_frame(J, s):
    a, c = J[f'lowerarm_{s}'], J[f'hand_{s}']
    d = g.unit(c - a)
    x = g.unit(np.cross(d, [0, 0, 1.0]))
    return c, d, x, np.cross(d, x)


def arm_mask(pc, s):
    BI = h.BI
    return pc.W[:, [BI[f'lowerarm_{s}'], BI[f'hand_{s}']]].sum(1) > 0.5


def sleeve_end(pc, J, s):
    """袖口在前臂轴上的位置（相对手腕，负数在肘那边）"""
    c, d, _, _ = arm_frame(J, s)
    t = (pc.V[arm_mask(pc, s)] - c) @ d
    return float(np.percentile(t, 97))


def gather_sleeves(pc, J, r0, run=0.14):
    """袖子靠近袖口的一段收向手腕，堆出一点褶。返回 (新衣片, 两边袖口位置)"""
    pc = pc.copy()
    ends = {}
    for s in 'lr':
        c, d, _, _ = arm_frame(J, s)
        end = sleeve_end(pc, J, s)
        ends[s] = end
        m = arm_mask(pc, s)
        v = pc.V[m] - c
        t = v @ d
        rv = v - t[:, None] * d
        r = np.linalg.norm(rv, axis=1)
        w = sstep(end - run, end - 0.045, t)
        rn = np.where(r > r0, r + (r0 - r) * w, r)
        t = np.minimum(t, end - 0.012 * sstep(end - 0.05, end, t))
        pc.V[m] = c + t[:, None] * d + rv / np.maximum(r, 1e-6)[:, None] * rn[:, None]
    return pc, ends


def tube(o0, d, x, y, rows, seg, Wsrc, region, ribs=0.0, sx=1.0):
    """绕一根轴的一圈带子。rows：[(沿轴, 半径(数或长 seg 的数组), 明暗)]；ribs：罗纹的明暗起伏"""
    ph = np.linspace(-np.pi, np.pi, seg + 1)[:-1]
    rad = x[None] * np.cos(ph)[:, None] * sx + y[None] * np.sin(ph)[:, None]
    P = np.stack([o0 + d * t + rad * np.broadcast_to(r, (seg,))[:, None] for t, r, _ in rows], 1)
    T, V, W = Wsrc
    _, i = T.query(P.reshape(-1, 3))
    C = np.array([c for _, _, c in rows])[None] * (1 - ribs * (np.arange(seg) % 2))[:, None]
    out = np.stack([rad] * len(rows), 1)
    return sheet(P, out, W[i].reshape(seg, len(rows), -1), region, C, wrap=True)


def cuffs(k, pc, J, ends, r, length, region=TOP, ribs=0.0, button=False):
    """两只袖口"""
    src = (cKDTree(pc.V), pc.V, pc.W)
    for s in 'lr':
        c, d, x, y = arm_frame(J, s)
        e = ends[s] + 0.004
        a = e - length
        rows = [(a - 0.001, r - 0.006, 0.6), (a, r + 0.0015, 0.72), (a + 0.006, r + 0.003, 1.0), ((a + e) / 2, r + 0.0022, 0.97),
                (e - 0.005, r + 0.0015, 1.0), (e, r - 0.001, 0.75), (e - 0.004, r - 0.006, 0.4)]
        for lst, seg, rr in ((k.near, 24, rows), (k.mid, 8, rows[1:6:2]), (k.far, 5, [rows[1], rows[5]])):
            lst.append(tube(c, d, x, y, rr, seg, src, region, ribs if lst is k.near else 0))
        if button:
            sd = 1 if s == 'l' else -1
            n = g.unit(np.array([sd * 0.8, 0, -0.6]))
            n = g.unit(n - d * (n @ d))
            u = g.unit(np.cross(d, n))
            q = c + d * (e - length * 0.5) + n * (r + 0.004)
            a_ = np.linspace(0, 2 * np.pi, 7)[:-1]
            V = np.concatenate([[q + n * 0.0022], q + (u[None] * np.cos(a_)[:, None] + d[None] * np.sin(a_)[:, None]) * 0.0058])
            F = np.array([[0, 1 + i, 1 + (i + 1) % 6] for i in range(6)])
            if np.cross(V[F[0, 1]] - V[0], V[F[0, 2]] - V[0]) @ n < 0:
                F = F[:, ::-1]
            _, i = src[0].query(q)
            k.near.append(g.part(V, F, np.tile(n, (7, 1)), np.tile(pc.W[i], (7, 1)), ACC))


def short_sleeves(pc, J, height=0.034):
    """短袖口重做：布边修齐，再套一圈罗纹。返回 (衣片, 每边的罗纹参数)"""
    BI = h.BI
    info = {}
    for s in 'lr':
        a = J[f'upperarm_{s}']
        d = g.unit(J[f'lowerarm_{s}'] - a)
        x = g.unit(np.cross(d, [0, 0, 1.0]))
        y = np.cross(d, x)
        arm = pc.W[:, [BI[f'upperarm_{s}'], BI[f'lowerarm_{s}']]].sum(1) > 0.5
        t = (pc.V - a) @ d
        lp = [q for q in g.loops(pc.F) if len(q) > 5 and arm[q].mean() > 0.6]
        end = float(np.percentile(t[np.concatenate(lp)], 40))
        rv = pc.V - a - t[:, None] * d
        r, th = np.linalg.norm(rv, axis=1), np.arctan2(rv @ y, rv @ x)
        m = arm & (np.abs(t - end + height * 0.7) < 0.016) & (r < 0.09)
        ph = np.linspace(-np.pi, np.pi, 25)[:-1]
        near = [r[m][np.abs(np.angle(np.exp(1j * (th[m] - q)))) < 0.3] for q in ph]
        R = np.array([np.percentile(q, 75) if len(q) else 0 for q in near]) - 0.001
        R = np.where(R > 0, R, np.median(R[R > 0]))
        R = (np.roll(R, 1) + 2 * R + np.roll(R, -1)) / 4
        pc = pc.keep_neg(np.where(arm, (pc.V - a) @ d - (end - 0.014), -1.0))
        info[s] = (a, d, x, y, end, ph, R, height)
    return pc, info


def sleeve_ribs(k, pc, info, region=TOP):
    src = (cKDTree(pc.V), pc.V, pc.W)
    for a, d, x, y, end, ph, R, ht in info.values():
        for lst, seg, lod in ((k.near, 24, 0), (k.mid, 9, 1), (k.far, 5, 2)):
            q = np.linspace(-np.pi, np.pi, seg + 1)[:-1]
            r = np.interp(q, ph, R, period=2 * np.pi) + [0.0, 0.001, 0.005][lod]
            rows = [(end - ht, r - 0.003, 0.7), (end - ht + 0.004, r + 0.0012, 0.86), (end - 0.004, r + 0.0006, 1.0), (end, r - 0.001, 0.72), (end - 0.006, r - 0.006, 0.4)]
            if lod:
                rows = rows[1:4:2] + [rows[4]] if lod == 1 else [rows[1], rows[3]]
            lst.append(tube(a, d, x, y, rows, seg, src, region))


def buttons(k, strip, ys, x=0.0, r=0.0058, lift=0.0026, region=ACC):
    """扣子钉在门襟带子上（布面在中缝可能凹进去，直接按布面放会被门襟盖住）"""
    src = (strip['V'], strip['F'], strip['N'], strip['W'])
    for y in ys:
        k.add(g.disc(src, (x, y), r, region, lift, seg=8), mid=False)


# ---------- 衬衫 + 卡其裤 + 皮鞋 ----------
def m_shirt(b=None):
    b = b or body('m')
    k = Kit(b)
    s = k.shoes('leather')
    pt = once('m_shirt_chinos', lambda: o.trousers(b, shoe=s, knee=0.066, hem=0.066, slack=1.015, sim=dict(bend=1.2)))
    te = once('m_shirt_top3', lambda: o.top(b, start=2, sleeve=1.90, slant=0.0, hem=-0.052, ease=0.009, sease=0.006, straight=0.6, cuffr=0.040,
                                           neck=dict(front=0.014, side=0.034, back=0.016), sim=dict(col=pt, bend=0.35, tension=14)))
    J = b.J
    te = cover(soften_pits(smooth_tail(g.relax(te), J, pt), J, 0.07, 20), pt)
    te, ends = gather_sleeves(te, J, 0.033)
    k.cloth(te, TOP, 4400, 1100, 290, [((0, 0.9, 0), 'hem', TOP, 0.016)])
    puff(k)
    k.cloth(pt, BOT, 3800, 950, 180, [(J['foot_l'], 'hem', BOT, 0.02), (J['foot_r'], 'hem', BOT, 0.02)])
    puff(k, 0.0, -0.004)     # 远档的裤子收一点，别从衬衫里戳出来
    nk = Neck(b, te)
    sf = Surf(te)
    add_collar(k, nk, sf)
    cuffs(k, te, J, ends, 0.0345, 0.062, button=True)
    src = (te.V, te.F, te.normals(), te.W)
    yn = float(nk.at(np.array([0.0]))[3][0])
    yh = J['thigh_l'][1] - 0.049
    pk = g.ribbon(src, [(0.0, yn - 0.004), (0.0, yn - 0.2), (0.0, yh + 0.2), (0.0, yh)], 0.032, TOP, 0.0032, C=1.0)
    k.add(pk)
    buttons(k, pk, np.linspace(yn - 0.05, yh + 0.085, 6))
    # 左胸口袋
    cx, yt = 0.092, J['upperarm_l'][1] - 0.115
    pl = [(cx - 0.047, yt), (cx - 0.047, yt - 0.088), (cx, yt - 0.106), (cx + 0.047, yt - 0.088), (cx + 0.047, yt)]
    k.add(g.patch(src, pl, TOP, 0.0036, True, 0.014, C=0.97, edge=0.55), mid=True)
    k.add(g.ribbon(src, [(cx - 0.047, yt - 0.012), (cx + 0.047, yt - 0.012)], 0.0035, TOP, 0.0052, C=0.72), mid=False)
    k.hands(1.75)
    return k


def gather_hem(pc, col, gap=0.010, body_h=0.14):
    """下摆重做：模拟出来的布在裤裆、臀缝处会折成几层，把下面一截剪掉，换成一圈平顺的、收进罗纹的鼓包。
    返回 (剪短的衣片, 下摆高度, 中心 z, 角度, 罗纹半径, 接缝高度, 接缝半径)"""
    V = pc.V
    BI = h.BI
    tors = pc.W[:, [BI[f'{q}_{s}'] for q in ('upperarm', 'lowerarm', 'hand') for s in 'lr']].sum(1) < 0.3
    y1 = float(np.percentile(V[tors][:, 1], 2))
    Q = col.V[np.abs(col.V[:, 1] - y1 - 0.02) < 0.02]
    zc = (Q[:, 2].max() + Q[:, 2].min()) / 2
    ta = np.arctan2(Q[:, 0], Q[:, 2] - zc)
    tr = np.hypot(Q[:, 0], Q[:, 2] - zc)
    ph = np.linspace(-np.pi, np.pi, 73)[:-1]
    near = lambda T_, R_, a, w: R_[np.abs(np.angle(np.exp(1j * (T_ - a)))) < w].max(initial=0)
    smooth = lambda R_, n: np.convolve(np.r_[R_[-n:], R_, R_[:n]], np.ones(2 * n + 1) / (2 * n + 1), 'valid')
    R = smooth(np.array([near(ta, tr, a, 0.2) for a in ph]), 4)
    R = np.maximum(R, np.array([near(ta, tr, a, 0.06) for a in ph])) + gap
    yt = y1 + body_h
    th = np.arctan2(V[:, 0], V[:, 2] - zc)
    r = np.hypot(V[:, 0], V[:, 2] - zc)
    band = tors & (np.abs(V[:, 1] - yt) < 0.014)
    mean = lambda a: r[band][np.abs(np.angle(np.exp(1j * (th[band] - a)))) < 0.12].mean()
    Rt = smooth(np.array([mean(a) for a in ph]), 3)
    pc = pc.keep_neg(np.where(tors, yt - pc.V[:, 1], -1.0))
    return pc, y1, zc, ph, R, yt, Rt


def hem_body(src_pc, y1, zc, ph, R, yt, Rt, seg, nrow):
    """下摆那一截鼓包"""
    a = np.linspace(-np.pi, np.pi, seg + 1)[:-1]
    r0 = np.interp(a, ph, R, period=2 * np.pi)
    r1 = np.interp(a, ph, Rt, period=2 * np.pi)
    y0 = y1 + 0.03
    rows = []
    for f in np.linspace(0, 1, nrow):
        rr = r0 + (r1 - r0) * sstep(0.0, 0.6, f) + 0.008 * np.sin(np.pi * np.clip(f * 1.4, 0, 1)) + 0.0028 * np.sin(a * 11 + f * 4) * np.sin(np.pi * f)
        rows.append((y0 + (yt + 0.012 - y0) * f, rr))
    rows[-1] = (rows[-1][0], rows[-1][1] - 0.004)
    P = np.stack([np.stack([np.sin(a) * rr, np.full(seg, y), zc + np.cos(a) * rr], 1) for y, rr in rows], 1)
    _, i = cKDTree(src_pc.V).query(P.reshape(-1, 3), k=1)
    out = np.stack([np.stack([np.sin(a), np.zeros(seg), np.cos(a)], 1)] * nrow, 1)
    return sheet(P, out, src_pc.W[i].reshape(seg, nrow, -1), TOP, np.ones((seg, nrow)), wrap=True)


def hem_rib(k, pc, y1, zc, ph, R, height, region=TOP):
    """下摆的宽罗纹"""
    src = (cKDTree(pc.V), pc.V, pc.W)
    up = np.array([0, 1.0, 0])
    o0 = np.array([0, y1 - 0.012, zc])
    for lst, seg, lod in ((k.near, 72, 0), (k.mid, 28, 1), (k.far, 14, 2)):
        a = np.linspace(-np.pi, np.pi, seg + 1)[:-1]
        r = np.interp(a, ph, R, period=2 * np.pi)
        pad = [0.0, 0.002, 0.011][lod]
        rows = [(0.004, r - 0.008, 0.5), (0.0, r - 0.001 + pad, 0.7), (0.008, r + 0.0025 + pad, 0.95), (height * 0.55, r + 0.0035 + pad, 1.0),
                (height - 0.004, r + 0.003 + pad, 1.0), (height, r + 0.0015 + pad, 0.62), (height + 0.012, r - 0.004, 0.8)]
        if lod:
            rows = rows[1:6:2] if lod == 1 else [rows[1], rows[5]]
        lst.append(tube(o0, up, np.array([0, 0, 1.0]), np.array([1.0, 0, 0]), rows, seg, src, region, 0.14 if lod == 0 else 0.0))


def hood(k, nk, sf, nu, nv_lod):
    """垂在背后的帽子：脖子后面一圈软卷，往下是一片 U 形的布"""
    ph = np.linspace(0.36, 2 * np.pi - 0.36, nu)
    a = np.minimum(ph, 2 * np.pi - ph)
    b = (1 - np.cos(ph)) / 2                     # 0 正前，1 正后
    p, rad, r, y = nk.at(ph, 0.16)
    up = np.array([0, 1.0, 0])
    end = sstep(0.36, 1.25, a)                  # 两头收细
    L = 0.012 + 0.205 * b ** 4                   # 往下垂多长
    out_ = 0.048 * np.sin(np.minimum(a, 2.6)) + 0.012
    # 沿布面的位置 v 和鼓起来的厚度
    V_ = [0.04, 0.17, 0.33, 0.52, 0.70, 0.86, 0.96, 1.05]
    H_ = [0.024, 0.043, 0.046, 0.032, 0.027, 0.022, 0.012, 0.001]
    C_ = [0.86, 1.0, 1.0, 0.86, 1.0, 1.0, 0.9, 0.6]
    pick = {0: range(8), 1: [0, 2, 3, 5, 7], 2: [0, 2, 7]}[nv_lod]
    T = np.stack([p + rad * (out_ * (0.25 + V_[i] * 0.75))[:, None] - up * (L * V_[i] + 0.006 * V_[i])[:, None] for i in pick], 1)
    Q, N, W = sf.snap(T)
    P = np.empty_like(Q)
    for j, i in enumerate(pick):
        v = V_[i]
        hh = H_[i] * (0.30 + 0.70 * end) * (0.8 + 0.2 * b)
        if 0 < i < 7:
            hh = hh * (1 + 0.13 * np.sin(ph * 7 + v * 5) * np.sin(np.pi * v))
            hh = hh * (1 - 0.22 * np.exp(-((ph - np.pi) / 0.13) ** 2) * sstep(0.2, 0.6, v))
        d = g.unit(N[:, j] + up * 0.9 * max(0, 1 - v * 2.2) + rad * 0.2)
        P[:, j] = Q[:, j] + d * hh[:, None]
    # 帽口内侧：贴着脖子翻进去
    lip = nk.clear(p - rad * 0.004 + up * (0.018 * (0.4 + 0.6 * end))[:, None], 0.006)
    inner = p - rad * 0.006 - up * 0.014
    P = np.concatenate([np.stack([inner, lip], 1) if nv_lod < 2 else lip[:, None], P], 1)
    n0 = P.shape[1] - len(pick)
    WW = np.concatenate([np.repeat(W[:, :1], n0, 1), W], 1)
    C = np.array([0.45, 0.82][2 - n0:] + [C_[i] for i in pick])
    C = np.tile(C, (nu, 1))
    C[:, n0:] *= 1 - 0.13 * np.exp(-((ph - np.pi) / 0.07) ** 2)[:, None]     # 帽子中缝
    out = np.stack([rad * 0.3 - np.array([0, 0, 0.0]) + up] * P.shape[1], 1)
    q = sheet(P, out, WW, TOP, C)
    lst = (k.near, k.mid, k.far)[nv_lod]
    lst.append(q)
    # 两头封口
    for e in (0, nu - 1):
        ring = P[e]
        ctr = ring.mean(0)
        nn = g.unit(np.array([0, -0.2, 1.0]))
        Vv = np.concatenate([[ctr], ring])
        F = np.array([[0, 1 + i, 1 + (i + 1) % len(ring)] for i in range(len(ring))])
        if np.cross(Vv[F[:, 1]] - Vv[F[:, 0]], Vv[F[:, 2]] - Vv[F[:, 0]]).sum(0) @ nn < 0:
            F = F[:, ::-1]
        lst.append(g.part(Vv, F, np.tile(nn, (len(Vv), 1)), np.tile(WW[e, 0], (len(Vv), 1)), TOP, 0.75))


# ---------- 连帽卫衣 + 牛仔裤 + 运动鞋 ----------
def m_hoodie(b=None):
    b = b or body('m')
    k = Kit(b)
    s = k.shoes('sneaker')
    jn = once('m_hoodie_jeans', lambda: o.trousers(b, shoe=s, knee=0.068, hem=0.068, slack=1.045))
    te = once('m_hoodie_top4', lambda: o.top(b, start=2, sleeve=1.92, slant=0.0, hem=-0.035, ease=0.015, sease=0.014, straight=0.7, cuffr=0.044,
                                           neck=dict(front=0.004, side=0.032, back=0.014), sim=dict(col=jn, bend=0.45, mass=0.28, tension=16,
                                                    pinf=lambda pc, J_: (pc.X['ny'] > -0.022).astype(float))))     # 领口钉住，重料子才不会整件往下滑
    J = b.J
    te = soften_pits(g.relax(te), J)
    te, ends = gather_sleeves(te, J, 0.034, 0.15)
    te = smooth_tail(te, J, jn)
    te, y1, zc, ph, R, yt, Rt = gather_hem(te, jn, 0.011)
    k.cloth(te, TOP, 3600, 900, 220)
    puff(k, 0.002, 0.008)
    hb = hem_body(te, y1, zc, ph, R, yt, Rt, 72, 12)
    k.near.append(hb)
    k.mid.append(hem_body(te, y1, zc, ph, R, yt, Rt, 24, 4))
    puff(k, 0.002, 0.008)
    k.far.append(hem_body(te, y1, zc, ph, R, yt, Rt, 12, 3))
    puff(k, 0.0, 0.010)
    k.cloth(jn, BOT, 3800, 950, 180, [(J['foot_l'], 'hem', BOT, 0.02), (J['foot_r'], 'hem', BOT, 0.02)])
    puff(k, 0.0, -0.004)
    cuffs(k, te, J, ends, 0.035, 0.062, ribs=0.14)
    hem_rib(k, te, y1, zc, ph, R, 0.058)
    nk = Neck(b, te)
    sf = Surf(te)
    hood(k, nk, sf, 40, 0)
    hood(k, nk, sf, 17, 1)
    hood(k, nk, sf, 9, 2)
    src = (np.concatenate([te.V, hb['V']]), None, np.concatenate([te.normals(), hb['N']]), np.concatenate([te.W, hb['W']]))
    # 袋鼠兜
    y0 = y1 + 0.062
    pl = [(-0.128, y0), (0.128, y0), (0.128, y0 + 0.065), (0.078, y0 + 0.165), (-0.078, y0 + 0.165), (-0.128, y0 + 0.065)]
    k.add(g.patch(src, pl, TOP, 0.0075, True, 0.014, C=0.97, edge=0.6, border=0.004), mid=True)
    for sd in (1, -1):
        k.add(g.ribbon(src, [(sd * 0.126, y0 + 0.064), (sd * 0.077, y0 + 0.163)], 0.011, TOP, 0.0098, C=0.66), mid=True)
    # 抽绳
    yn = float(nk.at(np.array([0.0]))[3][0])
    for sd, ln in ((1, 0.15), (-1, 0.132)):
        x = sd * 0.028
        k.add(g.ribbon(src, [(x, yn - 0.006), (x * 1.15, yn - 0.06), (x * 1.1, yn - ln)], 0.0065, ACC, 0.0065), mid=True)
        k.add(g.ribbon(src, [(x * 1.1, yn - ln + 0.001), (x * 1.1, yn - ln - 0.022)], 0.0085, ACC, 0.0075, C=0.7), mid=False)
    k.hands(1.76)
    return k


def socks(k, hi=1.70, lo=2.0, n=600, m=200, f=50):
    """短袜：脚踝上面一截皮肤往外鼓一点"""
    fn = lambda c, P, J: np.where(c['leg'] > 0.3, np.maximum(hi - c['u'], c['u'] - lo), 1.0)
    for lst, t, d in ((k.near, n, 0.0028), (k.mid, m, 0.004), (k.far, f, 0.009)):
        q = g.skin(k.b, fn, -d, t)
        q['R'][:] = ACC
        lst.append(q)


# ---------- 翻领短袖衫 + 短裤 + 短袜运动鞋（偏壮体型） ----------
def m_shorts(b=None):
    b = b or body('mb')
    k = Kit(b)
    s = k.shoes('sneaker')
    sr = once('m_shorts_shorts', lambda: o.trousers(b, shoe=s, length=0.93, knee=0.071, ease=0.010, sim=dict(bend=0.9)))
    te = once('m_shorts_top', lambda: o.top(b, start=2, sleeve=0.66, slant=0.06, hem=-0.025, ease=0.009, sease=0.008, straight=0.6,
                                            neck=dict(front=0.014, side=0.034, back=0.016), sim=dict(col=sr, bend=0.2)))
    J = b.J
    te = cover(soften_pits(smooth_tail(g.relax(te), J, sr), J, 0.09), sr)
    te, ribs_ = short_sleeves(te, J)
    k.cloth(te, TOP, 3800, 1000, 240, [((0, 0.9, 0), 'hem', TOP, 0.02)])
    puff(k)
    sleeve_ribs(k, te, ribs_)
    k.cloth(sr, BOT, 3000, 800, 130, [(J['calf_l'], 'hem', BOT, 0.024), (J['calf_r'], 'hem', BOT, 0.024)])
    puff(k, 0.0, 0.001)
    nk = Neck(b, te)
    sf = Surf(te)
    add_collar(k, nk, sf, stand=0.02, fall=0.031, tip=0.043)
    src = (te.V, te.F, te.normals(), te.W)
    yn = float(nk.at(np.array([0.0]))[3][0])
    pk = g.ribbon(src, [(0.0, yn - 0.004), (0.0, yn - 0.07), (0.0, yn - 0.135)], 0.030, TOP, 0.0032)
    k.add(pk)
    buttons(k, pk, [yn - 0.045, yn - 0.098])
    k.add(g.ribbon(src, [(-0.017, yn - 0.137), (0.017, yn - 0.137)], 0.004, TOP, 0.0045, C=0.7), mid=False)
    k.hands(0.52, n=4200)
    k.legs(0.80, 1.80, n=1800)
    # 远档：短裤面数很少，腿缩细一点、只从裤口往下露
    q = g.skin(b, lambda c, P, J_: np.where(c['leg'] > 0.3, np.maximum(0.93 - c['u'], c['u'] - 1.80), 1.0), 0.004, 90)
    q['R'][:] = SKIN
    k.far[-1] = q
    socks(k)
    return k


OUTFITS = dict(m_tee=m_tee, m_shirt=m_shirt, m_hoodie=m_hoodie, m_shorts=m_shorts)
