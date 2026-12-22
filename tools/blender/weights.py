# 导出前整理衣服的骨骼权重：
#   1. 袖子贴着身体的地方，减面时权重会串到另一层布上（抬手时拉出一条布）——按布面上走的距离重新分清袖子和身子
#   2. 左右裤腿串了的换回来
#   3. 上衣的权重在腋下、肩膀附近抹匀，抬手时褶皱不撕裂
#   4. 上衣下摆跟大腿走的比例设上限，左右平滑过渡
import numpy as np
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
from scipy.spatial import cKDTree
import human as h
from garment import SKIN, TOP, BOT, SHOE, SOLE, ACC, TRIM, METAL

BI = h.BI
ARM = {s: [BI[f'{b}_{s}'] for b in ('upperarm', 'lowerarm', 'hand')] for s in 'lr'}
LEG = {s: [BI[f'{b}_{s}'] for b in ('thigh', 'calf', 'foot', 'ball')] for s in 'lr'}


class Mesh:
    """把同一位置的顶点并起来看的网格图"""

    def __init__(self, V, F):
        k = np.round(V / 3e-4).astype(np.int64)
        _, self.idx, self.inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
        self.inv = self.inv.ravel()
        self.V = V[self.idx]
        f = self.inv[F]
        E = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
        E = E[E[:, 0] != E[:, 1]]
        E = np.unique(np.sort(E, 1), axis=0)
        self.E = E
        self.d = np.linalg.norm(self.V[E[:, 0]] - self.V[E[:, 1]], axis=1) + 1e-6
        n = self.n = len(self.V)
        self.G = csr_matrix((np.r_[self.d, self.d], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), (n, n))
        self.nc, self.comp = connected_components(self.G, False)

    def mean(self, W):
        """邻居平均"""
        E, n = self.E, self.n
        S = np.zeros_like(W)
        c = np.bincount(E.ravel(), minlength=n)
        np.add.at(S, E[:, 0], W[E[:, 1]])
        np.add.at(S, E[:, 1], W[E[:, 0]])
        return np.where(c[:, None] > 0, S / np.maximum(c, 1)[:, None], W)


def arm_t(P, J, s):
    """沿手臂走了多远（米）：上臂 + 前臂"""
    a, b, c = J[f'upperarm_{s}'], J[f'lowerarm_{s}'], J[f'hand_{s}']
    la, lb = np.linalg.norm(b - a), np.linalg.norm(c - b)
    ta = np.clip(((P - a) @ (b - a)) / la, 0, la)
    tb = np.clip(((P - b) @ (c - b)) / lb, 0, lb * 1.3)
    da = np.linalg.norm(P - a - np.outer(ta / la, b - a), axis=1)
    db = np.linalg.norm(P - b - np.outer(tb / lb, c - b), axis=1)
    return np.where(db < da, la + tb, ta)


def split_arms(M, W, J, log=None):
    """返回每个顶点应不应该跟手臂走：1 袖子，0 身子，-1 说不准（保留原样）"""
    lab = {s: np.full(M.n, -1) for s in 'lr'}
    for c in range(M.nc):
        I = np.where(M.comp == c)[0]
        P = M.V[I]
        for s in 'lr':
            g = W[I][:, ARM[s]].sum(1)
            if g.max() < 0.5:
                lab[s][I] = 0
                continue
            body = (g < 0.1) & (np.abs(P[:, 0]) < 0.10)
            if body.sum() < 5:
                # 单独的小零件（袖口、手、扣子）：看多数
                lab[s][I] = int(g.mean() > 0.5)
                continue
            if P[:, 1].max() < J[f'upperarm_{s}'][1] - 0.2:
                lab[s][I] = 0           # 下摆的包边：整圈都是身子
                continue
            t = arm_t(P, J, s)
            sg = 1 if s == 'l' else -1
            ok = (g > 0.9) & (P[:, 0] * sg > 0.12)
            if ok.sum() < 3:
                continue
            tm = t[ok].max()
            cuff = I[ok & (t > tm - 0.03)]
            hem = I[body & (P[:, 1] < P[body, 1].min() + 0.03)]
            D, pre, _ = dijkstra(M.G, False, cuff, return_predecessors=True, min_only=True)
            # 从袖口走到下摆的最短路，最高点就是腋下
            v = hem[np.argmin(D[hem])]
            path = [v]
            while pre[path[-1]] >= 0:
                path.append(pre[path[-1]])
            path = np.array(path)
            top = path[np.argmax(M.V[path, 1])]
            yp, Lp = M.V[top, 1], D[top]
            low = P[:, 1] < yp - 0.035
            sl = D[I] < Lp * 1.02
            lab[s][I[low & sl]] = 1
            lab[s][I[low & ~sl]] = 0
            if log is not None:
                log.append((s, round(float(yp), 3), round(float(Lp), 3), len(cuff)))
    return lab


def clean(p, J, skirt=False, log=None):
    V, F, R = p['V'], p['F'], p['R']
    M = Mesh(V, F)
    W = p['W'][M.idx].copy()
    # 同一位置的几个顶点取平均
    S = np.zeros_like(W)
    np.add.at(S, M.inv, p['W'])
    W = S / np.bincount(M.inv, minlength=M.n)[:, None]
    reg = R[M.idx]
    fixed = np.zeros(M.n, bool)
    lab = split_arms(M, W, J, log)
    cloth = np.isin(reg, (TOP, ACC, TRIM, METAL))
    for s in 'lr':
        g = W[:, ARM[s]].sum(1)
        for want, bad, good in ((1, g < 0.9, g > 0.97), (0, g > 0.08, g < 0.03)):
            q = (lab[s] == want) & bad & cloth
            src = (lab[s] == want) & good
            if want == 0:
                src &= ~(lab['r' if s == 'l' else 'l'] == 1)
            if not q.any() or src.sum() < 4:
                continue
            d, i = cKDTree(M.V[src]).query(M.V[q], k=4)
            w = 1 / np.maximum(d, 1e-4) ** 2
            w /= w.sum(1, keepdims=True)
            W[q] = np.einsum('ij,ijk->ik', w, W[src][i])
            fixed |= q
    # 左右腿
    if not skirt:
        a, b = W[:, LEG['l']].sum(1), W[:, LEG['r']].sum(1)
        sw = ((M.V[:, 0] > 0.006) & (b > a + 0.05)) | ((M.V[:, 0] < -0.006) & (a > b + 0.05))
        sw &= np.isin(reg, (BOT, SKIN, SHOE, SOLE)) & (M.V[:, 1] < J['thigh_l'][1] - 0.03)
        t = W[sw][:, LEG['l']].copy()
        W[np.ix_(sw, LEG['l'])] = W[np.ix_(sw, LEG['r'])]
        W[np.ix_(sw, LEG['r'])] = t
        fixed |= sw
    # 大块布料和贴在上面的小零件（包边、缝线、扣子）分开处理：小零件最后直接照抄大块布料
    cnt = np.bincount(M.comp[cloth], minlength=M.nc)
    big = np.zeros(M.nc, bool)
    for c in range(M.nc):
        y = M.V[(M.comp == c) & cloth, 1]
        big[c] = cnt[c] > 0.12 * cloth.sum() and len(y) and y.max() - y.min() > 0.3
    main = cloth & big[M.comp]
    # 上衣：抹匀
    top = main & (W[:, [BI['foot_l'], BI['foot_r'], BI['hand_l'], BI['hand_r'], BI['calf_l'], BI['calf_r']]].sum(1) < 0.2)
    e = np.median(M.d[top[M.E].all(1)]) if top[M.E].all(1).any() else 0.02
    for _ in range(int(np.clip((0.030 / e) ** 2 * 2, 1, 40))):
        Q = M.mean(W)
        W = np.where(top[:, None], W * 0.5 + Q * 0.5, W)
    # 下摆：跟大腿走的比例
    if not skirt:
        q = cloth & (M.V[:, 1] > J['thigh_l'][1] - 0.25)
        a = W[:, LEG['l'] + LEG['r']].sum(1)
        k = np.where(a > 1e-4, np.minimum(a, 0.62 * np.tanh(a / 0.62)) / np.maximum(a, 1e-4), 1)
        t = np.clip(M.V[:, 0] / 0.16 + 0.5, 0, 1)
        t = t * t * (3 - 2 * t)
        q &= a > 1e-4
        W[q, BI['pelvis']] += (a * (1 - k))[q]
        for s, sh in (('l', t), ('r', 1 - t)):
            W[np.ix_(q, LEG[s])] = 0
            W[q, BI[f'thigh_{s}']] = (a * k * sh)[q]
    W = np.maximum(W, 0)
    W /= W.sum(1, keepdims=True)
    small = cloth & ~main
    if main.any():
        arm = (lab['l'] == 1) + 2 * (lab['r'] == 1)
        for a in (0, 1, 2):
            q, src = small & (arm == a), main & (arm == a)
            if a == 0:
                src = main & ((arm == 0) | (M.V[:, 1] > J['upperarm_l'][1] - 0.2))
            if not q.any() or src.sum() < 4:
                continue
            d, i = cKDTree(M.V[src]).query(M.V[q], k=4)
            w = 1 / np.maximum(d, 1e-4) ** 2
            w /= w.sum(1, keepdims=True)
            Q = np.einsum('ij,ijk->ik', w, W[src][i])
            t = np.clip((0.05 - d[:, :1]) / 0.02, 0, 1)      # 离得太远的（鞋上的装饰、皮带）不抄
            W[q] = W[q] * (1 - t) + Q * t
    p = dict(p)
    p['W'] = W[M.inv]
    # 串过的地方法线也不准：按网格重算
    if fixed.any():
        f = M.inv[F]
        P = M.V
        fn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])
        N = np.zeros_like(P)
        for k in range(3):
            np.add.at(N, f[:, k], fn)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        z = fixed[M.inv]
        p['N'] = np.where(z[:, None], N[M.inv], p['N'])
    return p, int(fixed.sum())
