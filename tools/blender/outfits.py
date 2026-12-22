# 人穿的衣服和鞋：每件衣服先在"手臂张开"的姿势上裁出来，再用布料模拟变成站立时的样子
import numpy as np
import human as h
import cloth as cl
from carkit import sstep


class Body:
    """一个体型：几个姿势（手臂从张开到放下）、关节、身体各部位的坐标"""

    def __init__(self, spec, H, ref=None):
        V = h.shape(spec)
        self.spec = spec
        arms = ((46, 6), (37, 8), (28, 10), (18, 12), (9, 14))
        ps = [h.pose_rest(V, arm=a, elbow=e, legx=spec.get('legx', 0.088)) for a, e in arms]
        k = H / ps[-1][0][:13380, 1].max()
        self.poses = [p * k for p, _ in ps]
        self.Js = [{b: j * k for b, j in J.items()} for _, J in ps]
        if ref is not None:
            self.neck_like(ref)
        self.J, self.JA = self.Js[-1], self.Js[0]
        self.P = self.poses[-1]
        self.W = h.weights()

    def neck_like(self, ref):
        """脖子和锁骨一带换成参考体型的形状（相对脖子关节），这样任何一个头都能接上"""
        w = self.neck_w()[:, None]
        for i in range(len(self.poses)):
            a, b = self.Js[i]['neck_01'], ref.Js[i]['neck_01']
            self.poses[i] = self.poses[i] * (1 - w) + (ref.poses[i] - b + a) * w
            for q in ('head',):
                self.Js[i][q] = ref.Js[i][q] - b + a

    def neck_w(self):
        W = h.weights()
        nk = W[:, h.BI['neck_01']] + W[:, h.BI['head']]
        L, has = h.laplace(h.all_faces(), len(W))
        for _ in range(3):
            nk = L @ nk
        return sstep(0.12, 0.6, nk)

    def suit(self, levels=2, groups=('helper-tights',)):
        S = cl.Suit(groups, levels)
        S.pa, S.pr = S.at(self.poses[0]), S.at(self.P)
        S.seq = [S.at(p) for p in self.poses]
        return S

    def coords(self, P, W, J):
        """沿手臂的坐标 t（0 肩，1 肘，2 腕）、离手臂轴的方向和距离；沿腿的坐标 u（0 髋，1 膝，2 踝）"""
        n = len(P)
        out = dict(t=np.full(n, -1.0), u=np.full(n, -1.0), ax=np.zeros((n, 3)), side=np.where(P[:, 0] >= 0, 1.0, -1.0))
        BI = h.BI
        out['arm'] = np.zeros(n)
        out['leg'] = np.zeros(n)
        for s, sg in (('l', 1), ('r', -1)):
            a, b, c = J[f'upperarm_{s}'], J[f'lowerarm_{s}'], J[f'hand_{s}']
            wa = W[:, [BI[f'upperarm_{s}'], BI[f'lowerarm_{s}'], BI[f'hand_{s}']]].sum(1)
            wl = W[:, [BI[f'thigh_{s}'], BI[f'calf_{s}'], BI[f'foot_{s}'], BI[f'ball_{s}']]].sum(1)
            out['arm'] = np.maximum(out['arm'], wa)
            m = wa > 0.35
            t, ax = polyline(P, [a, b, c])
            out['t'] = np.where(m, t, out['t'])
            out['ax'] = np.where(m[:, None], ax, out['ax'])
            a, b, c = J[f'thigh_{s}'], J[f'calf_{s}'], J[f'foot_{s}']
            m2 = (P[:, 0] * sg >= 0) & (wa <= 0.35)
            out['leg'] = np.where(m2, wl, out['leg'])
            u, ax = polyline(P, [a, b, c])
            out['u'] = np.where(m2, u, out['u'])
            out['ax'] = np.where((m2 & (wl > 0.3))[:, None], ax, out['ax'])
        return out


def polyline(P, pts):
    """离折线最近的参数（第 i 段内为 i..i+1，末段可以超出）和最近点"""
    best = np.full(len(P), 1e9)
    T, A = np.zeros(len(P)), np.zeros_like(P)
    for i in range(len(pts) - 1):
        a, d = pts[i], pts[i + 1] - pts[i]
        t = (P - a) @ d / (d @ d)
        lo = -9 if i == 0 else 0
        hi = 9 if i == len(pts) - 2 else 1
        t = np.clip(t, lo, hi)
        q = a + t[:, None] * d
        dd = np.linalg.norm(P - q, axis=1)
        k = dd < best
        best = np.where(k, dd, best)
        T = np.where(k, i + t, T)
        A = np.where(k[:, None], q, A)
    return T, A


def neck_field(P, J, front=0.012, side=0.036, back=0.012, r=0.12, e=2.6):
    """领口：正值在领口以上（要剪掉）。front/side/back：领口比锁骨窝 / 肩颈 / 颈椎高多少"""
    c = J['neck_01']
    yf, yb = J['clavicle_l'][1] + front, c[1] + back
    dx, dz = P[:, 0], P[:, 2] - c[2]
    ph = np.arctan2(np.abs(dx), dz)              # 0 正前，π 正后
    ym = J['neck_01'][1] - 0.035 + side
    y = np.where(ph < np.pi / 2, yf + (ym - yf) * np.sin(ph) ** e, yb + (ym - yb) * np.sin(ph) ** 1.6)
    rr = np.hypot(dx, dz * 0.9)
    return np.minimum(P[:, 1] - y, (r - rr) * 2.0)


def hang(P, G, tors, J, k, ych=None, fall=0.12):
    """躯干部分从胸口直着垂下来（不贴腰）。k：0 贴身，1 完全直筒"""
    yc = ych if ych is not None else J['upperarm_l'][1] - 0.13
    band = np.abs(P[:, 1] - yc) < 0.035
    zc = np.median(P[band & tors][:, 2])
    th = np.arctan2(G[:, 0], G[:, 2] - zc)
    r = np.hypot(G[:, 0], G[:, 2] - zc)
    ring = band & tors
    bins = np.linspace(-np.pi, np.pi, 61)
    rc = np.array([r[ring & (np.abs(np.angle(np.exp(1j * (th - b)))) < 0.16)].max() for b in bins])
    rc = np.convolve(np.r_[rc[-4:-1], rc, rc[1:4]], np.ones(7) / 7, 'valid')
    rch = np.interp(th, bins, rc)
    w = np.clip((yc - P[:, 1]) / fall, 0, 1) * k
    R = np.where(tors, np.maximum(r, r + (rch - r) * w), r)
    return np.where(tors[:, None], np.stack([np.sin(th) * R, G[:, 1], zc + np.cos(th) * R], 1), G)


def top(body, sleeve=0.62, hem=-0.01, ease=0.011, sease=0.014, straight=0.7, neck=dict(), edge=0.0115, flare=0.0, sim=dict(), open_front=None, tuck=False, cuffr=None, start=0, slant=0.12):
    """上衣。start：从第几个姿势开始裁（越大手臂越接近放下，袖子越服帖），slant：袖口外侧放长一点。sleeve：袖长（1 到肘，1.93 到手腕，0.02 无袖），hem：下摆相对髋关节的高度，straight：直筒程度"""
    S = body.suit(2)
    P, JA = S.seq[start], body.Js[start]
    c = body.coords(P, S.W, JA)
    n = h.vnormals(cl.smooth(P, S.F, 8), S.F)
    G = P + n * ease
    isarm = c['arm'] > 0.35
    # 袖子：绕手臂轴往外放
    ax = c['ax']
    rv = P - ax
    rr = np.maximum(np.linalg.norm(rv, axis=1), 1e-6)
    e = sease * sstep(0.05, 0.35, c['t']) + flare * np.clip(c['t'] / max(sleeve, 0.1), 0, 1)
    rs = rr + ease + e
    if cuffr is not None:       # 长袖：前臂不贴身，袖口收住
        rs = np.maximum(rs, cuffr * sstep(0.8, 1.3, c['t']))
    G = np.where((isarm & (c['t'] > 0.05))[:, None], ax + rv / rr[:, None] * np.maximum(rs, rr + ease)[:, None], G)
    tors = ~isarm & (P[:, 1] < JA['neck_01'][1] - 0.02)
    G = hang(P, G, tors, JA, straight)
    out_ = np.where(isarm, rv[:, 0] / rr * c['side'], 0.0)       # 1 在手臂外侧，-1 在内侧
    pc = cl.Piece(G, cl.tri(S.F), S.W, dict(out=out_, t=np.where(isarm, c['t'], -1.0), arm=c['arm'], ny=neck_field(P, JA, **neck), py=P[:, 1]))
    pc = pc.keep_neg(JA['thigh_l'][1] + hem - pc.X['py'])
    pc = pc.keep_neg(pc.X['ny'])
    pc = pc.keep_neg(np.where(pc.X['t'] > -0.5, pc.X['t'] - sleeve - slant * pc.X['out'], -1.0))
    pc = pc.remesh(edge)
    if open_front:
        pc = pc.keep_neg(open_front(pc.V, JA))
    S1 = body.suit(1)
    kw = dict(frames=36, move=18, quality=4, mass=0.25, tension=12, bend=0.25, shrink=-0.02)
    kw.update(sim)
    pin = kw.pop('pinf', None)
    if pin is not None:
        kw['pin'] = pin(pc, JA)
    col = kw.pop('col', None)
    seq, colF = S1.seq[start:], [list(map(int, q)) for q in S1.F]
    if col is not None:          # 再加上已经做好的裤子（不动）
        seq = [np.concatenate([q, col.V]) for q in seq]
        colF += [[int(i) + len(S1.pr) for i in q] for q in col.F]
    pc.V0 = pc.V.copy()
    pc.V = cl.simulate(seq, colF, pc.V, pc.F, **kw)
    return pc


def trousers(body, waist=0.085, length=2.0, ease=0.006, knee=0.070, hem=0.074, slack=1.03, edge=0.011, sim=dict(), shoe=None, back=0.004):
    """长裤 / 短裤。waist：裤腰比髋关节高多少；length：1 到膝盖，2 到脚踝；knee/hem：膝盖、裤脚的最小半径；slack：裤腿多出来的长度比例"""
    S = body.suit(2)
    P, J = S.pr, body.J
    c = body.coords(P, S.W, J)
    n = h.vnormals(cl.smooth(P, S.F, 6), S.F)
    G = P + n * ease
    ax = c['ax']
    u = c['u']
    leg = c['leg'] > 0.5
    rv = P - ax
    rr = np.maximum(np.linalg.norm(rv, axis=1), 1e-6)
    want = np.interp(u, [0.0, 0.35, 1.0, 1.5, 2.0], [0.0, knee * 0.98, knee, (knee + hem) / 2, hem])
    w = sstep(0.12, 0.45, u) * leg
    R = np.maximum(rr + ease, want)
    G2 = ax + rv / rr[:, None] * R[:, None] + np.array([0, 0, -1.0]) * (back * sstep(0.8, 1.6, u))[:, None]
    G = G + (G2 - G) * w[:, None]
    pc = cl.Piece(G, cl.tri(S.F), S.W, dict(u=u, py=P[:, 1], arm=c['arm']))
    pc = pc.keep_neg(pc.X['arm'] - 0.3)
    pc = pc.keep_neg(pc.X['py'] - (J['thigh_l'][1] + waist))
    end = min(length, 1.94)
    pc = pc.keep_neg(np.where(pc.X['py'] < J['thigh_l'][1] - 0.05, pc.X['u'] - end, -1.0))
    # 裤腿加长：膝盖以下拉长一点，布多出来就会在脚面上堆出褶子
    if slack != 1 and length > 1.2:
        k = J['calf_l'][1]
        V = pc.V
        lo = V[:, 1] < k
        V[lo, 1] = k + (V[lo, 1] - k) * (slack + (length - end) * 0.5)
        hi = (V[:, 1] >= k) & (V[:, 1] < J['thigh_l'][1])
        pc.V = V
    pc = pc.remesh(edge)
    S1 = body.suit(1)
    colV, colF = S1.pr, S1.F
    if shoe is not None:
        # 脚换成鞋（去掉光脚的部分）
        cy = S1.pr[S1.F].mean(1)[:, 1]
        colV = np.concatenate([colV, shoe.V])
        colF = [list(map(int, q)) for q in S1.F[cy > 0.05]] + [[int(i) + len(S1.pr) for i in q] for q in shoe.F]
    top_ = J['thigh_l'][1] + waist
    pin = np.clip(1 - (top_ - pc.V[:, 1]) / 0.05, 0, 1)
    pin = np.where(pin > 0.3, 1.0, 0.0)
    kw = dict(frames=34, move=1, quality=4, mass=0.4, tension=18, bend=0.6, shrink=-0.05, friction=14)
    kw.update(sim)
    pc.V0 = pc.V.copy()
    pc.V = cl.simulate([colV], colF, pc.V, pc.F, pin=pin, **kw)
    return pc
