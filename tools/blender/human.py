# 人体底模：MakeHuman / MPFB2 的公开素材（CC0，见 README「人物模型」），在这里混合性别、年龄、体型、脸型，
# 再把手臂放下来、腿并拢，得到游戏用的静止姿势和骨骼。
# 坐标：y 向上，人脸朝 +z，人的左手在 +x，单位米，脚底 y = 0。
import gzip
import json
import os
import numpy as np
from scipy import sparse

DATA = os.environ.get('MPFB_DATA', '/tmp/hum/x_anny/anny/data/mpfb2')

# 游戏里用的骨头（手指的权重并进手掌）
BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head',
         'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l',
         'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
         'thigh_l', 'calf_l', 'foot_l', 'ball_l',
         'thigh_r', 'calf_r', 'foot_r', 'ball_r']
BI = {b: i for i, b in enumerate(BONES)}
PARENT = {'pelvis': None, 'spine_01': 'pelvis', 'spine_02': 'spine_01', 'spine_03': 'spine_02', 'neck_01': 'spine_03', 'head': 'neck_01'}
for _s in 'lr':
    PARENT.update({f'clavicle_{_s}': 'spine_03', f'upperarm_{_s}': f'clavicle_{_s}', f'lowerarm_{_s}': f'upperarm_{_s}', f'hand_{_s}': f'lowerarm_{_s}',
                   f'thigh_{_s}': 'pelvis', f'calf_{_s}': f'thigh_{_s}', f'foot_{_s}': f'calf_{_s}', f'ball_{_s}': f'foot_{_s}'})


class Base:
    """读一次底模：顶点（分米）、四边形面、UV、分组、骨骼权重、关节小方块"""

    def __init__(self):
        V, VT, self.gf = [], [], {}
        cur = None
        for line in open(f'{DATA}/3dobjs/base.obj'):
            p = line.split()
            if not p:
                continue
            if p[0] == 'v':
                V.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt':
                VT.append([float(x) for x in p[1:3]])
            elif p[0] == 'g':
                cur = p[1]
            elif p[0] == 'f':
                a = [q.split('/') for q in p[1:]]
                self.gf.setdefault(cur, []).append(([int(q[0]) - 1 for q in a], [int(q[1]) - 1 for q in a]))
        self.V = np.array(V)
        self.VT = np.array(VT)
        self.joint = {}
        for g, fs in self.gf.items():
            if g.startswith('joint'):
                self.joint[g] = np.unique(np.concatenate([f[0] for f in fs]))
        self.faces = {g: np.array([f[0] for f in fs]) for g, fs in self.gf.items() if not g.startswith('joint')}
        self.uvs = {g: np.array([f[1] for f in fs]) for g, fs in self.gf.items() if not g.startswith('joint')}
        rig = json.load(open(f'{DATA}/rigs/standard/rig.game_engine.json'))
        self.rig = rig.get('bones', rig)
        self.wraw = json.load(open(f'{DATA}/rigs/standard/weights.game_engine.json'))['weights']
        self.cache = {}

    def target(self, name):
        """形变目标：每个顶点的位移（分米），没有这个文件时返回 None"""
        if name in self.cache:
            return self.cache[name]
        p = f'{DATA}/targets/{name}.target.gz'
        out = None
        if os.path.exists(p):
            out = np.zeros_like(self.V)
            for line in gzip.open(p, 'rt'):
                q = line.split()
                if len(q) == 4 and q[0][0] != '#':
                    out[int(q[0])] = [float(x) for x in q[1:]]
        self.cache[name] = out
        return out


_base = None


def base():
    global _base
    if _base is None:
        _base = Base()
    return _base


def _split(v, lo, mid, hi):
    """0..1 的滑块 -> 相邻两个目标的权重"""
    return {lo: 1 - v * 2, mid: v * 2} if v < 0.5 else {mid: 1 - (v - 0.5) * 2, hi: (v - 0.5) * 2}


def shape(sp):
    """sp：gender(0 女..1 男) age(0.5 青年..1 老年) muscle weight height prop cup firm（0..1，0.5 为中间）
    race={'asian':..,'caucasian':..,'african':..}，detail={'nose/nose-width1-decr': 0.5, ...}（左右成对的只写去掉 l- 的名字）"""
    B = base()
    V = B.V.copy()
    g = sp.get('gender', 1.0)
    G = {'male': g, 'female': 1 - g}
    A = _split(sp.get('age', 0.5), 'child', 'young', 'old')
    M = _split(sp.get('muscle', 0.5), 'minmuscle', 'averagemuscle', 'maxmuscle')
    W = _split(sp.get('weight', 0.5), 'minweight', 'averageweight', 'maxweight')
    H = _split(sp.get('height', 0.5), 'minheight', '', 'maxheight')
    P = _split(sp.get('prop', 0.5), 'uncommonproportions', '', 'idealproportions')
    C = _split(sp.get('cup', 0.5), 'mincup', 'averagecup', 'maxcup')
    F = _split(sp.get('firm', 0.5), 'minfirmness', 'averagefirmness', 'maxfirmness')
    R = sp.get('race', {'asian': 0.33, 'caucasian': 0.34, 'african': 0.33})
    rs = sum(R.values())

    def add(name, w):
        nonlocal V
        if abs(w) > 1e-5:
            t = B.target(name)
            if t is not None:
                V = V + t * w
    for gn, gw in G.items():
        for an, aw in A.items():
            for rn, rw in R.items():
                add(f'macrodetails/{rn}-{gn}-{an}', gw * aw * rw / rs)
            for mn, mw in M.items():
                for wn, ww in W.items():
                    k = gw * aw * mw * ww
                    if k <= 1e-6:
                        continue
                    nm = f'{gn}-{an}-{mn}-{wn}'
                    add(f'macrodetails/universal-{nm}', k)
                    for hn, hw in H.items():
                        if hn:
                            add(f'macrodetails/height/{nm}-{hn}', k * hw)
                    for pn, pw in P.items():
                        if pn:
                            add(f'macrodetails/proportions/{nm}-{pn}', k * pw)
                    if gn == 'female':
                        for cn, cw in C.items():
                            for fn, fw in F.items():
                                add(f'breast/{nm}-{cn}-{fn}', k * cw * fw)
    for name, w in sp.get('detail', {}).items():
        d, f = name.split('/')
        if B.target(name) is not None:
            add(name, w)
        else:
            add(f'{d}/l-{f}', w)
            add(f'{d}/r-{f}', w)
            assert B.target(f'{d}/l-{f}') is not None, name
    V = V * 0.1
    return V


# ---------- 权重 ----------
def weights():
    """(顶点数, 骨头数) 的权重；手指并进手掌，Root 并进骨盆"""
    B = base()
    W = np.zeros((len(B.V), len(BONES)))
    for b, lst in B.wraw.items():
        if not lst:
            continue
        nm = b
        if b == 'Root':
            nm = 'pelvis'
        elif b not in BI:
            nm = 'hand_' + b[-1]
        a = np.array(lst)
        np.add.at(W, (a[:, 0].astype(int), BI[nm]), a[:, 1])
    s = W.sum(1, keepdims=True)
    return W / np.maximum(s, 1e-9)


def full_weights():
    B = base()
    names = [b for b in B.wraw]
    W = np.zeros((len(B.V), len(names)))
    for i, b in enumerate(names):
        if B.wraw[b]:
            a = np.array(B.wraw[b])
            W[a[:, 0].astype(int), i] = a[:, 1]
    return names, W / np.maximum(W.sum(1, keepdims=True), 1e-9)


def joints(V):
    """每根骨头的起点（关节位置），指头也算"""
    B = base()
    J = {}
    for b, d in B.rig.items():
        h = d['head']
        if h['strategy'] == 'CUBE':
            J[b] = V[B.joint[h['cube_name']]].mean(0)
        else:
            J[b] = V[h['vertex_indices']].mean(0)
    return J


# ---------- 摆姿势 ----------
def rotm(axis, ang):
    a = np.asarray(axis, float)
    a = a / np.linalg.norm(a)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


def align(a, b):
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    v = np.cross(a, b)
    s = np.linalg.norm(v)
    if s < 1e-9:
        return np.eye(3)
    return rotm(v, np.arctan2(s, a @ b))


def laplace(F, n):
    """面 -> 均匀权重的邻接平均矩阵"""
    E = np.concatenate([np.stack([F[:, i], F[:, (i + 1) % F.shape[1]]], 1) for i in range(F.shape[1])])
    E = np.concatenate([E, E[:, ::-1]])
    A = sparse.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(n, n)).tocsr()
    A.data[:] = 1.0
    d = np.asarray(A.sum(1)).ravel()
    return sparse.diags(1.0 / np.maximum(d, 1)) @ A, d > 0


def all_faces():
    B = base()
    return np.concatenate([f for g, f in B.faces.items()])


def pose_rest(V, arm=9.0, elbow=14.0, legx=0.088, toe=7.0, curl=1.0):
    """A 字姿势 -> 站着、手臂自然下垂。返回新的顶点和关节。
    arm：上臂离竖直的角度；elbow：肘弯；legx：脚踝离中线的距离；toe：脚尖外八"""
    B = base()
    names, W = full_weights()
    J0 = joints(V)
    par = {b: B.rig[b]['parent'] or None for b in names}
    kids = {}
    R = {b: np.eye(3) for b in names}       # 每根骨头的整体旋转（相对底模姿势）
    order = []

    def walk(b):
        order.append(b)
        for c in names:
            if par[c] == b:
                walk(c)
    walk('Root')
    want = {}
    for s, sg in (('l', 1), ('r', -1)):
        a = np.radians(arm)
        ud = np.array([np.sin(a) * sg, -np.cos(a), -0.03])
        want[f'upperarm_{s}'] = align(J0[f'lowerarm_{s}'] - J0[f'upperarm_{s}'], ud)
        e = np.radians(elbow)
        fd = np.array([np.sin(a * 0.4) * sg, -np.cos(e), np.sin(e)])
        R1 = want[f'upperarm_{s}']
        fv = R1 @ (J0[f'hand_{s}'] - J0[f'lowerarm_{s}'])
        want[f'lowerarm_{s}'] = align(fv, fd) @ R1
        hd = np.array([0.02 * sg, -1.0, 0.16])
        # 掌心朝向大腿：先对齐手掌方向，再绕着前臂转到拇指朝前
        hv = want[f'lowerarm_{s}'] @ (J0[f'middle_01_{s}'] - J0[f'hand_{s}'])
        Rh = align(hv, hd) @ want[f'lowerarm_{s}']
        th = Rh @ (J0[f'index_01_{s}'] - J0[f'pinky_01_{s}'])
        ax = hd / np.linalg.norm(hd)
        t = th - ax * (th @ ax)
        g = np.array([-0.32 * sg, 0, 1.0])
        g = g - ax * (g @ ax)
        ang = np.arctan2(np.cross(t, g) @ ax, t @ g)
        Rt = rotm(ax, ang)
        want[f'hand_{s}'] = Rt @ Rh
        # 前臂跟着手转一半（旋前旋后）
        fa = fd / np.linalg.norm(fd)
        want[f'lowerarm_{s}'] = rotm(fa, ang * 0.45) @ want[f'lowerarm_{s}']
        # 腿收拢到髋宽
        hip, ank = J0[f'thigh_{s}'], J0[f'foot_{s}']
        d = ank - hip
        tx = legx * sg - hip[0]
        nd = np.array([tx, -np.sqrt(max(1e-6, d @ d - tx * tx - d[2] * d[2])), d[2]])
        Rl = align(d, nd)
        want[f'thigh_{s}'] = Rl
        want[f'calf_{s}'] = Rl
        fdv = J0[f'ball_{s}'] - J0[f'foot_{s}']
        cur = np.arctan2(fdv[0] * sg, fdv[2])
        want[f'foot_{s}'] = rotm([0, 1, 0], (np.radians(toe) - cur) * sg)
    J, RR = {}, {}
    for b in order:
        p = par[b]
        if b in want:
            RR[b] = want[b]
        else:
            RR[b] = RR[p].copy() if p else np.eye(3)
            for s, sg in (('l', 1), ('r', -1)):
                # 手指自然弯曲
                if b.endswith('_' + s) and b.split('_')[0] in ('index', 'middle', 'ring', 'pinky', 'thumb'):
                    f, k = b.split('_')[0], int(b.split('_')[1])
                    hr = RR[f'hand_{s}']
                    if f == 'thumb':
                        if k == 1:
                            # 拇指往食指这边靠
                            td = hr @ (J0[f'thumb_03_{s}'] - J0[f'thumb_01_{s}'])
                            md = hr @ (J0[f'index_02_{s}'] - J0[f'index_01_{s}'])
                            td, md = td / np.linalg.norm(td), md / np.linalg.norm(md)
                            RR[b] = align(td, td * 0.62 + md * 0.38) @ RR[b]
                        continue
                    deg = {'index': (16, 24, 14), 'middle': (22, 28, 16), 'ring': (27, 30, 18), 'pinky': (31, 30, 18)}[f][k - 1] * curl
                    knuck = hr @ (J0[f'index_01_{s}'] - J0[f'pinky_01_{s}'])
                    if k == 1:
                        # 底模的手指是张开的：往中指方向并拢
                        fd1 = hr @ (J0[f'{f}_02_{s}'] - J0[f'{f}_01_{s}'])
                        md = hr @ (J0[f'middle_02_{s}'] - J0[f'middle_01_{s}'])
                        fd1, md = fd1 / np.linalg.norm(fd1), md / np.linalg.norm(md)
                        RR[b] = align(fd1, fd1 * 0.3 + md * 0.7) @ RR[b]
                    RR[b] = rotm(knuck, -np.radians(deg) * sg) @ RR[b]
        if p is None:
            J[b] = J0[b].copy()
        else:
            J[b] = J[p] + RR[p] @ (J0[b] - J0[p])
    out = np.zeros_like(V)
    for i, b in enumerate(names):
        w = W[:, i:i + 1]
        if w.max() > 0:
            out += w * ((V - J0[b]) @ RR[b].T + J[b])
    none = W.sum(1) < 0.5
    out[none] = V[none]
    # 关节处用"先抹平再补回细节"的办法去掉蒙皮塌陷（delta mush），只在肩、髋、肘附近起作用
    F = all_faces()
    L, has = laplace(F, len(V))

    def smooth(P, it):
        for _ in range(it):
            P = np.where(has[:, None], L @ P, P)
        return P
    S0, S1 = smooth(V, 12), smooth(out, 12)
    fr0, fr1 = frames(S0, F), frames(S1, F)
    d = np.einsum('nij,nj->ni', np.transpose(fr0, (0, 2, 1)), V - S0)
    mush = S1 + np.einsum('nij,nj->ni', fr1, d)
    # 影响范围：离肩/髋/肘关节近、并且权重是混合的地方
    k = np.zeros(len(V))
    for s in 'lr':
        for b, r in ((f'upperarm_{s}', 0.15), (f'thigh_{s}', 0.17), (f'lowerarm_{s}', 0.09), (f'hand_{s}', 0.05)):
            k = np.maximum(k, np.clip(1.4 * (1 - np.linalg.norm(out - J[b], axis=1) / r), 0, 1))
    k = (L @ (L @ k))[:, None]
    out = out * (1 - k) + mush * k
    # 脚底落在 y = 0
    body = np.arange(13380)
    y0 = out[body, 1].min()
    out[:, 1] -= y0
    for b in J:
        J[b] = J[b] - np.array([0, y0, 0])
    return out, J


def vnormals(V, F):
    n = np.zeros_like(V)
    k = F.shape[1]
    for i in range(1, k - 1):
        fn = np.cross(V[F[:, i]] - V[F[:, 0]], V[F[:, i + 1]] - V[F[:, 0]])
        for j in (0, i, i + 1):
            np.add.at(n, F[:, j], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def frames(V, F):
    """每个顶点的局部坐标架：法线 + 朝着一个固定邻居的切线（同一个网格换姿势后坐标架能对上）"""
    n = vnormals(V, F)
    nb = np.arange(len(V))
    for i in range(F.shape[1]):
        nb[F[:, i]] = F[:, (i + 1) % F.shape[1]]
    t = V[nb] - V
    t = t - n * np.einsum('ij,ij->i', t, n)[:, None]
    l = np.linalg.norm(t, axis=1, keepdims=True)
    t = np.where(l > 1e-9, t / np.maximum(l, 1e-12), np.array([1.0, 0, 0]))
    b2 = np.cross(n, t)
    return np.stack([t, b2, n], axis=2)


def bone_joints(J):
    return np.array([J[b] for b in BONES])
