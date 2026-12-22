# 一张脸 + 发型 -> 游戏用的三档头：near 分成 脸(face) 和 头发(hair，带透明)，mid / far 合成一个不透明网格
# 命令行：python headkit.py <输出文件夹> m1 f1 ...（先生成 hair.png）；python headkit.py <输出文件夹> hats
import os
import pickle
import sys
import time
import numpy as np
from scipy.spatial import cKDTree
from PIL import Image
import human as h
import cloth as cl
import carkit as ck
import outfits as o
import heads as hd
import facetex as ft
import hair as hr
import garment as g
import kit
from garment import SKIN, TRIM, METAL, HAIR, HAT, EYE
from carkit import sstep

NAMES = [f'{s}{i}' for s in 'mf' for i in range(1, 7)]
AW, AH = 4096, 2048                       # 脸的图集：4 列 3 行，每张 1024×512；最下面一行是眼球
IRIS = {'m5': (0.09, 0.13, 0.15), 'f2': (0.10, 0.14, 0.12), 'm3': (0.05, 0.022, 0.01), 'f3': (0.05, 0.022, 0.01), 'm6': (0.07, 0.04, 0.018), 'f6': (0.10, 0.055, 0.02)}
NEUTRAL = ((12 * 256 + 768) / AW, (1536 + 256) / AH)      # 中性色（倍数 1）
STRAND = (12 * 256, 1536, 512)                             # 发丝纹理：头发外壳用（左上角 x、y、边长）


def face_uv(i, t):
    c, r = i % 4, i // 4
    return np.stack([(c + np.clip(t[..., 0], 0.002, 0.998)) / 4, (r * 512 + np.clip(t[..., 1], 0.004, 0.996) * 512) / AH], -1)


def eye_uv(i, D):
    """眼球上的方向 -> 眼球贴图"""
    a = np.arccos(np.clip(D[:, 2], -1, 1))
    k = np.maximum(np.hypot(D[:, 0], D[:, 1]), 1e-9)
    s = np.minimum(a / 0.95, 0.97) / k
    x, y = 0.5 + 0.5 * D[:, 0] * s, 0.5 - 0.5 * D[:, 1] * s
    return np.stack([(i * 256 + 2 + x * 252) / AW, (1536 + 2 + y * 252) / AH], -1)


def norm_w(W):
    W = np.maximum(W, 0)
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)


def face_mesh(name, P, J):
    """脸 + 耳朵 + 脖子（到领口下面几厘米），每个顶点带贴图坐标"""
    B = h.base()
    F, U = B.faces['body'], B.uvs['body']
    c = P[F].mean(1)
    W = h.weights()
    hf = ft.head_faces() & (c[:, 1] > 1.2)
    hw = W[:, h.BI['head']][F].min(1)
    nv = o.neck_field(P, J, front=-0.045, side=-0.005, back=-0.035, r=0.14)
    N = h.vnormals(P, F)
    sel = (nv[F].max(1) > 0) | hf
    q = np.nonzero(sel)[0]
    T = cl.tri(F[q])                                                # 前一半是每个面的第一个三角形，后一半是第二个
    v = seen(P, T)[0].reshape(2, -1).max(0) if (T[:len(q), 0] == F[q][:, 0]).all() else seen(P, T)[0].reshape(-1, 2).max(1)
    sel[q[(v < 0.02) & (hw[q] > 0.3)]] = False                       # 嘴里面、眼窝里看不见
    Fs, Us, on = F[sel], U[sel], hf[sel]
    key = np.stack([Fs.ravel(), np.where(np.repeat(on, 4), Us.ravel(), -1)], 1)
    u, inv = np.unique(key, axis=0, return_inverse=True)
    i = NAMES.index(name)
    uv = np.tile(np.array(NEUTRAL), (len(u), 1))
    m = u[:, 1] >= 0
    uv[m] = face_uv(i, ft.tile_uv(B.VT[u[m, 1]]))
    v = u[:, 0]
    pc = cl.Piece(P[v], cl.tri(inv.reshape(-1, 4)), W[v], dict(nx=N[v, 0], ny=N[v, 1], nz=N[v, 2], u=uv[:, 0], v=uv[:, 1], f=nv[v], hf=m.astype(float)))
    pc = pc.keep_neg(np.where(pc.X['hf'] > 0.5, -1.0, -pc.X['f']))
    X = pc.X
    return g.part(pc.V, pc.F, g.unit(np.stack([X['nx'], X['ny'], X['nz']], 1)), norm_w(pc.W), SKIN, UV=np.stack([X['u'], X['v']], 1))


def eyes(name, P):
    B = h.base()
    i = NAMES.index(name)
    out = []
    for q in ('helper-l-eye', 'helper-r-eye'):
        vi, FF = cl.compact(B.faces[q])
        V = P[vi]
        ce = (V.max(0) + V.min(0)) / 2
        D = g.unit(V - ce)
        T = cl.tri(FF)
        fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        if np.einsum('ij,ij->i', fn, D[T].mean(1)).sum() < 0:
            T = T[:, ::-1]
        T = T[D[T].mean(1)[:, 2] > -0.1]
        W = np.zeros((len(V), len(h.BONES)))
        W[:, h.BI['head']] = 1
        # 虹膜处略鼓的角膜由法线表现
        out.append(g.compact(g.part(V, T, D, W, EYE, UV=eye_uv(i, D))))
    return g.join(out)


def hair_weights(V, J, chin):
    """垂到肩上的头发：越往下越跟着胸口走"""
    W = np.zeros((len(V), len(h.BONES)))
    w = sstep(J['neck_01'][1] - 0.05, chin + 0.01, V[:, 1])
    W[:, h.BI['head']] = w
    W[:, h.BI['spine_03']] = 1 - w
    return W


def alpha_points(H, atlas, n, seed=1):
    """头发片上不透明的地方撒点"""
    a = np.asarray(atlas)[..., 3] / 255
    r = np.random.default_rng(seed)
    F = H['F']
    V, UV = H['V'][F], H['UV'][F]
    ar = np.linalg.norm(np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]), axis=1)
    k = r.choice(len(F), size=n * 2, p=ar / ar.sum())
    u, v = r.uniform(size=(2, n * 2))
    f = u + v > 1
    u, v = np.where(f, 1 - u, u), np.where(f, 1 - v, v)
    w = np.stack([1 - u - v, u, v], 1)
    p = np.einsum('ij,ijk->ik', w, V[k])
    t = np.einsum('ij,ijk->ik', w, UV[k])
    q = a[np.clip((t[:, 1] * a.shape[0]).astype(int), 0, a.shape[0] - 1), np.clip((t[:, 0] * a.shape[1]).astype(int), 0, a.shape[1] - 1)]
    m = q > 0.35
    c = np.einsum('ij,ij->i', w, H['C'][F][k])
    return p[m][:n], c[m][:n]


def largest(V, F, least=0):
    """只留最大的一块（least > 0 时留面数超过 least 的所有块）"""
    from scipy.sparse.csgraph import connected_components
    from scipy import sparse
    A = sparse.coo_matrix((np.ones(len(F) * 2), (np.r_[F[:, 0], F[:, 1]], np.r_[F[:, 1], F[:, 2]])), shape=(len(V), len(V)))
    lab = connected_components(A, directed=False)[1]
    n = np.bincount(lab[F[:, 0]], minlength=lab.max() + 1)
    return F[(n > least if least else n == n.max())[lab[F[:, 0]]]]


class HairField:
    """头发占的空间：fn(q) < 0 在头发里"""

    def __init__(self, H, atlas, r=0.0060):
        self.p, self.c = alpha_points(H, atlas, 34000)
        self.T, self.r = cKDTree(self.p), r

    def __call__(self, q):
        return self.T.query(q, k=2, distance_upper_bound=0.05)[0].clip(max=0.05).mean(1) - self.r


def seen(V, F, rays=26, dist=0.6):
    """每个面往外半球撒射线，能射到外面去的比例（嘴里、眼窝里是 0）；沿法线 2.5 cm 内就碰壁的也算 0"""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    T = BVHTree.FromPolygons(V.tolist(), F.tolist(), all_triangles=True)
    n = g.unit(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]))
    k = np.arange(rays) + 0.5
    r, ph = np.sqrt(k / rays), np.pi * (1 + 5 ** 0.5) * k
    D = np.stack([r * np.cos(ph), r * np.sin(ph), np.sqrt(1 - k / rays)], 1)
    X = g.unit(np.cross(np.where(np.abs(n[:, 1:2]) < 0.9, [[0, 1.0, 0]], [[1.0, 0, 0]]), n))
    D = np.einsum('rk,fkc->frc', D, np.stack([X, np.cross(n, X), n], 1))
    c = V[F].mean(1) + n * 0.0004
    out, near = np.zeros(len(F)), np.zeros(len(F), bool)
    for i in range(len(F)):
        q = Vector(c[i])
        out[i] = sum(T.ray_cast(q, Vector(d), dist)[0] is None for d in D[i])
        near[i] = T.ray_cast(q, Vector(n[i]), 0.025)[0] is not None
    return out / rays, near


class HeadField:
    """头和脖子的实心体：耳朵鼻子都在，眼睛是闭合的球面，嘴缝合上"""

    def __init__(self, face, ey):
        V, F, N, U = face['V'], face['F'], face['N'], face['UV']
        v, near = seen(V, F)
        F = F[(v > 0.12) & ~near]
        b = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1], [.5, .5, 0], [.5, 0, .5], [0, .5, .5], [1 / 3] * 3])
        P = np.einsum('ij,kjc->kic', b, V[F]).reshape(-1, 3)
        n = g.unit(np.einsum('ij,kjc->kic', b, N[F]).reshape(-1, 3))
        self.uv = np.einsum('ij,kjc->kic', b, U[F]).reshape(-1, 2)
        self.side = np.repeat(np.sign(V[F].mean(1)[:, 0]), len(b))
        self.P, self.N = P, n
        k = (ey['N'][:, 2] > 0.3)
        self.T = cKDTree(np.concatenate([P, ey['V'][k]]))
        self.A, self.B = np.concatenate([P, ey['V'][k]]), np.concatenate([n, ey['N'][k]])

    def __call__(self, q, k=5):
        d, i = self.T.query(q, k=k)
        w = 1 / (d + 0.0015) ** 2
        w /= w.sum(1, keepdims=True)
        s = (np.einsum('ijk,ijk->ij', q[:, None] - self.A[i], self.B[i]) * w).sum(1)
        return np.clip(s, -d[:, 0], d[:, 0]) - 0.0006


def sample(fn, lo, hi, vox):
    """场在规则格子上的值"""
    ax = [np.arange(lo[i], hi[i] + vox * 0.5, vox) for i in range(3)]
    q = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    return fn(q.reshape(-1, 3)).reshape(q.shape[:3])


def march(vol, lo, vox, it=2, blur=0.7):
    """格子 -> 外表面网格（只留最大的一块，里面的空洞先填实），稍微磨平台阶"""
    from scipy.ndimage import binary_fill_holes, gaussian_filter
    from skimage.measure import marching_cubes
    f = np.clip(vol, -3 * vox, 3 * vox)
    f = np.where((f > 0) & binary_fill_holes(f <= 0), -vox, f)
    f = gaussian_filter(f, blur, mode='nearest')
    V, F, _, _ = marching_cubes(np.pad(f, 1, constant_values=3 * vox), 0.0, spacing=(vox,) * 3, allow_degenerate=False)
    V = V + lo - vox
    vol6 = np.einsum('ij,ij->i', V[F[:, 0]] - V.mean(0), np.cross(V[F[:, 1]] - V.mean(0), V[F[:, 2]] - V.mean(0))).sum()
    F = F if vol6 > 0 else F[:, ::-1]
    F = largest(V, F)
    return cl.smooth(V, F, it), F


def closing(vol, vox, r):
    """把窄缝和小洞填上（先胀 r 再缩 r），外形不变"""
    from scipy.ndimage import distance_transform_edt as edt
    k = int(np.ceil(r / vox)) + 2
    O = np.pad(vol < 0, k)
    D = edt(~O) * vox <= r
    f = r - edt(D) * vox
    return np.minimum(vol, f[k:-k, k:-k, k:-k])


def mass(hf, solid, lo, hi, vox, r):
    """头发和头合成的实心体"""
    return closing(np.minimum(sample(hf, lo, hi, vox), sample(solid, lo, hi, vox)), vox, r)


def hair_uv(V, c, top):
    """头发外壳 -> 发丝纹理：左右镜像，没有接缝"""
    a = np.abs(np.arctan2(V[:, 0], V[:, 2] - c[2])) / np.pi
    v = np.clip((top - V[:, 1]) / 0.46, 0, 1)
    x0, y0, n = STRAND
    return np.stack([(x0 + 4 + a * (n - 8)) / AW, (y0 + 4 + v * (n - 8)) / AH], -1)


def hull(hf, solid, r):
    """头发的外壳（远处代替发片）：和头合成一个实心体，取头发那部分外表面"""
    lo, hi, vox = hf.p.min(0) - 0.03, hf.p.max(0) + 0.03, 0.0062
    V, F = march(mass(hf, solid, lo, hi, vox, r), lo, vox, 3, 0.9)
    ce = V[F].mean(1)
    F = F[((hf(ce) < 0.0045) | (solid(ce) > 0.0045)) & (hf(ce) < 0.02) & (ce > lo + vox * 2).all(1) & (ce < hi - vox * 2).all(1)]
    F = largest(V, F, 80)
    pc = cl.Piece(V, F, np.zeros((len(V), 1))).sub(np.ones(len(F), bool))
    pc = g.relax(pc, 6, 0.012, 3)
    N = h.vnormals(cl.smooth(pc.V, pc.F, 3), pc.F)
    return pc.V, pc.F, N, hf.c[hf.T.query(pc.V, k=10)[1]].mean(1)


def look_uv(V, F, N, body, i):
    """按最近点取脸的贴图坐标；接缝在正中线上（头顶到后脑勺），左右两半分开取。返回 (顶点号, 面, 贴图坐标)"""
    on = body.uv[:, 1] < 0.75
    cx = V[F].mean(1)[:, 0]
    vi, fs, uv = [], [], []
    off = 0
    for sg in (1, -1):
        m = on & (body.side == sg)
        T, U, n = cKDTree(body.P[m]), body.uv[m], body.N[m]
        f = F[(cx >= 0) if sg > 0 else (cx < 0)]
        u, iv = np.unique(f, return_inverse=True)
        d, k = T.query(V[u], k=12)
        w = np.where(np.einsum('ijk,ik->ij', n[k], N[u]) > 0.2, 1.0, 1e-6) / (d + 0.0008) ** 3
        w /= w.sum(1, keepdims=True)
        t = np.einsum('ij,ijk->ik', w, U[k])
        t[d[:, 0] > 0.016] = np.nan
        vi.append(u); fs.append(iv.reshape(-1, 3) + off); uv.append(t)
        off += len(u)
    vi, fs, uv = np.concatenate(vi), np.concatenate(fs), np.concatenate(uv)
    # 脖子没有脸部贴图：整个三角形都换成中性色，免得从脸扫到中性块
    bad = np.isnan(uv[:, 0])[fs].any(1)
    u, iv = np.unique(fs[bad], return_inverse=True)
    fs = np.concatenate([fs[~bad], iv.reshape(-1, 3) + len(vi)])
    uv = np.concatenate([np.nan_to_num(uv, nan=0.0), np.tile(np.array(NEUTRAL), (len(u), 1))])
    return np.concatenate([vi, vi[u]]), fs, uv


def split_region(p, tag):
    """tag：每个面的区域。区域交界处的顶点拆开"""
    F = p['F']
    key = np.stack([F.ravel(), np.repeat(tag, 3)], 1)
    u, inv = np.unique(key, axis=0, return_inverse=True)
    q = {k: v[u[:, 0]] for k, v in p.items() if k != 'F'}
    q['F'] = inv.reshape(-1, 3)
    q['R'] = u[:, 1].astype(p['R'].dtype)
    return q


def eye_patches(name, face, L, V0, F0):
    """中景的眼睛：从正面看得见的那片眼球（杏仁形），贴在减面后的脸（V0, F0）前面一点点"""
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    near = BVHTree.FromPolygons(face['V'].tolist(), face['F'].tolist(), all_triangles=True)
    low = BVHTree.FromPolygons(V0.tolist(), F0.tolist(), all_triangles=True)
    hit = lambda T, x, y: T.ray_cast(Vector((x, y, 0.3)), Vector((0, 0, -1)), 0.4)[0]
    i, n, er = NAMES.index(name), 16, L['er']
    out = []
    for sg in (1, -1):
        ce = L['eye'] * np.array([sg, 1, 1])
        front = lambda x, y: ce[2] + np.sqrt(max(er ** 2 - (x - ce[0]) ** 2 - (y - ce[1]) ** 2, 1e-8))
        th = np.arange(n) / n * 2 * np.pi
        rad = np.zeros(n)
        for k in range(n):
            for r in np.arange(0.001, 0.0185, 0.0005):
                x, y = ce[0] + np.cos(th[k]) * r, ce[1] + np.sin(th[k]) * r
                q = hit(near, x, y)
                if q is not None and q[2] > front(x, y) - 0.0012:
                    break
            rad[k] = r
        rad = np.maximum(np.minimum(rad, (np.roll(rad, 1) + np.roll(rad, -1)) / 2 * 1.35), 0.0025)
        rr = np.concatenate([rad, rad * 0.5, [0]])
        aa = np.concatenate([th, th, [0]])
        xy = np.stack([ce[0] + np.cos(aa) * rr, ce[1] + np.sin(aa) * rr], 1)
        V = np.array([[x, y, front(x, y)] for x, y in xy])
        D = g.unit(V - ce)
        for q in V:
            r = hit(low, q[0], q[1])
            if r is not None:
                q[2] = r[2] + 0.0012
        f = []
        for k in range(n):
            j = (k + 1) % n
            f += [[k, j, n + j], [k, n + j, n + k], [n + k, n + j, 2 * n]]
        W = np.zeros((len(V), len(h.BONES)))
        W[:, h.BI['head']] = 1
        p = g.part(V, np.array(f), D, W, EYE, UV=eye_uv(i, D))
        p['A'] = np.concatenate([np.where(np.sin(th) > 0.12, 0.10, 0.62), np.where(np.sin(th) > 0.5, 0.70, 0.92), [0.95]])   # 上缘压暗当睫毛
        out.append(p)
    return {**g.join(out), 'A': np.concatenate([p['A'] for p in out])}


def build(name, atlas):
    s = name[0]
    R = kit.ref(s)
    P = hd.head_verts(name, R)
    J = R.J
    L = ft.landmarks(P)
    tex = ft.paint(name, P)
    chin = P[hd.CHIN, 1]
    sk = hr.Skull(P, L, pad=0.018 if s == 'f' else 0.012, neck=J['neck_01'][1])
    H = hr.STYLES[name](sk)
    if name == 'm5':
        H = hr.join([H, hr.beard(sk, P, L)])
    lash = hr.lashes(P, 1.0 if s == 'f' else 0.7)
    face = face_mesh(name, P, J)
    ey = eyes(name, P)
    hf, solid = HairField(H, atlas), HeadField(face, ey)
    HV, HF, HN, HC = hull(hf, solid, 0.014 if H['V'][:, 1].min() < chin - 0.05 else 0.008)
    # 脸的遮蔽：被头发外壳、身体、眼眶挡住
    B = h.base()
    F = B.faces['body']
    W = h.weights()
    bf = F[(W[:, h.BI['head']][F].max(1) < 0.02) & (P[F][:, :, 1].min(1) > 1.2)]
    u, inv = np.unique(bf, return_inverse=True)
    Nb = h.vnormals(P, F)[u]
    ex = (np.concatenate([HV, P[u] + Nb * 0.006]), np.concatenate([HF, cl.tri(inv.reshape(-1, 4)) + len(HV)]))
    both = g.join([face, ey])
    a = g.ao(both, ex, rays=40, dist=0.16)
    a = 0.32 + 0.68 * np.clip(a * 1.35, 0, 1)
    a[both['R'] == EYE] = np.clip(a[both['R'] == EYE] * 1.1, 0.55, 1)
    both['A'] = a
    hair = g.part(np.concatenate([H['V'], lash['V']]), np.concatenate([H['F'], lash['F'] + len(H['V'])]), np.concatenate([H['N'], lash['N']]),
                  hair_weights(np.concatenate([H['V'], lash['V']]), J, chin), np.concatenate([np.where(H['R'] == 1, TRIM, HAIR), np.full(len(lash['V']), TRIM)]),
                  np.concatenate([H['C'], lash['C']]), np.concatenate([H['UV'], lash['UV']]))
    hair['A'] = np.clip(hair['C'], 0.2, 1.25)
    out = dict(face=both, hair=hair)
    T = cKDTree(both['V'][: len(face['V'])])
    i = NAMES.index(name)
    top = H['V'][:, 1].max()
    long_ = H['V'][:, 1].min() < chin - 0.05
    ao = lambda V: a[T.query(V, k=3)[1]].mean(1)
    fw = cKDTree(face['V'])
    wt = lambda V: norm_w(face['W'][fw.query(V, k=4)[1]].mean(1))
    lo, hi = face['V'].min(0) - 0.012, face['V'].max(0) + 0.012
    # 半径只管脖子那一圈；下巴往上不限（不然长鼻子的鼻尖会被当成衣领外面剪掉）
    nf = lambda V: np.where(V[:, 1] > J['neck_01'][1] + 0.02, 1.0, o.neck_field(V, J, front=-0.045, side=-0.005, back=-0.035, r=0.14))
    # 中景、远景：封闭的脸减面 + 头发外壳；被头发盖住的头皮算头发；中景再贴两片眼睛
    V, F = march(closing(sample(solid, lo, hi, 0.0048), 0.0048, 0.0085), lo, 0.0048, 2)
    pc = cl.Piece(V, F, np.zeros((len(V), 1)))
    pc = pc.keep_neg(-nf(pc.V))
    N0 = h.vnormals(pc.V, pc.F)
    for lod, n1, n2 in (('mid', 1500, 1000 if long_ else 560), ('far', 240, 300 if long_ else 150)):
        V, F = cl.decimate(pc.V, pc.F, n1, boundary=1.0, keep=False)
        N = g.unit(cl.interp(pc.V, N0, V, 4))
        vi, fs, uv = look_uv(V, F, N, solid, i)
        f = g.part(V[vi], fs, N[vi], wt(V[vi]), SKIN, UV=uv)
        f['A'] = ao(f['V'])
        cov = (hf(f['V']) < (-0.001 if lod == 'mid' else 0.003))[f['F']].all(1)
        f = split_region(f, np.where(cov, HAIR, SKIN))
        ps = [f]
        if lod == 'mid':
            ps.append(eye_patches(name, face, L, V, F))
        V2, F2 = cl.decimate(HV, HF, n2, boundary=1.0, keep=False)
        k = cKDTree(HV).query(V2, k=3)[1]
        q = g.part(V2, F2, g.unit(HN[k].mean(1)), hair_weights(V2, J, chin), HAIR, UV=hair_uv(V2, sk.c, top))
        q['A'] = np.clip(HC[k].mean(1), 0.3, 1.15)
        ps.append(q)
        out[lod] = {**g.join(ps), 'A': np.concatenate([x['A'] for x in ps])}
    out['J'] = J
    out['L'] = {k: np.asarray(v).tolist() if np.ndim(v) else float(v) for k, v in L.items()}
    return out, tex


def strands(n, seed=4):
    """竖着的发丝明暗：大缕、小缕、单根三层"""
    from scipy.ndimage import gaussian_filter, map_coordinates
    r = np.random.default_rng(seed)
    m = np.zeros((n, n))
    for sx, sy, k in ((9.0, 150, 0.17), (3.2, 80, 0.13), (1.1, 40, 0.10)):
        a = gaussian_filter(r.normal(size=(n, n)), (sy, sx), mode='wrap')
        m += k * a / a.std()
    y, x = np.mgrid[:n, :n]
    w = gaussian_filter(r.normal(size=(n, n)), 60, mode='wrap')
    m = map_coordinates(m, [y, x + w / w.std() * 9], order=1, mode='wrap')
    return np.clip(0.86 + m, 0.34, 1.25)


def face_atlas(d, path=None):
    """12 张脸 + 眼球拼成一张 4096×2048"""
    A = np.ones((AH, AW, 3), np.float32)
    for i, n in enumerate(NAMES):
        c, r = i % 4, i // 4
        if os.path.exists(f'{d}/tex_{n}.npy'):
            A[r * 512:(r + 1) * 512, c * 1024:(c + 1) * 1024] = np.load(f'{d}/tex_{n}.npy')
        A[1536:1536 + 256, i * 256:(i + 1) * 256] = ft.eye_tile(256, IRIS.get(n, (0.085, 0.038, 0.016)), i)
    x0, y0, n = STRAND
    A[y0:y0 + n, x0:x0 + n] = strands(n)[..., None]
    im = Image.fromarray((ft.to_srgb(A / ft.ENC) * 255 + 0.5).astype(np.uint8))
    if path:
        im.save(path, quality=89, subsampling=0)
    return im


# ---------- 帽子 ----------
def hat_line(z, L):
    """帽子下沿的高度：额头高、后脑勺低。戴帽子时这条线以上的头发不画"""
    zc = L['eye'][2] - 0.072
    return L['eye'][1] + 0.046 + (z - zc - 0.075) * 0.24


def envelope(s):
    """这个性别 6 个头里最外面的那一圈（帽子谁戴都合适）：方位角 × 高度 -> 半径"""
    R = kit.ref(s)
    Ps = [hd.head_verts(f'{s}{i}', R) for i in range(1, 7)]
    L = ft.landmarks(Ps[0])
    c = hr.head_center(L)
    ph = np.linspace(-np.pi, np.pi, 73)
    el = np.linspace(-0.35, np.pi / 2, 24)
    out = np.zeros((len(ph), len(el)))
    B = h.base()
    W = h.weights()
    sel = np.nonzero((W[:13380, h.BI['head']] > 0.9))[0]
    ear = ft.mask('ears')
    for P in Ps:
        sk = hr.Skull(P, ft.landmarks(P))
        V = sk.V[(sk.ear < 0.2) & (sk.V[:, 1] > L['eye'][1] - 0.05)]
        d = V - c
        r = np.linalg.norm(d, axis=1)
        T = cKDTree(d / r[:, None])
        D = np.stack([np.sin(ph)[:, None] * np.cos(el), np.broadcast_to(np.sin(el), (len(ph), len(el))), np.cos(ph)[:, None] * np.cos(el)], -1)
        q = T.query(D.reshape(-1, 3), k=4)[1]
        out = np.maximum(out, r[q].mean(1).reshape(out.shape))
    return c, ph, el, out, L


def hat_rad(E, y, up=0.004):
    """高度 y（可以随方位变）处一圈的水平半径"""
    c, ph, el, R, L = E
    out = np.zeros(len(ph))
    for i in range(len(ph)):
        yy = c[1] + R[i] * np.sin(el)
        rr = R[i] * np.cos(el)
        out[i] = np.interp(np.broadcast_to(y, len(ph))[i], yy, rr)
    return out + up


def rings(E, prof, region, C=None):
    """一圈圈往上叠：prof = [(高度数组, 半径数组), ...]"""
    c, ph = E[0], E[1]
    n = len(ph) - 1
    P = np.stack([np.stack([c[0] + np.sin(ph[:n]) * r[:n], np.broadcast_to(y, len(ph))[:n], c[2] + np.cos(ph[:n]) * r[:n]], 1) for y, r in prof], 1)
    m = len(prof)
    W = np.zeros((n, m, len(h.BONES)))
    W[:, :, h.BI['head']] = 1
    N = np.zeros_like(P)
    p = g.grid(P, np.tile(g.unit(P - (c + [0, -0.02, 0])), 1), W, region, None if C is None else np.tile(C, (n, 1)), wrap=True)
    p['N'] = h.vnormals(p['V'], p['F'])
    if np.einsum('ij,ij->i', p['N'], p['V'] - c).sum() < 0:
        p['N'] = -p['N']
    return p


def bill(E, L, y0, half, out, drop, curve, region, seg=22, thick=0.004, C=1.0):
    """帽檐：额头前面一片往前伸的弧形板。half 半张角，out 伸出多少，drop 前端低多少，curve 两侧下弯"""
    c, ph = E[0], E[1]
    a = np.linspace(-half, half, seg)
    r0 = np.interp(a, ph, hat_rad(E, y0, 0.004))
    yb = np.interp(a, ph, np.broadcast_to(y0, len(ph)))
    rows = []
    for t in np.linspace(0, 1, 6):
        ext = out * np.sqrt(np.clip(1 - (a / half) ** 2, 0, 1)) ** 0.8 * t
        x = np.sin(a) * r0
        z = np.cos(a) * r0 + ext
        rows.append(np.stack([c[0] + x * (1 - 0.06 * t), yb + 0.002 - drop * t ** 1.2 - curve * (a / half) ** 2 * (0.35 + 0.65 * t), c[2] + z], 1))
    T_ = np.stack(rows, 1)
    ps = []
    for s, up in ((1, 0.0), (-1, -thick)):
        P = T_ + np.array([0, up, 0])
        W = np.zeros(P.shape[:2] + (len(h.BONES),))
        W[:, :, h.BI['head']] = 1
        q = g.grid(P, np.tile(np.array([0, float(s), 0]), P.shape[:2] + (1,)), W, region, np.full(P.shape[:2], C if s > 0 else 0.55 * C))
        nn = h.vnormals(q['V'], q['F'])
        q['N'] = nn if (nn[:, 1].sum() * s) > 0 else -nn
        ps.append(q)
    # 前沿封边
    e = np.stack([T_[:, -1], T_[:, -1] + [0, -thick, 0]], 1)
    W = np.zeros((seg, 2, len(h.BONES)))
    W[:, :, h.BI['head']] = 1
    fr = g.unit(e - c) * [1, 0, 1]
    ps.append(g.grid(e, g.unit(fr), W, region, np.full((seg, 2), 0.8 * C)))
    return g.join(ps)


def hats(s):
    E = envelope(s)
    c, ph, el, R, L = E
    zc = c[2]
    z = zc + np.cos(ph) * hat_rad(E, np.full(len(ph), L['eye'][1] + 0.04), 0)
    y0 = hat_line(z, L)
    top = c[1] + R[:, -1].max()
    out = {}
    fr = np.clip(np.cos(ph), 0, 1)
    # 警帽：帽墙 + 往外撑开的帽顶 + 亮面帽檐 + 帽徽
    r0 = hat_rad(E, y0 + 0.01, 0.005)
    w = [(y0 - 0.001, r0 - 0.003), (y0, r0), (y0 + 0.034, r0 + 0.001)]
    yc = y0 + 0.034
    crown = [(yc, r0 + 0.001), (yc + 0.010 + 0.004 * fr, r0 + 0.013), (yc + 0.026 + 0.012 * fr, r0 + 0.027), (yc + 0.036 + 0.018 * fr, r0 + 0.026),
             (yc + 0.040 + 0.020 * fr, r0 + 0.012), (yc + 0.040 + 0.016 * fr, (r0 + 0.0) * 0.6), (np.full(len(ph), (yc + 0.040 + 0.012 * fr).mean()), r0 * 0.02)]
    parts = [rings(E, w, TRIM, [0.7, 1.0, 1.0]), rings(E, crown, HAT, [0.7, 0.8, 0.95, 1.0, 1.0, 1.0, 1.0]),
             bill(E, L, y0 + 0.002, 1.02, 0.052, 0.020, 0.012, TRIM, C=0.8)]
    fz = c[2] + r0[36] + 0.0035
    fy = y0[36] + 0.030
    pts = [(0, 0.024), (0.010, 0.019), (0.019, 0.020), (0.017, 0.002), (0.010, -0.013), (0, -0.022), (-0.010, -0.013), (-0.017, 0.002), (-0.019, 0.020), (-0.010, 0.019)]
    V = np.array([[0, fy, fz + 0.007]] + [[x, fy + y, fz + 0.002 + 0.004 * (y > 0)] for x, y in pts])
    W = np.zeros((len(V), len(h.BONES))); W[:, h.BI['head']] = 1
    F = np.array([[0, 1 + (i + 1) % 10, 1 + i] for i in range(10)])
    parts.append(g.part(V, F, np.tile(np.array([0, 0.15, 1.0]), (len(V), 1)), W, METAL))
    out['cop'] = g.join(parts)
    # 棒球帽：六片帽身、前面略高、弯帽檐、顶上一粒扣
    ks = np.linspace(0, 1, 9)
    prof = [(y0 - 0.002, hat_rad(E, y0, 0.003))]
    for t in ks:
        e = np.arcsin(np.clip((y0 - c[1]) / 0.11, -0.5, 0.6))
        a = e + (np.pi / 2 - e) * t
        rad = np.array([np.interp(a[i], el, R[i]) for i in range(len(ph))]) + 0.0065 + 0.007 * np.sin(np.pi * t) + 0.007 * fr * np.sin(np.pi * np.clip(t * 1.25, 0, 1))
        prof.append((c[1] + rad * np.sin(a), np.maximum(rad * np.cos(a), 0.001)))
    seam = np.ones(len(ph))
    body_ = rings(E, prof, HAT, [0.7] + [1.0] * len(ks))
    th = np.arctan2(body_['V'][:, 0], body_['V'][:, 2] - c[2])
    body_['C'] *= 1 - 0.28 * np.exp(-((np.abs(((th / (np.pi / 3)) % 1) - 0.5) - 0.5) / 0.06) ** 2) * (body_['V'][:, 1] < top)
    out['cap'] = g.join([body_, bill(E, L, y0 + 0.001, 1.0, 0.072, 0.014, 0.020, HAT, C=0.95)])
    # 毛线帽：贴头，下面翻一圈
    y1 = y0 - 0.012
    prof = [(y1, hat_rad(E, y1, 0.004)), (y1 - 0.003, hat_rad(E, y1, 0.010)), (y1 + 0.022, hat_rad(E, y1 + 0.02, 0.0125)), (y1 + 0.046, hat_rad(E, y1 + 0.045, 0.011)), (y1 + 0.049, hat_rad(E, y1 + 0.048, 0.0065))]
    for t in np.linspace(0, 1, 8)[1:]:
        e = np.arcsin(np.clip((y1 + 0.049 - c[1]) / 0.11, -0.5, 0.8))
        a = e + (np.pi / 2 - e) * t
        rad = np.array([np.interp(a[i], el, R[i]) for i in range(len(ph))]) + 0.007 + 0.013 * t ** 2
        prof.append((c[1] + rad * np.sin(a), np.maximum(rad * np.cos(a), 0.001)))
    out['beanie'] = rings(E, prof, HAT, [0.6, 0.8, 1.0, 1.0, 0.72] + [1.0] * 7)
    r = {}
    for k, p in out.items():
        p['A'] = p['C'].copy()
        near = g.compact(p)
        mid = kit.shrink(near, 260)
        far = kit.shrink(near, 60)
        for q in (mid, far):
            q['A'] = cl.interp(near['V'], near['A'][:, None], q['V'], 4)[:, 0]
        r[k] = dict(near=near, mid=mid, far=far, J=kit.ref(s).J)
    ln = [float(hat_line(0.0, L)), 0.24]
    return r, ln


if __name__ == '__main__':
    d = sys.argv[1]
    os.makedirs(d, exist_ok=True)
    pa = f'{d}/hair.png'
    if not os.path.exists(pa):
        hr.atlas(pa)
    atlas = Image.open(pa)
    for n in sys.argv[2:]:
        t = time.time()
        if n == 'hats':
            r = {s: hats(s) for s in 'mf'}
            pickle.dump(r, open(f'{d}/hats.pkl', 'wb'))
            print('hats', {s: {k: [len(q[l]['F']) for l in ('near', 'mid', 'far')] for k, q in r[s][0].items()} for s in 'mf'}, round(time.time() - t, 1), 's', flush=True)
            continue
        r, tex = build(n, atlas)
        pickle.dump(r, open(f'{d}/{n}.pkl', 'wb'))
        np.save(f'{d}/tex_{n}.npy', tex.astype(np.float32))
        print(n, {k: len(r[k]['F']) for k in ('face', 'hair', 'mid', 'far')}, round(time.time() - t, 1), 's', flush=True)
