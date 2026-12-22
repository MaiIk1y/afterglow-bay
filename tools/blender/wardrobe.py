# 衣柜：一整套一整套的穿搭。每套返回 dict(near=零件, mid=零件, far=零件, J=关节, sole=鞋底厚度)
import os
import pickle
import sys
import time
import numpy as np
import human as h
import cloth as cl
import outfits as o
import shoes as sh
import heads as hd
import garment as g
from garment import SKIN, TOP, BOT, SHOE, SOLE, ACC, TRIM, METAL
from carkit import sstep

SPEC = {
    'm': dict(gender=1.0, age=0.5, muscle=0.6, weight=0.5, height=0.5, prop=0.6, race={'asian': 0.6, 'caucasian': 0.4}),
    'mb': dict(gender=1.0, age=0.55, muscle=0.62, weight=0.66, height=0.5, prop=0.5, race={'asian': 0.4, 'caucasian': 0.6}),
    'f': dict(gender=0.0, age=0.48, muscle=0.5, weight=0.42, height=0.5, prop=0.65, cup=0.45, firm=0.6, race={'asian': 0.6, 'caucasian': 0.4}),
}
_ref = {}
CACHE = os.environ.get('KIT_CACHE', '/tmp/kitcache')


def once(name, fn):
    """布料模拟慢，做过的存下来，调细节时不用重算（改了裁剪参数就换个名字或删掉缓存）"""
    os.makedirs(CACHE, exist_ok=True)
    p = f'{CACHE}/{name}.pkl'
    if os.path.exists(p):
        return pickle.load(open(p, 'rb'))
    r = fn()
    pickle.dump(r, open(p, 'wb'))
    return r




def ref(s):
    """参考体型（所有人的脖子都和它一样）"""
    if s not in _ref:
        _ref[s] = o.Body(dict(hd.REF[s]), hd.HEIGHT[s])
    return _ref[s]


def body(kind):
    s = kind[0]
    b = o.Body(dict(SPEC[kind]), hd.HEIGHT[s], ref(s))
    return b


class Kit:
    """攒一套衣服：每件零件按档位给不同的面数"""

    def __init__(self, b):
        self.b = b
        self.near, self.mid, self.far = [], [], []

    def cloth(self, pc, region, n, m, f, ribs=(), C=None):
        """布料主体 + 各个边界环的包边。ribs：[(靠近哪一点, 'rib'|'hem', 区域, 宽)]"""
        pc = g.relax(pc)
        fn = pc.normals()
        a = g.reduce_(pc, n, region, fn, C=C)
        self.near.append(a)
        lps = g.loops(a['F'])
        for c, kind, reg, w in ribs:
            lp = g.loop_near(a, np.asarray(c, float), lps)
            prof, col = (g.rib(w), g.RIBC) if kind == 'rib' else (g.hem(w), g.HEMC)
            self.near.append(g.band(a, lp, prof, reg, col))
        self.mid.append(g.reduce_(pc, m, region, fn, bw=1.5, C=C))
        self.far.append(g.reduce_(pc, f, region, fn, bw=0.8, C=C))
        self.last = a
        return a

    def add(self, p, mid=True, far=False):
        self.near.append(p)
        if mid:
            self.mid.append(p)
        if far:
            self.far.append(p)

    def shoes(self, kind):
        s, th = sh.build(kind, self.b)
        self.sole = th
        self.shoe = s
        N = np.stack([s.X['nx'], s.X['ny'], s.X['nz']], 1)
        reg = np.array([SHOE, SOLE, ACC, TRIM])[np.clip(s.M, 0, 3)]
        self.near.append(by_face(s.V, s.F, N, s.W, reg))
        for lst, n in ((self.mid, 420), (self.far, 90)):
            q = by_face(s.V, s.F, N, s.W, reg)
            lst.append(shrink(q, n))
        return s

    def hands(self, cut, n=3400, m=480, f=90):
        """手和露出来的手臂：cut 是手臂坐标 t，往外的部分留着"""
        fn = lambda c, P, J: np.where(c['arm'] > 0.3, cut - c['t'], 1.0)
        for lst, k in ((self.near, n), (self.mid, m), (self.far, f)):
            lst.append(g.skin(self.b, fn, 0.0, k))

    def legs(self, hi, lo=1.93, n=1500, m=420, f=110, region=SKIN):
        fn = lambda c, P, J: np.where(c['leg'] > 0.3, np.maximum(hi - c['u'], c['u'] - lo), 1.0)
        for lst, k in ((self.near, n), (self.mid, m), (self.far, f)):
            q = g.skin(self.b, fn, 0.0, k)
            q['R'][:] = region
            lst.append(q)

    def bib(self, fn, n=700, m=200, f=0):
        for lst, k in ((self.near, n), (self.mid, m), (self.far, f)):
            if k:
                lst.append(g.skin(self.b, fn, 0.0015, k))

    def done(self, occ=True):
        """合成三档；环境光遮蔽在近景上算，中远景按最近点取"""
        out = {}
        n = g.compact(g.join(self.near))
        # 头挡住的光：用参考头形
        R = self.b.P
        B = h.base()
        W = self.b.W
        hf = B.faces['body']
        hf = hf[W[hf][:, :, h.BI['head']].min(1) > 0.5]
        u, inv = np.unique(hf, return_inverse=True)
        extra = (R[u], cl.tri(inv.reshape(-1, 4)))
        a = g.ao(n, extra)
        a = 0.30 + 0.70 * np.clip(a * 1.25, 0, 1)
        n['A'] = a * n['C']
        out['near'] = n
        for k, l in (('mid', self.mid), ('far', self.far)):
            q = g.compact(g.join(l))
            q['A'] = cl.interp(n['V'], n['A'][:, None], q['V'], 6)[:, 0]
            out[k] = q
        out['J'] = self.b.J
        out['sole'] = self.sole
        return out


def by_face(V, F, N, W, reg):
    """按面的区域拆顶点（鞋面/鞋底的交界要清楚）"""
    key = np.stack([F.ravel(), np.repeat(reg, 3)], 1)
    u, inv = np.unique(key, axis=0, return_inverse=True)
    return g.part(V[u[:, 0]], inv.reshape(-1, 3), N[u[:, 0]], W[u[:, 0]], u[:, 1])


def shrink(p, n):
    """按区域分别减面"""
    out = []
    tot = len(p['F'])
    for r in np.unique(p['R']):
        f = p['F'][p['R'][p['F'][:, 0]] == r]
        u, inv = np.unique(f, return_inverse=True)
        pc = cl.Piece(p['V'][u], inv.reshape(-1, 3), p['W'][u])
        out.append(g.reduce_(pc, max(8, int(n * len(f) / tot)), int(r), p['N'][u], bw=0.5))
    return g.join(out)


# ---------- 裤子的细节 ----------
def jeans_bits(k, pc, waist=0.085, pocket=True, belt=False, region=BOT):
    """牛仔裤：裤腰、后口袋、门襟、侧缝"""
    N = pc.normals()
    src = (pc.V, pc.F, N, pc.W)
    J = k.b.J
    y1 = J['thigh_l'][1] + waist
    q = dict(V=pc.V, N=N, W=pc.W)
    k.add(g.ring_band(q, y1 - 0.038, y1, TRIM if belt else region, 0.0035, C=1.0 if belt else 0.92), mid=True)
    if belt:
        z = [[-0.022, y1 - 0.037], [0.022, y1 - 0.037], [0.022, y1 - 0.002], [-0.022, y1 - 0.002]]
        k.add(g.patch(src, z, METAL, 0.0105, True, 0.02), mid=False)
    if pocket:
        for s in (1, -1):
            cx, yt = 0.077 * s, y1 - 0.085
            pl = [(cx - 0.062, yt), (cx + 0.062, yt), (cx + 0.058, yt - 0.105), (cx, yt - 0.135), (cx - 0.058, yt - 0.105)]
            k.add(g.patch(src, pl[::-1], region, 0.0026, False, 0.02, C=0.97, edge=0.6), mid=True)
            # 前袋口的弧线
            a = [(0.150 * s, y1 - 0.105), (0.118 * s, y1 - 0.088), (0.100 * s, y1 - 0.062), (0.094 * s, y1 - 0.036)]
            k.add(g.ribbon(src, a, 0.006, region, 0.0016, C=0.62), mid=False)
    k.add(g.ribbon(src, [(0.0, y1 - 0.036), (0.002, y1 - 0.10), (0.0, y1 - 0.165)], 0.034, region, 0.0016, C=0.95), mid=False)


# ---------- 男装 ----------
def m_tee(b=None):
    b = b or body('m')
    k = Kit(b)
    s = k.shoes('sneaker')
    jn = once('m_jeans', lambda: o.trousers(b, shoe=s))
    te = once('m_tee', lambda: o.top(b, start=2, sim=dict(col=jn, bend=0.12)))
    J = b.J
    k.cloth(te, TOP, 3600, 900, 190, [(J['neck_01'], 'rib', TOP, 0.019), ((0, 0.9, 0), 'hem', TOP, 0.02), (J['lowerarm_l'], 'hem', TOP, 0.02), (J['lowerarm_r'], 'hem', TOP, 0.02)])
    k.cloth(jn, BOT, 3800, 950, 200, [(J['foot_l'], 'hem', BOT, 0.02), (J['foot_r'], 'hem', BOT, 0.02)])
    jeans_bits(k, jn)
    k.hands(0.42)
    return k


ALL = dict(m_tee=m_tee)

if __name__ == '__main__':
    for n in sys.argv[2:]:
        t = time.time()
        r = ALL[n]().done()
        pickle.dump(r, open(f'{sys.argv[1]}/{n}.pkl', 'wb'))
        print(n, {q: len(r[q]['F']) for q in ('near', 'mid', 'far')}, 'sole', round(r['sole'], 4), round(time.time() - t), 's', flush=True)
