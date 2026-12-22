# 女装：每个函数做一套，返回 Kit（见 kit.py 和 people/WARDROBE.md）
import numpy as np
from scipy.spatial import cKDTree, ConvexHull
import human as h
import cloth as cl
import garment as g
import outfits as o
from carkit import sstep
from kit import Kit, body, once, jeans_bits
from garment import SKIN, TOP, BOT, SHOE, SOLE, ACC, TRIM, METAL, LEG  # noqa: F401

WAIST = 0.085      # 裤腰比髋关节高多少


# ---------- 裙子 ----------
def skirt_piece(b, y_top, y_hem, flare=0.2, pleats=12, amp=0.06, ease=0.008, nth=132, dy=0.012):
    """一圈布筒：逐层取身体（两腿一起）的凸包外扩，往下只放不收，再压出规则的褶"""
    S = b.suit(1)
    P, J = S.pr, b.J
    c = b.coords(P, S.W, J)
    body_pts = P[c['arm'] < 0.3]
    body_w = S.W[c['arm'] < 0.3]
    hip = J['thigh_l'][1]
    ny = int(round((y_top - y_hem) / dy)) + 1
    ys = np.linspace(y_top, y_hem, ny)
    th = np.linspace(-np.pi, np.pi, nth + 1)[:-1]
    u = np.stack([np.sin(th), np.cos(th)], 1)
    band = body_pts[np.abs(body_pts[:, 1] - hip) < 0.03]
    zc = (band[:, 2].max() + band[:, 2].min()) / 2
    ctr = np.array([0.0, zc])
    R = np.zeros((ny, nth))
    for i, y in enumerate(ys):
        q = body_pts[np.abs(body_pts[:, 1] - y) < 0.02][:, [0, 2]]
        hu = ConvexHull(q)
        nrm, d = hu.equations[:, :2], hu.equations[:, 2]
        den = u @ nrm.T                                  # nth × 面数
        t = -(nrm @ ctr + d)[None] / np.where(den > 1e-6, den, 1e-9)
        R[i] = np.where(den > 1e-6, t, 9).min(1) + ease
    for i in range(1, ny):      # 胯以下垂着走：不往里收，再按锥度放大
        if ys[i] < hip + 0.02:
            R[i] = np.maximum(R[i], R[i - 1] + flare * (ys[i - 1] - ys[i]))
    for _ in range(3):
        R = (np.roll(R, 1, 1) + 2 * R + np.roll(R, -1, 1)) / 4
        R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
    grow = sstep(0.0, 1.0, (y_top - ys) / (y_top - y_hem))[:, None]
    R = R * (1 + amp * grow * np.cos(pleats * th)[None])
    V = np.stack([np.sin(th) * R, np.repeat(ys[:, None], nth, 1), zc + np.cos(th) * R], 2).reshape(-1, 3)
    F = []
    for i in range(ny - 1):
        for j in range(nth):
            a, bb = i * nth + j, i * nth + (j + 1) % nth
            cc, dd = bb + nth, a + nth
            F += ([[a, dd, cc], [a, cc, bb]] if (i + j) % 2 else [[a, dd, bb], [bb, dd, cc]])
    return cl.Piece(V, np.array(F), skirt_weights(b, V, body_pts, body_w))


def skirt_weights(b, V, P, W):
    """腰上跟躯干走；往下平滑过渡到两条大腿，左右按 x 渐变（不会有一片布只跟一条腿）"""
    J, BI = b.J, h.BI
    hip = J['thigh_l'][1]
    ys = np.linspace(V[:, 1].min(), V[:, 1].max(), 24)
    mid = np.abs(P[:, 0]) < 0.06
    tor = []
    for y in ys:
        m = mid & (np.abs(P[:, 1] - max(y, hip)) < 0.03)
        w = W[m].mean(0)
        for s in 'lr':
            w[BI['pelvis']] += w[BI[f'thigh_{s}']]
            w[BI[f'thigh_{s}']] = 0
        tor.append(w / w.sum())
    tor = np.array(tor)
    out = np.stack([np.interp(V[:, 1], ys, tor[:, i]) for i in range(W.shape[1])], 1)
    s = 0.88 * sstep(-0.03, 0.24, hip - V[:, 1])
    wl = sstep(-0.11, 0.11, V[:, 0])
    out *= (1 - s)[:, None]
    out[:, BI['thigh_l']] += s * wl
    out[:, BI['thigh_r']] += s * (1 - wl)
    return out


def skirt(b, y_top, y_hem, sim=dict(), **kw):
    """裁好的裙子对着身体模拟，腰口一圈钉住"""
    pc = skirt_piece(b, y_top, y_hem, **kw)
    S = b.suit(1)
    c = b.coords(S.pr, S.W, b.J)
    colF = [list(map(int, q)) for q in S.F if c['arm'][q].max() < 0.4]
    pin = np.where(pc.V[:, 1] > y_top - 0.028, 1.0, 0.0)
    par = dict(frames=34, move=1, quality=5, mass=0.3, tension=15, bend=0.25, shrink=0.0, friction=6)
    par.update(sim)
    pc.V = cl.simulate([S.pr], colF, pc.V, pc.F, pin=pin, **par)
    return pc


# ---------- 层次和小零件 ----------
def layer(pc, under, gap, sign=1, near=0.035, mask=None):
    """让 pc 在 under 外面（sign=1）或里面（-1），至少隔 gap"""
    V, F = under.V, under.F
    N = h.vnormals(V, F)
    P = np.concatenate([V, V[F].mean(1)])
    Nn = np.concatenate([N, g.unit(N[F].sum(1))])
    r = pc.copy()
    for _ in range(2):
        d, i = cKDTree(P).query(r.V)
        sd = np.einsum('ij,ij->i', r.V - P[i], Nn[i]) * sign
        m = (d < near) & (sd < gap)
        if mask is not None:
            m &= mask
        push = np.where(m, gap - sd, 0.0)
        L, has = h.laplace(r.F, len(r.V))
        for _ in range(2):
            push = np.maximum(push, L @ push)
        r.V = r.V + Nn[i] * (push * sign)[:, None]
    return r


def src_of(pc):
    return (pc.V, pc.F, pc.normals(), pc.W)


def collar(pc, J, region, w=0.030, tip=0.02, gap=0.16, stand=0.012, lift=0.006, C=1.0):
    """翻领：从领口那一圈往外翻下来，正前方开口，领尖略长"""
    lp = g.loop_near(dict(V=pc.V, F=pc.F), J['neck_01'])
    N = pc.normals()
    P = pc.V[lp]
    P = P[P[:, 1] > J['neck_01'][1] - 0.10]      # 开襟外套的领口、门襟、下摆是同一圈，只要领口那段
    zc = (P[:, 2].max() + P[:, 2].min()) / 2
    ph = np.arctan2(P[:, 0], P[:, 2] - zc)
    order = np.argsort(ph)
    ph, P = ph[order], P[order]
    n = 52
    q = np.linspace(-np.pi + gap, np.pi - gap, n)          # 0 是正前方，两头是领尖
    q = np.where(q < 0, q + np.pi, q - np.pi)              # 换成角度：从正前右侧绕后颈到左侧
    q = np.r_[np.linspace(gap, np.pi, n // 2), np.linspace(-np.pi, -gap, n // 2)]
    Q = np.stack([np.interp(q, ph, P[:, i], period=2 * np.pi) for i in range(3)], 1)
    for _ in range(3):
        Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
    tree = cKDTree(pc.V)
    _, i = tree.query(Q)
    Nq = N[i]
    t = g.unit(np.gradient(Q, axis=0))
    d = g.unit(np.cross(Nq, t))
    d = np.where((d[:, 1] > 0)[:, None], -d, d)
    wd = w + tip * np.exp(-((np.abs(q) - gap) / 0.45) ** 2)

    def onto(X, up):
        _, j = tree.query(X)
        nn = N[j]
        return X - nn * np.einsum('ij,ij->i', X - pc.V[j], nn)[:, None] + nn * up
    up = np.array([0.0, 1.0, 0.0])
    rows = [Q - Nq * 0.002, Q + up * stand + Nq * 0.001, Q + up * stand * 0.85 + Nq * lift,
            onto(Q + d * (wd * 0.5)[:, None], lift * 1.25), onto(Q + d * wd[:, None], lift), onto(Q + d * wd[:, None], 0.0008)]
    G = np.stack(rows, 1)
    a, b = np.gradient(G, axis=0), np.gradient(G, axis=1)
    Nn = g.unit(np.cross(a, b))
    ref = g.unit(Nq[:, None] + np.array([0, 0.35, 0]))
    Nn = np.where((np.einsum('ijk,ijk->ij', Nn, np.broadcast_to(ref, Nn.shape)) < 0)[:, :, None], -Nn, Nn)
    _, j = tree.query(G.reshape(-1, 3))
    Cc = np.tile([0.55, 0.8, 1.0, 1.0, 0.92, 0.6], (n, 1)) * C
    return g.grid(G, Nn, pc.W[j].reshape(n, len(rows), -1), region, Cc)


def belt(k, pc, width=0.022, region=TRIM, buckle=True, lift=0.0028):
    """细腰带和扣头"""
    J = k.b.J
    y1 = J['thigh_l'][1] + WAIST - 0.004
    N = pc.normals()
    k.add(g.ring_band(dict(V=pc.V, N=N, W=pc.W), y1 - width, y1, region, lift), far=False)
    k.far.append(g.ring_band(dict(V=pc.V, N=N, W=pc.W), y1 - width - 0.01, y1 + 0.008, region, 0.008, seg=12))
    if buckle:
        z = [[-0.016, y1 - width - 0.001], [0.016, y1 - width - 0.001], [0.016, y1 + 0.001], [-0.016, y1 + 0.001]]
        k.add(g.patch((pc.V, pc.F, N, pc.W), z, METAL, lift + 0.004, True, 0.014), mid=False)


def neck_rib(J, w=0.014):
    return (J['neck_01'], 'rib', TOP, w)


def arm_hems(J, region, w=0.016, kind='hem', at='lowerarm'):
    """袖口包边。长袖要按手腕找那一圈（按手肘找会找到下摆上去）"""
    return [(J[f'{at}_l'], kind, region, w), (J[f'{at}_r'], kind, region, w)]


def leg_hems(J, region, w=0.018, y=None):
    if y is None:
        return [(J['foot_l'], 'hem', region, w), (J['foot_r'], 'hem', region, w)]
    return [((0.1, y, 0.03), 'hem', region, w), ((-0.1, y, 0.03), 'hem', region, w)]


def slim_jeans(b, s, name='f_jeans_slim'):
    return once(name, lambda: o.trousers(b, shoe=s, ease=0.0045, knee=0.055, hem=0.052, slack=1.0))


def hidden_waist(k, pc, **kw):
    """裤腰被上衣盖住时：只要口袋和门襟，不要裤腰带子（免得顶穿上衣）"""
    n, m = len(k.near), len(k.mid)
    jeans_bits(k, pc, **kw)
    del k.near[n], k.mid[m]


def skirt_cloth(k, pc, region, n, m, f, hem_w=0.018):
    """和 Kit.cloth 一样，但不理边（理边会把带褶的下摆抹圆、收进去）"""
    N = pc.normals()
    a = g.reduce_(pc, n, region, N)
    k.near.append(a)
    for lp in g.loops(a['F']):
        if a['V'][lp][:, 1].mean() < pc.V[:, 1].mean():
            k.near.append(g.band(a, lp, g.hem(hem_w), region, g.HEMC, smooth=1))
    k.mid.append(g.reduce_(pc, m, region, N, bw=1.5))
    k.far.append(g.reduce_(pc, f, region, N, bw=0.8))


def flat_feet(k, region):
    """单鞋露脚背：鞋口里的脚面皮肤（脚趾和脚底藏在鞋里，不做）"""
    ank = k.b.J['foot_l'][2]
    fn = lambda c, P, J: np.where(c['leg'] > 0.3, np.maximum.reduce([1.927 - c['u'], (0.024 - P[:, 1]) * 20, (P[:, 2] - ank - 0.10) * 20]), 1.0)
    for lst, n in ((k.near, 520), (k.mid, 150), (k.far, 40)):
        q = g.skin(k.b, fn, 0.0004, n)
        q['R'][:] = region
        lst.append(q)


def puff(k, d=0.005, mid=0.0):
    """刚加的那件布料：远景减面后会陷进皮肤里，沿法线往外鼓一点"""
    k.far[-1]['V'] = k.far[-1]['V'] + k.far[-1]['N'] * d
    if mid:
        k.mid[-1]['V'] = k.mid[-1]['V'] + k.mid[-1]['N'] * mid


def socks(k, lo=1.79):
    """短袜：脚踝上一截"""
    fn = lambda c, P, J: np.where(c['leg'] > 0.3, np.maximum(lo - c['u'], c['u'] - 1.96), 1.0)
    for lst, n in ((k.near, 420), (k.mid, 140), (k.far, 30)):
        q = g.skin(k.b, fn, -0.0028, n)
        q['R'][:] = ACC
        lst.append(q)


# ---------- 六套 ----------
def f_tee(b=None):
    b = b or body('f')
    k = Kit(b)
    s = k.shoes('sneaker')
    J = b.J
    jn = slim_jeans(b, s)
    te = once('f_tee_top', lambda: o.top(b, start=2, sleeve=0.46, hem=0.0, ease=0.0075, sease=0.003, straight=0.22, slant=0.06, sim=dict(col=jn, bend=0.2)))
    te = layer(te, jn, 0.0085)
    k.cloth(te, TOP, 3900, 920, 190, [neck_rib(J), ((0, 0.86, 0), 'hem', TOP, 0.016)] + arm_hems(J, TOP, 0.015))
    puff(k, 0.009)
    k.cloth(jn, BOT, 3900, 950, 190, leg_hems(J, BOT))
    puff(k)
    hidden_waist(k, jn)
    k.hands(0.30)
    return k


def f_dress(b=None):
    b = b or body('f')
    k = Kit(b)
    k.shoes('flat')
    J = b.J
    hip = J['thigh_l'][1]
    yw = 1.058
    sk = once('f_dress_skirt', lambda: skirt(b, yw, J['calf_l'][1] + 0.005, flare=0.26, pleats=13, amp=0.085, ease=0.007, sim=dict(bend=0.5)))
    bo = once('f_dress_top', lambda: o.top(b, start=2, sleeve=0.40, hem=yw - hip - 0.035, ease=0.005, sease=0.008, straight=0.0,
                                          neck=dict(front=-0.032, side=0.022, back=0.0), sim=dict(bend=0.35, pinf=lambda pc, JA: np.clip((yw + 0.01 - pc.V[:, 1]) / 0.03, 0, 1))))
    bo = layer(bo, sk, 0.004, -1, mask=bo.V[:, 1] < yw - 0.004)
    k.cloth(bo, TOP, 2900, 700, 130, [neck_rib(J, 0.010)] + arm_hems(J, TOP, 0.013))
    puff(k)
    skirt_cloth(k, sk, TOP, 4600, 1200, 180)
    N = sk.normals()
    k.add(g.ring_band(dict(V=sk.V, N=N, W=sk.W), yw - 0.024, yw + 0.005, TOP, 0.0012, seg=44, C=0.75))
    k.far.append(g.ring_band(dict(V=sk.V, N=N, W=sk.W), yw - 0.024, yw + 0.008, TOP, 0.004, seg=12, C=0.8))
    k.hands(0.26)
    k.legs(0.55, region=LEG, n=1500, m=440, f=80)
    flat_feet(k, LEG)
    return k


def f_blouse(b=None):
    b = b or body('f')
    k = Kit(b)
    s = k.shoes('flat')
    J = b.J
    hip = J['thigh_l'][1]
    yw = hip + WAIST
    tr = once('f_slacks', lambda: o.trousers(b, shoe=s, ease=0.007, knee=0.064, hem=0.067, slack=1.0, sim=dict(bend=0.9)))
    bl = once('f_blouse_top', lambda: o.top(b, start=2, sleeve=1.90, hem=WAIST - 0.035, ease=0.007, sease=0.007, straight=0.18, cuffr=0.028, slant=0.0,
                                           neck=dict(front=-0.004, side=0.050, back=0.030, r=0.088), sim=dict(col=tr, bend=0.10, shrink=-0.025)))
    bl = layer(bl, tr, 0.0065, -1, mask=bl.V[:, 1] < yw - 0.006)      # 下摆塞进裤腰
    top_ = g.relax(bl)
    k.cloth(bl, TOP, 4100, 1000, 200, arm_hems(J, TOP, 0.030, at='hand'))
    puff(k, 0.010)
    k.cloth(tr, BOT, 3400, 850, 180, leg_hems(J, BOT, 0.022))
    puff(k)
    belt(k, tr)
    flat_feet(k, SKIN)
    k.add(collar(top_, J, TOP, w=0.026, tip=0.036, gap=0.10, C=1.06), far=False)
    src = src_of(top_)
    y0, y1 = yw + 0.004, J['clavicle_l'][1] - 0.012
    k.add(g.ribbon(src, [(0.0, y1), (0.0, (y0 + y1) / 2), (0.0, y0)], 0.026, TOP, 0.0022, C=0.93), mid=True)
    for y in np.linspace(y1 - 0.028, y0 + 0.028, 5):
        k.add(g.disc(src, (0.0, y), 0.0062, TRIM, 0.0052), mid=False)
    k.hands(1.75, n=2900)
    return k


def f_skirt(b=None):
    b = b or body('f')
    k = Kit(b)
    s = k.shoes('boot')
    J = b.J
    hip = J['thigh_l'][1]
    sk = once('f_skirt_a', lambda: skirt(b, hip + 0.13, J['calf_l'][1] + 0.055, flare=0.12, pleats=6, amp=0.012, ease=0.008, sim=dict(bend=1.2, tension=20)))
    sw = once('f_sweater', lambda: o.top(b, start=2, sleeve=1.91, hem=0.035, ease=0.007, sease=0.005, straight=0.10, cuffr=0.029, slant=0.0,
                                        sim=dict(col=sk, bend=0.2, shrink=-0.01)))
    sw = layer(sw, sk, 0.008)
    k.cloth(sw, TOP, 4200, 1050, 210, [neck_rib(J, 0.022), ((0, hip + 0.04, 0), 'rib', TOP, 0.045)] + arm_hems(J, TOP, 0.045, 'rib', at='hand'))
    puff(k, 0.010)
    skirt_cloth(k, sk, BOT, 3300, 850, 170, 0.022)
    k.hands(1.75, n=2900)
    k.legs(0.5, region=LEG, n=1500, m=440, f=110)
    return k


def f_shorts(b=None):
    b = b or body('f')
    k = Kit(b)
    k.shoes('sneaker')
    J = b.J
    hip = J['thigh_l'][1]
    sh_ = once('f_shorts_bot', lambda: o.trousers(b, length=0.52, ease=0.009, knee=0.084, hem=0.080, sim=dict(bend=1.2)))
    te = once('f_shorts_top', lambda: o.top(b, start=2, sleeve=0.52, hem=0.015, ease=0.014, sease=0.003, slant=0.05, straight=0.75, neck=dict(side=0.042, front=0.0),
                                           sim=dict(col=sh_, bend=0.16, shrink=0.0)))
    te = layer(te, sh_, 0.0085)
    k.cloth(te, TOP, 4200, 1000, 200, [neck_rib(J), ((0, 0.88, 0), 'hem', TOP, 0.018)] + arm_hems(J, TOP, 0.018))
    puff(k, 0.012)
    yh = hip - 0.52 * (hip - J['calf_l'][1])
    k.cloth(sh_, BOT, 2800, 700, 150, leg_hems(J, BOT, 0.032, yh))
    puff(k, 0.003)
    hidden_waist(k, sh_)
    k.hands(0.34)
    k.legs(0.36, 1.93, region=LEG, n=1800, m=560, f=120)
    socks(k)
    return k


def f_jacket(b=None):
    b = b or body('f')
    k = Kit(b)
    s = k.shoes('sneaker')
    J = b.J
    hip = J['thigh_l'][1]
    jn = slim_jeans(b, s)
    te = once('f_jacket_tee', lambda: o.top(b, start=2, sleeve=0.12, hem=0.02, ease=0.0055, sease=0.004, straight=0.2, sim=dict(col=jn, bend=0.12)))
    te = layer(te, jn, 0.0085)
    def opening(V, JA):
        w = np.interp(V[:, 1], [hip + 0.1, hip + 0.3, JA['neck_01'][1] - 0.07], [0.066, 0.070, 0.048])
        return np.where(V[:, 2] > JA['spine_02'][2] + 0.02, w - np.abs(V[:, 0]), -1.0)
    jk = once('f_jacket_shell', lambda: o.top(b, start=2, sleeve=1.90, hem=WAIST - 0.01, ease=0.019, sease=0.012, straight=0.4, cuffr=0.034, slant=0.0,
                                           neck=dict(front=-0.02, side=0.034, back=0.018), sim=dict(col=jn, bend=0.8, tension=20)))
    # 先按合着的样子模拟，再从正面剪开，衣襟就不会乱飞
    jk = jk.keep_neg(opening(jk.V, J))
    jk = layer(jk, te, 0.008)
    jk = layer(jk, jn, 0.006)
    rk = g.relax(jk)
    k.cloth(te, ACC, 2000, 320, 90, [(J['neck_01'], 'rib', ACC, 0.012), ((0, hip, 0), 'hem', ACC, 0.014)])
    puff(k, 0.008)
    k.cloth(jk, TOP, 4000, 850, 230, arm_hems(J, TOP, 0.034, at='hand'))
    puff(k, 0.014)
    k.cloth(jn, BOT, 3000, 750, 160, leg_hems(J, BOT))
    puff(k, 0.003)
    hidden_waist(k, jn)
    k.add(collar(rk, J, TOP, w=0.040, tip=0.020, gap=0.42, stand=0.010, lift=0.007), far=False)
    src = src_of(rk)
    y0 = hip + WAIST - 0.004
    ymax = J['neck_01'][1] - 0.085
    zf = J['spine_02'][2] + 0.02
    for sx in (1, -1):
        ys = np.linspace(y0, ymax, 7)
        xs = np.interp(ys, [hip + 0.1, hip + 0.3, J['neck_01'][1] - 0.07], [0.066, 0.070, 0.048]) + 0.015
        k.add(g.ribbon(src, list(zip(sx * xs, ys)), 0.022, TOP, 0.0025, C=0.86), mid=True)
        # 下摆的腰头
        k.add(g.ribbon(src, [(sx * 0.072, y0 + 0.016), (sx * 0.10, y0 + 0.014), (sx * 0.128, y0 + 0.014)], 0.034, TOP, 0.0026, C=0.84), mid=True)
        # 胸袋盖和扣子
        yp = J['upperarm_l'][1] - 0.125
        pl = [(sx * 0.122, yp + 0.012), (sx * 0.078, yp + 0.012), (sx * 0.078, yp - 0.014), (sx * 0.100, yp - 0.024), (sx * 0.122, yp - 0.014)]
        pl = pl if sx > 0 else pl[::-1]
        k.add(g.patch(src, pl, TOP, 0.0034, True, 0.011, C=0.9), mid=True)
        k.add(g.disc(src, (sx * 0.100, yp - 0.010), 0.0052, METAL, 0.0062), mid=False)
    for y in np.linspace(y0 + 0.02, ymax - 0.02, 4):
        x = float(np.interp(y, [hip + 0.1, hip + 0.3, J['neck_01'][1] - 0.07], [0.066, 0.070, 0.048])) + 0.015
        k.add(g.disc(src, (-x, y), 0.0058, METAL, 0.0058), mid=False)
    k.hands(1.75, n=2900)
    return k


OUTFITS = dict(f_tee=f_tee, f_dress=f_dress, f_blouse=f_blouse, f_skirt=f_skirt, f_shorts=f_shorts, f_jacket=f_jacket)
