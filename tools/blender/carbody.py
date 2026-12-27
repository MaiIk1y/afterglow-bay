# 通用车身生成器：每个车型一份参数（cars/<名字>.py），这里把参数变成距离场形体、特征线、材质、
# 小部件和内饰，再导出游戏用的数据（js/models/<名字>.js）和 GLB。做法和 sedan.py 一样（轿车是最早手写的一份）。
# 运行：python carbody.py <车型> [shape|full|lod1|export] [机位,...]
import os
import sys
import time
import importlib
import numpy as np
import carkit as ck
from carkit import Prof, smin, smax, sstep

OUT = os.environ.get('RENDER_OUT', '/tmp/bl/out')
# 材质（名字和 carmodel.js 里的 MT 对应）
MATS = ['paint', 'paintDoor', 'trim', 'gloss', 'under', 'well', 'seam', 'chrome', 'head', 'tail', 'amber', 'lens',
        'plate', 'grille', 'seat', 'dash', 'glass', 'cover', 'stripe', 'steel', 'leather']
MI = {n: i for i, n in enumerate(MATS)}
SW = 0.0022          # 缝线半宽


def _n2(f, a, b, h=2e-3):
    """高度场 f(a, b) 的梯度模长（把高度差换成近似距离用）"""
    fa = (f(a + h, b) - f(a - h, b)) / (2 * h)
    fb = (f(a, b + h) - f(a, b - h)) / (2 * h)
    return np.sqrt(1 + fa * fa + fb * fb)


def poly(a, b, pts, k=0.0):
    """平面上的凸多边形（顶点按任意方向排列）：各边外侧距离的（平滑）最大值，里面为负"""
    p = np.asarray(pts, float)
    area = 0.5 * np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
    sg = 1.0 if area > 0 else -1.0
    d = None
    for i in range(len(p)):
        p0, p1 = p[i], p[(i + 1) % len(p)]
        t = (p1 - p0) / np.hypot(*(p1 - p0))
        e = (a - p0[0]) * t[1] * sg - (b - p0[1]) * t[0] * sg
        d = e if d is None else (smax(d, e, k) if k > 0 else np.maximum(d, e))
    return d


def line(a, b, p0, p1):
    """到直线 p0→p1 的有向距离（左边为负）"""
    t = (np.asarray(p1, float) - p0) / np.hypot(p1[0] - p0[0], p1[1] - p0[1])
    return (a - p0[0]) * t[1] - (b - p0[1]) * t[0]


def circ(a, b, c, r):
    return np.hypot(a - c[0], b - c[1]) - r


def band(f, w, dom=None):
    """缝线：f = 0 两侧各 w 宽，分成两刀切（单调的两边分开切，免得 V 形漏切）"""
    return [(lambda x, y, z: f(x, y, z) - w, dom), (lambda x, y, z: -f(x, y, z) - w, dom)]


def rx(y, z, yc, zc, a):
    """绕 x 轴旋转点（给 SDF 用：把点转进部件自己的坐标）"""
    c, s = np.cos(a), np.sin(a)
    dy, dz = y - yc, z - zc
    return yc + c * dy + s * dz, zc - s * dy + c * dz


def open_boundary_verts(F):
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    u, c = np.unique(E, axis=0, return_counts=True)
    return np.unique(u[c == 1])


def quad(p0, p1, p2, p3, n, mat):
    return ck.Mesh(np.array([p0, p1, p2, p3], float), [[0, 1, 2], [0, 2, 3]], np.full(2, MI[mat]), np.tile(n, (4, 1)))


def empty():
    return ck.Mesh(np.zeros((0, 3)), np.zeros((0, 3), np.int64), np.zeros(0, np.int64), np.zeros((0, 3)))


def sdf_part(fn, lo, hi, h, target, half, mat):
    """小部件：等值面 ->（只留 x>=0 半边）-> 减面 -> 投回表面 -> 法线"""
    m = ck.mesh_sdf(fn, lo, hi, h)
    if half:
        m = ck.cut(m, lambda x, y, z: -x)
        m = m.sub(m.cent()[:, 0] > 0)
    if len(m.F) > target:
        m = ck.decimate(m, target)
    m.V = ck.project(fn, m.V, 2)
    if half:
        b = open_boundary_verts(m.F)
        m.V[b, 0] = 0
    m.N = ck.unit(ck.grad(fn, m.V))
    if half:
        m.N[b, 0] = 0
        m.N = ck.unit(m.N)
    m.M = np.full(len(m.F), MI[mat]) if isinstance(mat, str) else mat(m)
    return m


def unfold(m, surf, rounds=8):
    """减面后把翻过来的三角形抹平：坏三角形的顶点挪到邻居的平均位置再投回表面（中线上的点只沿中线挪）"""
    onb = np.zeros(len(m.V), bool)
    onb[open_boundary_verts(m.F)] = True
    for _ in range(rounds):
        g = ck.unit(ck.grad(surf, m.cent()))
        bad = (m.fnorm() * g).sum(1) < 0.0
        if not bad.any():
            break
        vs = np.unique(m.F[bad])
        S, n = np.zeros_like(m.V), np.zeros(len(m.V))
        for i, j in ((0, 1), (1, 2), (2, 0), (1, 0), (2, 1), (0, 2)):
            np.add.at(S, m.F[:, i], m.V[m.F[:, j]])
            np.add.at(n, m.F[:, i], 1)
        V = m.V.copy()
        V[vs] = ck.project(surf, S[vs] / np.maximum(n[vs], 1)[:, None], 2)
        V[onb, 0] = 0
        m.V = V
    return m


def mirrored(m):
    return ck.Mesh(m.V * [-1, 1, 1], m.F[:, ::-1].copy(), m.M.copy(), m.N * [-1, 1, 1])


class Car:
    def __init__(self, name, P):
        self.name, self.P = name, P
        g = P.get
        self.L, self.HW = P['L'], P['HW']
        self.AXR, self.AXF = P['axles'][0] * self.L, P['axles'][1] * self.L
        self.WR, self.TW = P['WR'], P['TW']
        self.WX = self.HW - self.TW / 2 - 0.035
        self.ARCH_Y = g('arch_y', self.WR + 0.01)
        self.ARCH_R = g('arch_r', self.WR + 0.048)
        self.WELL_X = g('well_x', self.HW - 0.36)
        self.TOP, self.CROWN, self.SIDE = Prof(P['top']), Prof(P['crown']), Prof(P['side'])
        self.FRONT, self.BACK, self.BOT = Prof(P['front']), Prof(P['back']), Prof(P['bot'])
        self.ROOF = Prof(P['roof']) if g('roof') else None
        if self.ROOF is not None:
            self.CROWN_GH, self.XBELT, self.TUMBLE = Prof(P['crown_gh']), Prof(P['xbelt']), P['tumble']
        self.WHEEL = dict(r=self.WR, w=self.TW, x=self.WX, zf=self.AXF, zr=self.AXR)
        self.zmin = min(p[1] for p in P['back']) - 0.08
        self.zmax = max(p[1] for p in P['front']) + 0.08
        ys = [p[1] for p in P['top']] + ([p[1] for p in P['roof']] if g('roof') else [])
        self.ymax = g('ymax', max(ys) + 0.08)
        self.F = {}

    # ---------- 下车身 ----------
    def y_top(self, x, z):
        return self.TOP(z) - self.CROWN(z) * (x / (self.HW - 0.02)) ** 2

    def x_side(self, y, z):
        ff, fr = self.P.get('flare', (0.011, 0.014))
        b0, b1, b2, b3 = self.P.get('flare_band', (self.ARCH_Y + 0.02, self.ARCH_Y + 0.18, 0.80, 0.90))
        flare = ff * np.exp(-((z - self.AXF) / 0.5) ** 2) + fr * np.exp(-((z - self.AXR) / 0.55) ** 2)
        d = self.SIDE(y) + flare * sstep(b0, b1, y) * (1 - sstep(b2, b3, y))
        sc = self.P.get('scallop')
        if sc:
            amp, yc, w, z0, z1 = sc
            d = d - amp * np.exp(-((y - yc) / w) ** 2) * sstep(z0, z0 + 0.3, z) * (1 - sstep(z1 - 0.25, z1, z))
        return d

    def z_front(self, x, y):
        a, b, p, y0, y1 = self.P.get('front_round', (0.17, 0.10, 3.0, 0.2, 0.8))
        return self.FRONT(y) - (a + b * sstep(y0, y1, y)) * (np.abs(x) / self.HW) ** p

    def z_back(self, x, y):
        a, b, p, y0, y1 = self.P.get('back_round', (0.17, 0.08, 2.8, 0.3, 1.0))
        return self.BACK(y) + (a + b * sstep(y0, y1, y)) * (np.abs(x) / self.HW) ** p

    def lower_body(self, x, y, z):
        d_top = (y - self.y_top(x, z)) / _n2(self.y_top, x, z)
        d_side = (x - self.x_side(y, z)) / _n2(self.x_side, y, z)
        d_front = (z - self.z_front(x, y)) / _n2(self.z_front, x, y)
        d_back = (self.z_back(x, y) - z) / _n2(self.z_back, x, y)
        d_bot = self.BOT(z) - y
        k0, k1, c0, c1 = self.P.get('k_sh', (0.05, 0.02, -1.55, 1.2))
        k_sh = k0 - (k0 - k1) * sstep(c0, c0 + 0.3, z) * (1 - sstep(c1 - 0.25, c1, z))
        kf, kb, kbot = self.P.get('k_ends', (0.06, 0.045, 0.05))
        d = smax(d_top, d_side, k_sh)
        d = smax(d, d_front, kf)
        d = smax(d, d_back, kb)
        return smax(d, d_bot, kbot)

    # ---------- 玻璃舱 ----------
    def ws_shift(self, x, z):
        af, f0, f1, ar, r0, r1, xs = self.P.get('ws_shift', (0.06, 0.15, 0.55, 0.05, -0.45, -0.85, 0.8))
        return (x / xs) ** 2 * (af * sstep(f0, f1, z) - ar * sstep(r0, r1, z))

    def y_roof(self, x, z):
        return self.ROOF(z + self.ws_shift(x, z)) - self.CROWN_GH(z) * (x / self.P.get('gh_w', 0.66)) ** 2

    def x_gh(self, y, z):
        return self.XBELT(z) - (y - self.P.get('gh_yref', 1.0)) * self.TUMBLE

    def greenhouse(self, x, y, z):
        d_top = (y - self.y_roof(x, z)) / _n2(self.y_roof, x, z)
        d_side = (x - self.x_gh(y, z)) / np.sqrt(1 + self.TUMBLE ** 2)
        d = smax(d_top, d_side, self.P.get('k_gh', 0.035))
        fl = self.P.get('gh_floor', 0.80)
        rel = self.P.get('gh_floor_rel')          # 玻璃舱底不低于下车身顶面以下这么多（免得在车尾 / 轮廓圆角处露出来）
        if rel is not None:
            fl = np.maximum(fl, self.y_top(x, z) - rel)
        d = smax(d, fl - y, 0.01)
        clip = self.P.get('gh_back_clip')         # 玻璃舱后部不超出下车身在窗台高度的后轮廓（两厢 / SUV 的 D 柱和车尾圆角对齐）
        if clip:
            yr, ins, kc = clip
            d = smax(d, (self.z_back(x, yr) + ins) - z, kc)
        zc, zh = self.P.get('gh_z', (-0.1, 1.75))
        return smax(d, np.abs(z - zc) - zh, 0.02)

    # ---------- 轮拱、整车 ----------
    def arch_dist(self, y, z):
        return np.minimum(np.hypot(y - self.ARCH_Y, z - self.AXF), np.hypot(y - self.ARCH_Y, z - self.AXR))

    def wheel_arch(self, x, y, z):
        return smax(self.arch_dist(y, z) - self.ARCH_R, self.WELL_X - x, 0.01)

    def body(self, x, y, z):
        x = np.abs(x)
        d = self.lower_body(x, y, z)
        if self.ROOF is not None:
            d = smin(d, self.greenhouse(x, y, z), self.P.get('k_join', 0.012))
        for fn, k in self.P.get('add', []):       # 加上去的形体（尾翼、引擎盖进气口……）
            d = smin(d, fn(self, x, y, z), k)
        for fn, k in self.P.get('sub', []):       # 挖掉的（货斗、敞篷座舱……）
            d = smax(d, -fn(self, x, y, z), k)
        return smax(d, -self.wheel_arch(x, y, z), self.P.get('k_arch', 0.012))

    # 表面探测：沿一个轴二分
    def surf_z(self, x, y, front=True, lo=None, hi=None):
        x, y = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(y, float))
        lo = 0.0 if lo is None else lo
        hi = (self.zmax + 0.1 if front else -self.zmin + 0.1) if hi is None else hi
        a = np.full(x.shape, lo if front else -lo)
        b = np.full(x.shape, hi if front else -hi)
        for _ in range(40):
            mid = (a + b) / 2
            inside = self.body(x, y, mid) < 0
            a = np.where(inside, mid, a)
            b = np.where(inside, b, mid)
        return (a + b) / 2

    def surf_x(self, y, z, lo=0.0):
        y, z = np.atleast_1d(np.asarray(y, float)), np.atleast_1d(np.asarray(z, float))
        a, b = np.full(y.shape, lo), np.full(y.shape, self.HW + 0.3)
        for _ in range(40):
            mid = (a + b) / 2
            inside = self.body(mid, y, z) < 0
            a = np.where(inside, mid, a)
            b = np.where(inside, b, mid)
        return (a + b) / 2

    def surf_y(self, x, z, lo=0.3):
        x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float))
        a, b = np.full(x.shape, lo), np.full(x.shape, self.ymax + 0.2)
        for _ in range(40):
            mid = (a + b) / 2
            inside = self.body(x, mid, z) < 0
            a = np.where(inside, mid, a)
            b = np.where(inside, b, mid)
        return (a + b) / 2

    # 只在车头 / 车尾 / 侧面那一层表面上的范围
    def front_dom(self, d=0.3):
        return lambda x, y, z: (self.z_front(x, y) - d) - z

    def back_dom(self, d=0.3):
        return lambda x, y, z: z - (self.z_back(x, y) + d)

    def f_lip(self, x, y, z):     # 轮拱里面（轮罩）
        return self.arch_dist(y, z) - self.ARCH_R - 0.006

    # ---------- 材质 ----------
    def assign(self, m, lod=0):
        F = self.F
        c = m.cent()
        x, y, z = np.abs(c[:, 0]), c[:, 1], c[:, 2]
        n = m.fnorm()
        V, Fc = m.V, m.F
        Vx, Vy, Vz = np.abs(V[:, 0]), V[:, 1], V[:, 2]
        tmax = lambda v: v[Fc].max(1)    # 三个顶点里的最大值（整块都在条带里才算）
        M = np.full(len(c), MI['paint'])
        for f, mat in F.get('pre', []):
            M[f(x, y, z) < 0] = MI[mat]
        for f, d in F.get('trims', []):
            M[(tmax(f(Vx, Vy, Vz)) < 2e-4) & (d(x, y, z) < 0)] = MI['trim']
        if not lod:
            for f, d in F.get('seams', []):
                M[(tmax(np.abs(f(Vx, Vy, Vz))) < SW + 3e-4) & (d(x, y, z) < 0)] = MI['seam']
        for f, mat in F.get('mid', []):
            M[f(x, y, z) < 0] = MI[mat]
        hl = F.get('hl')
        if hl:
            h = hl['f'](x, y, z)
            if lod:
                M[h < 0] = MI['head']
            else:
                M[h < 0] = MI['lens']
                if 'drl' in hl:
                    M[(hl['drl'](x, y, z) < 0) & (h < -0.007)] = MI['head']
                if hl.get('proj'):
                    r = self.proj_d(x, y, z)
                    M[(r < 0.008) & (h < 0)] = MI['gloss']
                    M[(r < 0) & (h < 0)] = MI['head']
                if 'amber' in hl:
                    M[(h < -0.007) & (hl['amber'](x, y, z) < 0)] = MI['amber']
                M[(h < 0) & (h > -0.007)] = MI['gloss']
        tl = F.get('tl')
        if tl:
            t = tl['f'](x, y, z)
            M[t < 0] = MI['tail']
            if not lod:
                if 'rev' in tl:
                    rv = np.max([g(x, y, z) for g in tl['rev']], axis=0)
                    M[(t < -0.007) & (rv < 0)] = MI['lens']
                M[(t < 0) & (t > -0.007)] = MI['gloss']
            if 'bar' in tl:
                yb, w, dom = tl['bar']
                M[(tmax(np.abs(Vy - yb)) < w + 3e-4) & (dom(x, y, z) < 0)] = MI['tail']
        gr = F.get('grille')
        if gr:
            g = gr['f'](x, y, z)
            s = gr.get('surround', 0)
            if s > 0 and not lod:
                M[g < 0] = MI[gr.get('smat', 'chrome')]
                M[g < -s] = MI['grille']
            else:
                M[g < 0] = MI['grille']
        for it in F.get('intakes', []):
            M[it['f'](x, y, z) < 0] = MI[it.get('mat', 'grille')]
        for f in F.get('fogpanel', []):
            M[f(x, y, z) < 0] = MI['trim']
        if not lod:
            for f in F.get('fog', []):
                M[f(x, y, z) < 0] = MI['lens']
        # 车窗：黑框、柱子、玻璃
        dlo = F.get('dlo')
        glass = np.zeros(len(c), bool)
        if dlo is not None:
            dl = dlo(x, y, z)
            M[dl < 0] = MI['gloss']
            if F.get('dlo_frame_mat'):            # 窗框单独换材质（比如镀铬），柱子还是黑的
                M[(dl < 0) & (dl > -F.get('dlo_frame', 0.014))] = MI[F['dlo_frame_mat']]
            sg = dl < -F.get('dlo_frame', 0.014)
            for f, w in F.get('pillars', []):
                sg &= np.abs(f(x, y, z)) > w
            glass |= sg
        for key, frit in (('ws', 'ws_frit'), ('rw', 'rw_frit')):
            f = F.get(key)
            if f is not None:
                v = f(x, y, z)
                M[v < 0] = MI['gloss']
                glass |= v < -F.get(frit, 0.03)
        for f in F.get('glass_extra', []):
            glass |= f(x, y, z) < 0
        M[glass] = MI['glass']
        for f, mat in F.get('post', []):
            M[f(x, y, z) < 0] = MI[mat]
        M[self.f_lip(x, y, z) < 0] = MI['well']
        M[(y < self.P.get('under_y', 0.2)) & (n[:, 1] < -0.6)] = MI['under']
        for f, mat in F.get('last', []):
            M[f(x, y, z) < 0] = MI[mat]
        return M

    def proj_d(self, x, y, z):
        P = self.F['hl']['proj']
        r = np.min([circ(x, y, (px, py), pr) for px, py, pr in P], axis=0)
        return np.maximum(r, self.front_dom(0.3)(x, y, z))

    # ---------- 切分线 ----------
    def cuts(self, lod=0):
        F = self.F
        C = []
        dlo = F.get('dlo')
        if dlo is not None:
            fr = F.get('dlo_frame', 0.014)
            C += [(dlo, None), (lambda x, y, z: dlo(x, y, z) + fr, None)]
            for f, w in F.get('pillars', []):
                C += band(f, w, dlo)
        for key, frit in (('ws', 'ws_frit'), ('rw', 'rw_frit')):
            f = F.get(key)
            if f is not None:
                w = F.get(frit, 0.03)
                C += [(f, None), (lambda x, y, z, f=f, w=w: f(x, y, z) + w, None)]
        for f in F.get('glass_extra', []):
            C.append((f, None))
        hl = F.get('hl')
        if hl:
            h = hl['f']
            C.append((h, None))
            if not lod:
                C.append((lambda x, y, z: h(x, y, z) + 0.007, None))
                if 'drl' in hl:
                    C.append((hl['drl'], h))
                if 'amber' in hl:
                    C.append((hl['amber'], h))
                if hl.get('proj'):
                    C += [(self.proj_d, None), (lambda x, y, z: self.proj_d(x, y, z) - 0.008, None)]
        tl = F.get('tl')
        if tl:
            t = tl['f']
            C.append((t, None))
            if not lod:
                C.append((lambda x, y, z: t(x, y, z) + 0.007, None))
                for g in tl.get('rev', []):
                    C.append((g, t))
            if 'bar' in tl:
                yb, w, dom = tl['bar']
                C += band(lambda x, y, z, yb=yb: y - yb, w, dom)
        gr = F.get('grille')
        if gr:
            g = gr['f']
            C.append((g, None))
            s = gr.get('surround', 0)
            if s > 0 and not lod:
                C.append((lambda x, y, z: g(x, y, z) + s, None))
        for it in F.get('intakes', []):
            C.append((it['f'], None))
        for f in F.get('fogpanel', []):
            C.append((f, None))
        if not lod:
            for f in F.get('fog', []):
                C.append((f, None))
        C.append((self.f_lip, None))
        C += F.get('trims', [])
        for key in ('pre', 'mid', 'post', 'last'):
            C += [(f, None) for f, _ in F.get(key, [])]
        C += F.get('cuts', [])
        if lod:
            C += F.get('lod_cuts', [])
        else:
            C += [c for f, d in F.get('seams', []) for c in band(f, SW, d)]
        return C

    def curvy(self):
        F = self.F
        fs = [F[k] for k in ('dlo', 'ws', 'rw') if F.get(k) is not None]
        for k in ('hl', 'tl', 'grille'):
            if F.get(k):
                fs.append(F[k]['f'])
        fs += [it['f'] for it in F.get('intakes', [])] + F.get('fogpanel', []) + F.get('fog', []) + F.get('glass_extra', [])
        fs += [f for f, _ in F.get('pre', []) + F.get('mid', []) + F.get('post', []) + F.get('last', [])]
        if F.get('hl') and F['hl'].get('proj'):
            fs.append(self.proj_d)
        if self.P.get('refine_seams'):          # 大平板车身（厢车）：分缝线附近也加密，不然长边两头不在范围里，线切不出来
            for f, d in F.get('seams', []):
                fs.append(lambda x, y, z, f=f, d=d: np.where(d(x, y, z) < 0.08, f(x, y, z), 9.0))
        return fs

    def insets(self):
        F = self.F
        out = []
        if F.get('hl'):
            out.append((F['hl']['f'], 0.005, 'gloss'))
        if F.get('tl'):
            out.append((F['tl']['f'], 0.004, 'gloss'))
        gr = F.get('grille')
        if gr:
            s = gr.get('surround', 0)
            out.append(((lambda x, y, z: gr['f'](x, y, z) + s) if s > 0 else gr['f'], gr.get('depth', 0.022), 'grille'))
        for it in F.get('intakes', []):
            if it.get('depth', 0.02) > 0:
                out.append((it['f'], it.get('depth', 0.02), it.get('wall', 'grille')))
        for f in F.get('fogpanel', []):
            out.append((f, 0.01, 'trim'))
        for f in F.get('fog', []):
            out.append((f, 0.004, 'trim'))
        return out + F.get('insets', [])

    # ---------- 外饰小部件 ----------
    def mirror_parts(self, lod=0):
        Mp = self.P['mirror']
        (cx, cy, cz), (ra, rb, rc) = Mp['c'], Mp['r']
        (ax, ay, az), (hx, hy, hz) = Mp['arm']

        def fn(x, y, z):
            if Mp.get('box'):                     # 方形外壳（越野车）：圆角半径
                house = ck.box_sdf(x, y, z, (cx, cy, cz), (ra, rb, rc), Mp['box'])
            else:
                house = ck.ell_sdf(x, y, z, (cx, cy, cz), (ra, rb, rc))
            house = smax(house, (cz - 0.035) - z, 0.008)
            arm = ck.box_sdf(x, y, z, (ax, ay, az), (hx, hy, hz), 0.012)
            return smin(house, arm, 0.02)
        lo, hi = (ax - hx - 0.05, cy - rb - 0.04, cz - rc - 0.03), (cx + ra + 0.03, cy + rb + 0.04, cz + rc + 0.03)
        if lod:
            m = ck.decimate(sdf_part(fn, lo, hi, 0.008, 400, False, 'paint'), 90)
            m.N = ck.unit(ck.grad(fn, m.V))
            m.M = np.full(len(m.F), MI['paint'])
            return m
        xt = Mp.get('xtrim', cx - ra * 0.6)

        def f_g(x, y, z):
            return np.maximum(np.maximum(np.abs(x - cx) - ra * 0.83, np.abs(y - cy) - rb * 0.76), z - (cz - 0.03))
        m = sdf_part(fn, lo, hi, 0.004, 900, False, 'paint')
        m = ck.refine(m, lambda V: np.abs(f_g(V[:, 0], V[:, 1], V[:, 2])), 0.012, fn, 2)
        m = ck.cut(m, f_g, fn)
        m = ck.cut(m, lambda x, y, z: x - xt, fn)
        m.N = ck.unit(ck.grad(fn, m.V))
        c = m.cent()
        M = np.full(len(c), MI[Mp.get('mat', 'paint')])
        M[c[:, 0] < xt] = MI['trim']
        g = f_g(c[:, 0], c[:, 1], c[:, 2]) < 0
        M[g] = MI['chrome']
        m.M = M
        m, _ = ck.inset(m, g, 0.004, MI['trim'])
        return m

    def handle_part(self, zc, yc, mat):
        xs = float(self.surf_x(yc, zc, lo=self.P.get('handle_x0', 0.0))[0])     # 敞篷车：从门板里面开始找（中线上是座舱）

        def fn(x, y, z):
            q = np.clip(z, zc - 0.062, zc + 0.062)
            return np.sqrt(((x - xs - 0.002) / 0.6) ** 2 + (y - yc) ** 2 + (z - q) ** 2) * 0.6 - 0.0085
        return sdf_part(fn, (xs - 0.03, yc - 0.03, zc - 0.1), (xs + 0.03, yc + 0.03, zc + 0.1), 0.0025, 260, False, mat)

    def exhaust_part(self, x, y, r=0.036, shape='round'):
        zs = float(self.surf_z(abs(x) if abs(x) > 1e-3 else 0.0, y, front=False)[0])
        c = [x, y, zs]
        if shape == 'round':
            outer = ck.lathe_mesh([[0.06, r], [-0.035, r], [-0.04, r - 0.004]], 24, MI['chrome'], c)
            inner = ck.lathe_mesh([[-0.04, r - 0.006], [0.02, r - 0.006], [0.021, 0.0]], 24, MI['under'], c).flip()
            return ck.Mesh.join([outer, inner])
        w, h = r                     # 方形：r = (半宽, 半高)
        return ck.Mesh.join([ck.box_mesh([x, y, zs - 0.01], [w, h, 0.03], MI['chrome']),
                             ck.box_mesh([x, y, zs - 0.035], [w - 0.008, h - 0.008, 0.006], MI['under'])])

    def slats_part(self):
        S = self.F['grille'].get('slats')
        if not S:
            return empty()
        out = []
        x1 = S['x1']
        for yk in S['ys']:
            xe = x1(yk) if callable(x1) else x1
            xs = np.linspace(0.0, xe, 16)
            zs = self.surf_z(xs, np.full_like(xs, yk)) - S.get('depth', 0.022) + S.get('out', 0.008)
            V, N, F = [], [], []
            t = S.get('t', 0.006)
            for x, z in zip(xs, zs):
                V += [[x, yk - t, z], [x, yk + t, z], [x, yk + t, z - 0.016]]
                N += [[0, 0, 1], [0, 0.7, 0.7], [0, 1, 0]]
            V, N = np.array(V), np.array(N, float)
            for i in range(len(xs) - 1):
                a = 3 * i
                b = a + 3
                F += [[a, b, b + 1], [a, b + 1, a + 1], [a + 1, b + 1, b + 2], [a + 1, b + 2, a + 2]]
            out.append(ck.Mesh(V, F, np.full(len(F), MI[S.get('mat', 'gloss')]), ck.unit(N)))
        return ck.Mesh.join(out)

    def plates_part(self):
        Pp = self.P.get('plates', {})
        out = []
        w, h = Pp.get('w', 0.22), Pp.get('h', 0.07)
        if Pp.get('front') is not None:
            yf = Pp['front']
            zf = float(self.surf_z(0.0, yf)[0]) + Pp.get('front_off', 0.002)
            out.append(ck.box_mesh([0, yf, zf], [w, h, 0.004], MI['plate']))
        if Pp.get('rear') is not None:
            yr = Pp['rear']
            zr = float(self.surf_z(0.0, yr, front=False)[0]) - Pp.get('rear_off', 0.003)
            out.append(ck.box_mesh([0, yr, zr], [w, h, 0.004], MI['plate']))
        return ck.Mesh.join(out) if out else empty()

    def wipers_part(self):
        W = self.P.get('wipers')
        if not W:
            return empty()
        out = []
        ang = np.radians(W.get('ang', 29))
        for xc, ln in W['items']:
            y = float(self.surf_y(abs(xc), W['z'])[0])
            out.append(ck.box_mesh([xc, y + 0.010, W['z']], [ln, 0.006, 0.011], MI['trim'], ck.rot('x', -ang)))
        return ck.Mesh.join(out)

    # ---------- 内饰 ----------
    def seats_sdf(self, x, y, z):
        x = np.abs(x)
        d = 1e9
        for s in self.P['seats']:
            xc, zc, yh, w, back = s['x'], s['z'], s['y'], s['w'], s['back']
            cush = ck.box_sdf(x, y, z, (xc, yh - 0.07, zc + 0.10), (w, 0.07, s.get('depth', 0.25)), 0.045)
            base = ck.box_sdf(x, y, z, (xc, yh - 0.10, zc + 0.08), (w * 0.8, 0.06, 0.2), 0.02)
            yb, zb = rx(y, z, yh, zc - 0.17, -s.get('rake', 0.27))
            bk = ck.box_sdf(x, yb, zb, (xc, yh + back, zc - 0.20), (w, back, 0.065), 0.05)
            part = smin(smin(cush, bk, 0.03), base, 0.01)
            hd = s.get('head', 'big')
            if hd == 'big':
                part = np.minimum(part, ck.box_sdf(x, yb, zb, (xc, yh + 2 * back + 0.09, zc - 0.21), (0.125, 0.075, 0.05), 0.04))
            elif hd == 'small':
                part = np.minimum(part, ck.box_sdf(x, yb, zb, (s.get('hx', 0.40), yh + 2 * back + 0.045, zc - 0.21), (0.11, 0.05, 0.045), 0.035))
            d = np.minimum(d, part)
        return d

    def dash_sdf(self, x, y, z):
        D = self.P['dash']
        yt, zr, zf, yb = D['ytop'], D['zr'], D['zf'], D['ybot']
        ytop = yt - 0.075 * sstep(zr + 0.4, zr, z)
        zz = zr + 0.20 * sstep(yt - 0.125, yt - 0.475, y)
        d = smax(y - ytop, zz - z, 0.05)
        d = smax(d, yb - y, 0.03)
        d = smax(d, z - zf, 0.02)
        clip = self.lower_body if self.P.get('open') else self.body     # 敞篷车的座舱是挖掉的（在距离场外面）：按没挖之前的外皮裁
        return smax(d, clip(np.abs(x), y, z) + 0.045, 0.03)

    def console_sdf(self, x, y, z):
        C = self.P['console']
        (ly, lz, lhz), (sy, sz, shy) = C['low'], C['stack']
        low = ck.box_sdf(x, y, z, (0, ly, lz), (0.10, 0.12, lhz), 0.04)
        stack = ck.box_sdf(x, y, z, (0, sy, sz), (0.11, shy, 0.13), 0.04)
        return smin(low, stack, 0.06)

    def steering_part(self):
        S = self.P['steer']
        R = ck.rot('x', np.pi + S.get('tilt', 0.433))
        c = np.array(S['c'])
        t = np.linspace(0, 2 * np.pi, 13)
        ring = ck.lathe_mesh(np.stack([0.016 * np.sin(t), 0.185 + 0.016 * np.cos(t)], 1)[::-1], 36, MI['dash'], c, R)
        hub = ck.lathe_mesh([[0.035, 0.0], [0.035, 0.05], [0.0, 0.065], [-0.02, 0.06]], 20, MI['dash'], c, R)
        col = ck.lathe_mesh([[-0.02, 0.03], [-0.32, 0.035]], 12, MI['dash'], c, R)
        sp = []
        ax = R @ np.array([0, 0, 1.0])
        for a in (np.pi / 2, np.pi + 0.35, -0.35):
            d = R @ np.array([np.cos(a), np.sin(a), 0])
            p = c + d * 0.12 - ax * 0.01
            Rs = np.stack([d, np.cross(ax, d), ax], 1)
            sp.append(ck.box_mesh(p, [0.065, 0.018, 0.008], MI['dash'], Rs))
        return ck.Mesh.join([ring, hub, col] + sp)

    # ---------- 组装 ----------
    def shell(self, h, target, lod=0, refine=True):
        t0 = time.time()
        lo, hi = (-0.03, 0.10, self.zmin), (self.HW + 0.1, self.ymax, self.zmax)
        m = ck.mesh_sdf(self.body, lo, hi, h)
        m = ck.cut(m, lambda x, y, z: -x)
        m = m.sub(m.cent()[:, 0] > 0)
        m = ck.decimate(m, target)
        b = open_boundary_verts(m.F)
        m.V[b, 0] = 0
        m.V = ck.project(self.body, m.V, 2)
        m.V[b, 0] = 0
        m = unfold(m, self.body)
        print('  shell', len(m.F), round(time.time() - t0, 1))
        if refine:
            fs = self.curvy()
            if fs:
                near = lambda V: np.min([np.abs(f(np.abs(V[:, 0]), V[:, 1], V[:, 2])) for f in fs], axis=0)
                m = ck.refine(m, near, 0.04, self.body, 2)
                print('  refine', len(m.F), round(time.time() - t0, 1))
        me = self.P.get('max_edge')             # 大平板车身：太长的边对半分，分缝线才切得完整
        if me and not lod:
            m = ck.refine(m, lambda V: np.zeros(len(V)), me, self.body, 4)
            print('  max_edge', len(m.F), round(time.time() - t0, 1))
        for f, d in self.cuts(lod):
            m = ck.cut(m, f, self.body, d)
        b = open_boundary_verts(m.F)
        m.V[b, 0] = 0
        print('  cuts', len(m.F), round(time.time() - t0, 1))
        g = ck.grad(self.body, m.V)
        m.N = ck.unit(g)
        weak = np.linalg.norm(g, axis=1) < 0.25     # 距离场在这里退化（薄鳍、尖缝）：法线改用周围三角形的面法线，免得内陷时把点往外推
        if weak.any():
            fa = np.cross(m.V[m.F[:, 1]] - m.V[m.F[:, 0]], m.V[m.F[:, 2]] - m.V[m.F[:, 0]])
            acc = np.zeros_like(m.V)
            for k in range(3):
                np.add.at(acc, m.F[:, k], fa)
            m.N[weak] = ck.unit(acc[weak])
        m.N[b, 0] = 0
        m.N = ck.unit(m.N)
        m.M = self.assign(m, lod)
        return m

    def build(self, h=0.011, target=6500):
        t0 = time.time()
        m = self.shell(h, target)
        m, _ = ck.inset(m, m.M == MI['seam'], 0.003, MI['seam'])
        for fn, dep, wall in self.insets():
            c = m.cent()
            sel = (fn(np.abs(c[:, 0]), c[:, 1], c[:, 2]) < 0) & (m.M != MI['seam'])
            m, _ = ck.inset(m, sel, dep, MI[wall])
        # 玻璃：从车身上拿掉，往里 5 mm 放一层；开口四周挤出窗框侧壁
        g = m.M == MI['glass']
        glass = m.sub(g)
        glass.V = glass.V - 0.005 * glass.N
        walls = ck.extrude_walls(m, g, 0.035, MI['gloss']) if g.any() else empty()
        shell = m.sub(~g)
        # 车舱内壁：车舱范围里的外壳往里偏 3.5 cm、翻面（敞篷车没有）
        inner = empty()
        if self.P.get('cabin'):
            cz0, cz1, cy0 = self.P['cabin']
            c = shell.cent()
            cab = (c[:, 2] > cz0) & (c[:, 2] < cz1) & (c[:, 1] > cy0) & np.isin(shell.M, [MI[k] for k in ('paint', 'paintDoor', 'gloss', 'trim', 'seam', 'stripe')])
            inner = shell.sub(cab)
        if len(inner.F):
            inner.V = inner.V - 0.035 * inner.N
            inner = ck.decimate(inner.flip(), max(600, len(inner.F) // 4))
            inner.N = -ck.unit(ck.grad(self.body, inner.V + 0.035 * ck.unit(ck.grad(self.body, inner.V))))
            inner.M = np.full(len(inner.F), MI['seat'])
        print('  shell done', len(shell.F), 'glass', len(glass.F), round(time.time() - t0, 1))
        P = self.P
        half = [shell, walls, inner, self.mirror_parts(), self.slats_part()]
        for zc, yc in P.get('handles', []):
            half.append(self.handle_part(zc, yc, P.get('handle_mat', 'chrome')))
        full = []
        ex = P.get('exhaust', {})
        for x, y in ex.get('pts', []):
            (half if ex.get('mirror', True) else full).append(self.exhaust_part(x, y, ex.get('r', 0.036), ex.get('shape', 'round')))
        # 内饰
        ys = [s['y'] for s in P['seats']]
        zs = [s['z'] for s in P['seats']]
        seat_lo = (-0.02, min(ys) - 0.22, min(zs) - 0.55)
        seat_hi = (max(s['x'] + s['w'] for s in P['seats']) + 0.06, max(s['y'] + 2 * s['back'] + 0.2 for s in P['seats']), max(zs) + 0.42)
        half.append(sdf_part(self.seats_sdf, seat_lo, seat_hi, 0.014, P.get('seat_tris', 1800), True, P.get('seat_mat', 'seat')))
        D = P['dash']
        half.append(sdf_part(self.dash_sdf, (-0.02, D['ybot'] - 0.04, D['zr'] - 0.15), (self.HW, D['ytop'] + 0.09, D['zf'] + 0.05), 0.012, 1000, True, 'dash'))
        fy, fz0, fz1, fx = P['floor']
        half.append(quad([0, fy, fz0], [fx, fy, fz0], [fx, fy, fz1], [0, fy, fz1], [0, 1, 0], 'dash'))
        for q in P.get('quads', []):
            half.append(quad(*q))
        C = P['console']
        (ly, lz, lhz), (sy, sz, shy) = C['low'], C['stack']
        full.append(sdf_part(self.console_sdf, (-0.14, ly - 0.15, lz - lhz - 0.05), (0.14, sy + shy + 0.05, sz + 0.18), 0.014, 700, False, 'dash'))
        S = P['steer']
        full += [self.steering_part(), self.wipers_part(), self.plates_part(),
                 ck.box_mesh(S.get('hood', [S['c'][0], D['ytop'] - 0.01, D['zr'] + 0.06]), [0.17, 0.035, 0.08], MI['dash'])]
        if P.get('imirror'):
            full.append(ck.box_mesh(P['imirror'], [0.11, 0.032, 0.012], MI['dash']))
        gl_extra = []
        for fn in P.get('extra_parts', []):     # 车型自己的部件：fn(car, lod) -> (半边, 整车[, 半边透明玻璃])
            r = fn(self, 0)
            half += r[0]
            full += r[1]
            if len(r) > 2:
                gl_extra += r[2]
        if gl_extra:
            glass = ck.Mesh.join([glass] + gl_extra)
        half = ck.Mesh.join([m_ for m_ in half if len(m_.F)])
        full = ck.Mesh.join([m_ for m_ in full if len(m_.F)])
        print('  parts', len(half.F), len(full.F), round(time.time() - t0, 1))
        return dict(half=half, full=full, glass=glass)

    def build_lod1(self, target=2300):
        """远处用的简化车身：玻璃不透明，没有内饰和小零件"""
        m = self.shell(0.016, target, lod=1, refine=False)
        half = [m, self.mirror_parts(lod=1)]
        full = [self.plates_part()]
        for fn in self.P.get('extra_parts', []):
            r = fn(self, 1)
            half += r[0]
            full += r[1]
            if len(r) > 2:                      # 远处玻璃不透明：直接并进车身（材质还是 glass）
                half += r[2]
        half = ck.Mesh.join([m_ for m_ in half if len(m_.F)])
        full = ck.Mesh.join([m_ for m_ in full if len(m_.F)])
        print('  lod1', len(half.F), len(full.F))
        return dict(half=half, full=full, glass=empty())


def to_full(parts):
    body_ = ck.Mesh.join([parts['half'], mirrored(parts['half']), parts['full']])
    glass = ck.Mesh.join([parts['glass'], mirrored(parts['glass'])]) if len(parts['glass'].F) else empty()
    return body_, glass


def render_all(car, parts, views, tag, paint=0x1d3f7a):
    import render as R
    sc = R.setup()
    mats = {k: R.make_mat(k, paint) for k in R.LOOK}
    b, g = to_full(parts)
    ck.to_blender(b, 'body', mats=[mats.get(k, mats['trim']) for k in MATS])
    if len(g.F):
        ck.to_blender(g, 'glass', mats=[mats['glass']] * len(MATS))
    R.wheels(car.WHEEL, mats)
    outs = []
    s, hy = car.L / 4.7, car.P.get('view_h', 1.0)
    for v in views:
        p = os.path.join(OUT, f'{car.name}-{tag}-{v}.png')
        R.shoot(sc, v, p, s, hy, car.P.get('view_far', {}).get(v, 1.0))
        outs.append(p)
    R.montage(outs, os.path.join(OUT, f'{car.name}-{tag}.png'))


def pack(m):
    """压缩成游戏用的数据：位置 int16（0.1 mm）、法线 int8、索引 uint16/uint32、每个三角形的材质 uint8"""
    import base64
    if len(m.F) == 0:
        return None
    assert np.abs(m.V).max() < 3.2
    b = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
    big = len(m.V) >= 65536
    return dict(v=b(np.round(m.V * 1e4).astype('<i2')), n=b(np.round(ck.unit(m.N) * 127).astype('i1')),
                i=b(m.F.astype('<u4' if big else '<u2')), m=b(m.M.astype('u1')), i32=big)


def export(car, root, label):
    import json
    P0 = car.build()
    P1 = car.build_lod1()
    b0, g0 = to_full(P0)
    S = car.P['seats'][0]
    zs = np.linspace(car.zmin + 0.05, car.zmax - 0.05, 41)
    ys = car.surf_y(np.zeros(zs.shape), zs)
    meta = dict(len=car.L, wid=2 * car.HW, front=round(float(car.surf_z(0.0, car.P.get('meta_front_y', 0.45))[0]), 4),
                height=round(float(b0.V[:, 1].max()), 4), seat=car.P.get('seat', [S['x'], S['y'], S['z']]),
                roof=[[round(float(z), 3), round(float(y), 3)] for z, y in zip(zs, ys)],
                wheel=dict(r=car.WR, w=car.TW, x=round(car.WX, 4), zf=round(car.AXF, 4), zr=round(car.AXR, 4)))
    data = dict(mats=MATS, meta=meta, lod0={k: pack(v) for k, v in P0.items()}, lod1={k: pack(v) for k, v in P1.items()})
    tris = dict(lod0=len(b0.F) + len(g0.F), lod1=2 * len(P1['half'].F) + len(P1['full'].F))
    out = os.path.join(root, f'js/models/{car.name}.js')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w') as f:
        f.write(f'// 自动生成，不要手改：tools/blender/carbody.py + cars/{car.name}.py 用距离场建模、Blender 减面后导出（原创车型，无外部素材）\n')
        f.write(f'// {label}：近处 {tris["lod0"]} 个三角形，远处 {tris["lod1"]} 个；只存右半边，载入时镜像\n')
        f.write('export default ' + json.dumps(data, separators=(',', ':')) + ';\n')
    print('  wrote', out, os.path.getsize(out) // 1024, 'KB', tris)
    import bpy
    import render as R
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = {k: R.make_mat(k) for k in R.LOOK}
    ck.to_blender(b0, f'{car.name}_body', mats=[mats.get(k, mats['trim']) for k in MATS])
    if len(g0.F):
        ck.to_blender(g0, f'{car.name}_glass', mats=[mats['glass']] * len(MATS))
    glb = os.path.join(root, f'models/{car.name}.glb')
    os.makedirs(os.path.dirname(glb), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB')
    print('  wrote', glb, os.path.getsize(glb) // 1024, 'KB')
    return P0, P1


def load(name):
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cars'))
    mod = importlib.import_module(name)
    car = Car(name, mod.P)
    car.F = mod.features(car)
    return car, mod


def shape_only(car):
    """只看形体：整块车漆 + 轮罩"""
    lo, hi = (-0.03, 0.10, car.zmin), (car.HW + 0.1, car.ymax, car.zmax)
    m = ck.mesh_sdf(car.body, lo, hi, 0.012)
    m = ck.cut(m, lambda x, y, z: -x)
    m = m.sub(m.cent()[:, 0] > 0)
    m = ck.decimate(m, 9000)
    b = open_boundary_verts(m.F)
    m.V[b, 0] = 0
    m.V = ck.project(car.body, m.V, 2)
    m.V[b, 0] = 0
    m = unfold(m, car.body)
    m.N = ck.unit(ck.grad(car.body, m.V))
    m.N[b, 0] = 0
    m.N = ck.unit(m.N)
    c = m.cent()
    M = np.full(len(c), MI['paint'])
    M[car.f_lip(np.abs(c[:, 0]), c[:, 1], c[:, 2]) < 0] = MI['well']
    m.M = M
    return dict(half=m, full=empty(), glass=empty())


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    name, what = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else 'shape')
    views = sys.argv[3].split(',') if len(sys.argv) > 3 else None
    car, mod = load(name)
    if what == 'shape':
        render_all(car, shape_only(car), views or ('f34', 'r34', 'side', 'top'), 'shape')
    elif what == 'full':
        render_all(car, car.build(), views or ('f34', 'r34', 'side', 'front'), 'full')
    elif what == 'lod1':
        render_all(car, car.build_lod1(), views or ('f34', 'r34', 'side', 'front'), 'lod1')
    elif what == 'export':
        root = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
        P0, P1 = export(car, root, mod.LABEL)
        render_all(car, P0, ('f34', 'r34', 'side', 'front', 'detail_f', 'detail_r', 'cabin', 'top'), 'final')
