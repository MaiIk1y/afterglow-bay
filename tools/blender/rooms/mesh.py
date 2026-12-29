# 把店铺内景导出成能走进去的真模型：网格 + 烘焙好的光照 + 碰撞盒。
# 用法：python mesh.py <输出文件夹> <内景图的 .npy 文件夹> [每个光照点的采样] [名字…]
# 输出 <名字>.bin，游戏里由 js/rooms.js 读（格式见本文件末尾的 save）。
#
# 做法：
#   1. 跑 rooms.py / displays.py 里同一个函数，把房间和橱窗陈列的每个零件收下来（roomkit.Kit.comps）；
#   2. 从屋里、店外一共一百多个位置看过去，谁都看不见的面丢掉；
#   3. 每个面在一张大图里占一小块，用 Cycles 烘焙它收到的光（不含颜色）；
#      大面（墙、地板、柜台）留成光照图，小面（货物、家具）只取几个角上的值，存在顶点里；
#   4. 光照按内景图集同样的曝光缩放，远处的图和近处的模型亮度、颜色对得上。
import sys, os, json, math, struct, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roomkit import *
import roomkit as rk, rooms, displays
from mood import mood
from mathutils.bvhtree import BVHTree
from mathutils import Vector

CLS = ['m', 'g', 's', 'mirror', 'w', 'plank', 'panelw', 'brick', 'subway', 'tile', 'bigtile', 'ceil', 'check', 'carpet', 'marble', 'plaster']      # 顺序和 js/rooms.js 一致；16 是发光面
CLAMP = 0       # 间接光的亮点压到多少以下（0 不压）
NMAX = 128      # 一个大面最多分多少格（家比店大，homes.py 里调大）
LMAX, EMAX = 16.0, 12.0      # 光照按立方根存成 8 位：lit = (L / LMAX) ^ (1/3)
W, H, D = 6.6, 3.4, 5.5

# —— 细小的球、圆柱少分几段 ——
def slim():
    ball0, cyl0, rod0, man0 = Kit.ball, Kit.cyl, Kit.rod, Kit.mannequin
    def ball(s, x, y, z, rx, ry, rz, c, cls='m', n=14, m=8, half=False):
        r = max(rx, ry, rz); lim = (5, 3) if r < 0.04 else (6, 4) if r < 0.05 else (8, 5) if r < 0.1 else (12, 7) if r < 0.2 else (18, 10)
        return ball0(s, x, y, z, rx, ry, rz, c, cls, min(n, lim[0]), max(2, min(m, lim[1]) // 2 if half else min(m, lim[1])), half)
    def cyl(s, x, y, z0, z1, r, c, cls='m', n=18, r2=None): return cyl0(s, x, y, z0, z1, r, c, cls, min(n, 8 if r < 0.05 else 12 if r < 0.12 else 20), r2)
    def rod(s, p, q, r, c, cls='m', n=8): return rod0(s, p, q, r, c, cls, min(n, 4 if r < 0.007 else 6))
    def mann(s, x, y, name, cols, rz=180, z=0.12, skin=0xe9e5de, path='/tmp/hum/kit'):
        load = pickle.load
        class P:      # 橱窗里的假人用中等精度
            @staticmethod
            def load(f): d = load(f); return dict(d, near=d['mid'])
        old, rk.pickle = rk.pickle, P
        try: return man0(s, x, y, name, cols, rz, z, skin, path)
        finally: rk.pickle = old
    Kit.ball, Kit.cyl, Kit.rod, Kit.mannequin = ball, cyl, rod, mann

def newell(P):
    n = np.zeros(3)
    for i in range(len(P)): a, b = P[i], P[(i + 1) % len(P)]; n += ((a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1]))
    l = np.linalg.norm(n); return n / l if l > 1e-12 else None

# —— 组：谁跟着谁走 ——
class Grp:
    __slots__ = ('id', 'anc', 'furn', 'lo', 'hi', 'faces')
def groups(k):
    G = {}
    for q, c in enumerate(k.comps):
        g = c['grp']; key = g[0] if g else -1 - q
        o = G.get(key)
        if o is None: o = G[key] = Grp(); o.id = key; o.anc = g[1] if g else None; o.furn = bool(g and g[2]); o.lo = np.full(3, 1e9); o.hi = np.full(3, -1e9); o.faces = []
        o.lo = np.minimum(o.lo, c['V'].min(0)); o.hi = np.maximum(o.hi, c['V'].max(0)); c['g'] = o
    F = [o for o in G.values() if o.furn and o.anc is not None]
    for o in G.values():      # 放在家具上的散件跟着家具挪
        if o.anc is None or o.furn: continue
        cx, cy = (o.lo[0] + o.hi[0]) / 2, (o.lo[1] + o.hi[1]) / 2
        for f in F:
            if f.lo[0] - 0.02 < cx < f.hi[0] + 0.02 and f.lo[1] - 0.02 < cy < f.hi[1] + 0.02 and f.lo[2] - 0.05 < o.lo[2] < f.hi[2] + 0.06: o.anc = f.anc; break
    return list(G.values())

def collect(k):
    Q = []
    for si, c in enumerate(k.comps):
        if c['cls'] == 'glass': continue      # 玻璃另外画
        for i, f in enumerate(c['F']):
            P = c['V'][f]
            P = P[[j for j in range(len(P)) if np.abs(P[j] - P[j - 1]).max() > 1e-6]] if len(P) > 2 else P
            if len(P) < 3: continue
            n = newell(P)
            if n is None: continue
            e = c['cls'][0] == 'e' and c['cls'][1:].replace('.', '').isdigit()
            Q.append(dict(P=P, n=n, c=c['c'], cls=16 if e else CLS.index(c['cls']), glow=float(c['cls'][1:]) if e else 0, uv=c['uv'][i] if c['uv'] else None, g=c['g'], s=si))
    return Q

def visible(Q, eyes, most=44):
    V, F, n = [], [], 0
    for q in Q: V.extend(map(tuple, q['P'])); F.append(tuple(range(n, n + len(q['P'])))); n += len(q['P'])
    T = BVHTree.FromPolygons(V, F); E = np.array(eyes); keep = []; rng = np.random.default_rng(1)
    for q in Q:
        P, nn = q['P'], q['n']; m = P.mean(0); S = [m] + [m + (p - m) * f for f in (0.86, 0.985) for p in P[:: max(1, len(P) // 4)]]      # 0.985：只露出一圈窄边的画框、门框
        L = np.linalg.norm(P - m, axis=1).max()
        if L > 0.6: a, b = P[1] - P[0], P[-1] - P[0]; S += [P[0] + a * u + b * v for u in (0.15, 0.4, 0.65, 0.9) for v in (0.15, 0.5, 0.85)]
        ok = False
        for p in S:
            d = E - p; s = d @ nn; idx = np.nonzero(s > 1e-3)[0]
            if not len(idx): continue
            o = Vector(p + nn * 0.0015)
            for j in rng.permutation(idx)[:most]:
                v = Vector(E[j]) - o; l = v.length; h = T.ray_cast(o, v / l, l - 0.01)
                if h[0] is None: ok = True; break
            if ok: break
        keep.append(ok)
    return np.array(keep)

# —— 每个面在烘焙图里占一块 ——
def frame(q):
    P, n = q['P'], q['n']; e = np.roll(P, -1, 0) - P; i = int(np.argmax((e ** 2).sum(1))) if len(P) != 4 else 0
    u = e[i] / np.linalg.norm(e[i]); v = np.cross(n, u); a, b = P @ u, P @ v
    q['ab'] = np.c_[a - a.min(), b - b.min()]; q['wh'] = (max(np.ptp(a), 1e-5), max(np.ptp(b), 1e-5)); q['o'] = u * a.min() + v * b.min() + n * float(P[0] @ n); q['uv_'] = (u, v)
def pack(L, w):
    x = y = h = 0
    for q in sorted(L, key=lambda q: (-q['nm'][1], -q['nm'][0])):
        n, m = q['nm']
        if x + n > w: x = 0; y += h; h = 0
        q['at'] = (x, y); x += n; h = max(h, m)
    return y + h

# —— 被别的东西压住的格子（地毯底下、挂画和柜子背后）烘出来是黑的，会从边上渗出来一圈黑：
#    量出每一格露在外面多少，露得多的按比例补回亮度，全压住的拿旁边露出来的格子填上 ——
def lumps(Q):      # 每个封闭的零件：各个面的朝向和位置、外框
    G = {}
    for q in Q: G.setdefault(q['s'], []).append(q)
    out = []
    for L in G.values():
        A = np.array([0.5 * np.cross(q['P'], np.roll(q['P'], -1, 0)).sum(0) for q in L]); V = np.concatenate([q['P'] for q in L])
        if len(L) < 4 or np.linalg.norm(A.sum(0)) > 0.02 * np.linalg.norm(A, axis=1).sum(): continue      # 灯罩、叶子这些不封口的不算
        N = np.array([q['n'] for q in L]); out.append((V.min(0), V.max(0), N, np.array([q['P'][0] @ q['n'] for q in L])))
    return out
def bare(q, S, e=4):      # 每一格露在外面的比例
    (n, m), (w, h), (u, v), nn = q['nm'], q['wh'], q['uv_'], q['n']
    x, y = np.meshgrid((np.arange(n * e) + 0.5) / e * w / n, (np.arange(m * e) + 0.5) / e * h / m); p = q['o'] + nn * 4e-4 + x[..., None] * u + y[..., None] * v; p = p.reshape(-1, 3)
    lo, hi = p.min(0), p.max(0); hid = np.zeros(len(p), bool)
    for a, b, N, d in S:
        if (a > hi).any() or (b < lo).any(): continue
        i = np.nonzero(((p > a) & (p < b)).all(1) & ~hid)[0]
        if len(i): hid[i] = (p[i] @ N.T < d - 1e-6).all(1)
    return 1 - hid.reshape(m, e, n, e).mean((1, 3)).astype(np.float32)
def fill(t, f):
    ok = f > 0.24
    if ok.all() and f.min() > 0.99 or not ok.any(): return t
    t = np.where(ok[..., None], t / np.maximum(f, 0.24)[..., None], 0); H, W_ = ok.shape
    while not ok.all():
        a = np.pad(t, ((1, 1), (1, 1), (0, 0))); b = np.pad(ok.astype(np.float32), 1); S = np.zeros_like(t); N = np.zeros(ok.shape, np.float32)
        for dy in (0, 1, 2):
            for dx in (0, 1, 2): k = 1 if dy == 1 or dx == 1 else 0.7; S += k * a[dy:dy + H, dx:dx + W_]; N += k * b[dy:dy + H, dx:dx + W_]
        new = ~ok & (N > 0); t[new] = S[new] / N[new][..., None]; ok = ok | new
    return t

# 去噪：和周围亮度差不多的点互相平均几遍，影子的边不会糊掉
def calm(t, n=3):
    if min(t.shape[:2]) < 3: return t
    for _ in range(n):
        l = t.mean(2) + 1e-4; S = np.zeros_like(t); w0 = np.zeros(t.shape[:2]); p = np.pad(t, ((1, 1), (1, 1), (0, 0)), 'edge'); q = np.pad(l, 1, 'edge'); H, W_ = t.shape[:2]
        for dy in (0, 1, 2):
            for dx in (0, 1, 2):
                a = p[dy:dy + H, dx:dx + W_]; b = q[dy:dy + H, dx:dx + W_]; w = (0.5 ** (abs(dy - 1) + abs(dx - 1))) * np.exp(-(np.log(b / l) / 0.4) ** 2); S += a * w[..., None]; w0 += w
        t = S / w0[..., None]
    return t

# 家里用的更狠的去噪：先把比周围 3×3 的中位数亮很多、暗很多的孤点换掉，再用 5×5 的窗口抹匀（影子的边差得多，不会糊）
def clean(t, n=4):
    if min(t.shape[:2]) < 3: return calm(t)
    H, W_ = t.shape[:2]
    def near(a, r): p = np.pad(a, ((r, r), (r, r)) + ((0, 0),) * (a.ndim - 2), 'edge'); return [(dy - r, dx - r, p[dy:dy + H, dx:dx + W_]) for dy in range(2 * r + 1) for dx in range(2 * r + 1)]
    for _ in range(2):
        l = np.log(t.mean(2) + 1e-3); L = np.stack([q for _, _, q in near(l, 1)]); med = np.median(L, 0); bad = np.abs(l - med) > 0.13; w = (np.abs(L - med) < 0.2)[..., None]; C = np.stack([q for _, _, q in near(t, 1)])
        t = np.where(bad[..., None], (C * w).sum(0) / np.maximum(1, w.sum(0)), t)
    for _ in range(n):
        l = np.log(t.mean(2) + 1e-3); S = np.zeros_like(t); w0 = np.zeros(t.shape[:2])
        for (dy, dx, a), (_, _, b) in zip(near(t, 2), near(l, 2)): w = 0.72 ** (dy * dy + dx * dx) * np.exp(-((b - l) / 0.2) ** 2); S += a * w[..., None]; w0 += w
        t = S / w0[..., None]
    return t
DENOISE = calm
# 天花板只有反射上来的光，采样再多也会剩一团一团的脏斑：再用半米大的窗口抹匀（灯旁边的亮圈差得多，留得住）
WIDE = False
def wide(t, r=8, n=2):
    H, W_ = t.shape[:2]
    for _ in range(n):
        l = np.log(t.mean(2) + 1e-3); a = np.pad(t, ((r, r), (r, r), (0, 0)), 'reflect' if min(H, W_) > r else 'edge'); b = np.pad(l, r, 'reflect' if min(H, W_) > r else 'edge'); S = np.zeros_like(t); N = np.zeros((H, W_))
        for dy in range(2 * r + 1):
            for dx in range(2 * r + 1): w = math.exp(-((dy - r) ** 2 + (dx - r) ** 2) / (r * r * 0.5)) * np.exp(-((b[dy:dy + H, dx:dx + W_] - l) / 0.24) ** 2); S += a[dy:dy + H, dx:dx + W_] * w[..., None]; N += w
        t = S / N[..., None]
    return t

# extra(场景)：再放些只挡光、不导出的东西（展厅里的车）；dark：灯和发光面都关掉，只烘天光
def bake(Q, k, spp, world, seed=0, extra=None, dark=False):
    B = [q for q in Q if q['vis'] and q['cls'] != 16]
    for q in B:
        frame(q); w, h = q['wh']; big = max(w, h) > 0.45 and min(w, h) > 0.012 and len(q['P']) == 4; q['big'] = big
        s = q.get('res', 0.062)      # 光照图一格多大（米）；天花板这类没有细影子的可以粗一些
        q['nm'] = (max(2 if w > 0.03 else 1, min(NMAX, math.ceil(w / s))), max(2 if h > 0.03 else 1, min(NMAX, math.ceil(h / s)))) if big else (1 if w < 0.045 else 2, 1 if h < 0.045 else 2)
    size = 512
    while pack(B, size) > size: size += 128
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
    V, F, C, U, M, n = [], [], [], [], [], 0
    lm = []
    for q in Q:
        m = len(q['P']); V.extend(q['P'].tolist()); F.append(list(range(n, n + m))); n += m; C.extend([(*q['c'], 1)] * m); U.extend(q['uv'] or [(0, 0)] * m)
        if q['vis'] and q['cls'] != 16: (x, y), (a, b), (w, h) = q['at'], q['nm'], q['wh']; lm.extend(((x + p[0] / w * a) / size, (y + p[1] / h * b) / size) for p in q['ab'])
        else: lm.extend([(-0.5, -0.5)] * m)
        M.append(q['cls'] if q['cls'] != 16 else 'e0' if dark else 'e%g' % q['glow'])
    me = bpy.data.meshes.new('r'); me.from_pydata(V, [], F); me.update()
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.array(C, np.float32).ravel())
    for nm, d in (('UV', U), ('LM', lm)): u = me.uv_layers.new(name=nm); u.data.foreach_set('uv', np.array(d, np.float32).ravel())
    o = bpy.data.objects.new('r', me); s.collection.objects.link(o)
    img = bpy.data.images.new('lm', size, size, float_buffer=True, alpha=False)
    try: img.colorspace_settings.name = 'Non-Color'
    except TypeError: pass
    names = list(dict.fromkeys(M)); idx = {}
    for i, c in enumerate(names):
        mt = rk.material(CLS[c] if isinstance(c, int) else c); me.materials.append(mt); idx[c] = i; nt = mt.node_tree
        if c in (2, 3): nt.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0      # 金属没有漫反射，烘焙时先当普通材料
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; nt.nodes.active = t; t.select = True
    me.polygons.foreach_set('material_index', np.array([idx[c] for c in M], np.int32)); me.update()
    for i, (p, w, d, pw, c, rot) in enumerate([] if dark else k.lights):
        l = bpy.data.lights.new('L%d' % i, 'AREA'); l.shape = 'RECTANGLE'; l.size = max(w, 0.05); l.size_y = max(d, 0.05); l.energy = pw; l.color = c
        q = bpy.data.objects.new('L%d' % i, l); q.location = p; q.rotation_euler = rot; s.collection.objects.link(q)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (*world[0], 1); w.node_tree.nodes['Background'].inputs[1].default_value = world[1]; s.world = w
    s.render.engine = 'CYCLES'; s.render.threads_mode = 'FIXED'; s.render.threads = int(os.environ.get('THREADS', 4)); y = s.cycles; y.device = 'CPU'; y.samples = spp; y.use_adaptive_sampling = False; y.max_bounces = 5; y.diffuse_bounces = 4; y.glossy_bounces = 2; y.caustics_reflective = False; y.caustics_refractive = False; y.seed = seed; y.sample_clamp_indirect = CLAMP
    if extra: extra(s)
    bpy.context.view_layer.objects.active = o; o.select_set(True); me.uv_layers.active = me.uv_layers['LM']
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=3, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES', save_mode='INTERNAL', uv_layer='LM')
    A = np.array(img.pixels[:], np.float32).reshape(size, size, -1)[..., :3]
    S = lumps(Q)
    for q in B: (x, y), (a, b) = q['at'], q['nm']; q['tex'] = DENOISE(fill(A[y:y + b, x:x + a], bare(q, S)))
    for q in B:
        if WIDE and q['n'][2] < -0.9 and min(q['nm']) > 12: q['tex'] = wide(q['tex'])
    return A

# 小面：四个角上的光（从块里的点往外推一点）；同一位置、朝向差不多的面取平均，圆的东西就不会一棱一棱的
def corners(B):
    key, tot = {}, []
    for q in B:
        if q['big']: continue
        t = q['tex']; m, n = t.shape[:2]; L = []
        for a, b in q['ab'] / np.array(q['wh']):
            fx = min(1.2, max(-0.2, a * n - 0.5)) if n > 1 else 0; fy = min(1.2, max(-0.2, b * m - 0.5)) if m > 1 else 0
            x1, y1 = min(1, n - 1), min(1, m - 1); L.append(np.maximum(0, (t[0, 0] * (1 - fx) + t[0, x1] * fx) * (1 - fy) + (t[y1, 0] * (1 - fx) + t[y1, x1] * fx) * fy))
        q['L'] = np.array(L); r = q['wh'][0] * q['wh'][1]
        q['k'] = [(q['g'].id, *np.round(p * 2000).astype(int)) for p in q['P']]; q['r'] = r
        for j, k_ in enumerate(q['k']): key.setdefault(k_, []).append((q, j))
    S = [q for q in B if not q['big']]
    def mix(Q, th, val):
        N = {}
        for q in Q: N[id(q)] = [sum(val(o, i) * o['r'] for o, i in W) / sum(o['r'] for o, i in W) for W in ([(o, i) for o, i in key[k_] if o['n'] @ q['n'] > th] for k_ in q['k'])]
        for q in Q: q['L'] = np.array(N[id(q)])
    mix(S, 0.62, lambda o, i: o['L'][i])
    # 圆的东西（人台、面包、坐垫）：小面之间再抹匀两遍，看不出棱角和噪点
    fine = [q for q in S if q['cls'] != 16 and np.abs(q['P'] - np.roll(q['P'], 1, 0)).max() < 0.09 and max((len(key[k_]) for k_ in q['k'])) > 3]
    for _ in range(2):
        for q in S: q['M'] = q['L'].mean(0)
        mix(fine, 0.45, lambda o, i: o['M'])

def emit(Q, scale, x0):
    B = [q for q in Q if q['vis']]; big = [q for q in B if q['cls'] != 16 and q['big']]
    out = dict(pos=[], anc=[], col=[], lit=[], uv=[], lm=[], idx=[], grp=[]); seen = {}; nv = 0
    B.sort(key=lambda q: (not (q['cls'] != 16 and q['big']), q['g'].id)); cur, gi = None, []
    for q in B:
        g = q['g']; isbig = q['cls'] != 16 and q['big']
        if (g, isbig) != cur:
            if g.anc is not None: out['grp'].append([len(out['idx']), 0, *(round(float(v), 3) for v in (g.lo[0], g.hi[0], g.lo[1], g.hi[1], g.anc))])
            cur = (g, isbig)
        c = (np.sqrt(np.clip(q['c'], 0, 1)) * 255 + 0.5).astype(int); ids = []
        for j, p in enumerate(q['P']):
            if q['cls'] == 16: L = np.full(3, min(1, q['glow'] * scale / EMAX))
            elif isbig: L = np.zeros(3)
            else: L = np.cbrt(np.clip(q['L'][j] * scale / LMAX, 0, 1))
            sk = min(254, int(np.cbrt(np.clip(q['S'][j].mean(), 0, 1)) * 255 + 0.5)) if 'S' in q and not isbig else 0
            l = (*(L * 255 + 0.5).astype(int), 255 if isbig else sk); r = tuple(np.round(p * 1000).astype(int)); an = round(g.anc * 1000) if g.anc is not None else -32768
            if isbig: (x, y), (n, m), (w, h) = q['lat'], q['nm'], q['wh']; a = q['ab'][j]; e = (round(q['uv'][j][0] * 1000), round(q['uv'][j][1] * 1000)) if q['uv'] else (0, 0); lm = (round((x + 0.5 + a[0] / w * (n - 1)) * 32), round((y + 0.5 + a[1] / h * (m - 1)) * 32))
            else: e = lm = (0, 0)
            t = (r, an, *c, q['cls'], *l, e, lm); i = seen.get(t)
            if i is None: i = seen[t] = nv; nv += 1; out['pos'].append(r); out['anc'].append(an); out['col'].append((*c, q['cls'])); out['lit'].append(l); out['uv'].append(e); out['lm'].append(lm)
            ids.append(i)
        for j in range(1, len(ids) - 1): out['idx'] += [ids[0], ids[j], ids[j + 1]]
        if g.anc is not None: out['grp'][-1][1] = len(out['idx'])
    return out

def solids(k, disp=False):
    R = {}
    for c in k.comps:
        o = c['g']; lo, hi = c['V'].min(0), c['V'].max(0)
        if c['cls'] == 'glass' or len(c['F']) < 5 or hi[2] < 0.22 or lo[2] > 1.75 or max(hi[:2] - lo[:2]) < 0.02: continue
        if o.anc is not None and not o.furn: continue      # 货物在架子里面，不单独算
        key = id(o) if o.anc is not None else id(c); r = R.setdefault(key, [lo.copy(), hi.copy(), o.anc]); r[0] = np.minimum(r[0], lo); r[1] = np.maximum(r[1], hi)
    L = [[round(float(v), 3) for v in (a[0], b[0], a[1], b[1], a[2], b[2])] + [None if an is None else round(an, 3)] for a, b, an in R.values()]
    L = [r for r in L if (r[1] - r[0]) * (r[3] - r[2]) > 0.004 and not (r[1] - r[0] > 6 and r[3] - r[2] > 5)]
    keep = []
    for i, r in enumerate(L):      # 被别的盒子整个包住的不要
        if not any(j != i and q[6] == r[6] and q[0] <= r[0] + 0.01 and q[1] >= r[1] - 0.01 and q[2] <= r[2] + 0.01 and q[3] >= r[3] - 0.01 and q[5] >= r[5] - 0.05 and (q[:4] != r[:4] or j < i) for j, q in enumerate(L)): keep.append(r)
    return keep

def save(path, meta, arrs):
    # 4 字节 JSON 长度 + JSON（补空格到 4 的倍数）+ 各数组首尾相接（每个补到 4 的倍数）；JSON 的 a 里记着每个数组的类型、起点、长度
    meta['a'] = {}; blob = b''
    for n, a in arrs.items():
        meta['a'][n] = [a.dtype.str[1:], len(blob), int(a.size)]; blob += a.tobytes(); blob += b'\0' * (-len(blob) % 4)
    j = json.dumps(meta, separators=(',', ':'), ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<I', len(j)) + j + blob)

def one(name, out, npy, spp):
    t0 = time.time(); fn, _ = rooms.ROOMS[name]
    k = Kit(list(rooms.ROOMS).index(name) * 7 + 3); fn(k, W, H, D)
    # 量人身上的光：屋里 3×3 个点，各放一个小方块，六个面收到的光
    PR = [(x, y) for y in (1.0, 2.75, 4.5) for x in (1.1, 3.3, 5.5)]
    GR = groups(k); Q = collect(k)
    eyes = [(x, y, z) for x in np.arange(0.5, 6.3, 0.8) for y in np.arange(0.3, 5.3, 0.8) for z in (0.8, 1.6, 2.3)] + [(x, y, z) for x in np.arange(0.5, 6.3, 1.1) for y in np.arange(0.5, 5.3, 1.1) for z in (0.45, 3.0)] + [(x, y, z) for x in (-3, 0.5, 3.3, 6.1, 9.6) for y in (-1.2, -5) for z in (1.2, 1.9)]
    T = BVHTree.FromPolygons([tuple(p) for q in Q for p in q['P']], [tuple(range(i, i + n)) for i, n in zip(np.cumsum([0] + [len(q['P']) for q in Q[:-1]]).tolist(), [len(q['P']) for q in Q])])
    v = visible(Q, eyes)
    for q, a in zip(Q, v): q['vis'] = bool(a)
    pg = Grp(); pg.id = 10 ** 9; pg.anc = None; pg.furn = False; pg.lo = pg.hi = np.zeros(3); pr = []
    for x, y in PR:
        c = np.array((x, y, 1.25)); r = 0.02
        for ax in range(3):
            for sg in (1, -1):
                n = np.zeros(3); n[ax] = sg; u = np.roll(np.abs(n), 1); w = np.cross(n, u); P = np.array([c + n * r + (-u - w) * r, c + n * r + (u - w) * r, c + n * r + (u + w) * r, c + n * r + (-u + w) * r])
                pr.append(dict(P=P, n=n, c=(0.5, 0.5, 0.5), cls=0, glow=0, uv=None, g=pg, vis=True, s=-1))
    A = bake(Q + pr, k, spp, ((0.75, 0.87, 1), 0.25)); corners([q for q in Q if q['vis'] and q['cls'] != 16])
    a = np.load(os.path.join(npy, name + '.npy')).astype(np.float32); scale = float(mood(name) / (np.median(a.mean(2)) * 0.6 + a.mean() * 0.4))
    probe = [[round(float(v) * scale, 3) for v in q['tex'].mean((0, 1))] for q in pr]
    # 橱窗陈列：自己一套灯
    dq, dk = [], None
    df = {f.__name__: f for f in displays.KINDS}.get(name)
    if df:
        dk = Kit(displays.KINDS.index(df) * 11 + 5); df(dk); c = 0xffdcb0 if name in displays.WARM else 0xfff6ea
        for x in (1.1, 3.3, 5.5): dk.lamp(x, 0.05, 2.9, 1.6, 0.5, 55, c); dk.lamp(x, -1.6, 2.2, 1.6, 0.8, 38, 0xeaf2ff, (math.radians(62), 0, 0)); dk.lamp(x, 1.7, 2.6, 1.6, 0.6, 30, c, (math.radians(-50), 0, 0))
        groups(dk); dq = collect(dk)
        v = visible(dq, [(x, y, z) for x in np.arange(-1, 7.7, 0.9) for y in (-3, -0.9, 1.6, 3.2) for z in (0.9, 1.7, 2.3)])
        for q, a in zip(dq, v): q['vis'] = bool(a)
        bake(dq, dk, spp, ((0.9, 0.93, 1), 0.45)); corners([q for q in dq if q['vis'] and q['cls'] != 16])
    ds = 0.85 if name in ('bakery', 'cafe', 'noodle', 'books', 'florist', 'gunshop', 'bar') else 0.62
    # 大面的光照图：重新拼紧
    BB = [(q, scale) for q in Q if q['vis'] and q['cls'] != 16 and q['big']] + [(q, ds) for q in dq if q['vis'] and q['cls'] != 16 and q['big']]
    LW = 256; wall = dict(nm=(4, 4)); lh = pack([q for q, _ in BB] + [wall], LW); lm = np.zeros((lh, LW, 3), np.uint8)
    side = np.array([probe[i * 6 + j] for i in range(9) for j in (0, 1, 2, 3)]).mean(0); x, y = wall['at']; lm[y:y + 4, x:x + 4] = np.cbrt(np.clip(side * 0.8 / LMAX, 0, 1)) * 255
    for q, s in BB: x, y = q['at']; m, n = q['tex'].shape[:2]; lm[y:y + m, x:x + n] = (np.cbrt(np.clip(q['tex'] * s / LMAX, 0, 1)) * 255 + 0.5).astype(np.uint8)
    for q, _ in BB: q['lat'] = q['at']
    meta = dict(n=name, W=W, H=H, D=D, lm=[LW, lh], wall=[(wall['at'][0] + 2) * 32, (wall['at'][1] + 2) * 32], probe=probe, spot=rooms.SPOT.get(name), solid=solids(k), dsolid=solids(dk) if dk else [], glass=[[[round(float(v), 3) for v in p] for p in c['V'][c['F'][0]]] + [None if c['g'].anc is None else round(c['g'].anc, 3)] for c in k.comps if c['cls'] == 'glass'])
    arrs = {}
    for tag, L, s in (('r', Q, scale), ('d', dq, ds)):
        e = emit(L, s, 0)
        meta[tag] = dict(nv=len(e['pos']), ni=len(e['idx']), grp=e['grp'])
        nb = next((i for i, l in enumerate(e['lit']) if l[3] == 0), len(e['lit'])); meta[tag]['nb'] = nb
        arrs[tag + '_pos'] = np.array(e['pos'], np.int16).ravel(); arrs[tag + '_anc'] = np.array(e['anc'], np.int16); arrs[tag + '_col'] = np.array(e['col'], np.uint8).ravel(); arrs[tag + '_lit'] = np.array(e['lit'], np.uint8).ravel()
        arrs[tag + '_uv'] = np.array(e['uv'][:nb], np.int16).ravel(); arrs[tag + '_lm'] = np.array(e['lm'][:nb], np.uint16).ravel(); arrs[tag + '_idx'] = np.array(e['idx'], np.uint32 if len(e['pos']) > 65535 else np.uint16)
    arrs['lm'] = lm.ravel(); p = os.path.join(out, name + '.bin'); save(p, meta, arrs)
    print(name, '面 %d → %d，陈列 %d → %d，三角形 %d + %d，光照图 %d×%d，%d KB，%.0f 秒' % (len(Q), sum(q['vis'] for q in Q), len(dq), sum(q['vis'] for q in dq), meta['r']['ni'] // 3, meta['d']['ni'] // 3, LW, lh, os.path.getsize(p) // 1024, time.time() - t0), flush=True)

if __name__ == '__main__':
    out, npy = sys.argv[1:3]; spp = int(sys.argv[3]) if len(sys.argv) > 3 else 128; os.makedirs(out, exist_ok=True); slim(); WIDE = True; DENOISE = clean; CLAMP = 5      # 小灯泡的反射会留下一颗颗亮点：压住过亮的，再把孤立的点剔掉
    for n in sys.argv[4:] or list(rooms.SPOT): one(n, out, npy, spp)
