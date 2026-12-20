# 车身建模工具：用距离场（SDF）描述形体 -> 等值面网格 -> Blender 减面 -> 沿特征线切分 -> 按区域上材质 -> 内陷/挤出
# 坐标用游戏里的：x 横向（只做右半边 x >= 0，导入游戏时镜像），y 向上，z 向前（车头 +z），单位米。
import numpy as np
from scipy.interpolate import PchipInterpolator
from skimage.measure import marching_cubes


# ---------- 距离场小工具 ----------
def smin(a, b, k):
    k = np.maximum(k, 1e-6)
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def sstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


class Prof:
    """单调三次插值（不过冲），两端外推为常数。pts = [[u, v], ...]"""

    def __init__(self, pts):
        p = np.asarray(pts, float)
        self.a, self.b = p[0, 0], p[-1, 0]
        self.f = PchipInterpolator(p[:, 0], p[:, 1])

    def __call__(self, u):
        return self.f(np.clip(u, self.a, self.b))


def box_sdf(x, y, z, c, h, r=0.0):
    qx, qy, qz = np.abs(x - c[0]) - h[0] + r, np.abs(y - c[1]) - h[1] + r, np.abs(z - c[2]) - h[2] + r
    out = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
    return out + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - r


def ell_sdf(x, y, z, c, r):
    # 椭球的近似距离
    px, py, pz = (x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]
    k0 = np.sqrt(px * px + py * py + pz * pz)
    return (k0 - 1.0) * min(r)


# ---------- 网格 ----------
class Mesh:
    """V 顶点，F 三角形（逆时针朝外），M 每个三角形的材质编号，N 顶点法线（可选）"""

    def __init__(self, V, F, M=None, N=None):
        self.V = np.asarray(V, float).reshape(-1, 3)
        self.F = np.asarray(F, np.int64).reshape(-1, 3)
        self.M = np.zeros(len(self.F), np.int64) if M is None else np.asarray(M, np.int64)
        self.N = None if N is None else np.asarray(N, float).reshape(-1, 3)

    def copy(self):
        return Mesh(self.V.copy(), self.F.copy(), self.M.copy(), None if self.N is None else self.N.copy())

    def cent(self):
        return self.V[self.F].mean(axis=1)

    def fnorm(self):
        a, b, c = self.V[self.F[:, 0]], self.V[self.F[:, 1]], self.V[self.F[:, 2]]
        n = np.cross(b - a, c - a)
        return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-20)

    def sub(self, mask):
        """只留下 mask 选中的三角形（顶点重新编号）"""
        F = self.F[mask]
        used = np.unique(F)
        remap = -np.ones(len(self.V), np.int64)
        remap[used] = np.arange(len(used))
        return Mesh(self.V[used], remap[F], self.M[mask], None if self.N is None else self.N[used])

    @staticmethod
    def join(ms):
        Vs, Fs, Ms, Ns, off = [], [], [], [], 0
        for m in ms:
            Vs.append(m.V); Fs.append(m.F + off); Ms.append(m.M)
            Ns.append(m.N if m.N is not None else np.zeros_like(m.V))
            off += len(m.V)
        return Mesh(np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Ms), np.concatenate(Ns))

    def flip(self):
        return Mesh(self.V.copy(), self.F[:, ::-1].copy(), self.M.copy(), None if self.N is None else -self.N)


def mesh_sdf(fn, lo, hi, h, chunk=48):
    """在规则网格上算 SDF，用 marching cubes 取 0 等值面。fn(x, y, z) 要支持广播。"""
    xs = np.arange(lo[0], hi[0] + h * 0.5, h)
    ys = np.arange(lo[1], hi[1] + h * 0.5, h)
    zs = np.arange(lo[2], hi[2] + h * 0.5, h)
    vol = np.empty((len(xs), len(ys), len(zs)), np.float32)
    for a in range(0, len(zs), chunk):
        b = min(len(zs), a + chunk)
        vol[:, :, a:b] = np.broadcast_to(fn(xs[:, None, None], ys[None, :, None], zs[None, None, a:b]), (len(xs), len(ys), b - a))
    V, F, _, _ = marching_cubes(vol, 0.0, spacing=(h, h, h), allow_degenerate=False)
    V = V + np.array([xs[0], ys[0], zs[0]])
    m = Mesh(V, F)
    # 绕序：让面法线和距离场梯度同向（朝外）
    g = grad(fn, m.cent()[:2000])
    if np.sum(np.einsum('ij,ij->i', m.fnorm()[:2000], g)) < 0:
        m.F = m.F[:, ::-1].copy()
    return m


def ev(fn, P):
    return np.asarray(fn(P[:, 0], P[:, 1], P[:, 2]), float) * np.ones(len(P))


def grad(fn, P, h=1e-3):
    g = np.zeros_like(P)
    for i in range(3):
        d = np.zeros(3); d[i] = h
        g[:, i] = (ev(fn, P + d) - ev(fn, P - d)) / (2 * h)
    return g


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-20)


def project(fn, P, iters=3):
    """沿梯度把点推回 0 等值面（牛顿法）"""
    P = P.copy()
    for _ in range(iters):
        d = ev(fn, P)
        g = grad(fn, P)
        P -= (d / (np.einsum('ij,ij->i', g, g) + 1e-12))[:, None] * g
    return P


# ---------- 切分：沿标量函数的 0 等值线把三角形切开 ----------
def _edge_points(V, a, b, sa, sb, fn, iters=4):
    """边 a-b 上 f=0 的点：试位法细化几步（f 不是线性的）"""
    pa, pb = V[a].copy(), V[b].copy()
    fa, fb = sa.copy(), sb.copy()
    p = pa + (fa / (fa - fb))[:, None] * (pb - pa)
    if fn is None:
        return p
    for _ in range(iters):
        fp = ev(fn, p)
        same = np.sign(fp) == np.sign(fa)
        pa = np.where(same[:, None], p, pa); fa = np.where(same, fp, fa)
        pb = np.where(same[:, None], pb, p); fb = np.where(same, fb, fp)
        den = fa - fb
        den = np.where(np.abs(den) < 1e-15, 1e-15, den)
        p = pa + np.clip(fa / den, 0, 1)[:, None] * (pb - pa)
    return p


def cut(m, fn, surf=None, dom=None, eps=2e-5):
    """按 fn 的符号把网格切开（新点落在 fn=0 上，再投回车身表面 surf）。
    dom：只切两个端点都在 dom<0 里的边（线在区域边上停住，邻接三角形一分为二，不留 T 形接缝）。
    |fn| < eps 的点当作正好在线上（已经切过的线不会再切出碎三角形）。"""
    V, F = m.V, m.F
    s = ev(fn, V)
    s[np.abs(s) < eps] = 0.0
    act = np.ones(len(V), bool) if dom is None else ev(dom, V) < 0
    ea = F[:, [0, 1, 2]]
    eb = F[:, [1, 2, 0]]
    cross = (s[ea] * s[eb] < 0) & act[ea] & act[eb]          # (m, 3)：边 i 是 (F[i], F[i+1])
    k = cross.sum(1)
    if not k.any():
        return m
    ce = np.stack([np.minimum(ea[cross], eb[cross]), np.maximum(ea[cross], eb[cross])], 1)
    key = ce[:, 0] * len(V) + ce[:, 1]
    uk, inv = np.unique(key, return_inverse=True)
    ue = np.stack([uk // len(V), uk % len(V)], 1)
    P = _edge_points(V, ue[:, 0], ue[:, 1], s[ue[:, 0]], s[ue[:, 1]], fn)
    if surf is not None:
        P = project(surf, P, 2)
    eid = -np.ones(cross.shape, np.int64)
    eid[cross] = len(V) + inv
    V2 = np.concatenate([V, P])
    outF, outM = [F[k == 0]], [m.M[k == 0]]
    # 一条边被切：从对角顶点连过去，分成两个
    for i in range(3):
        sel = (k == 1) & cross[:, i]
        u, v, w = F[sel, i], F[sel, (i + 1) % 3], F[sel, (i + 2) % 3]
        p = eid[sel, i]
        outF += [np.stack([u, p, w], 1), np.stack([p, v, w], 1)]
        outM += [m.M[sel]] * 2
    # 两条边被切：孤立顶点一侧一个三角形，另一侧四边形拆两个（取短对角线）
    for i in range(3):
        sel = (k == 2) & cross[:, i] & cross[:, (i + 2) % 3]     # 顶点 i 两边都被切 -> 它是孤立顶点
        l, n1, n2 = F[sel, i], F[sel, (i + 1) % 3], F[sel, (i + 2) % 3]
        p1, p2 = eid[sel, i], eid[sel, (i + 2) % 3]
        d1 = np.linalg.norm(V2[p1] - V2[n2], axis=1)
        d2 = np.linalg.norm(V2[n1] - V2[p2], axis=1)
        sh = (d1 <= d2)[:, None]
        outF += [np.stack([l, p1, p2], 1),
                 np.where(sh, np.stack([p1, n1, n2], 1), np.stack([p1, n1, p2], 1)),
                 np.where(sh, np.stack([p1, n2, p2], 1), np.stack([n1, n2, p2], 1))]
        outM += [m.M[sel]] * 3
    N2 = None
    if m.N is not None:
        N2 = np.concatenate([m.N, unit(m.N[ue[:, 0]] + m.N[ue[:, 1]])])
    return Mesh(V2, np.concatenate(outF), np.concatenate(outM), N2)


def refine(m, near, lmax, surf, rounds=3):
    """特征线附近的长边对半分（红绿细分，不留 T 形接缝），让切出来的圆角更圆"""
    for _ in range(rounds):
        V, F = m.V, m.F
        E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
        Es = np.sort(E, 1)
        key = Es[:, 0] * len(V) + Es[:, 1]
        uk, inv = np.unique(key, return_inverse=True)
        ue = np.stack([uk // len(V), uk % len(V)], 1)
        L = np.linalg.norm(V[ue[:, 0]] - V[ue[:, 1]], axis=1)
        d = near(V)
        mid = 0.5 * (V[ue[:, 0]] + V[ue[:, 1]])
        dm = near(mid)
        mark = (L > lmax) & (np.minimum(np.minimum(d[ue[:, 0]], d[ue[:, 1]]), dm) < L * 0.35)
        if not mark.any():
            break
        midx = -np.ones(len(ue), np.int64)
        midx[mark] = len(V) + np.arange(mark.sum())
        P = project(surf, mid[mark], 2)
        V2 = np.concatenate([V, P])
        em = midx[inv].reshape(3, -1).T  # 每个三角形三条边的中点（-1 = 不分）
        out, outM = [], []
        nm = (em >= 0).sum(1)
        a, b, c = F[:, 0], F[:, 1], F[:, 2]
        mab, mbc, mca = em[:, 0], em[:, 1], em[:, 2]
        # 0 条
        s0 = nm == 0
        out.append(F[s0]); outM.append(m.M[s0])
        # 3 条：分 4 个
        s3 = nm == 3
        for t in ([a, mab, mca], [mab, b, mbc], [mca, mbc, c], [mab, mbc, mca]):
            out.append(np.stack([x[s3] for x in t], 1)); outM.append(m.M[s3])
        # 1 条：分 2 个（旋转到被分的边是第一条）
        s1 = nm == 1
        for k, (x0, x1, x2, mm) in enumerate([(a, b, c, mab), (b, c, a, mbc), (c, a, b, mca)]):
            sel = s1 & (mm >= 0)
            out.append(np.stack([x0[sel], mm[sel], x2[sel]], 1)); outM.append(m.M[sel])
            out.append(np.stack([mm[sel], x1[sel], x2[sel]], 1)); outM.append(m.M[sel])
        # 2 条：分 3 个（旋转到没分的边是第三条 x2-x0）
        s2 = nm == 2
        for x0, x1, x2, m01, m12, m20 in [(a, b, c, mab, mbc, mca), (b, c, a, mbc, mca, mab), (c, a, b, mca, mab, mbc)]:
            sel = s2 & (m20 < 0)
            t_a = np.stack([x0[sel], m01[sel], x2[sel]], 1)
            t_b = np.stack([m01[sel], x1[sel], m12[sel]], 1)
            t_c = np.stack([m01[sel], m12[sel], x2[sel]], 1)
            out += [t_a, t_b, t_c]; outM += [m.M[sel]] * 3
        N2 = None
        if m.N is not None:
            N2 = np.concatenate([m.N, unit(m.N[ue[mark, 0]] + m.N[ue[mark, 1]])])
        m = Mesh(V2, np.concatenate(out), np.concatenate(outM), N2)
    return m


def boundary_edges(F, sel):
    """sel 选中的三角形组成的区域的边界边（按区域内三角形的绕序给出 a->b）"""
    Fr, Fo = F[sel], F[~sel]
    Er = np.concatenate([Fr[:, [0, 1]], Fr[:, [1, 2]], Fr[:, [2, 0]]])
    Eo = np.concatenate([Fo[:, [0, 1]], Fo[:, [1, 2]], Fo[:, [2, 0]]])
    n = int(F.max()) + 1
    kr = np.minimum(Er[:, 0], Er[:, 1]) * n + np.maximum(Er[:, 0], Er[:, 1])
    ko = np.minimum(Eo[:, 0], Eo[:, 1]) * n + np.maximum(Eo[:, 0], Eo[:, 1])
    # 区域内只出现一次的边 = 区域的边界（含开放边界）；再要求和区域外的三角形相邻
    u, c = np.unique(kr, return_counts=True)
    once = u[c == 1]
    bd = np.isin(kr, once) & np.isin(kr, ko)
    return Er[bd]


def inset(m, sel, depth, wall_mat, pull=None):
    """把选中区域沿法线往里压 depth，边界加一圈侧壁（wall_mat）。返回新网格和区域三角形的掩码。
    pull: 可选，区域顶点再额外移动的向量函数"""
    V, F, N = m.V, m.F, m.N
    E = boundary_edges(F, sel)
    vr = np.unique(F[sel])
    vo = np.unique(F[~sel])
    vb = np.intersect1d(vr, vo)
    remap = np.arange(len(V))
    remap[vb] = len(V) + np.arange(len(vb))
    V2 = np.concatenate([V, V[vb]])
    N2 = np.concatenate([N, N[vb]])
    F2 = F.copy()
    F2[sel] = remap[F[sel]]
    moved = np.unique(F2[sel])
    V2[moved] -= depth * N2[moved]
    # 侧壁：a->b（原位置，属于外面）到 a'、b'（压进去的）
    a, b = E[:, 0], E[:, 1]
    a2, b2 = remap[a], remap[b]
    pa, pb, pa2, pb2 = V2[a], V2[b], V2[a2], V2[b2]
    wn = unit(np.cross(pb - pa, pb2 - pa))
    base = len(V2)
    k = len(E)
    WV = np.concatenate([pa, pb, pb2, pa2])
    WN = np.concatenate([wn, wn, wn, wn])
    ia, ib, ib2, ia2 = base + np.arange(k), base + k + np.arange(k), base + 2 * k + np.arange(k), base + 3 * k + np.arange(k)
    WF = np.concatenate([np.stack([ia, ib, ib2], 1), np.stack([ia, ib2, ia2], 1)])
    out = Mesh(np.concatenate([V2, WV]), np.concatenate([F2, WF]),
               np.concatenate([m.M, np.full(2 * k, wall_mat)]), np.concatenate([N2, WN]))
    msk = np.concatenate([sel, np.zeros(2 * k, bool)])
    return out, msk


def extrude_walls(m, sel, depth, wall_mat):
    """不移动区域，只在区域边界沿法线往里挤出一圈侧壁（车窗框的厚度）"""
    E = boundary_edges(m.F, sel)
    a, b = E[:, 0], E[:, 1]
    pa, pb = m.V[a], m.V[b]
    pa2, pb2 = pa - depth * m.N[a], pb - depth * m.N[b]
    wn = unit(np.cross(pb - pa, pb2 - pa))
    k = len(E)
    V = np.concatenate([pa, pb, pb2, pa2])
    N = np.concatenate([wn, wn, wn, wn])
    i = np.arange(k)
    F = np.concatenate([np.stack([i, i + k, i + 2 * k], 1), np.stack([i, i + 2 * k, i + 3 * k], 1)])
    return Mesh(V, F, np.full(2 * k, wall_mat), N)


# ---------- 简单几何体 ----------
def box_mesh(c, h, mat, R=None):
    """长方体：中心 c、半尺寸 h，R 为 3x3 旋转矩阵（可选）；每个面单独的平法线"""
    R = np.eye(3) if R is None else np.asarray(R)
    h = np.asarray(h, float)
    quads = [  # (法线, 四个角的符号，逆时针朝外)
        ((1, 0, 0), [(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)]),
        ((-1, 0, 0), [(-1, -1, -1), (-1, -1, 1), (-1, 1, 1), (-1, 1, -1)]),
        ((0, 1, 0), [(-1, 1, -1), (-1, 1, 1), (1, 1, 1), (1, 1, -1)]),
        ((0, -1, 0), [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)]),
        ((0, 0, 1), [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]),
        ((0, 0, -1), [(-1, -1, -1), (-1, 1, -1), (1, 1, -1), (1, -1, -1)]),
    ]
    Vs, Ns, Fs = [], [], []
    for n, cs in quads:
        b = len(Vs)
        Vs += [np.array(q) * h for q in cs]
        Ns += [n] * 4
        Fs += [[b, b + 1, b + 2], [b, b + 2, b + 3]]
    V = np.array(Vs) @ R.T + np.asarray(c)
    N = np.array(Ns, float) @ R.T
    return Mesh(V, Fs, np.full(len(Fs), mat), N)


def lathe_mesh(prof, seg, mat, axis_c, R=None, cap=False):
    """旋转体：prof = [[沿轴位置, 半径], ...]，绕局部 z 轴（再用 R 转到世界）"""
    R = np.eye(3) if R is None else np.asarray(R)
    prof = np.asarray(prof, float)
    ang = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    Vs, Ns = [], []
    for i, (zz, rr) in enumerate(prof):
        i0, i1 = max(0, i - 1), min(len(prof) - 1, i + 1)
        dz, dr = prof[i1, 0] - prof[i0, 0], prof[i1, 1] - prof[i0, 1]
        l = np.hypot(dz, dr) + 1e-12
        nz, nr = -dr / l, dz / l
        for a in ang:
            Vs.append([rr * np.cos(a), rr * np.sin(a), zz])
            Ns.append([nr * np.cos(a), nr * np.sin(a), nz])
    Fs = []
    for i in range(len(prof) - 1):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            c, d = a + seg, b + seg
            Fs += [[a, b, d], [a, d, c]]
    V = np.array(Vs) @ R.T + np.asarray(axis_c)
    N = np.array(Ns) @ R.T
    return Mesh(V, Fs, np.full(len(Fs), mat), N)


def rot(ax, ang):
    c, s = np.cos(ang), np.sin(ang)
    if ax == 'x':
        return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
    if ax == 'y':
        return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


# ---------- Blender 部分 ----------
def to_blender(m, name, mat_names=None, mats=None, link=True):
    import bpy
    me = bpy.data.meshes.new(name)
    # 游戏坐标 (x, y, z) -> Blender (x, -z, y)：车头朝 -Y，上为 +Z（导出 glTF 时又会变回 y 向上、车头 +z）
    V = np.stack([m.V[:, 0], -m.V[:, 2], m.V[:, 1]], 1)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', V.ravel().astype(np.float32))
    nf = len(m.F)
    me.loops.add(nf * 3)
    me.loops.foreach_set('vertex_index', m.F.ravel().astype(np.int32))
    me.polygons.add(nf)
    me.polygons.foreach_set('loop_start', (np.arange(nf) * 3).astype(np.int32))
    me.update(calc_edges=True)
    if mats is not None:
        for mt in mats:
            me.materials.append(mt)
        me.polygons.foreach_set('material_index', m.M.astype(np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(nf, bool))
    if m.N is not None:
        N = np.stack([m.N[:, 0], -m.N[:, 2], m.N[:, 1]], 1)
        me.normals_split_custom_set_from_vertices(unit(N).tolist())
    ob = bpy.data.objects.new(name, me)
    if link:
        bpy.context.scene.collection.objects.link(ob)
    return ob


def decimate(m, target):
    """Blender 的塌陷减面，target = 目标三角形数"""
    import bpy
    ob = to_blender(Mesh(m.V, m.F), '_dec')
    md = ob.modifiers.new('d', 'DECIMATE')
    md.ratio = min(1.0, target / len(m.F))
    md.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    e = ob.evaluated_get(dg)
    me = e.to_mesh()
    co = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', co)
    me.calc_loop_triangles()
    tri = np.empty(len(me.loop_triangles) * 3, np.int32)
    me.loop_triangles.foreach_get('vertices', tri)
    e.to_mesh_clear()
    old = ob.data
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(old)
    co = co.reshape(-1, 3)
    V = np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1)
    return Mesh(V, tri.reshape(-1, 3))
