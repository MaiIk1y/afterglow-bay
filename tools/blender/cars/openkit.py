# 敞篷车共用的部件：前风挡（玻璃 + 窗框）和几个距离函数。
import numpy as np
import carkit as ck
from carbody import sdf_part, MI


def ell(x, y, z, c, r):
    """椭球距离（梯度接近 1 的那种近似，拉长了也不会太弱）"""
    px, py, pz = (x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]
    k0 = np.sqrt(px * px + py * py + pz * pz)
    k1 = np.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def seg(x, y, z, a, b, r):
    """到线段 ab 的距离减半径（圆管）"""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ab = b - a
    t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / (ab @ ab), 0.0, 1.0)
    return np.sqrt((x - a[0] - t * ab[0]) ** 2 + (y - a[1] - t * ab[1]) ** 2 + (z - a[2] - t * ab[2]) ** 2) - r


class Shield:
    """前风挡：玻璃面 z = z0 - tn·(y - yb) - zc·(x / xb)²；xb / xt 底边、顶边半宽，rc 顶上两角倒圆"""

    def __init__(self, yb, yt, z0, tn, zc, xb, xt, rc, xm=None, mat='gloss', rp=0.019, rt=0.017):
        self.yb, self.yt, self.z0, self.tn, self.zc = yb, yt, z0, tn, zc
        self.xb, self.xt, self.rc, self.mat, self.rp, self.rt = xb, xt, rc, mat, rp, rt
        self.xm = xm if xm is not None else xt - 0.005

    def z(self, x, y):
        return self.z0 - self.tn * (y - self.yb) - self.zc * (x / self.xb) ** 2

    def x(self, v):
        """玻璃在高度比例 v 处的半宽"""
        t = np.clip((v - 0.84) / 0.16, 0.0, 1.0)
        return self.xb + (self.xt - self.xb) * v - self.rc * (1.0 - np.sqrt(1.0 - t * t))

    def part(self, c, lod):
        """玻璃（两层：前后都看得见）+ 窗框（两根 A 柱和顶梁）"""
        yb, yt, tn, zc, xb = self.yb, self.yt, self.tn, self.zc, self.xb
        nu, nv = (5, 3) if lod else (16, 10)
        V = []
        for v in np.linspace(0.0, 1.0, nv + 1):
            y = yb + (yt - yb) * v
            for u in np.linspace(0.0, 1.0, nu + 1):
                x = u * self.x(v)
                V.append([x, y, self.z(x, y)])
        V = np.array(V)
        N = ck.unit(np.stack([2 * zc * V[:, 0] / xb ** 2, np.full(len(V), tn), np.ones(len(V))], 1))
        F = []
        for j in range(nv):
            for i in range(nu):
                a = j * (nu + 1) + i
                F += [[a, a + 1, a + nu + 2], [a, a + nu + 2, a + nu + 1]]
        F = np.array(F)
        g = ck.Mesh(V, F, np.full(len(F), MI['glass']), N)
        if (g.fnorm()[0] @ N[F[0, 0]]) < 0:
            F = F[:, ::-1].copy()
        front = ck.Mesh(V + 0.002 * N, F, np.full(len(F), MI['glass']), N)
        back = ck.Mesh(V - 0.002 * N, F[:, ::-1].copy(), np.full(len(F), MI['glass']), -N)
        # 窗框：沿玻璃侧边和顶边的一串圆管
        pts = []
        for v in np.linspace(-0.10, 1.0, 14):
            y = yb + (yt - yb) * v
            x = float(self.x(max(v, 0.0)))
            pts.append((x, y, self.z(x, y)))
        for x in np.linspace(float(self.x(1.0)), -0.03, 8)[1:]:
            pts.append((x, yt, self.z(x, yt)))

        def frame(x, y, z):
            d = 9.0
            for i in range(len(pts) - 1):
                r = self.rp if pts[i][1] < yt - 0.01 else self.rt
                d = np.minimum(d, seg(x, y, z, pts[i], pts[i + 1], r))
            return d
        lo = (-0.03, yb - 0.06, self.z(self.xm, yt) - 0.05)
        hi = (xb + 0.04, yt + 0.03, self.z0 + 0.05)
        fr = sdf_part(frame, lo, hi, 0.010 if lod else 0.004, 160 if lod else 1600, True, self.mat)
        return [fr], [], [front, back]
