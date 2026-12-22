# 鞋：在脚的局部坐标里用距离场捏出鞋面和鞋底，再减面。局部坐标：原点在脚踝正下方的地面，z 朝脚尖，x 朝外侧，单位米（按脚长缩放）
import numpy as np
import carkit as ck
import cloth as cl
import human as h
from carkit import smin, smax, ell_sdf, sstep

SOLE = 0.024      # 鞋底厚：人整体抬高这么多


def outline(x, z, w=1.0, toe=0.0, pad=0.0):
    """鞋底轮廓的平面距离（近似）：脚跟、脚弓、前掌、脚尖几个椭圆平滑并起来，内侧脚弓收一点"""
    def el(cx, cz, rx, rz):
        px, pz = (x - cx) / (rx * w), (z - cz) / rz
        k = np.sqrt(px * px + pz * pz)
        return (k - 1.0) * min(rx * w, rz)
    d = smin(el(0.001, -0.030, 0.038, 0.049), el(0.007, 0.03, 0.035, 0.085), 0.03)
    d = smin(d, el(0.003, 0.100, 0.0535, 0.068), 0.03)
    d = smin(d, el(-0.006, 0.152 + toe * 0.5, 0.043, 0.068 + toe * 0.5), 0.028)
    return d - pad


def upper(x, y, z, w, toe, prof, tuck, k=0.02, pw=3.0):
    """鞋面：轮廓往上收成圆顶。prof：沿脚长各处鞋面的高度，tuck：顶上收进去多少"""
    o = outline(x, z, w, toe)
    zz = np.broadcast_to(z, np.broadcast(x, y, z).shape)
    top = np.interp(zz, prof[0], prof[1])
    v = np.clip(y / np.maximum(top, 1e-3), 0, 1.4)
    t = np.interp(zz, [-0.08, 0.0, 0.05, 0.1, 0.2], tuck)
    return smax(smax(o + t * v ** pw, y - top, k), -(y + 0.02), 0.004)


def sneaker_sdf(x, y, z, w=1.0):
    return upper(x, y, z, w, 0.004, ([-0.085, -0.055, -0.02, 0.02, 0.05, 0.08, 0.11, 0.15, 0.19, 0.225], [0.088, 0.1, 0.1, 0.106, 0.1, 0.082, 0.067, 0.058, 0.05, 0.034]),
                 [0.006, 0.006, 0.02, 0.03, 0.026], 0.022)


def leather_sdf(x, y, z, w=1.0):
    return upper(x, y, z, w * 0.92, 0.022, ([-0.085, -0.055, -0.02, 0.02, 0.05, 0.08, 0.11, 0.15, 0.19, 0.24], [0.075, 0.086, 0.086, 0.096, 0.09, 0.072, 0.058, 0.049, 0.042, 0.024]),
                 [0.006, 0.006, 0.02, 0.03, 0.026], 0.02)


def boot_sdf(x, y, z, w=1.0):
    d = upper(x, y, z, w, 0.006, ([-0.085, -0.055, -0.02, 0.02, 0.05, 0.08, 0.11, 0.15, 0.19, 0.225], [0.1, 0.12, 0.13, 0.13, 0.106, 0.085, 0.07, 0.061, 0.053, 0.036]),
              [0.004, 0.004, 0.02, 0.03, 0.026], 0.022)
    r = np.hypot((x - 0.004) / 1.0, (z + 0.006 + (y - 0.08) * 0.06) / 1.12)
    sh = smax(smax(r - (0.0485 + 0.05 * np.maximum(y - 0.10, 0)), y - 0.165, 0.008), 0.03 - y, 0.02)
    return smin(d, sh, 0.035)


def flat_sdf(x, y, z, w=1.0):
    # 平底单鞋：鞋口浅，露脚背
    return upper(x, y, z, w * 0.96, 0.004, ([-0.085, -0.05, 0.0, 0.05, 0.085, 0.11, 0.15, 0.19, 0.22], [0.058, 0.064, 0.044, 0.036, 0.044, 0.05, 0.044, 0.036, 0.022]),
                 [0.004, 0.0, 0.0, 0.012, 0.02], 0.014)


KINDS = {
    # 上半部的距离场、鞋底外扩、鞋底厚、鞋底上沿、面数
    'sneaker': (sneaker_sdf, 0.0045, 0.026, 0.016, 900),
    'leather': (leather_sdf, 0.003, 0.020, 0.004, 700),
    'boot': (boot_sdf, 0.0045, 0.028, 0.011, 900),
    'flat': (flat_sdf, 0.0015, 0.010, 0.003, 560),
}


def build(kind, body, tris=None, w=1.0):
    """两只鞋：Piece，X 里 'sole' 1 表示鞋底，'lace' 等区域用 M 编号：0 鞋面 1 鞋底 2 鞋带/鞋舌 3 鞋口里面"""
    fn, pad, thick, lip, nt = KINDS[kind]
    nt = tris or nt
    J = body.J
    L = np.linalg.norm(J['ball_l'] - J['foot_l'])
    k = L / 0.14                       # 成年男性脚踝到前掌约 14 厘米
    up = ck.mesh_sdf(lambda x, y, z: fn(x, y, z, w), (-0.08, -0.004, -0.11), (0.08, 0.2, 0.265), 0.004)
    up.V[:, 1] = np.maximum(up.V[:, 1], -0.002)
    V, F = cl.decimate(up.V, up.F, int(nt * 0.62))
    n = h.vnormals(V, F)
    keep = ~((V[F][:, :, 1] < 0.0005).all(1))          # 鞋面底部看不见
    F = F[keep]
    # 鞋底：沿轮廓挤出几圈（边缘干净），脚尖略翘，皮鞋和靴子有后跟
    ow = {'leather': 0.92, 'flat': 0.96}.get(kind, 1.0) * w
    ot = {'leather': 0.022, 'sneaker': 0.004, 'boot': 0.006, 'flat': 0.004}[kind]
    ns = 34 if nt > 400 else 16
    cz = 0.062
    # 按弧长均匀取轮廓点
    th = np.linspace(-np.pi, np.pi, 721)[:-1]

    def trace(p):
        lo, hi = np.zeros(len(th)), np.full(len(th), 0.3)
        for _ in range(30):
            m = (lo + hi) / 2
            inside = outline(np.sin(th) * m, cz + np.cos(th) * m, ow, ot, p) < 0
            lo, hi = np.where(inside, m, lo), np.where(inside, hi, m)
        q = np.stack([np.sin(th) * lo, cz + np.cos(th) * lo], 1)
        return q
    base_ = trace(pad)
    seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[base_, base_[:1]], axis=0), axis=1))]
    pick = np.searchsorted(seg, np.linspace(0, seg[-1], ns + 1)[:-1])
    heel = kind in ('leather', 'boot')

    def ring(p, y, bottom):
        q = trace(p)[pick]
        yy = np.full(ns, float(y))
        spring = 0.013 * sstep(0.13, 0.23, q[:, 1]) + 0.004 * sstep(-0.05, -0.085, q[:, 1])
        yy = yy + spring * bottom
        if heel:
            yy = yy + thick * 0.5 * bottom * sstep(-0.012, -0.002, q[:, 1]) * (1 - 0.6 * sstep(0.05, 0.09, q[:, 1]))
        return np.stack([q[:, 0], yy, q[:, 1]], 1)
    rings = [ring(pad - 0.006, lip, 0), ring(pad - 0.0008, lip, 0), ring(pad + 0.0008, lip - 0.003, 0), ring(pad + 0.0008, -thick * 0.75, 1), ring(pad - 0.003, -thick, 1)]
    if nt <= 400:
        rings = [rings[1], rings[2], rings[4]]
    SV = np.concatenate(rings + [np.array([[0, -thick * (0.6 if heel else 1), cz]])])
    SF = []
    for r in range(len(rings) - 1):
        for i in range(ns):
            j = (i + 1) % ns
            A, Bq, C, D = r * ns + i, r * ns + j, (r + 1) * ns + j, (r + 1) * ns + i
            SF += [[A, D, C], [A, C, Bq]]
    l0 = (len(rings) - 1) * ns
    SF += [[l0 + i, len(SV) - 1, l0 + (i + 1) % ns] for i in range(ns)]
    SF = np.array(SF)
    if (np.cross(SV[SF[:, 1]] - SV[SF[:, 0]], SV[SF[:, 2]] - SV[SF[:, 0]]) * (SV[SF].mean(1) - np.array([0, 0, cz]))).sum() < 0:
        SF = SF[:, ::-1]
    fu = lambda x, y, z: fn(x, y, z, w)
    Ns = [ck.unit(ck.grad(fu, V, 2e-3)), h.vnormals(SV, SF)]
    Vs, Fs, Ms = [V, SV], [F, SF + len(V)], [np.zeros(len(F), int), np.ones(len(SF), int)]
    off = len(V) + len(SV)

    def surf_y(x, z):
        """鞋面顶上某点的高度"""
        ys = np.linspace(0.0, 0.2, 401)
        d = np.asarray(fn(np.full_like(ys, x), ys, np.full_like(ys, z), w))
        i = np.nonzero(d < 0)[0]
        return ys[i[-1]] if len(i) else 0.0

    def strip(z0, x0, x1, wd, lift, m, bow=0.0):
        """横跨鞋面的一条带子（鞋带）"""
        nonlocal off
        xs = np.linspace(x0, x1, 5)
        P = []
        for x in xs:
            zc = z0 + bow * (1 - (2 * (x - x0) / (x1 - x0) - 1) ** 2)
            for dz, dy in ((-wd / 2, 0.0), (0.0, lift), (wd / 2, 0.0)):
                P.append([x, surf_y(x, zc + dz) + dy, zc + dz])
        P = np.array(P)
        Q = []
        for i in range(4):
            for j in range(2):
                a = i * 3 + j
                Q += [[a, a + 1, a + 4], [a, a + 4, a + 3]]
        Q = np.array(Q); Vs.append(P); Fs.append(Q + off); Ms.append(np.full(len(Q), m)); Ns.append(h.vnormals(P, Q)); off += len(P)
    if kind in ('sneaker', 'boot'):
        for i in range(5):
            strip(0.042 + i * 0.0165, -0.017, 0.022, 0.008, 0.005, 2)
    elif kind == 'leather':
        for i in range(3):
            strip(0.045 + i * 0.014, -0.012, 0.017, 0.005, 0.0035, 2)
    V, F, M, N = np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ms), np.concatenate(Ns)
    out = []
    for s, sg in (('l', 1), ('r', -1)):
        a, b = J[f'foot_{s}'], J[f'ball_{s}']
        d = (b - a)[[0, 2]]
        yaw = np.arctan2(d[0], d[1])
        P = V * k
        P[:, 0] *= sg
        FF = F if sg > 0 else F[:, ::-1]
        c, sn = np.cos(yaw), np.sin(yaw)
        P = np.stack([P[:, 0] * c + P[:, 2] * sn, P[:, 1], -P[:, 0] * sn + P[:, 2] * c], 1)
        Nn = N * np.array([sg, 1, 1])
        Nn = np.stack([Nn[:, 0] * c + Nn[:, 2] * sn, Nn[:, 1], -Nn[:, 0] * sn + Nn[:, 2] * c], 1)
        P += np.array([a[0], 0, a[2]])
        W = np.zeros((len(P), len(h.BONES)))
        ang = V[:, 2] * k
        wb = sstep(0.075, 0.125, ang) * (1 - sstep(0.05, 0.08, V[:, 1]))
        W[:, h.BI[f'ball_{s}']] = wb
        shaft = sstep(0.09, 0.14, V[:, 1]) * 0.8
        W[:, h.BI[f'calf_{s}']] = shaft
        W[:, h.BI[f'foot_{s}']] = 1 - wb - shaft
        out.append(cl.Piece(P, FF, W, dict(nx=Nn[:, 0], ny=Nn[:, 1], nz=Nn[:, 2]), M))
    return cl.Piece.join(out), thick * k
