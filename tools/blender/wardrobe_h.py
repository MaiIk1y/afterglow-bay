# 复杂的几套（主角外套、西装、警服）：每个函数做一套，返回 Kit（见 kit.py 和 people/WARDROBE.md）
import numpy as np
from scipy.spatial import cKDTree
import human as h
import cloth as cl
import garment as g
import outfits as o
from kit import Kit, body, once
from garment import SKIN, TOP, BOT, SHOE, SOLE, ACC, TRIM, METAL, unit  # noqa: F401
from carkit import sstep

UP = np.array([0, 1.0, 0])


class Layers(Kit):
    """里外好几层的衣服：中远档的明暗只从近档同一区域、同一深浅、露在外面的点上取，不然领带会被旁边的白衬衫冲淡"""

    def done(self, occ=True):
        out = super().done(occ)
        n = out['near']
        seen = n['A'] > 0.42 * n['C']
        for l in ('mid', 'far'):
            q = out[l]
            for r in np.unique(q['R']):
                for lo, hi in ((0, 0.4), (0.4, 9)):
                    m = (q['R'] == r) & (q['C'] >= lo) & (q['C'] < hi)
                    s = (n['R'] == r) & (n['C'] >= lo) & (n['C'] < hi) & seen
                    if m.any() and s.sum() > 5:
                        q['A'][m] = cl.interp(n['V'][s], n['A'][s][:, None], q['V'][m], 6)[:, 0]
        return out


# ---------- 裁剪：从身体推出一层壳，几个姿势的顶点一一对应 ----------
def pads(P, J, lift=0.0, top=((0.085, 1.512), (0.215, 1.470)), zc=0.012, dome=5.0):
    """垫肩：脖子到肩头拉成一条直线，肩头撑起来。lift：再高多少（布料用，比垫肩本身高一层松量）"""
    x = np.abs(P[:, 0])
    (x0, y0), (x1, y1) = top
    y = y0 + (y1 - y0) * (x - x0) / (x1 - x0) - dome * (P[:, 2] - zc) ** 2 + lift
    w = sstep(x0 - 0.015, x0 + 0.02, x) * (1 - sstep(x1 - 0.005, x1 + 0.035, x)) * (P[:, 1] > y - 0.05) * (np.abs(P[:, 2] - zc) < 0.09)
    P = P.copy()
    P[:, 1] += np.maximum(y - P[:, 1], 0) * w
    return P


def shell(b, S, k, ease=0.02, sease=0.012, sleeve_r=None, straight=1.0, ych=None, fall=0.12, alen=0.0, blen=0.0, yhem=0.95, bw=None, pad=None, pit=0, nease=None, fill=False):
    """第 k 个姿势下的外形。sleeve_r(t)：袖子最小半径；alen / blen：袖子、衣身多出来的长度（之后往上收，堆出褶子），bw(P)：各处放长的比例"""
    P, J = S.seq[k], b.Js[k]
    if fill:                    # 盖住臀部的外套：臀缝先填平，不然裁片在那里自己叠成三层
        P = seat(P, crotch_y(S))
    c = b.coords(P, S.W, J)
    n = h.vnormals(cl.smooth(P, S.F, 8), S.F)
    if nease is not None:       # 领口附近松量小一点，领子才贴脖子
        ease = nease + (ease - nease) * sstep(0.08, 0.17, np.hypot(P[:, 0], P[:, 2] - 0.012))[:, None]
    G = P + n * ease
    if pad is not None:
        G = pads(G, J, 0.017, **pad)
    arm = c['arm'] > 0.35
    t, ax = c['t'], c['ax']
    rv = P - ax
    rr = np.maximum(np.linalg.norm(rv, axis=1), 1e-6)
    rs = rr + np.ravel(ease) + sease * sstep(0.05, 0.35, t)
    if sleeve_r is not None:
        rs = np.maximum(rs, sleeve_r(t) * sstep(0.1, 0.6, t))
    G = np.where((arm & (t > 0.05))[:, None], ax + rv / rr[:, None] * rs[:, None], G)
    tors = ~arm & (P[:, 1] < J['neck_01'][1] - 0.02)
    G = o.hang(P, G, tors, J, straight, ych, fall)
    if pit:                     # 腋下：袖子和衣身往外推的方向不一致，交界处抹平
        L, _ = h.laplace(S.F, len(P))
        w = np.exp(-((c['arm'] - 0.4) / 0.3) ** 2) * sstep(J['upperarm_l'][1] + 0.01, J['upperarm_l'][1] - 0.05, P[:, 1])
        for _ in range(6):
            w = L @ w
        w = np.clip(w * 1.6, 0, 1)[:, None]
        for _ in range(pit):
            G = G + (L @ G - G) * w * 0.7
    axis = ax.copy()
    for s, sg in (('l', 1), ('r', -1)):
        m = arm & (P[:, 0] * sg > 0)
        d = unit(J[f'hand_{s}'] - J[f'lowerarm_{s}'])
        ex = d * (alen * sstep(0.5, 1.9, t))[:, None]
        G = np.where(m[:, None], G + ex, G)
        axis = np.where(m[:, None], ax + ex, axis)
    yc = J['upperarm_l'][1] - 0.13
    G[:, 1] -= np.where(arm, 0, blen * np.clip((yc - P[:, 1]) / (yc - yhem), 0, 1.2)) * (1 if bw is None else bw(P))
    return G, c, axis


def skirt_w(P):
    """上衣盖住大腿那一截的权重：胯以下慢慢跟着大腿走，左右两边平滑过渡"""
    W = np.zeros((len(P), len(h.BONES)))
    f = np.interp(P[:, 1], [0.76, 0.86, 0.96], [0.8, 0.5, 0.0])
    s = sstep(-0.11, 0.11, P[:, 0])
    W[:, h.BI['pelvis']] = 1 - f
    W[:, h.BI['thigh_l']], W[:, h.BI['thigh_r']] = f * s, f * (1 - s)
    return W


def lengthen(pc, y1, flare=0.05, rows=12):
    """下摆那一圈往下接一截筒，到高度 y1（外套下半截两条腿共用一个筒）"""
    lps = [q for q in g.loops(pc.F) if np.ptp(pc.V[q][:, 0]) > 0.2 and np.ptp(pc.V[q][:, 1]) < 0.12]
    lp = min(lps, key=lambda q: pc.V[q][:, 1].mean())
    P = smooth_curve(pc.V[lp], 8, True)
    n, y0 = len(lp), P[:, 1].mean()
    ct = np.array([0, y0, P[:, 2].mean()])
    O_ = unit((P - ct) * np.array([1, 0, 1]))
    V, W, X, F = [pc.V], [pc.W], {k: [v] for k, v in pc.X.items()}, [pc.F]
    prev, base_ = lp, len(pc.V)
    for r in range(1, rows + 1):
        f = r / rows
        Q = P + O_ * (flare * (y0 - y1) * f)
        Q[:, 1] = P[:, 1] * (1 - f) + (y0 + (y1 - y0) * f) * f
        cur = base_ + np.arange(n)
        base_ += n
        a, c_ = prev, np.roll(prev, -1)
        d, e = np.roll(cur, -1), cur
        F += [np.stack([c_, a, e], 1), np.stack([c_, e, d], 1)]
        V.append(Q); W.append(skirt_w(Q))
        for k in X:
            X[k].append(Q[:, 'xyz'.index(k[2])] if k[0] == 'g' else (Q[:, 1] if k == 'py' else (y1 - Q[:, 1] if k == 'fh' else pc.X[k][lp])))
        prev = cur
    r = cl.Piece(np.concatenate(V), np.concatenate(F), np.concatenate(W), {k: np.concatenate(v) for k, v in X.items()})
    w = sstep(0.90, 0.97, r.V[:, 1])[:, None] + (r.X['arm'] > 0.35)[:, None]
    r.W = np.where(w >= 1, r.W, r.W * w + skirt_w(r.V) * (1 - np.minimum(w, 1)))
    r.X['fh'] = np.where(r.X['arm'] > 0.35, -1.0, y1 - r.V[:, 1])
    return r


def cut(b, start, sleeve, hem, neck, front=None, edge=0.011, slant=0.0, skirt=None, **kw):
    """裁一件上衣（还没模拟）。front(P, J)：正值剪掉（前襟开口）；skirt=(下摆高度, 外扩)：胯以下接一截筒
    返回衣片，X 里带着每个姿势的位置（g0x...）和手臂轴（a0x...）"""
    S = b.suit(2)
    X, F = {}, cl.tri(S.F)
    ks = list(range(start, len(b.Js)))
    for i, k in enumerate(ks):
        G, c, ax = shell(b, S, k, **kw)
        for j, q in enumerate('xyz'):
            X[f'g{i}{q}'], X[f'a{i}{q}'] = G[:, j], ax[:, j]
        if i == 0:
            G0, c0 = G, c
    P, J = S.seq[start], b.Js[start]
    arm = c0['arm'] > 0.35
    out = np.where(arm, (P - c0['ax'])[:, 0] / np.maximum(np.linalg.norm(P - c0['ax'], axis=1), 1e-6) * c0['side'], 0.0)
    X.update(t=np.where(arm, c0['t'], -1.0), arm=c0['arm'], py=P[:, 1], fn=o.neck_field(P, J, **neck), fh=J['thigh_l'][1] + hem - P[:, 1],
             fs=np.where(arm, c0['t'] - sleeve - slant * out, -1.0), ff=np.full(len(P), -1.0) if front is None else front(G0, J))
    pc = cl.Piece(G0, F, S.W, X)
    for q in ('fh', 'fn', 'fs'):
        pc = pc.keep_neg(pc.X[q])
    if skirt is not None:
        pc = lengthen(pc, *skirt)
        if front is not None:       # 开口的线拐弯多，先把网格切细一点再算才准
            pc = pc.remesh(edge)
            pc.X['ff'] = front(pc.V, J)
    pc = pc.keep_neg(pc.X['ff'])
    r = pc.remesh(edge)
    r.n = len(ks)
    return r


def at(pc, i, a='g'):
    return np.stack([pc.X[f'{a}{i}{q}'] for q in 'xyz'], 1)


def edges(pc):
    """边界点按来源分类：n 领口，f 前襟，h 下摆，s 袖口"""
    b = cl.boundary_verts(pc.F, len(pc.V))
    q = np.stack([np.abs(pc.X['fn']), np.abs(pc.X['ff']), np.abs(pc.X['fh']), np.abs(pc.X['fs']) * 0.26], 1)
    k = np.array(list('nfhs'))[q.argmin(1)]
    return np.where(b, k, ' ')


def near_edge(pc, m, r):
    """离选中的边界点不超过 r 的布面"""
    return cl.geo_dist(pc.V, pc.F, m, r * 2) < r


def tuck_in(S, P, room=0.05, most=0.022):
    """碰撞用的身体：手臂内侧和肋边贴得太近的地方往里缩，给两层布留出空间（这里的皮肤被衣服盖着，看不见）"""
    W = S.W
    wa = W[:, [h.BI[f'{q}_{s}'] for s in 'lr' for q in ('upperarm', 'lowerarm', 'hand')]].sum(1)
    n = h.vnormals(P, S.F)
    d = np.full(len(P), 9.0)
    for s in (1, -1):
        a = (wa > 0.6) & (P[:, 0] * s > 0)
        c = (wa < 0.3) & (P[:, 0] * s > 0.05)
        d[a] = np.minimum(d[a], cKDTree(P[c]).query(P[a])[0])
        d[c] = np.minimum(d[c], cKDTree(P[a]).query(P[c])[0])
    k = np.clip((room - d) / 2, 0, most)
    L, _ = h.laplace(S.F, len(P))
    for _ in range(4):
        k = 0.5 * k + 0.5 * (L @ k)
    return P - n * k[:, None]


def sew(b, pc, start, col, ring=None, cuff=0.04, alen=0.0, pinw=0.012, neck=True, under=None, still=False, **kw):
    """布料模拟：领口跟着身体，袖口收成小圈并往上推，下摆收到 ring(s)（s 沿下摆 0..1）。col：里面已经做好的衣服（不动）
    under(P, J)：碰撞用的身体再改一下（垫肩、衬衫的厚度）；still：手臂不动，只让布垂下来"""
    e = edges(pc)
    pin = np.zeros(len(pc.V), bool)
    seq = [pc.V + at(pc, i) - at(pc, 0) for i in range(pc.n)]
    if neck:
        pin |= near_edge(pc, e == 'n', pinw)
    if cuff:
        m = near_edge(pc, e == 's', pinw)
        pin |= m
        for i in range(pc.n):
            p = i / max(1, pc.n - 1)
            A = at(pc, i, 'a')
            rv = seq[i] - A
            r = np.linalg.norm(rv, axis=1, keepdims=True)
            sd = np.where(pc.V[:, 0] > 0, 1, 0)
            J = b.Js[start + i]
            d = np.stack([unit(J['hand_r'] - J['lowerarm_r']), unit(J['hand_l'] - J['lowerarm_l'])])[sd]
            q = A - d * alen * p + rv / np.maximum(r, 1e-6) * (r + (cuff - r) * p)
            seq[i] = np.where(m[:, None], q, seq[i])
    if ring is not None:
        m = near_edge(pc, e == 'h', pinw)
        pin |= m
        s = along(pc, e)
        q = ring(s)
        j = np.nonzero(e == 'h')[0]
        j = j[np.argsort(s[j])]
        q[:, 1] += pc.V[:, 1] - np.interp(s, s[j], pc.V[j, 1])
        for i in range(pc.n):
            p = i / max(1, pc.n - 1)
            seq[i] = np.where(m[:, None], pc.V + (q - pc.V) * p, seq[i])
    S1 = b.suit(1)
    cs, cF = [tuck_in(S1, P) for P in S1.seq[start:]], [list(map(int, q)) for q in S1.F]
    if under is not None:
        cs = [under(P + h.vnormals(P, S1.F) * 0.0, J) for P, J in zip(cs, b.Js[start:])]
    for c in col:
        cs = [np.concatenate([q, c.V]) for q in cs]
        cF += [[int(i) + len(cs[0]) - len(c.V) for i in q] for q in c.F]
    if still:                   # 只在裁剪的姿势上垂下来，不放手臂（放手臂交给 repose）
        cs, seq = cs[:1], None
    a = dict(frames=48, move=20, quality=5, mass=0.3, tension=14, bend=0.5, shrink=-0.03, friction=8)
    a.update(kw)
    r = pc.copy()
    r.V = cl.simulate(cs, cF, pc.V, pc.F, pin=pin.astype(float), V_seq=seq, **a)
    r.X['e'] = np.array([' nfhs'.index(q) for q in e], float)
    return r


def repose(b, pc, i, j=-1):
    """把第 i 个姿势上做好的衣服转到第 j 个姿势（手臂放下）：每根手臂骨头的刚体变换按权重混合"""
    A, B, W = b.poses[i], b.poses[j], h.weights()
    V = np.zeros_like(pc.V)
    for k, nm in enumerate(h.BONES):
        R, t = np.eye(3), np.zeros(3)
        if any(q in nm for q in ('clavicle', 'arm', 'hand')):
            m = W[:, k] > 0.9 if (W[:, k] > 0.9).sum() > 12 else W[:, k] > 0.6
            ca, cb = A[m].mean(0), B[m].mean(0)
            U, _, Vt = np.linalg.svd((A[m] - ca).T @ (B[m] - cb))
            R = (Vt.T * [1, 1, np.sign(np.linalg.det(Vt.T @ U.T))]) @ U.T
            t = cb - R @ ca
        V += pc.W[:, k:k + 1] * (pc.V @ R.T + t)
    r = pc.copy()
    r.V = V
    return r


def along(pc, e):
    """沿下摆的位置 0..1：从左前襟（+x）绕过背后到右前襟"""
    c = np.array([0, 0.02])
    th = np.arctan2(pc.V[:, 0] - c[0], -(pc.V[:, 2] - c[1]))        # 0 在正后方，左 + 右 -
    m = e == 'h'
    # 用下摆边界的弧长做刻度
    i = np.nonzero(m)[0][np.argsort(-th[m])]
    q = pc.V[i]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q[:, [0, 2]], axis=0), axis=1))]
    return np.interp(-th, -th[i], s / s[-1])


def hoop(layers, y, gap, a=None, c=(0, 0.015), flare=0.0, n=181, bw=0.10):
    """高度 y 处绕身体一圈的曲线（里面几层布的外轮廓 + gap），a：前面开口的半角（弧度）。返回 f(s)，s 0..1 从左前绕到右前"""
    ph = np.linspace(-np.pi, np.pi, 145)
    R = np.zeros(len(ph))
    for V in layers:
        q = V[np.abs(V[:, 1] - y) < 0.014]
        th = np.arctan2(q[:, 0] - c[0], q[:, 2] - c[1])
        r = np.hypot(q[:, 0] - c[0], q[:, 2] - c[1])
        for i, p in enumerate(ph):
            d = np.abs(np.angle(np.exp(1j * (th - p))))
            if (d < bw).any():
                R[i] = max(R[i], r[d < bw].max())
    k = np.exp(-(np.arange(-12, 13) / 5.0) ** 2)
    R = np.convolve(np.r_[R[-13:-1], R, R[1:13]], k / k.sum(), 'valid') + gap
    a0 = 0.0 if a is None else a
    u = np.linspace(a0, 2 * np.pi - a0, n)
    rr = np.interp(np.angle(np.exp(1j * u)), ph, R)
    rr = rr + flare * np.exp(-((u - a0) / 0.35) ** 2) + flare * np.exp(-((2 * np.pi - a0 - u) / 0.35) ** 2)
    Q = np.stack([c[0] + np.sin(u) * rr, np.full(n, float(y)), c[1] + np.cos(u) * rr], 1)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    s /= s[-1]
    return lambda x: np.stack([np.interp(x, s, Q[:, i]) for i in range(3)], 1)


def crotch_y(S):
    """裆底高度：中线上左右两边都有邻居的点里最低的（大腿内侧贴在一起的地方不算）"""
    P, x = S.pr, S.pr[:, 0]
    E = np.concatenate([S.F[:, [i, (i + 1) % 4]] for i in range(4)])
    E = np.concatenate([E, E[:, ::-1]])
    lf, rt = np.zeros(len(P), bool), np.zeros(len(P), bool)
    lf[E[x[E[:, 1]] > 1e-3, 0]] = True
    rt[E[x[E[:, 1]] < -1e-3, 0]] = True
    return P[(np.abs(x) < 2e-4) & lf & rt][:, 1].min()


def seat(P, yc, flat=0.006):
    """臀缝填平：裤子是绷过去的，不会陷进去"""
    P = P.copy()
    ys = np.arange(yc, 1.06, 0.008)
    q = np.zeros((len(ys), 2))
    for i, y in enumerate(ys):
        m = P[(np.abs(P[:, 1] - y) < 0.012) & (P[:, 0] > 0.03) & (P[:, 0] < 0.14)]
        q[i] = m[m[:, 2].argmin()][[0, 2]]
    k = np.ones(7) / 7
    q = np.stack([np.convolve(np.r_[[v[0]] * 3, v, [v[-1]] * 3], k, 'valid') for v in q.T], 1)
    X, Z = np.interp(P[:, 1], ys, q[:, 0]), np.interp(P[:, 1], ys, q[:, 1])
    sag = np.interp(P[:, 1], [yc, yc + 0.03, yc + 0.09], [0.045, 0.018, flat])
    zz = np.minimum(P[:, 2], Z + sag * np.clip(1 - (P[:, 0] / X) ** 2, 0, 1))
    w = sstep(yc, yc + 0.03, P[:, 1]) * (1 - sstep(1.0, 1.05, P[:, 1])) * (np.abs(P[:, 0]) < X) * (P[:, 2] < 0)
    P[:, 2] += (zz - P[:, 2]) * w
    return P


def crotch(P, F, yc, most=0.016):
    """碰撞用的腿：大腿内侧和裆底往里缩一点，裤子才不会夹住"""
    n = h.vnormals(P, F)
    d = np.linalg.norm((P - np.array([0, yc, 0.0])) * np.array([1.0, 0.9, 0.6]), axis=1)
    P = P - n * (0.016 * np.exp(-(d / 0.05) ** 2))[:, None]
    m = most * sstep(yc, yc - 0.03, P[:, 1]) * sstep(0.45, 0.6, P[:, 1])
    sg, x = np.where(P[:, 0] >= 0, 1.0, -1.0), np.abs(P[:, 0])
    P[:, 0] = sg * np.where(x < 0.05, m + x * (0.05 - m) / 0.05, x)
    return P


def pants(b, shoe, waist=0.085, ease=0.007, knee=0.067, hem=0.069, slack=1.05, thigh=1.0, back=0.004, edge=0.011, creased=0.0, **kw):
    """长裤：臀部绷平，裤腿放长（slack 膝下、thigh 膝上的长度比例），creased：前后裤线突出多少"""
    S = b.suit(2)
    yc = crotch_y(S)
    P, J = seat(S.pr, yc), b.J
    c = b.coords(P, S.W, J)
    n = h.vnormals(cl.smooth(P, S.F, 6), S.F)
    G = P + n * ease
    ax, u, leg = c['ax'], c['u'], c['leg'] > 0.5
    rv = P - ax
    rr = np.maximum(np.linalg.norm(rv, axis=1), 1e-6)
    R = np.maximum(rr + ease, np.interp(u, [0.0, 0.35, 1.0, 1.5, 2.0], [0.0, knee * 0.98, knee, (knee + hem) / 2, hem]))
    if creased:                 # 烫过的裤子：截面前后收成尖的
        th = np.arctan2(np.abs(rv[:, 0]), np.abs(rv[:, 2]))
        R = R * (1 - 0.05 * sstep(0.3, 1.2, u)) + creased * np.exp(-(th / 0.30) ** 2) * sstep(0.25, 0.7, u)
    G2 = ax + rv / rr[:, None] * R[:, None] + np.array([0, 0, -1.0]) * (back * sstep(0.8, 1.6, u))[:, None]
    G = G + (G2 - G) * (sstep(0.12, 0.45, u) * leg)[:, None]
    sg = np.where(P[:, 0] >= 0, 1.0, -1.0)
    lim = 0.005 * sstep(yc + 0.005, yc - 0.015, P[:, 1])
    G[:, 0] = np.where((P[:, 1] < yc + 0.005) & (G[:, 0] * sg < lim), sg * lim, G[:, 0])       # 两条裤腿不互相穿
    G[:, 1] -= 0.014 * np.exp(-(np.linalg.norm((P - np.array([0, yc, 0.0])) * np.array([1, 1, 0.6]), axis=1) / 0.05) ** 2)
    X = dict(u=u, py=P[:, 1], arm=c['arm'], t=np.full(len(P), -1.0), ox=ax[:, 0], oz=ax[:, 2])
    X.update({f'g0{q}': G[:, i] for i, q in enumerate('xyz')})
    pc = cl.Piece(G, cl.tri(S.F), S.W, X)
    pc = pc.keep_neg(pc.X['arm'] - 0.3)
    pc.X['fw'] = pc.X['py'] - (J['thigh_l'][1] + waist)
    pc = pc.keep_neg(pc.X['fw'])
    pc.X['fh'] = np.where(pc.X['py'] < J['thigh_l'][1] - 0.05, pc.X['u'] - 1.94, -1.0)
    pc = pc.keep_neg(pc.X['fh'])
    k, hp = J['calf_l'][1], J['thigh_l'][1] - 0.12
    y = pc.V[:, 1]
    pc.V[:, 1] = np.where(y < k, hp + (k - hp) * thigh + (y - k) * slack, np.where(y < hp, hp + (y - hp) * thigh, y))
    pc = pc.remesh(edge)
    e = cl.boundary_verts(pc.F, len(pc.V))
    pc.X['e'] = np.where(e, np.where(pc.V[:, 1] > 0.8, 1.0, 3.0), 0.0)       # n 裤腰，h 裤脚
    S1 = b.suit(1)
    P1 = crotch(seat(S1.pr, yc), S1.F, yc)
    cy = P1[S1.F].mean(1)[:, 1]
    colV = np.concatenate([P1, shoe.V])
    colF = [list(map(int, q)) for q in S1.F[cy > 0.05]] + [[int(i) + len(P1) for i in q] for q in shoe.F]
    pin = (pc.V[:, 1] > J['thigh_l'][1] + waist - 0.035).astype(float)
    a = dict(frames=40, move=1, quality=4, mass=0.4, tension=18, bend=1.2, shrink=-0.035, friction=20)
    a.update(kw)
    pc.V = cl.simulate([colV], colF, pc.V, pc.F, pin=pin, **a)
    return pc


# ---------- 减面后的布：直接在网格上切缝、贴口袋（用裁片坐标 mx my mz 定位，跟着褶子走） ----------
def tidy(pc, it=12, rad=0.03, inner=8, hold='nhfs', fix=None):
    """边缘理顺：每段边单独平滑，拐角不动。fix：{边的种类: 曲线 (n × 3)}，直接贴到那条曲线上"""
    V = pc.V.copy()
    src = np.zeros(len(V), bool)
    for lp, k in pieces(pc):
        q = V[lp]
        cl_ = len(k) > 1            # 整圈都是同一种边
        for _ in range(it):
            m = (np.roll(q, 1, 0) + np.roll(q, -1, 0)) * 0.25 + q * 0.5
            if not cl_:
                m[0], m[-1] = q[0], q[-1]
            q = m
        if fix and k[0] in fix:
            q = snap_to(q, fix[k[0]])
        V[lp] = q
        src[lp] = True
    d = cl.geo_dist(pc.V, pc.F, src, rad * 1.5)
    w = np.clip(1 - d / rad, 0, 1)[:, None]
    L, _ = h.laplace(pc.F, len(V))
    for _ in range(inner):
        V = np.where(src[:, None], V, V + (L @ V - V) * w * 0.7)
    r = pc.copy()
    r.V = V
    return r


def snap_to(P, Q):
    """点落到折线 Q 上最近的位置"""
    a, d = Q[:-1], np.diff(Q, axis=0)
    t = np.clip(np.einsum('nmk,mk->nm', P[:, None] - a[None], d) / np.maximum((d * d).sum(1), 1e-12), 0, 1)
    R = a[None] + t[..., None] * d[None]
    i = np.linalg.norm(R - P[:, None], axis=2).argmin(1)
    return R[np.arange(len(P)), i]


def pieces(pc, F=None, V=None):
    """边界按种类切成几段：[(顶点编号, 种类)]，种类 n f h s，相邻两段共用拐角那个点；整圈同一种的写两遍字母（'ss'）"""
    e = pc.X['e'].round().astype(int)
    bi = np.nonzero(e > 0)[0]
    T = cKDTree(pc.V[bi])
    out = []
    for lp in g.loops(pc.F if F is None else F):
        n = len(lp)
        if n < 8:
            continue
        P = (pc.V if V is None else V)[lp]
        lab = e[lp] if F is None else e[bi][T.query(P)[1]]
        lab = np.array([np.bincount(lab[np.arange(i - 1, i + 2) % n]).argmax() for i in range(n)])
        ch = np.nonzero(lab != np.roll(lab, 1))[0]
        if len(ch) < 2:
            out.append((lp, ' nfhs'[lab[0]] * 2))
            continue
        turn = -np.einsum('ij,ij->i', unit(P - np.roll(P, 2, 0)), unit(np.roll(P, -2, 0) - P))
        cs = [(i - 2 + int(np.argmax(turn[np.arange(i - 2, i + 2) % n]))) % n for i in ch]      # 真正的拐角：转得最急的点
        for a, c in zip(cs, cs[1:] + cs[:1]):
            m = (c - a) % n
            if m >= 3:
                out.append((lp[(a + np.arange(m + 1)) % n], ' nfhs'[lab[(a + m // 2) % n]]))
    return out


def soften(pc, it=0, spots=()):
    """减面之前先抹掉太碎的皱纹（减面后表现不出来，只会变成尖角）。spots：[(中心, 半径, 次数)]"""
    keep = cl.boundary_verts(pc.F, len(pc.V))
    r = pc.copy()
    if it:
        r.V = cl.smooth(pc.V, pc.F, it, 0.5, keep)
    for c, rad, n in spots:
        d = np.linalg.norm(r.V - np.asarray(c), axis=1)
        r = flatten(r, np.where(keep, 0, 1.4 * (1 - d / rad)), n)
    return r


def wrists(b, t, r, n):
    """两只袖口上方（手臂坐标 t）的位置，给 soften 用"""
    return [(b.J[f'lowerarm_{s}'] + (b.J[f'hand_{s}'] - b.J[f'lowerarm_{s}']) * (t - 1), r, n) for s in 'lr']


def fine(pc, tris, bw=3.0, extra=()):
    """减面，得到带法线、明暗、裁片坐标的 Piece。取样时只认朝向一致的那层布，叠在一起的褶子不会串到背面去"""
    N = pc.normals()
    V, F = cl.decimate(pc.V, pc.F, tris, boundary=bw, keep=False)
    own = h.vnormals(V, F)
    d, i = cKDTree(pc.V).query(V, k=8)
    w = np.clip(np.einsum('nkj,nj->nk', N[i], own) + 0.1, 1e-4, 1) / np.maximum(d, 1e-5) ** 2
    w /= w.sum(1, keepdims=True)
    f = lambda A: np.einsum('nk,nkj->nj', w, A[i])
    n, W = unit(f(N)), np.maximum(f(pc.W), 0)
    X = dict(nx=n[:, 0], ny=n[:, 1], nz=n[:, 2], C=np.ones(len(V)), lock=np.zeros(len(V)))
    for k in ['g0x', 'g0y', 'g0z', 't', 'arm'] + list(extra):
        if k in pc.X:
            X[{'g0x': 'mx', 'g0y': 'my', 'g0z': 'mz'}.get(k, k)] = f(pc.X[k][:, None])[:, 0]
    return cl.Piece(V, F, W / W.sum(1, keepdims=True), X)


def flatten(pc, w, it=30):
    """w > 0 的地方把细褶抹平（口袋、贴边这些地方有好几层布，比较挺），边界不动"""
    L, _ = h.laplace(pc.F, len(pc.V))
    d = cl.geo_dist(pc.V, pc.F, cl.boundary_verts(pc.F, len(pc.V)), 0.06)
    r, w = pc.copy(), (np.clip(w, 0, 1) * np.clip(d / 0.025, 0, 1))[:, None]
    for _ in range(it):
        r.V = r.V + (L @ r.V - r.V) * w * 0.6
    return r


def puff(c, d):
    """中远档面少、弧线变直，会比原来瘦：整件往外撑一点（d 可以是每个点一个数），不让里面的皮肤和内搭露出来"""
    c.V = c.V + unit(nor(c)) * np.broadcast_to(d(c) if callable(d) else d, (len(c.V),))[:, None]
    return c


def nor(c):
    return np.stack([c.X['nx'], c.X['ny'], c.X['nz']], 1)


def to_part(c, region, C=None):
    W = np.maximum(c.W, 0)
    return g.part(c.V, c.F, unit(nor(c)), W / W.sum(1, keepdims=True), region, c.X['C'] if C is None else C)


def slit(c, f, act=None, snap=0.16):
    """沿 f = 0 把三角形切开，只切 act 里的边；线停住的地方邻接三角形一分为二，不留裂缝。返回 (新的 Piece, 新的 f)"""
    n = len(c.V)
    K = list(c.X)
    A = np.concatenate([c.V, c.W] + [c.X[k][:, None] for k in K], 1).astype(float)
    f = np.asarray(f, float).copy()
    act = np.ones(n, bool) if act is None else np.asarray(act)
    F = c.F
    E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0)
    a, b = E[:, 0], E[:, 1]
    ok = act[a] & act[b]
    # 离线很近的顶点直接挪到线上
    cr = ok & (f[a] * f[b] < 0)
    t = np.where(cr, f[a] / np.where(f[a] == f[b], 1, f[a] - f[b]), 0.5)
    A0, done = A.copy(), np.zeros(n, bool)
    lock = c.X['lock'] > 0.5
    for i in np.nonzero(cr & ((t < snap) | (t > 1 - snap)))[0]:
        v, q, tt = (a[i], b[i], t[i]) if t[i] < snap else (b[i], a[i], 1 - t[i])
        if not done[v] and not lock[v]:
            A[v] = A0[v] + (A0[q] - A0[v]) * tt
            f[v], done[v] = 0, True
    cr = ok & (f[a] * f[b] < 0)
    ci = np.nonzero(cr)[0]
    t = (f[a[ci]] / (f[a[ci]] - f[b[ci]]))[:, None]
    A = np.concatenate([A, A[a[ci]] + (A[b[ci]] - A[a[ci]]) * t])
    f = np.r_[f, np.zeros(len(ci))]
    mid = {(x, y): n + i for i, (x, y) in enumerate(zip(a[ci].tolist(), b[ci].tolist()))}
    hot = np.zeros(n, bool)
    hot[a[ci]] = hot[b[ci]] = True
    touch = hot[F].sum(1) >= 2
    out, om = [], []
    for q, m in zip(F[touch].tolist(), c.M[touch].tolist()):
        ms = [mid.get((min(q[i], q[(i + 1) % 3]), max(q[i], q[(i + 1) % 3]))) for i in range(3)]
        k = [i for i in range(3) if ms[i] is not None]
        if len(k) == 0:
            out.append(q); om.append(m)
        elif len(k) == 1:
            i = k[0]
            out += [[q[i], ms[i], q[(i + 2) % 3]], [ms[i], q[(i + 1) % 3], q[(i + 2) % 3]]]; om += [m] * 2
        else:
            i = [i for i in range(3) if ms[i] is not None and ms[(i + 2) % 3] is not None][0]
            p, r, u, w = ms[i], ms[(i + 2) % 3], q[(i + 1) % 3], q[(i + 2) % 3]
            if np.linalg.norm(A[p, :3] - A[w, :3]) < np.linalg.norm(A[u, :3] - A[r, :3]):
                out += [[q[i], p, r], [p, u, w], [p, w, r]]
            else:
                out += [[q[i], p, r], [p, u, r], [u, w, r]]
            om += [m] * 3
    F2 = np.concatenate([F[~touch], np.array(out, np.int64).reshape(-1, 3)])
    M2 = np.concatenate([c.M[~touch], np.array(om, np.int64)])
    nb = c.W.shape[1]
    r = cl.Piece(A[:, :3], F2, A[:, 3:3 + nb], {k: A[:, 3 + nb + i] for i, k in enumerate(K)}, M2)
    r.X['lock'] = np.where(np.concatenate([act & (f[:n] == 0), np.ones(len(ci), bool)]), 1.0, r.X['lock'] > 0.99)
    return r, f


def side(c, f, sg=-1):
    """切开以后只留一边（sg = -1 留 f < 0 的）"""
    return c.sub(f[c.F].sum(1) * sg > 0)


def groove(c, fn, act, w=0.004, depth=0.0016, C=0.6, step=0.0):
    """缝线：f = 0 处压一道沟，两边 ±w 平齐。step：f > 0 的一侧叠在上面，高出多少。w depth C step 都可以是函数"""
    at_ = lambda v: v(c) if callable(v) else v
    for s in (0, 1, -1):
        r = fn(c)
        c, _ = slit(c, r - s * at_(w), act(c) & (np.abs(r) < 0.08))
    r, ww, on = fn(c), at_(w), act(c)
    k = np.clip(1 - np.abs(r) / ww, 0, 1) * on
    up = at_(step) * np.where(r > 0, np.clip(1 - (r - ww) / 0.02, 0, 1), 0) * on
    cc, dp = at_(C), at_(depth)
    c.V = c.V + nor(c) * (up - dp * k)[:, None]
    c.X['C'] = c.X['C'] * (1 - (1 - cc) * k)
    return c


def inside_of(c, poly, uv=('mx', 'my')):
    """凸多边形（逆时针）每条边外侧的距离"""
    poly = np.asarray(poly, float)
    if g.x2(poly, np.roll(poly, -1, 0)).sum() < 0:
        poly = poly[::-1]
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        d = (b - a) / np.linalg.norm(b - a)
        yield lambda c, a=a, d=d: (c.X[uv[0]] - a[0]) * d[1] - (c.X[uv[1]] - a[1]) * d[0]


def applique(c, poly, act, region, lift=0.0022, C=1.0, edge=0.6, bevel=0.0012, uv=('mx', 'my'), tone=None):
    """贴布（口袋、袋盖、襻）：把底下的布按凸多边形剪一块出来垫高，边上一圈斜边。永远贴着布面，不会陷进去"""
    q = c.sub(act(c)[c.F].all(1))
    for f in inside_of(c, poly, uv):
        q, r = slit(q, f(q))
        q = side(q, r)
    if not len(q.F):
        raise ValueError('贴布落在布外面')
    return raise_(q, region, lift, C, edge, bevel, tone)


def raise_(q, region, lift, C=1.0, edge=0.6, bevel=0.0012, tone=None, back=0.0):
    """整块布垫高 lift（数或者 lift(q)），四周补一圈墙；back：墙往布底下再伸多少"""
    N = unit(nor(q))
    lf = np.broadcast_to(np.asarray(lift(q) if callable(lift) else lift, float), (len(q.V),))
    top_ = q.V + N * lf[:, None]
    col = np.full(len(q.V), float(C)) * (1.0 if tone is None else tone(q))
    p = [g.part(top_, q.F, N, q.W, region, col)]
    for lp in g.loops(q.F):
        t = unit(np.roll(top_[lp], -1, 0) - np.roll(top_[lp], 1, 0))
        out = -unit(np.cross(N[lp], t))
        n, k = len(lp), np.clip(lf[lp] / max(lf.max(), 1e-9), 0, 1)
        V = np.concatenate([top_[lp], q.V[lp] + out * bevel - N[lp] * (0.0008 + back)])
        Nn = np.concatenate([unit(N[lp] + out * 0.8 * k[:, None]), unit(out * k[:, None] + N[lp] * (1.2 - k)[:, None])])
        i = np.arange(n)
        j = (i + 1) % n
        F = np.concatenate([np.stack([i, n + i, n + j], 1), np.stack([i, n + j, j], 1)])
        p.append(g.part(V, F, Nn, np.tile(q.W[lp], (2, 1)), region, np.r_[col[lp] * (1 - 0.08 * k), col[lp] * (1 - (1 - edge) * k)]))
    return g.join(p)


def welt(k, c, m, u, act, region, L=0.15, H=0.022, lift=0.0032):
    """挖袋：m 中点，u 沿袋口的方向（裁片坐标），外侧是开口（一条暗缝）"""
    u = unit(np.asarray(u, float))
    v = np.array([u[1], -u[0]]) * np.sign(m[0] * u[1] if m[0] else 1)
    box = lambda a0, a1, b0, b1: [m + u * a + v * b for a, b in ((a0, b0), (a0, b1), (a1, b1), (a1, b0))]
    k.add(applique(c, box(-L / 2, L / 2, H / 2 - 0.001, H / 2 + 0.006), act, region, 0.0008, 0.30, 0.3), mid=False)
    k.add(applique(c, box(-L / 2 - 0.004, L / 2 + 0.004, -H / 2, H / 2), act, region, lift, 1.0, 0.45), mid=False)


def crease(c, fn, act, lift=0.003):
    """烫出来的折线：f = 0 处顶起一条棱，两侧法线分开，看起来是尖的"""
    c, r = slit(c, fn(c), act(c))
    on = (np.abs(r) < 1e-9) & act(c)
    n = nor(c)
    c.V = c.V + n * (lift * on)[:, None]
    fs = r[c.F].sum(1)
    ln = on[c.F].any(1)
    side_ = {}
    for sg in (1, -1):
        f = c.F[ln & (fs * sg > 0)]
        q = np.zeros_like(c.V)
        fn_ = np.cross(c.V[f[:, 1]] - c.V[f[:, 0]], c.V[f[:, 2]] - c.V[f[:, 0]])
        for j in range(3):
            np.add.at(q, f[:, j], fn_)
        side_[sg] = unit(q)
    i = np.nonzero(on)[0]
    m = np.arange(len(c.V))
    m[i] = len(c.V) + np.arange(len(i))
    X = {k: np.r_[v, v[i]] for k, v in c.X.items()}
    N = np.concatenate([n, side_[1][i]])
    N[i] = side_[-1][i]
    F = np.where((ln & (fs > 0))[:, None], m[c.F], c.F)
    X['nx'], X['ny'], X['nz'] = N.T
    return cl.Piece(np.concatenate([c.V, c.V[i]]), F, np.concatenate([c.W, c.W[i]]), X, c.M)


def bvh(c):
    from mathutils.bvhtree import BVHTree
    return BVHTree.FromPolygons(c.V.tolist(), c.F.tolist(), all_triangles=True)


def drop(T, P, D=None, far=0.6):
    """把点放到布面上：D 给方向就沿方向射过去（从外往里），否则取最近点。返回位置和朝外的法线"""
    from mathutils import Vector
    Q, N = P.copy(), np.zeros_like(P)
    for i, p in enumerate(P):
        r = T.find_nearest(Vector(p)) if D is None else T.ray_cast(Vector(p - np.asarray(D[i]) * 0.3), Vector(D[i]), far)
        if r[0] is None:
            r = T.find_nearest(Vector(p))
        Q[i], N[i] = r[0], r[1]
    return Q, N


# ---------- 扫出来的零件 ----------
def tangent(P, closed=False):
    t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    if not closed:
        t[0], t[-1] = P[1] - P[0], P[-1] - P[-2]
    return unit(t)


def smooth_curve(P, it=6, closed=False):
    P = P.copy()
    for _ in range(it):
        q = P * 0.5 + (np.roll(P, 1, 0) + np.roll(P, -1, 0)) * 0.25
        if not closed:
            q[0], q[-1] = P[0], P[-1]
        P = q
    return P


def resample(P, n, *more):
    """按弧长均匀取 n 个点，附带的数据一起插值"""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    u = np.linspace(0, s[-1], n)
    f = lambda A: np.stack([np.interp(u, s, A[:, i]) for i in range(A.shape[1])], 1)
    r = [f(P)] + [f(A) for A in more]
    return r if more else r[0]


def sweep(P, N, D, W, prof, region, C=1.0, closed=False, caps=False):
    """沿曲线扫截面：prof [(沿 D 走多少, 沿 N 走多少)]，可以每个点一份（n × m × 2）。C 可以是 (n × m)"""
    n = len(P)
    pr = np.asarray(prof, float)
    if pr.ndim == 2:
        pr = np.broadcast_to(pr, (n,) + pr.shape)
    m = pr.shape[1]
    Q = P[:, None] + D[:, None] * pr[..., :1] + N[:, None] * pr[..., 1:]
    e = np.gradient(pr, axis=1)
    nr = np.stack([-e[..., 1], e[..., 0]], -1)
    s = np.sign(nr[:, :max(1, m // 2), 1].sum())
    nr = nr * (s if s else 1)
    Nn = unit(D[:, None] * nr[..., :1] + N[:, None] * nr[..., 1:])
    cc = np.broadcast_to(np.asarray(C, float), (n, m)).copy()
    p = g.grid(Q, Nn, np.repeat(W[:, None], m, 1), region, cc, wrap=closed)
    if caps and not closed:
        t = tangent(P)
        ps = [p]
        for i, sg in ((0, -1), (n - 1, 1)):
            F = np.array([[0, a, a + 1] for a in range(1, m - 1)])
            fn = np.cross(Q[i][F[:, 1]] - Q[i][F[:, 0]], Q[i][F[:, 2]] - Q[i][F[:, 0]]).sum(0)
            if fn @ (t[i] * sg) < 0:
                F = F[:, ::-1]
            ps.append(g.part(Q[i], F, np.tile(t[i] * sg, (m, 1)), np.tile(W[i], (m, 1)), region, cc[i] * 0.85))
        p = g.join(ps)
    return p


RIB = [(0.017, 0.0002), (0.016, 0.0019), (0.009, 0.0026), (0.0006, 0.0018), (-0.0010, 0.0), (0.0006, -0.0022), (0.013, -0.0026)]
RIBC = [0.62, 0.9, 1.0, 0.97, 0.8, 0.55, 0.4]
HEM = [(0.021, 0.0), (0.020, 0.0014), (0.0004, 0.0016), (-0.001, 0.0), (0.0004, -0.0020), (0.018, -0.0022)]
HEMC = [0.6, 0.97, 1.0, 0.8, 0.55, 0.4]


def rim(c, lp, region, n, prof=HEM, C=HEMC, k=1.0):
    """整圈的包边 / 折边：沿边界环均匀取 n 个点再扫截面，面数不随减面后的顶点乱变"""
    i = np.r_[lp, lp[0]]
    P, N, W = resample(c.V[i], n + 1, nor(c)[i], c.W[i])
    P, N, W = P[:-1], unit(smooth_curve(N[:-1], 2, True)), W[:-1]
    D = unit(smooth_curve(np.cross(N, tangent(P, True)), 2, True))
    return sweep(P, N, D, W, np.asarray(prof) * k, region, C, closed=True)


def ribbed(P0, P1, O, W0, W1, region, lift=0.0035, dark=0.72, plain=0, closed=False, level=0, thick=0.003):
    """罗纹带子：上沿 P0 到下沿 P1，O 朝外；一列亮一列暗当作罗纹；plain：两头几列是平布。level 0 近 1 中 2 远"""
    n = len(P0)
    rows = {0: [(0.0, -0.001, 0.55), (0.07, lift, 0.9), (0.93, lift, 1.0), (1.0, lift * 0.3, 0.8), (0.8, -thick, 0.45)],
            1: [(0.0, 0.0, 0.8), (0.5, lift, 0.95), (1.0, lift * 0.6, 0.9)], 2: [(0.0, lift * 0.5, 0.88), (1.0, lift * 0.5, 0.88)]}[level]
    up = unit(P0 - P1)
    Q, Nn, Cc = [], [], []
    for i, (v, l, c) in enumerate(rows):
        Q.append(P0 + (P1 - P0) * v + O * l)
        nn = O + up * ((0.5 - v) * 0.5)
        if level == 0 and i == 0:
            nn = O * 0.4 + up
        if level == 0 and i == 3:
            nn = O * 0.5 - up
        if level == 0 and i == 4:
            nn = -O
        Nn.append(unit(nn))
        k = np.ones(n)
        if level == 0 and 0 < i < 4:
            k[1::2] = dark
            if plain:
                k[:plain] = k[n - plain:] = 0.97
        Cc.append(k * c)
    W = np.stack([W0 + (W1 - W0) * v for v, _, _ in rows], 1)
    p = g.grid(np.stack(Q, 1), np.stack(Nn, 1), W, region, np.stack(Cc, 1), wrap=closed)
    if level == 0:              # 里面那一面朝里，绕序单独翻过来
        F, V, N = p['F'], p['V'], p['N']
        fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
        bad = np.einsum('ij,ij->i', fn, N[F].mean(1)) < 0
        p['F'] = np.where(bad[:, None], F[:, ::-1], F)
    return p


def turn_collar(P, Fo, leaf, W, region, C=1.0, thick=0.0022, n2=13, n3=7, up=(0.001, 0.004)):
    """翻领：领座下沿 P、翻折线 Fo、leaf 是领面从上到下几排点 [(点, 朝外法线)]，最后一排是外沿；都从左前绕到右前。返回近 / 中 / 远三档，up：中远档领面多抬多少（减面后的衣服会比原来鼓）"""
    n = len(P)
    O = unit((Fo - np.array([0, 0, 0.012])) * np.array([1, 0, 1]))
    E, NE = leaf[-1]
    rows = [P - O * thick, Fo - O * thick - UP * 0.003, Fo + UP * 0.001] + [q for q, _ in leaf] + [E - NE * 0.0045]
    nl = len(leaf)
    ref_ = [None] * 3 + [m for _, m in leaf] + [NE]
    cc = np.r_[0.5, 0.75, 0.97, np.ones(nl - 1), 0.97, 0.5] * C

    def mesh(i, rw, ends=True, up=0.0):
        Q = np.stack([rows[j][i] + (ref_[j][i] * up if 3 <= j < 3 + nl else 0) for j in rw], 1)
        c_ = np.tile(cc[rw], (len(i), 1))
        if ends:                # 两头再补一截往下的边，看得出领尖的厚度
            dn = lambda e: np.stack([rows[j][e] - (ref_[j][e] * 0.0045 if 3 <= j < 3 + nl else 0) for j in rw])
            Q = np.concatenate([dn(i[0])[None], Q, dn(i[-1])[None]])
            c_ = np.concatenate([c_[:1] * 0.6, c_, c_[-1:] * 0.6])
            i = np.r_[i[0], i, i[-1]]
        w = Q.shape[1]
        G = unit(np.cross(np.gradient(Q, axis=0), np.gradient(Q, axis=1)))
        j = max(a for a, r in enumerate(rw) if 3 <= r < 3 + nl)
        if np.einsum('ij,ij->', G[:, j], ref_[rw[j]][i]) < 0:
            G = -G
        if ends:
            G[0], G[-1] = G[1], G[-2]
        return g.grid(Q, G, np.repeat(W[i][:, None], w, 1), region, c_)
    pick = lambda k: np.linspace(0, n - 1, k).round().astype(int)
    e = 2 + nl
    return mesh(np.arange(n), list(range(len(rows)))), mesh(pick(n2), [1, 2, 2 + (nl + 1) // 2, e], False, up[0]), mesh(pick(n3), [2, e], False, up[1])


def body_w(b, P):
    """某个位置上身体的骨骼权重（腰、手腕这些带子用，几层布一起动）"""
    S = b.suit(1)
    return cl.interp(S.pr, S.W, P, 5)


def skin_n(b, P):
    """袖口：离手臂轴的方向"""
    c = {}
    for s in 'lr':
        t, ax = o.polyline(P, [b.J[f'{q}_{s}'] for q in ('upperarm', 'lowerarm', 'hand')])
        c[s] = unit(P - ax)
    return np.where(P[:, :1] > 0, c['l'], c['r'])


def cuffs(k, t0, t1, r0, r1, region, n=36, lap=0.05, grow=0.001, **kw):
    """两只罗纹袖口：手臂坐标 t0..t1，半径 r0..r1。lap / grow：每远一档往袖子里多伸多少、半径多大"""
    b = k.b
    for s in 'lr':
        a, w = b.J[f'lowerarm_{s}'], b.J[f'hand_{s}']
        d = unit(w - a)
        x = unit(np.cross(d, [0, 0, 1.0]))
        y = np.cross(d, x)
        for lv, lst, m in ((0, k.near, n), (1, k.mid, 12), (2, k.far, 6)):
            th = np.linspace(0, 2 * np.pi, m + 1)[:-1]
            R = x * np.cos(th)[:, None] + y * np.sin(th)[:, None]
            P0, P1 = a + (w - a) * (t0 - 1 - lap * lv) + R * (r0 + grow * lv), a + (w - a) * (t1 - 1) + R * r1
            lst.append(ribbed(P0, P1, R, body_w(b, P0), body_w(b, P1), region, closed=True, level=lv, **kw))


def sleeve_ends(b, F, V):
    """两只袖口：(左右, 边界环, 圆心, 前臂方向)"""
    for lp in g.loops(F):
        c = V[lp].mean(0)
        if len(lp) >= 4 and abs(c[0]) > 0.18 and np.ptp(V[lp][:, 0]) < 0.2 and c[1] < 1.3:
            s = 'l' if c[0] > 0 else 'r'
            yield s, lp, c, unit(b.J[f'hand_{s}'] - b.J[f'lowerarm_{s}'])


def centre_cuffs(b, pc, k=0.6, L=0.12):
    """袖口往手腕中间挪一点（模拟完是搭在手腕一侧的），里面才放得下衬衫袖"""
    r = pc.copy()
    r.V = pc.V.copy()
    for s, lp, c, d in sleeve_ends(b, pc.F, pc.V):
        a = b.J[f'lowerarm_{s}']
        off = a + d * ((c - a) @ d) - c
        u = (pc.V - c) @ d
        m = (pc.X['arm'] > 0.6) & (pc.V[:, 0] * c[0] > 0)
        r.V += (off * k)[None] * (sstep(-L, 0, u) * m)[:, None]
    return r


def shirt_cuffs(b, c, lst, region, show=0.012, gap=0.0045, n=0, C=1.0):
    """外套袖口里露出来的一截衬衫袖：照着外套袖口（c 是那一档的外套）往里缩一圈，夹在袖子和手腕中间。n = 0 直接用袖口的点"""
    S = b.suit(1)
    for s, lp, o_, d in sleeve_ends(b, c.F, c.V):
        P, W = c.V[lp], c.W[lp]
        if n:
            P, W = (q[:-1] for q in resample(np.r_[P, P[:1]], n + 1, np.r_[W, W[:1]]))
            P = smooth_curve(P, 3, True)
        rad = lambda V: (V - o_) - ((V - o_) @ d)[:, None] * d
        q = rad(P)
        r = np.linalg.norm(q, axis=1)
        R = q / r[:, None]
        m = S.W[:, [h.BI[f'lowerarm_{s}'], h.BI[f'hand_{s}']]].sum(1) > 0.8
        B = S.pr[m]
        B = B[np.abs((B - o_) @ d - show / 2) < 0.012]
        w_ = rad(B)
        wr = np.array([np.max(np.where(np.einsum('ij,j->i', unit(w_), e) > 0.9, w_ @ e, 0)) for e in R])       # 手腕在这个方向上有多粗
        rr = np.maximum(r - gap, wr + 0.0025)
        hi, lo = o_ + R * np.minimum(rr, r - 0.002)[:, None] - d * (0.016 if n else 0.004), o_ + R * rr[:, None] + d * show
        ed = o_ + R * (rr - 0.002)[:, None] + d * (show - 0.0008)
        Q = np.stack([hi, lo - d * 0.0012, lo + d * 0.0006, ed - d * 0.007], 1) if n else np.stack([hi, lo], 1)
        N = np.stack([R, R, unit(R * 0.5 + d), -R], 1) if n else np.stack([R, R], 1)
        c_ = np.array([0.55, 1.0, 0.92, 0.45]) if n else np.array([0.7, 1.0])
        lst.append(g.grid(Q, N, np.repeat(W[:, None], Q.shape[1], 1), region, np.tile(c_ * C, (len(Q), 1)), wrap=True))


def outer(P):
    """绕身体的曲线（从左前经背后到右前）朝外的水平方向"""
    t = tangent(P)
    q = np.cross(t, UP)
    return unit(q * np.array([1, 0, 1]))


def denim(k, pc, top_y, tris=3150, m=880, f=190, region=BOT):
    """牛仔裤：后袋、后裆缝、侧缝、裤脚。top_y 以上被上衣盖住，不要"""
    pc = soften(tidy(pc), 0, [((0, 0.83, z), 0.075, 12) for z in (-0.04, 0.03)])
    q = pc.keep_neg(pc.V[:, 1] - top_y)
    c = fine(q, tris)
    c = groove(c, lambda c: c.X['mx'], lambda c: (c.X['my'] > 0.80) & (np.abs(c.X['mx']) < 0.05) & (c.X['mz'] < 0.02), w=0.004, depth=0.002, C=0.55)
    k.near.append(to_part(c, region))
    for sx in (1, -1):
        x, y = 0.079 * sx, 0.924
        pl = [(x - 0.064, y), (x + 0.064, y), (x + 0.060, y - 0.118), (x, y - 0.146), (x - 0.060, y - 0.118)]
        k.add(applique(c, pl, lambda c: c.X['mz'] < 0.0, region, 0.0028, 0.98, 0.42), mid=False)
    for lp in g.loops(c.F)[:6]:
        if c.V[lp][:, 1].mean() < 0.3 and len(lp) > 8:
            k.near.append(rim(c, lp, region, 24))
    q = q.keep_neg(q.V[:, 1] - top_y + 0.02)
    k.mid.append(to_part(fine(q, m, bw=1.5), region))
    k.far.append(to_part(fine(q, f, bw=0.8), region))
    return c


def m_jacket(b=None):
    """主角：敞开的拉链夹克（立领、罗纹袖口和下摆）+ 圆领短袖 + 牛仔裤 + 运动鞋"""
    b = b or body('m')
    k = Kit(b)
    s = k.shoes('sneaker')
    jn = once('h_jeans', lambda: pants(b, s, slack=1.05, thigh=1.03, bend=0.8, shrink=-0.05, friction=30, selfcol=True))
    te = once('h_jtee', lambda: o.top(b, start=2, ease=0.009, sleeve=0.45, hem=-0.055, straight=0.9, sim=dict(col=jn, bend=0.3, shrink=-0.01)))
    ti = te.keep_neg(te.X['arm'] - 0.3)
    y0, y1, a0 = 0.975, 0.915, 0.475
    top_, bot = hoop([jn.V, ti.V], y0, 0.012, a=a0, flare=0.012), hoop([jn.V, ti.V], y1, 0.009, a=a0 * 0.97, flare=0.010)

    open_ = lambda y: np.interp(y, [0.9, 1.25, 1.44], [0.076, 0.064, 0.050])

    def front(P, J):
        return np.where(P[:, 2] > 0.03, open_(P[:, 1]) - np.abs(P[:, 0]), -1.0)

    def make():
        pc = cut(b, 1, 1.80, 0.041, dict(front=-0.002, side=0.030, back=0.004, r=0.13), front, edge=0.0125, ease=0.018, sease=0.008, alen=0.032, blen=0.035, yhem=y0,
                 bw=lambda P: 1 - 0.8 * sstep(0.14, 0.08, np.abs(P[:, 0])) * (P[:, 2] > 0.03),
                 sleeve_r=lambda t: np.interp(t, [0.3, 1.0, 1.8], [0.069, 0.063, 0.055]))
        return sew(b, pc, 1, [jn, ti], top_, cuff=0.041, alen=0.032, frames=42, bend=2.0, shrink=-0.02, selfcol=True)
    jk = once('h_jacket', make)
    jk = tidy(jk, fix=dict(h=top_(np.linspace(0, 1, 181))))
    x, y, z = np.abs(jk.X['g0x']), jk.X['g0y'], jk.X['g0z']
    jk = flatten(jk, (z > 0.02) * (jk.X['arm'] < 0.4) * (1.6 - np.hypot((x - 0.122) / 0.045, (y - 1.07) / 0.085)) * 1.5, 40)
    jk = soften(jk, 0, [((sx * 0.178, 1.30, z), 0.085, 10) for sx in (1, -1) for z in (-0.05, 0.02, 0.07)] + wrists(b, 1.74, 0.075, 7))
    jacket_body(k, jk, top_, bot, open_)
    # 内搭：只留敞开处、领口、下摆露出来的部分
    fr = {('l' if jk.V[lp][:, 0].mean() > 0 else 'r'): jk.V[lp] for lp, q in pieces(jk) if q == 'f'}
    xe = lambda q, y: np.interp(y, *(lambda v: (v[:, 1], v[:, 0]))(fr[q][np.argsort(fr[q][:, 1])]))
    ti = g.relax(ti)
    nk = cl.geo_dist(ti.V, ti.F, np.isin(np.arange(len(ti.V)), g.loop_near(dict(V=ti.V, F=ti.F), b.J['neck_01'])), 0.1)
    x, y = ti.V[:, 0], ti.V[:, 1]
    op = np.where(ti.V[:, 2] > 0.02, np.maximum(x - xe('l', y), xe('r', y) - x) - 0.035, 1.0)
    ti = ti.keep_neg(np.minimum(np.minimum(op, y - (y1 + 0.03)), nk - 0.035))
    ti.X['e'] = np.zeros(len(ti.V))
    for kk in ('g0x', 'g0y', 'g0z'):
        ti.X[kk] = ti.X['py']
    c = fine(ti, 720)
    k.near += [to_part(c, ACC), rim(c, g.loop_near(dict(V=c.V, F=c.F), b.J['neck_01']), ACC, 30, RIB, RIBC), rim(c, g.loop_near(dict(V=c.V, F=c.F), np.array([0, 0.87, 0])), ACC, 38)]
    low = lambda d: lambda c: d * np.interp(c.V[:, 1], [y1 + 0.02, y1 + 0.10, 1.32, 1.42], [1, 0, 0, 0.8])         # 下摆和领口往外让，胸口不动
    k.mid.append(to_part(puff(fine(ti, 280, bw=1.5), low(0.004)), ACC))
    k.far.append(to_part(puff(fine(ti, 64, bw=0.8), low(0.007)), ACC))
    denim(k, jn, 0.925)
    k.hands(1.87, 2150, 420, 80)
    return k


def jacket_body(k, jk, top_, bot, open_, tris=5150):
    """夹克本体：缝线、背褶、口袋、立领、拉链、罗纹"""
    b = k.b
    c = fine(jk, tris)
    yoke = lambda c: c.X['my'] - (1.382 + 0.35 * c.X['mx'] ** 2)
    back = lambda c: (c.X['mz'] < 0.035) & (np.abs(c.X['mx']) < 0.185) & (c.X['arm'] < 0.75)
    hole = lambda c: (np.abs(c.X['mx']) - 0.183) * 0.99 - (c.X['my'] - 1.455) * 0.13
    c = groove(c, hole, lambda c: (c.X['my'] > 1.24) & (np.abs(c.X['mx']) > 0.1), w=0.005, depth=0.002, C=0.6)
    c = groove(c, yoke, back, w=0.005, depth=0.0015, C=0.5, step=0.0022)
    c = groove(c, lambda c: c.X['mx'], lambda c: (c.X['mz'] < -0.02) & (yoke(c) < 0.0012), w=lambda c: np.interp(c.X['my'], [0.93, 1.0, 1.16, 1.385], [0.005, 0.009, 0.012, 0.004]),
               depth=lambda c: np.interp(c.X['my'], [0.93, 1.0, 1.16, 1.385], [0.003, 0.007, 0.009, 0.003]), C=0.5)
    k.near.append(to_part(c, TOP))
    k.last = c
    k.mid.append(to_part(puff(fine(jk, 1100, bw=1.5), 0.002), TOP))
    k.far.append(to_part(puff(fine(jk, 220, bw=0.8), 0.006), TOP))
    # 插袋
    fr = lambda c: (c.X['mz'] > 0.02) & (c.X['arm'] < 0.4)
    for sx in (1, -1):
        welt(k, c, np.array([0.122 * sx, 1.07]), (-0.30 * sx, 0.95), fr, TOP, 0.135)
    # 立领
    run = {q + ('l' if c.V[lp][:, 0].mean() > 0 else 'r') if q == 'f' else q: lp for lp, q in pieces(jk, c.F, c.V)}
    nk = run['n']
    nk = nk if c.V[nk[0], 0] > c.V[nk[-1], 0] else nk[::-1]
    P, W = resample(smooth_curve(c.V[nk], 10), 37, c.W[nk])
    O = outer(P)
    q = np.linspace(-1, 1, len(P))
    e = np.minimum(1 - np.abs(q), 0.05) / 0.05
    ht = (0.046 - 0.004 * q ** 2) * (1 - 0.18 * (1 - e) ** 2)
    ln = 0.001 + 0.011 * np.abs(q) ** 3
    pr = np.stack([np.stack(z, -1) for z in ((0 * q - 0.006, 0 * q + 0.0026), (ht * 0.12, 0 * q + 0.004), (ht * 0.6, 0.0042 + ln * 0.6), (ht - 0.002, 0.0030 + ln), (ht, 0.0003 + ln), (ht - 0.002, ln - 0.0026), (ht * 0.4, ln * 0.4 - 0.003), (0 * q - 0.006, 0 * q - 0.003))], 1)
    U = np.tile(UP, (len(P), 1))
    k.near.append(sweep(P, O, U, W, pr, TOP, [0.55, 0.92, 1.0, 1.0, 0.95, 0.8, 0.7, 0.5], caps=True))
    for lst, n in ((k.mid, 11), (k.far, 6)):
        i = np.linspace(0, len(P) - 1, n).round().astype(int)
        lst.append(sweep(P[i], O[i], U[i], W[i], pr[i][:, [0, 2, 4]] if n > 6 else pr[i][:, [0, 4]], TOP, 0.92))
    # 罗纹下摆
    for lv, lst, n in ((0, k.near, 121), (1, k.mid, 25), (2, k.far, 11)):
        u = np.linspace(0, 1, n)
        P0, P1 = top_(u) + UP * (0.004 + 0.008 * lv), bot(u) + outer(bot(u)) * 0.002 * lv
        lst.append(ribbed(P0, P1, outer(P0), body_w(b, P0), body_w(b, P1), TOP, lift=0.0045, plain=4, level=lv))
    cuffs(k, 1.785, 2.03, 0.0405, 0.0365, TOP)
    # 前襟折边 + 拉链（从领尖一直到下摆）
    for sd, sx in (('l', 1), ('r', -1)):
        lp = run['f' + sd]
        lp = lp if (c.V[lp[0], 1] > c.V[lp[-1], 1]) == (sx > 0) else lp[::-1]
        q = c.sub((fr(c) & (c.X['mx'] * sx > 0))[c.F].all(1))
        q, r = slit(q, np.abs(q.X['mx']) - open_(q.X['my']) - 0.021)
        k.near.append(raise_(side(q, r), TOP, 0.0016, 1.0, 0.5))
        V, N, W2 = resample(smooth_curve(c.V[lp], 3), 25, nor(c)[lp], c.W[lp])
        N = unit(N)
        D = unit(np.cross(N, tangent(V)))
        k.near.append(sweep(V, N, D, W2, [(0.0012, 0.0016), (-0.0012, 0.0), (0.0006, -0.0022), (0.022, -0.0024)], TOP, [1.0, 0.8, 0.6, 0.45]))
        i0 = 0 if sx > 0 else -1
        ct = P[i0] + O[i0] * (0.0004 + ln[i0]) + UP * (ht[i0] - 0.003)
        lo_ = np.stack([top_(np.array([0.0 if sx > 0 else 1.0]))[0], bot(np.array([0.0 if sx > 0 else 1.0]))[0]])
        lw = body_w(b, lo_)
        up_ = (np.stack([ct, P[i0]]), np.stack([O[i0], O[i0]]), np.stack([W[i0], W[i0]]))
        if sx > 0:
            pth = [np.concatenate([up_[0], V[1:-1], lo_]), np.concatenate([up_[1], N[1:-1], outer(bot(np.linspace(0, 1, 60)))[[0, 0]]]), np.concatenate([up_[2], W2[1:-1], lw])]
        else:
            pth = [np.concatenate([lo_[::-1], V[1:-1], up_[0][::-1]]), np.concatenate([outer(bot(np.linspace(0, 1, 60)))[[-1, -1]], N[1:-1], up_[1]]), np.concatenate([lw[::-1], W2[1:-1], up_[2]])]
        Z, zn, zw = resample(smooth_curve(pth[0], 2), 76, pth[1], pth[2])
        zn = unit(smooth_curve(zn, 4))
        zd = unit(np.cross(zn, tangent(Z)))
        tc = np.where(np.arange(76) % 2 == 0, 1.0, 0.42)[:, None] * np.array([0.8, 1.0, 0.8])
        k.near.append(sweep(Z, zn, zd, zw, [(0.0015, 0.0022), (-0.0045, 0.0006), (0.0015, -0.0016)], METAL, tc))


# ---------- 西装 ----------
def arc(P):
    """曲线上每个点离两头的弧长（取近的那头）"""
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    return np.minimum(s, s[-1] - s)


def mixdir(t, ts, ds):
    """方向沿弧长插值"""
    ds = np.asarray(ds, float)
    return unit(np.stack([np.interp(t, ts, ds[..., i]) for i in range(3)], 1))


def even(P):
    """左右对称（从左前绕到右前的曲线）"""
    return (P + P[::-1] * np.array([-1, 1, 1])) / 2


def girth(rows, c=(0, 0.012)):
    """几条绕脖子的曲线合起来的外半径 R(方向)，给外面一层领子让位置"""
    Q = np.concatenate(rows)
    th, r = np.arctan2(Q[:, 0] - c[0], Q[:, 2] - c[1]), np.hypot(Q[:, 0] - c[0], Q[:, 2] - c[1])
    ph = np.linspace(-np.pi, np.pi, 73)
    R = np.array([max(r[np.abs(np.angle(np.exp(1j * (th - p)))) < 0.14], default=0) for p in ph])
    return lambda P: np.interp(np.arctan2(P[:, 0] - c[0], P[:, 2] - c[1]), ph, R)


def shirt_neck(b, side=0.042, front=0.016, back=0.012, ease=0.008):
    """贴身的衬衫壳（不模拟，只用领口和前胸），以及从左前绕到右前的领口线"""
    s = cut(b, 4, 0.1, 0.02, dict(front=front, side=side, back=back), None, edge=0.012, ease=ease, straight=0.2)
    s.X['e'] = np.array([' nfhs'.index(q) for q in edges(s)], float)
    lp = g.loop_near(dict(V=s.V, F=s.F), b.J['neck_01'])
    P = smooth_curve(s.V[lp], 8, True)
    i0 = int(np.argmin(np.where(P[:, 2] > 0.04, np.abs(P[:, 0]), 9)))
    P, W = np.roll(P, -i0, 0), np.roll(s.W[lp], -i0, 0)
    if P[4, 0] < 0:
        P, W = np.roll(P[::-1], 1, 0), np.roll(W[::-1], 1, 0)
    return s, np.r_[P, P[:1]], np.r_[W, W[:1]]


def shirt_collar(k, sh_, P, W, region=ACC, C=1.0, gap=0.005, point=(0.040, -0.052), n=41, h=(0.026, 0.030, 0.034), low=0.007, lift=0.004, clear=0.0, up=(0.001, 0.004)):
    """衬衫翻领：gap 前面两个领尖之间的半宽，point 领尖相对领口前中的位置，low 后面领面盖过领口线多少，clear 领面外沿至少离衣服多远"""
    m = np.abs(P[:, 0]) > gap * 0.9
    m |= P[:, 2] < 0.04
    P, W = resample(P[m], n, W[m])
    P = even(P)
    P[0, 0], P[-1, 0] = gap, -gap
    t, sx = arc(P), np.where(np.arange(n) < n / 2, 1.0, -1.0)
    O = unit((P - np.array([0, 0, 0.012])) * np.array([1, 0, 1]))
    inw = np.interp(t, [0, 0.05, 0.10, 0.2], [-0.001, 0.003, 0.011, 0.005])
    Fo = P + UP * np.interp(t, [0, 0.05, 0.12], h)[:, None] - O * inw[:, None]
    pt = np.array([point[0], point[1], 0.0])
    d = mixdir(t, [0, 0.03, 0.06, 0.10], [unit(pt), unit(np.array([0.030, -0.048, 0])), unit(np.array([0.030, -0.030, 0])), unit(np.array([0.020, -0.016, 0]))])
    d[:, 0] *= sx
    L = np.interp(t, [0, 0.03, 0.06, 0.10], [np.hypot(*point), np.hypot(*point) * 0.76, 0.036, 0.018])
    E, NE = drop(bvh(sh_), P + d * L[:, None] + O * 0.004)
    w = sstep(0.07, 0.12, t)[:, None]           # 前面贴着胸口，侧面和后面竖着贴在领座外面
    NE = unit(unit(NE + O * 0.3) * (1 - w) + (O + UP * 0.25) * w)
    E = smooth_curve(E * (1 - w) + (P + O * 0.0045 - UP * low) * w, 3) + NE * lift * (1 - 0.6 * w)
    if clear:
        q, nq = drop(bvh(sh_), E)
        E = E + smooth_curve(nq * np.maximum(clear - np.einsum('ij,ij->i', E - q, nq), 0)[:, None], 3)
    a_ = Fo + O * 0.0028 - UP * 0.004
    mid = (a_ + E) / 2 + unit(NE + O) * (0.004 - 0.0025 * w)
    r = turn_collar(P, Fo, [(a_, O), (mid, unit(NE + O)), (E, NE)], W, region, C, thick=0.0015, up=up)
    for lst, q in zip((k.near, k.mid, k.far), r):
        lst.append(q)
    return girth([mid[(P[:, 2] < 0.05)], a_[(P[:, 2] < 0.05)], P[P[:, 2] < 0.05] + O[P[:, 2] < 0.05] * 0.0045])


def necktie(k, shirts, top_y=1.479, C=0.18, y1=1.066, region=ACC):
    """领带：领结 + 越往下越宽的带子，跨在胸口上，不陷进胸肌中间。shirts：近中远三档的衬衫前片，每一档单独量，减面以后也不会被衬衫盖住"""
    b = k.b

    def sheet(T, ys, ws, bulge, base, cc, nu, pw=2, clear=0.0015):
        u = np.linspace(-1, 1, nu)
        hit = lambda x, y: drop(T, np.stack([x, np.minimum(y, 1.435), 0 * x], 1), np.tile([0, 0, -1.0], (len(x), 1)))[0][:, 2]
        z = np.array([hit(np.linspace(-w / 2, w / 2, 7), np.full(7, y)).max() for y, w in zip(ys, ws)])
        z = smooth_curve(np.stack([ys, z], 1), 6)[:, 1] + base
        dome = np.asarray(bulge)[:, None] * (1 - np.abs(u) ** pw)
        v9 = np.linspace(-1, 1, 9)
        for _ in range(3):              # 两排之间也量：衬衫鼓起来的地方把上下两排一起往外推
            need = np.zeros(len(ys))
            for i in range(len(ys) - 1):
                for f in (0.0, 0.25, 0.5, 0.75, 1.0):
                    m_ = lambda q: q[i] * (1 - f) + q[i + 1] * f
                    d = (hit(v9 * m_(ws) / 2, np.full(9, m_(ys))) + clear - np.interp(v9, u, m_(dome)) - m_(z)).max()
                    need[i:i + 2] = np.maximum(need[i:i + 2], d)
            z = z + need
        Q = np.stack([np.stack([u * w / 2, np.full(nu, y), zz + d], 1) for y, w, zz, d in zip(ys, ws, z, dome)])
        G = np.cross(np.gradient(Q, axis=0), np.gradient(Q, axis=1))
        G = unit(G * np.sign(G[..., 2:].sum()))
        G[:, 0] = unit(G[:, 0] + [-0.8, 0, 0])
        G[:, -1] = unit(G[:, -1] + [0.8, 0, 0])
        W = body_w(b, Q.reshape(-1, 3)).reshape(len(ys), nu, -1)
        c = np.asarray(cc)[:, None] * np.where(np.abs(u) > 0.9, 0.75, 1.0)
        return g.grid(Q, G, W, region, c * C)
    kb = top_y - 0.052
    wide = lambda y: np.interp(y, [1.05, 1.12, 1.28, kb], [0.084, 0.078, 0.056, 0.031])
    T = [bvh(q) for q in shirts]
    # 近：带子 + 立体的领结；中：少几排；远：领结和带子连成一条
    ys = np.linspace(kb + 0.004, y1, 18)
    k.near.append(sheet(T[0], ys, wide(ys), np.full(18, 0.004), 0.0022 * np.interp(ys, [y1, y1 + 0.05], [0.2, 1.0]), np.interp(ys, [kb - 0.05, kb - 0.01, kb + 0.004], [1.0, 0.85, 0.6]), 7, clear=0.0005))
    ys = np.linspace(kb + 0.004, y1, 7)
    k.mid.append(sheet(T[1], ys, wide(ys), np.full(7, 0.003), 0.0, np.r_[0.75, np.ones(6)], 3, clear=0.003))
    for i, lst, m, nu in ((0, k.near, 6, 7), (1, k.mid, 3, 3)):
        yk = np.linspace(top_y, kb, m)
        v = np.linspace(0, 1, m)
        lst.append(sheet(T[i], yk, np.interp(v, [0, 0.3, 1], [0.034, 0.043, 0.028]), np.interp(v, [0, 0.3, 1], [0.010, 0.0165, 0.012]), 0.003, np.interp(v, [0, 0.2, 0.9, 1], [0.85, 1.05, 1.0, 0.7]), nu, 2.6))
    ys = np.array([top_y, kb + 0.004, 1.32, 1.20, 1.09])
    k.far.append(sheet(T[2], ys, np.array([0.040, 0.036, 0.050, 0.060, 0.022]), np.full(5, 0.002), 0.0, np.ones(5), 3, clear=0.005))


def pressed(b, shoe):
    """烫过裤线的长裤（西装和警服共用一次模拟）"""
    return once('h_suit_pants', lambda: pants(b, shoe, knee=0.062, hem=0.062, slack=1.02, thigh=1.005, creased=0.016, bend=4.0, shrink=-0.01, friction=15, selfcol=True))


def seam_strip(c, w=0.0065):
    """裤腿外侧缝上的一条布：沿缝切下来好换颜色。返回 (其余, 那一条)"""
    dx, dz = lambda c: (c.X['mx'] - c.X['ox']) * np.sign(c.X['ox']), lambda c: c.X['mz'] - c.X['oz']
    f = lambda c: np.arctan2(dz(c), dx(c)) * np.hypot(dx(c), dz(c))        # 离外侧缝的弧长
    act = lambda c: (np.abs(f(c)) < 0.05) & (dx(c) > 0.02)
    for q in (1, -1):
        c, _ = slit(c, f(c) - q * w, act(c))
    m = act(c)[c.F].all(1) & (np.abs(f(c)[c.F].mean(1)) < w)
    return c.sub(~m), c.sub(m)


def plain_laces(k):
    """鞋带跟鞋面一个颜色（点缀色留给衬衫）"""
    for q in (k.near, k.mid, k.far):
        m = q[0]['R'] == ACC
        q[0]['R'][m], q[0]['C'][m] = SHOE, 0.55


def slacks(k, pc, top_y, tris=2500, m=800, f=180, region=BOT, hems=True, stripe=None, sew_=None):
    """西裤：前后裤线、裤脚。top_y(V)：每个位置留到多高，再往上被外套盖住；stripe：外侧缝嵌条的区域；sew_(c)：近档再加别的缝线"""
    ax = lambda c: c.X['mx'] - c.X['ox']
    pc = soften(tidy(pc), 0, [((0, 0.83, z), 0.075, 12) for z in (-0.04, 0.03)])
    q = pc.keep_neg(pc.V[:, 1] - top_y(pc.V))
    for lst, n in ((k.near, tris), (k.mid, m)):
        c = fine(q, n, bw=3.0 if n == tris else 1.5, extra=('ox', 'oz'))
        for zz in (1, -1):
            c = crease(c, ax, lambda c: ((c.X['mz'] - c.X['oz']) * zz > 0.02) & (np.abs(ax(c)) < 0.05) & (c.X['my'] < (0.86 if zz > 0 else 0.74)), 0.004 if n == tris else 0.005)
        if n == tris:
            r = c = sew_(c) if sew_ else c
        if stripe is not None:
            c, q_ = seam_strip(c)
            lst.append(to_part(q_, stripe))
        lst.append(to_part(c, region))
    if hems:
        for lp in g.loops(r.F):
            if r.V[lp][:, 1].mean() < 0.3 and len(lp) > 8:
                k.near.append(rim(r, lp, region, 24))
    k.far.append(to_part(fine(q, f, bw=0.8), region))
    return r


def m_suit(b=None):
    """西装：两粒扣平驳领外套 + 衬衫领带 + 烫过裤线的西裤 + 皮鞋"""
    b = b or body('m')
    k = Layers(b)
    s = k.shoes('leather')
    plain_laces(k)
    tr = pressed(b, s)
    vee = lambda y: np.interp(y, [1.055, 1.07, 1.09, 1.25, 1.44, 1.52], [-0.02, 0.0, 0.006, 0.037, 0.068, 0.078])
    # 左前片的边：第二粒扣以下圆着往旁边斜开
    away = lambda y: np.interp(y, [0.75, 0.785, 0.788, 0.793, 0.800, 0.810, 0.825, 0.845, 0.870, 0.895, 0.920, 0.945, 0.96], [0.16, 0.078, 0.063, 0.051, 0.042, 0.033, 0.024, 0.015, 0.007, 0.001, -0.007, -0.018, -0.02])

    def front(P, J):
        return np.where(P[:, 2] > 0.03, np.maximum(vee(P[:, 1]), away(P[:, 1])) - np.abs(P[:, 0]), -1.0)

    def make():
        pc = cut(b, 3, 1.905, -0.045, dict(front=-0.02, side=0.046, back=0.010, r=0.13), front, edge=0.0125, ease=0.019, nease=0.012, sease=0.005, straight=0.35,
                 sleeve_r=lambda t: np.interp(t, [0.3, 1.0, 1.95], [0.066, 0.058, 0.046]), alen=0.010, skirt=(0.785, 0.04), pad={}, pit=14, fill=True)
        S1 = b.suit(1)
        t_ = b.coords(S1.seq[3], S1.W, b.Js[3])['t']

        def under(P, J):        # 衬衫、领带、垫肩的厚度
            tie = (P[:, 2] > 0.05) * sstep(0.085, 0.03, np.abs(P[:, 0])) * sstep(0.98, 1.04, P[:, 1]) * sstep(1.40, 1.25, P[:, 1])
            return pads(P + h.vnormals(P, S1.F) * (0.006 + 0.009 * tie + 0.005 * sstep(1.0, 1.7, t_))[:, None], J)
        r = sew(b, pc, 3, [tr], None, cuff=0, still=True, frames=28, bend=1.6, shrink=-0.010, tension=22, mass=0.4, under=under)
        return repose(b, r, 3)
    jk = once('h_suit_jacket', make)
    jk = soften(tidy(jk), 0, [((sx * 0.172, 1.31, z), 0.07, 14) for sx in (1, -1) for z in (-0.06, 0.0, 0.06)])
    jk = centre_cuffs(b, jk)
    # 衬衫：领口、前胸、袖口
    sh_, P, W = shirt_neck(b)
    suit_body(k, jk, vee, away, shirt_collar(k, sh_, P, W))
    v = []
    for n, side_, low, back_ in ((260, 0.032, 1.035, 0.0), (70, 0.024, 1.100, -0.001), (18, 0.022, 1.150, -0.004)):        # 中远档下半截被领带挡住，不要；胸口往里让
        x, y, z = sh_.V.T
        q = sh_.keep_neg(np.where(z > 0.02, np.maximum(np.abs(x) - np.maximum(vee(y), 0.012) - side_, low - y), 1.0))
        v.append(puff(fine(q.sub(q.V[q.F][:, :, 2].min(1) > 0.02), n, bw=1.0), lambda c: back_ - (back_ - 0.002 * (n < 99)) * sstep(1.36, 1.42, c.V[:, 1])))
    for lst, q in zip((k.near, k.mid, k.far), v):
        lst.append(to_part(q, ACC))
    necktie(k, [sh_] + v[1:])
    slacks(k, tr, lambda V: 0.81 + 0.125 * (V[:, 2] > 0.03) * sstep(0.15, 0.10, np.abs(V[:, 0])))
    k.hands(1.95, 2100, 420, 80)
    return k


def suit_body(k, jk, vee, away, neck_r, tris=5200):
    """西装外套本体：缝线、驳头、领子、门襟、口袋、扣子、开衩"""
    b = k.b
    ft = lambda c: (c.X['mz'] > 0.0) & (c.X['arm'] < 0.5)
    bk = lambda c: (c.X['mz'] < 0.0) & (c.X['arm'] < 0.5)
    c = fine(jk, tris)
    hole = lambda c: (np.abs(c.X['mx']) - 0.186) * 0.99 - (c.X['my'] - 1.455) * 0.13
    c = groove(c, hole, lambda c: (c.X['my'] > 1.27) & (np.abs(c.X['mx']) > 0.1), w=0.004, depth=0.0016, C=0.62)
    # 背中缝，下面一截是开衩（左片压右片）
    y_ = lambda c, a, b_: np.interp(c.V[:, 1], [0.95, 0.965], [a, b_])
    c = groove(c, lambda c: c.V[:, 0], bk, w=0.0035, depth=lambda c: y_(c, 0.003, 0.0012), C=lambda c: y_(c, 0.32, 0.62), step=lambda c: y_(c, 0.0035, 0.0))
    c = groove(c, lambda c: np.abs(c.X['mx']) - np.interp(c.X['my'], [0.785, 1.05, 1.30], [0.112, 0.088, 0.128]), lambda c: bk(c) & (c.X['my'] < 1.33), w=0.0035, depth=0.001, C=0.7)
    # 门襟：左片压右片，上端顺着驳头的翻折线斜过去
    c = groove(c, lambda c: c.X['mx'] - np.interp(c.X['my'], [0.895, 0.945, 1.058, 1.094], [0.0, -0.018, -0.018, 0.010]), lambda c: ft(c) & (c.X['mz'] > 0.03) & (c.X['my'] < 1.085),
               w=0.0022, depth=0.0012, C=0.4, step=0.003)
    c.X['su'] = np.arctan2(c.X['mx'], c.X['mz'] - 0.02) * 0.16
    k.near.append(to_part(c, TOP))
    pit = lambda n: [((sx * 0.165, 1.285, 0.0), 0.12, n) for sx in (1, -1)]         # 腋下的碎褶减面后会成缺口，先抹平
    cm = puff(fine(soften(jk, 3, pit(20)), 1000, bw=1.5), 0.002)
    k.mid.append(to_part(cm, TOP))
    cf = puff(fine(soften(jk, 14, pit(40)), 280, bw=0.8), 0.005)
    k.far.append(to_part(cf, TOP))
    for q, lst, n in ((c, k.near, 24), (cm, k.mid, 0), (cf, k.far, 0)):
        shirt_cuffs(b, q, lst, ACC, n=n)
    # 驳头：裁片坐标里的多边形，靠翻折线的地方鼓起来
    for sx in (1, -1):
        pl = [(-0.03 * sx, 1.064), (0.002 * sx, 1.064), (0.080 * sx, 1.190), (0.143 * sx, 1.392), (0.020 * sx, 1.470)]
        roll = lambda q: (0.0042 if sx > 0 else 0.0036) + 0.005 * np.exp(-np.maximum(np.abs(q.X['mx']) - vee(q.X['my']), 0) / 0.016) * sstep(1.06, 1.12, q.X['my'])
        for lst, q_, lf in ((k.near, c, roll), (k.mid, cm, 0.007)):
            hf = q_.sub(ft(q_)[q_.F].all(1))
            hf, r = slit(hf, -hf.X['mx'] * sx - 1e-4)
            lst.append(applique(side(hf, r), pl, lambda c: np.ones(len(c.V), bool), TOP, lf, 1.0, 0.5, bevel=0.0015))
    # 手巾袋、两个有盖的口袋
    k.add(applique(c, [(0.095, 1.268), (0.170, 1.284), (0.168, 1.306), (0.093, 1.290)], ft, TOP, 0.0022, 1.0, 0.5), mid=False)
    for sx in (1, -1):
        pl = [(0.072 * sx, 0.972), (0.206 * sx, 0.962), (0.206 * sx, 0.912), (0.072 * sx, 0.920)]
        k.add(applique(c, pl, lambda c: (c.X['arm'] < 0.5) & (np.abs(c.X['su']) < 0.32), TOP, lambda q: 0.0025 + 0.0022 * sstep(0.955, 0.925, q.X['my']), 1.0, 0.42, uv=('su', 'my')), mid=False)      # su 在背后正中会跳变，那里不能要
    # 扣子
    fr = c.sub((ft(c) & (c.X['mz'] > 0.03))[c.F].all(1))
    src = (fr.V, fr.F, nor(fr), fr.W)
    for y in (1.056, 0.952):
        k.near.append(g.disc(src, (0.0, y), 0.0095, TRIM, 0.0068, seg=10, C=0.9))
        k.mid.append(g.disc(src, (0.0, y), 0.011, TRIM, 0.011, seg=6, C=0.9))
    ar = c.sub(((c.X['arm'] > 0.6) & (c.X['t'] > 1.4))[c.F].all(1))
    for sx in (1, -1):
        a = ar.sub(ar.V[ar.F][:, :, 0].mean(1) * sx > 0)
        a_ = (a.V, a.F, nor(a), a.W)
        for i in range(3):
            y = b.J['hand_l'][1] + 0.034 + i * 0.016
            k.add(g.disc(a_, (sx * (0.262 + 0.001 * i), y), 0.0058, TRIM, 0.003, front=False, seg=6, C=0.9), mid=False)
    # 边：下摆连着前片斜角一整圈，两只袖口
    lps = g.loops(c.F)
    for lp in lps:
        q = c.V[lp]
        if len(lp) < 8:
            continue
        if np.ptp(q[:, 0]) > 0.25 and q[:, 1].mean() < 1.0:
            k.near.append(rim(c, lp, TOP, 84))
        elif np.ptp(q[:, 0]) < 0.2 and q[:, 1].mean() < 1.0:
            k.near.append(rim(c, lp, TOP, 22))
    # 领子：从左串口绕到右串口
    lp = [q for q in lps if c.V[q][:, 1].max() > 1.48 and np.ptp(c.V[q][:, 0]) > 0.1][0]
    y0 = 1.442
    up_ = c.V[lp][:, 1] > y0
    i = np.nonzero(up_ & ~np.roll(up_, 1))[0][0]
    lp = np.roll(lp, 1 - i)[:int(up_.sum()) + 2]            # 两头各多带一个点，再切到正好 y0 的高度
    lp = lp if c.V[lp[0], 0] > 0 else lp[::-1]
    V, W = c.V[lp].copy(), c.W[lp].copy()
    for e, q in ((0, 1), (-1, -2)):
        f = np.clip((y0 - V[e, 1]) / (V[q, 1] - V[e, 1]), 0, 1)
        V[e], W[e] = V[e] + (V[q] - V[e]) * f, W[e] + (W[q] - W[e]) * f
    n = 45
    P, W = resample(smooth_curve(V, 14), n, W)
    t, sx = arc(P), np.where(np.arange(n) < n / 2, 1.0, -1.0)
    O = unit((P - np.array([0, 0, 0.0])) * np.array([1, 0, 1]))
    d = mixdir(t, [0, 0.010, 0.022, 0.06], [[0.86, -0.51, 0], [0.97, 0.16, 0], [0.97, 0.22, 0], [1, 0.1, 0]])
    d[:, 0] *= sx
    w = sstep(0.03, 0.08, t)[:, None]
    d = unit(d * (1 - w) + O * w)
    L = np.interp(t, [0, 0.010, 0.05, 0.09, 0.15], [0.050, 0.056, 0.042, 0.030, 0.022])
    P = even(P)
    r0 = np.hypot(P[:, 0], P[:, 2] - 0.012)
    P = P + O * (np.maximum(neck_r(P) + 0.0045 - r0, 0.002) * sstep(0.05, 0.10, t))[:, None]
    ht = np.interp(t, [0, 0.03, 0.08, 0.14], [0.004, 0.008, 0.017, 0.023])
    Fo = P + UP * ht[:, None]
    T, leaf = bvh(c), []
    a_, na = drop(T, P + d * (L * 0.14)[:, None])
    e_, ne = drop(T, P + d * L[:, None])
    na, ne = unit(smooth_curve(na + O * 0.2, 5)), unit(smooth_curve(ne + O * 0.2, 5))
    v = P + O * 0.0075 + UP * (ht * 0.5)[:, None]           # 后面和侧面：领面先竖着下来
    a_ = (a_ + na * (0.0058 + ht * 0.45)[:, None]) * (1 - w) + v * w
    na = unit(na * (1 - w) + O * w)
    e_ = e_ + ne * 0.0058
    for f in (0.0, 0.36, 0.70, 1.0):
        q, m = a_ * (1 - f) + e_ * f, unit(na * (1 - f) + ne * f)
        if 0 < f < 1:
            sf, _ = drop(T, q)
            up_ = np.einsum('ij,ij->i', sf - q, m) + 0.0062             # 布比弦线高的地方抬上去
            q = q + m * np.maximum(smooth_curve(up_[:, None], 3), 0.001)
        leaf.append((smooth_curve(q, 3), m))
    r = turn_collar(P, Fo, leaf, W, TOP, 1.0, thick=0.003, up=(0.0055, 0.0075))
    for lst, q in zip((k.near, k.mid, k.far), r):
        lst.append(q)
    return c


# ---------- 警服 ----------
def pod(o_, u, v, w, rings, region, W, cham=0.35, level=0, C=1.0):
    """小件（包、枪套、对讲机、扣子）：一摞倒角方截面。o_ 原点，u 宽、v 高、w 朝外；rings 从下往上 [(高, 半宽, 半厚, 沿 u 偏, 往外偏[, 明暗])]
    level 0 八边 1 四边 2 四边且只留头尾"""
    rs = [tuple(r) + (1.0,) * (6 - len(r)) for r in rings]
    if level == 2 and len(rs) > 3:
        rs = [rs[1], rs[-2]]
    V, cc = [], []
    for y, a, d, du, dw, c_ in rs:
        q_ = cham * min(a, d)
        q = [(a, -d), (a, d), (-a, d), (-a, -d)] if level else [(a - q_, -d), (a, q_ - d), (a, d - q_), (a - q_, d), (q_ - a, d), (-a, d - q_), (-a, q_ - d), (q_ - a, -d)]
        V += [o_ + u * (du + x) + v * y + w * (dw + z) for x, z in q]
        cc += [c_ * C] * len(q)
    n, m = len(q), len(rs)
    F = [f for i in range(m - 1) for j in range(n) for f in ([i * n + j, i * n + (j + 1) % n, i * n + n + (j + 1) % n], [i * n + j, i * n + n + (j + 1) % n, i * n + n + j])]
    F += [f for j in range(1, n - 1) for f in ([0, j + 1, j], [(m - 1) * n, (m - 1) * n + j, (m - 1) * n + j + 1])]
    V, F = np.array(V), np.array(F)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    if np.einsum('ij,ij->', fn, V[F].mean(1) - V.mean(0)) < 0:
        F = F[:, ::-1]
    return g.part(V, F, h.vnormals(V, F), np.tile(W, (len(V), 1)), region, np.array(cc))


def spot(c, m, act, uv=('mx', 'my')):
    """裁片坐标 m 处的布面：位置、朝外的法线、权重"""
    F = c.F[act(c)[c.F].all(1)]
    A = np.stack([c.X[uv[0]], c.X[uv[1]]], 1)[F]
    e, f, q = A[:, 1] - A[:, 0], A[:, 2] - A[:, 0], np.asarray(m, float) - A[:, 0]
    dt = g.x2(e, f)
    dt = np.where(np.abs(dt) < 1e-12, 1e-12, dt)
    s, t = g.x2(q, f) / dt, g.x2(e, q) / dt
    i = np.argmin(np.maximum(np.maximum(-s, -t), s + t - 1))
    w = np.clip([1 - s[i] - t[i], s[i], t[i]], 0, 1)
    w, v = w / w.sum(), F[i]
    W = w @ np.maximum(c.W[v], 0)
    return w @ c.V[v], unit(w @ nor(c)[v]), W / W.sum()


def stud(q, n, W, r, region, lift, thick=0.0026, level=0, C=1.0):
    """钉在布面上的圆扣子：lift 底下那层贴布有多厚"""
    x = unit(np.cross(UP + 0.01, n))
    return pod(q + n * lift, x, n, np.cross(x, n), [(-0.001, r, r, 0, 0, 0.55), (thick * 0.6, r, r, 0, 0, 0.95), (thick, r * 0.72, r * 0.72, 0, 0, 1.0)], region, W, cham=0.586, level=level, C=C)


SHIELD = [(0, 0.0245), (0.010, 0.0195), (0.0195, 0.0205), (0.0175, 0.002), (0.0105, -0.0135), (0, -0.0225), (-0.0105, -0.0135), (-0.0175, 0.002), (-0.0195, 0.0205), (-0.010, 0.0195)]


def shield(q, n, W, k=1.32, level=0):
    """胸徽：素面盾形，凸起的边，中间一颗圆钉。跟帽徽一个轮廓，没有字"""
    x = unit(np.cross(UP, n))
    y = np.cross(n, x)
    pt = np.array(SHIELD) * k
    P = lambda f, z: q + x * (pt[:, :1] * f) + y * (pt[:, 1:] * f) + n * z
    if level:
        rs, cc = [(1.0, 0.004), (0.55, 0.0075)], [0.8, 1.0]
    else:
        rs, cc = [(1.0, 0.0015), (0.985, 0.0062), (0.86, 0.0068), (0.82, 0.0050)], [0.45, 0.95, 1.05, 0.62]
    V = np.concatenate([P(f, z) for f, z in rs] + [(q + n * 0.0085)[None]])
    m, L = len(pt), len(rs)
    F = [f for r in range(L - 1) for i in range(m) for f in ([r * m + i, r * m + (i + 1) % m, r * m + m + (i + 1) % m], [r * m + i, r * m + m + (i + 1) % m, r * m + m + i])]
    F += [[(L - 1) * m + i, (L - 1) * m + (i + 1) % m, L * m] for i in range(m)]
    F = np.array(F)
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    F = np.where((fn @ n < 0)[:, None], F[:, ::-1], F)
    p = [g.part(V, F, h.vnormals(V, F), np.tile(W, (len(V), 1)), METAL, np.r_[np.repeat(cc, m), 0.9])]
    if not level:
        p.append(stud(q, n, W, 0.0085 * k, METAL, 0.0055, 0.0048))
    return g.join(p)


class Girdle:
    """武装带：绕腰一圈的曲线，按方位角取位置（0 正前，90 人的左边，180 正后，270 右边）"""

    def __init__(self, b, layers, y, H=0.050, gap=0.0035):
        self.b, self.y, self.H = b, y, H
        s = np.linspace(0, 1, 181)
        self.lo, self.hi = (hoop(layers, y + H * f, gap)(s) for f in (-0.36, 0.36))
        self.lo, self.hi = self.lo - (self.hi - self.lo) * 0.194, self.hi + (self.hi - self.lo) * 0.194      # 量的是里面一点的两圈，延长到带子的边

    def at(self, deg):
        q = (self.lo + self.hi) / 2
        th = np.unwrap(np.arctan2(q[:, 0], q[:, 2] - 0.015))
        n = outer(q)
        a = np.radians(deg % 360)
        f = lambda A: np.array([np.interp(a, th - th[0], A[:, j]) for j in range(3)])
        p, w = f(q), unit(f(n))
        W = body_w(self.b, p[None])[0]
        return p, np.cross(UP, w), UP, w, W

    def strap(self, n, region, t=0.0045, level=0):
        i = np.linspace(0, 180, n + 1).round().astype(int)[:-1]
        L, U_ = self.lo[i], self.hi[i]
        O = unit(np.cross(tangent((L + U_) / 2, True), UP))
        g_ = 0.16 * (1 - np.cos(np.pi / n)) + 0.0015 * level           # 边数少，弦会往里陷，补回来
        d = U_ - L
        rows = [(0.0, -0.002, 0.4), (0.0, t * 0.6, 0.8), (0.07, t, 1.0), (0.93, t, 1.0), (1.0, t * 0.6, 0.85), (1.0, -0.002, 0.4)] if level == 0 else [(0.0, t, 0.95), (1.0, t, 1.0)]
        Q = np.stack([L + d * f + O * (e + g_) for f, e, _ in rows], 1)
        up = unit(d)
        N = np.stack([unit(O * a + up * c) for a, c in ([(0.2, -1), (0.6, -0.8), (1, -0.15), (1, 0.15), (0.6, 0.8), (0.2, 1)] if level == 0 else [(1, 0), (1, 0)])], 1)
        W = np.stack([body_w(self.b, Q[:, j]) for j in range(len(rows))], 1)
        return g.grid(Q, N, W, region, np.tile([c for _, _, c in rows], (n, 1)), wrap=True)


def duty_belt(k, belt):
    """腰带上的东西：带扣、束带襻、右后侧枪套、左后侧对讲机、手铐包、左前双联小包。整件跟着胯动，不变形"""
    t = 0.0045
    for lv, lst, n in ((0, k.near, 72), (1, k.mid, 24), (2, k.far, 12)):
        lst.append(belt.strap(n, TRIM, t, lv))

        def put(fr, rings, region=TRIM, C=1.0, cham=0.35, o_=None, ax=None, most=2):
            if lv <= most:
                p, u, v, w, W = fr
                u, v, w = ax if ax else (u, v, w)
                lst.append(pod(p if o_ is None else o_, u, v, w, rings, region, W, cham, lv, C))
        # 带扣：四根边 + 一根针
        fr = belt.at(0)
        if lv:
            put(fr, [(-0.0255, 0.030, 0.003, 0, t + 0.003), (0.0255, 0.030, 0.003, 0, t + 0.003)], METAL, 0.9, most=1)
        else:
            for sg in (1, -1):
                put(fr, [(-0.0275, 0.0035, 0.0028, 0.0275 * sg, t + 0.002), (0.0275, 0.0035, 0.0028, 0.0275 * sg, t + 0.002)], METAL)
                put(fr, [(0.0240 * sg - 0.0035, 0.0265, 0.0028, 0, t + 0.002), (0.0240 * sg + 0.0035, 0.0265, 0.0028, 0, t + 0.002)], METAL)
            put(fr, [(-0.0022, 0.0265, 0.0022, 0, t + 0.003), (0.0022, 0.0265, 0.0022, 0, t + 0.003)], METAL, 0.9)
        for a in (24, 76, 196, 218, 284, 336):
            put(belt.at(a), [(-0.029, 0.0075, 0.0026, 0, t + 0.001, 0.8), (-0.026, 0.0080, 0.0032, 0, t + 0.001), (0.026, 0.0080, 0.0032, 0, t + 0.001), (0.029, 0.0075, 0.0026, 0, t + 0.001, 0.8)], most=0)
        # 枪套：右边偏后，往下收；枪柄朝后上方
        fr = belt.at(253)
        p, u, v, w, W = fr
        ho = 0.029
        put(fr, [(-0.060, 0.024, 0.005, 0, 0.011), (0.029, 0.027, 0.005, 0, 0.011)], C=0.85, most=0)
        dn = unit(UP - u * 0.13)
        put(fr, [(-0.196, 0.014, 0.010, 0, ho, 0.75), (-0.188, 0.0205, 0.0145, 0, ho), (-0.115, 0.0265, 0.0175, 0, ho), (-0.045, 0.0345, 0.0190, -0.003, ho), (-0.006, 0.0370, 0.0195, -0.004, ho), (0.001, 0.0350, 0.0175, -0.004, ho, 0.6)], ax=(unit(np.cross(dn, w)) * np.sign(np.cross(dn, w) @ u), dn, w))
        put(fr, [(-0.004, 0.0155, 0.0115, 0.012, ho, 0.5), (0.028, 0.0155, 0.0115, 0.012, ho, 0.62), (0.031, 0.0135, 0.0095, 0.012, ho, 0.62)], most=0)
        gx = unit(-u + UP * 0.30)
        put(fr, [(0.0, 0.0205, 0.0130, 0, 0, 0.55), (0.042, 0.0200, 0.0145, 0, 0, 0.62), (0.084, 0.0235, 0.0150, 0, 0, 0.62), (0.091, 0.0205, 0.0125, 0, 0, 0.55)], o_=p + UP * 0.016 - u * 0.008 + w * ho, ax=(unit(UP + u * 0.30), gx, w), cham=0.55, most=1)
        put(fr, [(-0.010, 0.0065, 0.0215, -0.036, ho), (0.040, 0.0065, 0.0190, -0.036, ho), (0.043, 0.0055, 0.0165, -0.036, ho, 0.8)], most=0)
        # 对讲机：左边偏后，带短天线
        fr = belt.at(112)
        put(fr, [(-0.062, 0.0255, 0.0150, 0, 0.025, 0.7), (-0.057, 0.0290, 0.0180, 0, 0.025), (0.014, 0.0300, 0.0185, 0, 0.025), (0.018, 0.0285, 0.0170, 0, 0.025, 0.7)], C=0.9)
        put(fr, [(0.012, 0.0265, 0.0148, 0, 0.025, 0.6), (0.060, 0.0265, 0.0148, 0, 0.025, 0.7), (0.064, 0.0245, 0.0128, 0, 0.025, 0.7)], most=1)
        put(fr, [(0.062, 0.0062, 0.0062, -0.015, 0.025, 0.6), (0.078, 0.0060, 0.0060, -0.015, 0.025, 0.6), (0.158, 0.0044, 0.0044, -0.015, 0.025, 0.7), (0.161, 0.0030, 0.0030, -0.015, 0.025, 0.7)], cham=0.586, most=1)
        for du in (0.004, 0.017):
            put(fr, [(0.062, 0.0050, 0.0050, du, 0.025, 0.6), (0.073, 0.0046, 0.0046, du, 0.025, 0.8)], cham=0.586, most=0)
        for i in range(4):
            put(fr, [(0.024 + i * 0.008, 0.0170, 0.0006, 0, 0.0400, 0.35), (0.028 + i * 0.008, 0.0170, 0.0006, 0, 0.0400, 0.35)], most=0)

        def lid(fr, a, d, top_, low, dw, du=0.0):           # 包盖和按扣
            put(fr, [(low, a - 0.004, d, du, dw, 0.55), (low + 0.007, a + 0.0012, d + 0.0015, du, dw), (top_, a + 0.0012, d + 0.0015, du, dw), (top_ + 0.004, a - 0.002, d - 0.002, du, dw)], C=0.95, most=0)
            p, u, v, w, W = fr
            if lv == 0:
                lst.append(stud(p + u * du + w * (dw + d + 0.0012) + v * (low + 0.012), w, W, 0.0055, METAL, 0.0, 0.0026))
        # 手铐包：左后；双联小包：左前
        fr = belt.at(150)
        put(fr, [(-0.050, 0.030, 0.0125, 0, 0.0215, 0.7), (-0.040, 0.0415, 0.0165, 0, 0.0215), (0.016, 0.0440, 0.0170, 0, 0.0215), (0.022, 0.0420, 0.0150, 0, 0.0215)], C=0.9)
        lid(fr, 0.0440, 0.0170, 0.024, -0.018, 0.0215)
        fr = belt.at(47)
        for du in (0.0185, -0.0185):
            put(fr, [(-0.064, 0.0135, 0.0100, du, 0.0195, 0.7), (-0.058, 0.0165, 0.0135, du, 0.0195), (0.018, 0.0172, 0.0145, du, 0.0195), (0.022, 0.0160, 0.0130, du, 0.0195)], C=0.9, most=1)
            lid(fr, 0.0172, 0.0145, 0.024, -0.014, 0.0195, du)


def m_cop(b=None):
    """警察：短袖制服衬衫（肩章、胸袋、素面盾徽）扎进长裤 + 武装带 + 皮鞋"""
    b = b or body('m')
    k = Layers(b)
    s = k.shoes('leather')
    plain_laces(k)
    tr = pressed(b, s)
    y0, yb = 1.000, 1.004           # 武装带中线、衬衫下摆（压在带子里面）
    vee = lambda y: np.interp(y, [1.370, 1.384, 1.452, 1.47], [-0.02, 0.0, 0.027, 0.030])       # 领口敞开一粒扣

    def make():
        pc = cut(b, 2, 0.70, yb - b.J['thigh_l'][1], dict(front=0.012, side=0.040, back=0.010), lambda P, J: np.where(P[:, 2] > 0.03, vee(P[:, 1]) - np.abs(P[:, 0]), -1.0),
                 edge=0.0115, slant=0.08, ease=0.011, nease=0.0085, sease=0.008, straight=0.45, sleeve_r=lambda t: np.interp(t, [0.2, 0.5, 0.75], [0.064, 0.063, 0.064]), blen=0.020, yhem=yb, pit=6)
        return sew(b, pc, 2, [tr], hoop([tr.V], yb, 0.0025), cuff=0, pinw=0.020, frames=40, bend=1.6, shrink=-0.012, tension=15, mass=0.25, friction=10, selfcol=True)
    sh_ = tidy(once('h_cop_shirt', make))
    x, y, z = np.abs(sh_.X['g0x']), sh_.X['g0y'], sh_.X['g0z']
    sh_ = flatten(sh_, (z > 0.02) * (sh_.X['arm'] < 0.4) * np.maximum(1.5 - np.hypot((x - 0.095) / 0.062, (y - 1.24) / 0.085), sstep(0.03, 0.018, x)) * 1.5, 30)        # 胸袋和门襟有几层布，比较挺
    sh_ = soften(sh_, 0, [((sx * 0.238, 1.265, 0.008), 0.085, 18) for sx in (1, -1)])
    cop_shirt(k, sh_, vee)
    # 圆领内搭：只露领口那一小块
    te, P, W = shirt_neck(b, side=0.034, front=0.004, back=0.004, ease=0.0055)
    x, y, z = te.V.T
    for lst, n, side_, low in ((k.near, 130, 0.030, 1.352), (k.mid, 40, 0.022, 1.365), (k.far, 8, 0.012, 1.386)):
        v = te.keep_neg(np.where(z > 0.02, np.maximum(np.abs(x) - np.maximum(vee(y), 0) - side_, low - y), 1.0))
        lst.append(to_part(fine(v.sub(v.V[v.F][:, :, 2].min(1) > 0.02), n, bw=1.0), ACC))
    m = P[:, 2] > 0.0
    i = np.r_[np.nonzero(m & (P[:, 0] <= 0))[0], np.nonzero(m & (P[:, 0] > 0))[0]]
    i = i[np.argsort(np.arctan2(P[i, 0], P[i, 2] - 0.01))]
    P, W = resample(P[i], 21, W[i])
    N = unit(smooth_curve(drop(bvh(te), P)[1], 2))
    D = unit(np.cross(N, tangent(P)))
    k.near.append(sweep(P, N, D * np.where(D[:, 1:2] > 0, -1, 1), W, RIB, ACC, RIBC))
    # 长裤：前门襟、后裆缝、后袋、侧缝嵌条
    fr, bk = lambda c: c.X['mz'] > 0.03, lambda c: c.X['mz'] < 0.0

    def seams(c):
        c = groove(c, lambda c: c.X['mx'] - 0.030 * np.clip((0.90 - c.X['my']) / -0.03, 0, 1), lambda c: fr(c) & (c.X['my'] > 0.865) & (np.abs(c.X['mx']) < 0.06), w=0.003, depth=0.0012, C=0.6)
        return groove(c, lambda c: c.X['mx'], lambda c: (c.X['my'] > 0.80) & (np.abs(c.X['mx']) < 0.05) & (c.X['mz'] < 0.02), w=0.0035, depth=0.0014, C=0.6)
    c = slacks(k, tr, lambda V: 0 * V[:, 1] + y0 - 0.006, tris=2550, m=760, f=170, stripe=TOP, sew_=seams)
    for sx in (1, -1):
        welt(k, c, np.array([0.080 * sx, 0.925]), (1.0, 0.06 * sx), bk, BOT, 0.115, 0.012, 0.0022)
    belt = Girdle(b, [tr.V, sh_.V[sh_.V[:, 1] < yb + 0.017]], y0)
    duty_belt(k, belt)
    k.hands(0.58, 2900, 480, 92)
    return k


def cop_shirt(k, sh_, vee, tris=4300):
    """制服衬衫本体：过肩、袖窿、烫线、门襟、胸袋、肩章、盾徽、翻领"""
    ft = lambda c: (c.X['mz'] > 0.02) & (c.X['arm'] < 0.5)
    bk = lambda c: (c.X['mz'] < 0.035) & (np.abs(c.X['mx']) < 0.185) & (c.X['arm'] < 0.75)
    yoke = lambda c: c.X['my'] - (1.400 + 0.3 * c.X['mx'] ** 2)
    c = fine(sh_, tris)
    hole = lambda c: (np.abs(c.X['mx']) - 0.188) * 0.99 - (c.X['my'] - 1.455) * 0.13
    c = groove(c, hole, lambda c: (c.X['my'] > 1.25) & (np.abs(c.X['mx']) > 0.1), w=0.004, depth=0.0014, C=0.62)
    c = groove(c, yoke, bk, w=0.004, depth=0.0012, C=0.55, step=0.0018)
    runs = pieces(sh_, c.F, c.V)            # 烫线会把网格沿线分开，多出边界来，所以先把真正的边认好
    for x0 in (0.0, 0.082, -0.082):         # 背后三道烫线
        c = crease(c, lambda c: c.X['mx'] - x0, lambda c: (c.X['mz'] < -0.01) & (np.abs(c.X['mx'] - x0) < 0.03) & (yoke(c) < -0.004) & (c.X['my'] > 1.03), 0.0014)
    k.near.append(to_part(c, TOP))
    slv = lambda c: (c.X['arm'] > 0.6) * sstep(0.3, 0.5, c.X['t'])           # 中远档袖子多撑一点，手臂不会从袖口戳出来
    cm = puff(fine(soften(sh_, 3), 960, bw=1.5), lambda c: 0.001 + 0.0035 * slv(c))
    k.mid.append(to_part(cm, TOP))
    cf = puff(fine(soften(sh_, 4), 262, bw=1.2), lambda c: 0.003 + 0.007 * sstep(1.38, 1.44, c.V[:, 1]) + 0.005 * slv(c))
    k.far.append(to_part(cf, TOP))
    lv = ((0, k.near, c), (1, k.mid, cm), (2, k.far, cf))
    # 门襟和扣子
    k.near.append(applique(c, [(-0.0165, 0.99), (0.0165, 0.99), (0.0165, 1.384), (-0.0165, 1.384)], ft, TOP, 0.0016, 1.0, 0.5))
    for y in (1.366, 1.283, 1.200, 1.117, 1.045):
        k.near.append(stud(*spot(c, (0.0, y), ft), 0.0055, TRIM, 0.0016, 0.0022))
    # 胸袋：袋身、中间一道褶、带尖的袋盖、扣子
    for sx in (1, -1):
        x0, w = 0.094 * sx, 0.052
        k.near.append(applique(c, [(x0 - w, 1.300), (x0 - w, 1.166), (x0 - w + 0.014, 1.152), (x0 + w - 0.014, 1.152), (x0 + w, 1.166), (x0 + w, 1.300)], ft, TOP, 0.0018, 1.0, 0.5))
        k.near.append(applique(c, [(x0 - 0.013, 1.290), (x0 - 0.013, 1.1525), (x0 + 0.013, 1.1525), (x0 + 0.013, 1.290)], ft, TOP, 0.0032, 1.0, 0.55))
        fl = [(x0 - w - 0.002, 1.306), (x0 - w - 0.002, 1.272), (x0, 1.254), (x0 + w + 0.002, 1.272), (x0 + w + 0.002, 1.306)]
        for l, lst, q in lv[:2]:
            lst.append(applique(q, fl, ft, TOP, (lambda q: 0.0022 + 0.0034 * sstep(1.300, 1.270, q.X['my'])) if l == 0 else 0.006, 1.0, 0.42))
        k.near.append(stud(*spot(c, (x0, 1.267), ft), 0.0058, METAL, 0.0056))
        # 肩章：布襻、深色套筒、扣子（用俯视的 mx mz 定位）
        on = lambda q: (q.X['my'] > 1.42) & (q.X['mx'] * sx > 0.08)
        st = [(0.187 * sx, -0.018), (0.187 * sx, 0.030), (0.120 * sx, 0.026), (0.104 * sx, 0.006), (0.120 * sx, -0.014)]
        sl = [(0.170 * sx, -0.0205), (0.170 * sx, 0.0325), (0.136 * sx, 0.0300), (0.136 * sx, -0.0180)]
        k.near.append(applique(c, st, on, TOP, 0.0030, 1.0, 0.45, uv=('mx', 'mz')))
        for l, lst, q in lv[:2]:
            lst.append(applique(q, sl, on, ACC, 0.0048 if l == 0 else 0.006, 1.0, 0.45, uv=('mx', 'mz')))
        k.near.append(stud(*spot(c, (0.121 * sx, 0.006), on, ('mx', 'mz')), 0.0058, METAL, 0.0030))
    for l, lst, q in lv:
        lst.append(shield(*spot(q, (0.096, 1.348), ft), level=l))
    # 边：袖口、领口开衩
    for lp, q in runs:
        if q == 'ss':
            k.near.append(rim(c, lp, TOP, 26))
    run = {q: lp for lp, q in runs}
    lp = run['f']
    V, N, W = resample(smooth_curve(c.V[lp], 1), 19, nor(c)[lp], c.W[lp])
    N = unit(N)
    k.near.append(sweep(V, N, unit(np.cross(N, tangent(V))) * (1 if c.V[lp[0], 0] > 0 else -1), W, [(0.0012, 0.0016), (-0.0012, 0.0), (0.0006, -0.0022), (0.018, -0.0024)], TOP, [1.0, 0.8, 0.6, 0.45]))
    # 翻领
    nk = run['n']
    nk = nk if c.V[nk[0], 0] > c.V[nk[-1], 0] else nk[::-1]
    P, W = smooth_curve(c.V[nk], 8), c.W[nk]
    shirt_collar(k, c, P, W, TOP, gap=(P[0, 0] - P[-1, 0]) / 2, point=(0.036, -0.060), h=(0.013, 0.026, 0.034), low=0.013, clear=0.005, up=(0.002, 0.013))
    return c


OUTFITS = dict(m_jacket=m_jacket, m_suit=m_suit, m_cop=m_cop)
