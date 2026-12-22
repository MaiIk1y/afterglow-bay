# 衣服：从底模的"紧身衣"网格截出衣片 -> 加松量 -> 均匀重划网格 -> Blender 布料模拟（手臂从张开慢慢放下）-> 自然的垂坠和褶皱
import numpy as np
import bpy
import pymeshlab
from scipy import sparse
from scipy.spatial import cKDTree
import human as h
import carkit as ck


# ---------- 细分（Catmull-Clark，写成稀疏矩阵，坐标和权重一起细分） ----------
def catmull(F, n):
    nf = len(F)
    fp = sparse.coo_matrix((np.full(nf * 4, 0.25), (np.repeat(np.arange(nf), 4), F.ravel())), shape=(nf, n)).tocsr()
    E = np.concatenate([np.stack([F[:, i], F[:, (i + 1) % 4]], 1) for i in range(4)])
    Es = np.sort(E, 1)
    u, inv, cnt = np.unique(Es, axis=0, return_inverse=True, return_counts=True)
    inv = inv.ravel()
    ne = len(u)
    fi = np.tile(np.arange(nf), 4)
    mid = sparse.coo_matrix((np.full(ne * 2, 0.5), (np.repeat(np.arange(ne), 2), u.ravel())), shape=(ne, n)).tocsr()
    ef = sparse.coo_matrix((np.ones(len(inv)), (inv, fi)), shape=(ne, nf)).tocsr()
    inner = (cnt == 2).astype(float)
    ep = sparse.diags(inner * 0.5 + (1 - inner)) @ mid + sparse.diags(inner * 0.25) @ (ef @ fp)
    # 顶点
    bd = np.zeros(n, bool)
    bd[u[cnt == 1].ravel()] = True
    vf = sparse.coo_matrix((np.ones(nf * 4), (F.ravel(), np.repeat(np.arange(nf), 4))), shape=(n, nf)).tocsr()
    ve = sparse.coo_matrix((np.ones(ne * 2), (u.ravel(), np.repeat(np.arange(ne), 2))), shape=(n, ne)).tocsr()
    val = np.maximum(np.asarray(ve.sum(1)).ravel(), 1)
    nfc = np.maximum(np.asarray(vf.sum(1)).ravel(), 1)
    I = sparse.identity(n, format='csr')
    inn = sparse.diags((~bd).astype(float))
    vi = sparse.diags(1.0 / val) @ (sparse.diags(1.0 / nfc) @ vf @ fp + 2.0 * sparse.diags(1.0 / val) @ ve @ mid) + sparse.diags((val - 3.0) / val) @ I
    be = sparse.diags((cnt == 1).astype(float))
    vb = 0.5 * I + 0.25 * (ve @ be @ mid)
    vp = inn @ vi + sparse.diags(bd.astype(float)) @ vb
    S = sparse.vstack([vp, ep, fp]).tocsr()
    m = [n + inv[i * nf:(i + 1) * nf] for i in range(4)]     # 第 i 条边的中点
    c = n + ne + np.arange(nf)
    Q = np.concatenate([np.stack([F[:, i], m[i], c, m[(i + 3) % 4]], 1) for i in range(4)])
    return S, Q


def compact(F):
    used, inv = np.unique(F, return_inverse=True)
    return used, inv.reshape(F.shape)


class Suit:
    """底模的紧身衣（或皮肤）细分后的样子：任意姿势下的顶点 = S @ 底模顶点"""

    def __init__(self, groups=('helper-tights',), levels=2):
        B = h.base()
        F = np.concatenate([B.faces[g] for g in groups])
        used, F = compact(F)
        S = sparse.coo_matrix((np.ones(len(used)), (np.arange(len(used)), used)), shape=(len(used), len(B.V))).tocsr()
        for _ in range(levels):
            S1, F = catmull(F, S.shape[0])
            S = S1 @ S
        self.S, self.F = S, F
        self.W = S @ h.weights()
        self.W /= np.maximum(self.W.sum(1, keepdims=True), 1e-9)

    def at(self, V):
        return self.S @ V


def tri(Q):
    return np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])


def remesh(V, F, edge, iters=6, W=None):
    """等边重划网格，附带的逐点数据按最近点插值"""
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(V, F))
    ms.meshing_isotropic_explicit_remeshing(iterations=iters, targetlen=pymeshlab.PureValue(edge), adaptive=False, featuredeg=60, checksurfdist=False)
    ms.meshing_remove_duplicate_vertices()
    ms.meshing_remove_unreferenced_vertices()
    m = ms.current_mesh()
    V2, F2 = m.vertex_matrix().copy(), m.face_matrix().copy().astype(np.int64)
    if W is None:
        return V2, F2
    return V2, F2, interp(V, W, V2)


def interp(V, A, P, k=6):
    d, i = cKDTree(V).query(P, k=k)
    w = 1.0 / np.maximum(d, 1e-6) ** 2
    w /= w.sum(1, keepdims=True)
    return np.einsum('ij,ijk->ik', w, A[i])


def decimate(V, F, target, W=None, boundary=1.0, keep=True):
    """二次误差减面，保住边界；逐点数据按最近点插值"""
    ms = pymeshlab.MeshSet()
    ms.add_mesh(pymeshlab.Mesh(V, F))
    ms.meshing_decimation_quadric_edge_collapse(targetfacenum=int(target), qualitythr=0.45, preserveboundary=keep, boundaryweight=boundary,
                                                preservenormal=True, preservetopology=True, optimalplacement=keep, planarquadric=True, planarweight=0.002)
    ms.meshing_remove_unreferenced_vertices()
    m = ms.current_mesh()
    V2, F2 = m.vertex_matrix().copy(), m.face_matrix().copy().astype(np.int64)
    if W is None:
        return V2, F2
    return V2, F2, interp(V, W, V2)


def smooth(V, F, it=5, lam=0.5, keep=None):
    L, has = h.laplace(F, len(V))
    for _ in range(it):
        N = V + lam * (L @ V - V)
        if keep is not None:
            N[keep] = V[keep]
        V = N
    return V


def boundary_verts(F, n):
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    u, c = np.unique(E, axis=0, return_counts=True)
    b = np.zeros(n, bool)
    b[u[c == 1].ravel()] = True
    return b


# ---------- 布料模拟 ----------
def simulate(col_seq, col_F, V, F, pin=None, frames=45, move=18, quality=6, mass=0.3, tension=15.0, bend=0.5, shrink=0.0, friction=12.0,
             gap=0.004, selfcol=False, damp=5.0, gravity=1.0, pressure=0.0, V_seq=None, air=1.0):
    """col_seq：碰撞体（身体）的一串姿势，前 move 帧里依次变过去；pin：每个顶点 0..1 的固定程度；V_seq：衣服被钉住的点跟着走的姿势"""
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, frames
    sc.gravity = (0, 0, -9.81 * gravity)

    def mk(name, P, FF):
        me = bpy.data.meshes.new(name)
        me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist(), [], FF if isinstance(FF, list) else np.asarray(FF).tolist())
        o = bpy.data.objects.new(name, me)
        sc.collection.objects.link(o)
        return o

    def keys(o, seq):
        o.shape_key_add(name='b')
        ks = []
        for i, P in enumerate(seq[1:]):
            k = o.shape_key_add(name=f'k{i}')
            k.data.foreach_set('co', np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).astype(np.float32).ravel())
            ks.append(k)
        n = len(ks)
        for i, k in enumerate(ks):
            a, b, c = 1 + move * i / n, 1 + move * (i + 1) / n, 1 + move * (i + 2) / n
            k.value = 0
            k.keyframe_insert('value', frame=a)
            k.value = 1
            k.keyframe_insert('value', frame=b)
            if i < n - 1:
                k.value = 0
                k.keyframe_insert('value', frame=c)
    col = mk('col', col_seq[0], col_F)
    if len(col_seq) > 1:
        keys(col, col_seq)
    col.modifiers.new('c', 'COLLISION')
    col.collision.thickness_outer = gap
    col.collision.thickness_inner = 0.05
    col.collision.cloth_friction = friction
    ob = mk('cloth', V, F)
    if V_seq is not None:
        keys(ob, V_seq)
    md = ob.modifiers.new('cl', 'CLOTH')
    cs = md.settings
    cs.quality = quality
    cs.mass = mass
    cs.air_damping = air
    cs.tension_stiffness = cs.compression_stiffness = tension
    cs.shear_stiffness = tension * 0.4
    cs.bending_stiffness = bend
    cs.tension_damping = cs.compression_damping = damp
    cs.shear_damping = damp
    cs.bending_damping = 0.5
    cs.shrink_min = shrink
    if pressure:
        cs.use_pressure = True
        cs.uniform_pressure_force = pressure
    md.collision_settings.collision_quality = 3
    md.collision_settings.distance_min = gap
    md.collision_settings.use_self_collision = selfcol
    md.collision_settings.self_distance_min = gap
    if pin is not None:
        g = ob.vertex_groups.new(name='pin')
        for w in np.unique(np.round(pin, 2)):
            if w > 0:
                g.add(np.nonzero(np.round(pin, 2) == w)[0].tolist(), float(w), 'REPLACE')
        cs.vertex_group_mass = 'pin'
    md.point_cache.frame_start, md.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    P = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', P)
    P = P.reshape(-1, 3).astype(float)
    ev.to_mesh_clear()
    return np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)


# ---------- 截取衣片 ----------
def cut_keep(m, fn):
    """沿 fn = 0 切开，只留 fn < 0 的部分"""
    m = ck.cut(m, fn)
    return m.sub(ck.ev(fn, m.cent()) < 0)


# ---------- 三角网格 + 逐点数据（权重等），按逐点标量场切分 ----------
class Piece:
    """衣片：V 顶点，F 三角形，W 骨骼权重，X 其它逐点数据（dict），M 每个三角形的区域编号"""

    def __init__(self, V, F, W, X=None, M=None):
        self.V, self.F, self.W = np.asarray(V, float), np.asarray(F, np.int64), np.asarray(W, float)
        self.X = X or {}
        self.M = np.zeros(len(self.F), np.int64) if M is None else np.asarray(M)

    def copy(self):
        return Piece(self.V.copy(), self.F.copy(), self.W.copy(), {k: v.copy() for k, v in self.X.items()}, self.M.copy())

    def sub(self, mask):
        used, F = compact(self.F[mask])
        return Piece(self.V[used], F, self.W[used], {k: v[used] for k, v in self.X.items()}, self.M[mask])

    def cent(self):
        return self.V[self.F].mean(1)

    def split(self, f, snap=0.12):
        """沿逐点数据 f = 0 切开三角形。离端点很近的切点直接挪顶点，不产生细长碎片"""
        f = np.asarray(f, float).copy()
        V, W, X = self.V.copy(), self.W.copy(), {k: v.astype(float).copy() for k, v in self.X.items()}
        F = self.F
        E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
        E = np.unique(E, axis=0)
        a, b = E[:, 0], E[:, 1]
        fa, fb = f[a], f[b]
        cr = fa * fb < 0
        t = np.where(cr, fa / np.where(fa - fb == 0, 1, fa - fb), 0.5)
        done = np.zeros(len(V), bool)
        for i in np.nonzero(cr & ((t < snap) | (t > 1 - snap)))[0]:
            v, o, tt = (a[i], b[i], t[i]) if t[i] < snap else (b[i], a[i], 1 - t[i])
            if done[v] or f[v] == 0:
                continue
            V[v] = V[v] + (V[o] - V[v]) * tt
            W[v] = W[v] + (W[o] - W[v]) * tt
            for k in X:
                X[k][v] = X[k][v] + (X[k][o] - X[k][v]) * tt
            f[v] = 0
            done[v] = True
        fa, fb = f[a], f[b]
        cr = fa * fb < 0
        ci = np.nonzero(cr)[0]
        t = fa[ci] / (fa[ci] - fb[ci])
        n = len(V)
        mid = {}
        for k, i in enumerate(ci):
            mid[(a[i], b[i])] = n + k
        L = lambda A: np.concatenate([A, A[a[ci]] + (A[b[ci]] - A[a[ci]]) * (t[:, None] if A.ndim > 1 else t)])
        V, W, X = L(V), L(W), {k: L(v) for k, v in X.items()}
        f = np.concatenate([f, np.zeros(len(ci))])
        out, om = [], []
        s = np.sign(f)
        for q, m in zip(F.tolist(), self.M.tolist()):
            sq = s[q]
            if not ((sq > 0).any() and (sq < 0).any()):
                out.append(q); om.append(m)
                continue
            z = [i for i in range(3) if sq[i] == 0]
            if len(z) == 1:
                i = z[0]
                A, Bq, C = q[i], q[(i + 1) % 3], q[(i + 2) % 3]
                e = mid[(min(Bq, C), max(Bq, C))]
                out += [[A, Bq, e], [A, e, C]]; om += [m, m]
                continue
            i = [i for i in range(3) if sq[i] != 0 and (sq == sq[i]).sum() == 1][0]
            A, Bq, C = q[i], q[(i + 1) % 3], q[(i + 2) % 3]
            p, r = mid[(min(A, Bq), max(A, Bq))], mid[(min(A, C), max(A, C))]
            out += [[A, p, r], [p, Bq, C], [p, C, r]]; om += [m, m, m]
        P = Piece(V, np.array(out), W, X, np.array(om))
        P.f = f
        return P

    def keep_neg(self, f):
        P = self.split(f)
        return P.sub(P.f[P.F].sum(1) < 0)

    def remesh(self, edge, iters=6):
        V2, F2 = remesh(self.V, self.F, edge, iters)
        X = {k: interp(self.V, v[:, None], V2)[:, 0] for k, v in self.X.items()}
        return Piece(V2, F2, interp(self.V, self.W, V2), X)

    def normals(self):
        return h.vnormals(self.V, self.F)

    @staticmethod
    def join(ps):
        off, V, F, W, M = 0, [], [], [], []
        keys = set(ps[0].X)
        for p in ps:
            keys &= set(p.X)
            V.append(p.V); F.append(p.F + off); W.append(p.W); M.append(p.M)
            off += len(p.V)
        X = {k: np.concatenate([p.X[k] for p in ps]) for k in keys}
        return Piece(np.concatenate(V), np.concatenate(F), np.concatenate(W), X, np.concatenate(M))


def geo_dist(V, F, src, rmax=0.3):
    """离 src（布尔）顶点的网格距离（沿边走，再轻微平滑）"""
    from scipy.sparse.csgraph import dijkstra
    E = np.unique(np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1), axis=0)
    # 再加上相邻三角形对角的捷径，距离更接近真实测地线
    w = np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1)
    n = len(V)
    A = sparse.coo_matrix((w, (E[:, 0], E[:, 1])), shape=(n, n)).tocsr()
    s = np.nonzero(src)[0]
    if not len(s):
        return np.full(n, 9.0)
    d = dijkstra(A, directed=False, indices=s, min_only=True, limit=rmax)
    d[~np.isfinite(d)] = rmax
    return d
