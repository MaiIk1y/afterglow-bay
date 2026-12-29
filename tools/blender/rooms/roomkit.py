# 室内场景的小工具箱：往几个网格里堆方块、圆柱、球，再配上地板、瓷砖、砖墙、木头几种程序化材质，用 Cycles 渲成一张图。
# 坐标：x 向右（0..W），y 往屋里（0 是玻璃，D 是后墙），z 向上（0..H）；单位米。
# 相机在玻璃外 dc 米处、正对房间，画面正好框住 y=0 的开口：着色器里按同一个投影反查（见 js/facade.js 的 room()）。
import bpy, math, os, random, pickle, contextlib
import numpy as np

def lin(c):
    if isinstance(c, (tuple, list, np.ndarray)): return tuple(c)[:3]
    v = [(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255]
    return tuple(x / 12.92 if x < 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v)
def mul(c, k): return tuple(min(1.0, x * k) for x in lin(c))
def mix(a, b, t): a, b = lin(a), lin(b); return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))

MORTAR = [0x9a9288]      # 砖缝的颜色；深色的砖缝也要深，js/rooms.js 里按砖的亮度自动压暗
PATTERN = {'plank', 'panelw', 'brick', 'subway', 'tile', 'bigtile', 'marble', 'plaster'}
BOXF = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]

class Kit:
    def __init__(s, seed=1):
        s.R = random.Random(seed); s.g = {}; s.T = [np.eye(4)]; s.lights = []
        MORTAR[0] = 0x9a9288; s.comps = []; s.grp = None; s.ng = 0; s.W = 6.6      # comps：一件一件记下来的零件，mesh.py 导出能走进去的真模型时用
    @contextlib.contextmanager
    def at(s, x=0, y=0, z=0, rz=0, sc=1):
        c, n = math.cos(math.radians(rz)), math.sin(math.radians(rz))
        # 转了方向的一整件（靠边墙的货架、斜放的椅子）：算一组；贴着左右墙的就钉在墙上
        g = s.group(x, y, wall=True) if rz else contextlib.nullcontext()
        with g:
            s.T.append(s.T[-1] @ np.array([[c * sc, -n * sc, 0, x], [n * sc, c * sc, 0, y], [0, 0, sc, z], [0, 0, 0, 1.0]]))
            try: yield s
            finally: s.T.pop()
    # 一组零件：真实的店面比模型宽或窄时，墙、地板、柜台、层板按比例拉伸，一组里的东西只整块挪位置、不变形。
    # 组记成 (编号, 钉住的 x, 是不是家具)；散件（货物、杯子）放在家具上时跟着家具走（mesh.py 里判断）
    @contextlib.contextmanager
    def group(s, x, y=0, wall=False, item=False):
        if s.grp is not None: yield s; return
        a = float((s.T[-1] @ np.array([x, y, 0, 1.0]))[0]); s.ng += 1
        if wall and a < 0.01: a = 0.0
        if wall and a > s.W - 0.01: a = s.W
        s.grp = (s.ng, a, not item)
        try: yield s
        finally: s.grp = None
    def add(s, V, F, c, cls='m', uv=None):
        g = s.g.setdefault(cls, dict(V=[], F=[], C=[], U=[], n=0))
        V = np.asarray(V, float); V = np.c_[V, np.ones(len(V))] @ s.T[-1].T
        g['V'].append(V[:, :3]); c = lin(c)
        s.comps.append(dict(cls=cls, V=V[:, :3], F=[list(f) for f in F], c=c, uv=uv, grp=s.grp))
        for i, f in enumerate(F):
            g['F'].append([a + g['n'] for a in f]); g['C'].extend([c] * len(f))
            g['U'].extend(uv[i] if uv else [(0, 0)] * len(f))
        g['n'] += len(V)
    def box(s, x0, x1, y0, y1, z0, z1, c, cls='m'):
        P = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        # 带花纹的材质按米给贴图坐标：上下面 (x, y)，前后面 (x, z)，左右面 (y, z)；游戏里也按这个位置画花纹
        uv = [[(P[i][j], P[i][k]) for i in f] for f, (j, k) in zip(BOXF, ((0, 1), (0, 1), (0, 2), (1, 2), (0, 2), (1, 2)))] if cls in PATTERN else None
        s.add(P, BOXF, c, cls, uv)
    # 一块玻璃（柜台面、冷柜门）：四个角逆时针，朝顾客那边；游戏里用橱窗玻璃的材质画
    def pane(s, *P): s.add(P, [(0, 1, 2, 3)], 0xffffff, 'glass')
    # 中心定位的方块，可以绕竖轴转
    def cb(s, x, y, z, w, d, h, c, cls='m', rz=0):
        with s.at(x, y, z, rz): s.box(-w / 2, w / 2, -d / 2, d / 2, 0, h, c, cls)
    def cyl(s, x, y, z0, z1, r, c, cls='m', n=18, r2=None):
        r2 = r if r2 is None else r2
        A = [(x + r * math.cos(6.2832 * i / n), y + r * math.sin(6.2832 * i / n), z0) for i in range(n)]
        B = [(x + r2 * math.cos(6.2832 * i / n), y + r2 * math.sin(6.2832 * i / n), z1) for i in range(n)]
        s.add(A + B, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))], c, cls)
    def ball(s, x, y, z, rx, ry, rz, c, cls='m', n=14, m=8, half=False):
        V, F = [], []
        a0 = 0 if half else -math.pi / 2
        for j in range(m + 1):
            a = a0 + (math.pi / 2 - a0) * j / m
            for i in range(n): b = 6.2832 * i / n; V.append((x + rx * math.cos(a) * math.cos(b), y + ry * math.cos(a) * math.sin(b), z + rz * math.sin(a)))
        for j in range(m):
            for i in range(n): F.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
        s.add(V, F, c, cls)
    def rod(s, p, q, r, c, cls='m', n=8):
        p, q = np.array(p, float), np.array(q, float); d = q - p; L = np.linalg.norm(d); d /= L
        u = np.cross(d, (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0)); u /= np.linalg.norm(u); v = np.cross(d, u)
        A = [p + r * (math.cos(6.2832 * i / n) * u + math.sin(6.2832 * i / n) * v) for i in range(n)]
        s.add(A + [a + d * L for a in A], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))], c, cls)
    # 竖着的圆盘（洗衣机门、镜子），朝 −y
    def disc(s, x, y, z, r, c, cls='m', t=0.03, n=24):
        A = [(x + r * math.cos(6.2832 * i / n), y, z + r * math.sin(6.2832 * i / n)) for i in range(n)]
        s.add(A + [(a[0], y + t, a[2]) for a in A], [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)], c, cls)
    # 四边形，贴图坐标按米给
    def quad(s, P, uv, c, cls): s.add(P, [(0, 1, 2, 3)], c, cls, [uv])
    # 房间外壳：墙、地板、天花板各是（颜色, 材质）
    def shell(s, W, H, D, wall, floor, ceil=(0xf0efec, 'm'), back=None, left=None, right=None):
        b, l, r = back or wall, left or wall, right or wall
        s.quad([(0, 0, 0), (W, 0, 0), (W, D, 0), (0, D, 0)], [(0, 0), (W, 0), (W, D), (0, D)], *floor)
        s.quad([(0, D, H), (W, D, H), (W, 0, H), (0, 0, H)], [(0, D), (W, D), (W, 0), (0, 0)], *ceil)
        s.quad([(0, D, 0), (W, D, 0), (W, D, H), (0, D, H)], [(0, 0), (W, 0), (W, H), (0, H)], *b)
        s.quad([(0, 0, 0), (0, D, 0), (0, D, H), (0, 0, H)], [(0, 0), (D, 0), (D, H), (0, H)], *l)
        s.quad([(W, D, 0), (W, 0, 0), (W, 0, H), (W, D, H)], [(D, 0), (0, 0), (0, H), (D, H)], *r)
    def skirt(s, W, D, c, h=0.1, t=0.015):
        s.box(0, W, D - t, D, 0, h, c); s.box(0, t, 0, D, 0, h, c); s.box(W - t, W, 0, D, 0, h, c)
    # 灯：看得见的发光面 + 看不见的面光源
    def panel(s, x0, x1, y0, y1, z, power=60, c=0xffffff, glow=5.0):
        s.box(x0 - 0.02, x1 + 0.02, y0 - 0.02, y1 + 0.02, z - 0.02, z, 0xd8d8d6)
        s.add([(x0, y0, z - 0.024), (x0, y1, z - 0.024), (x1, y1, z - 0.024), (x1, y0, z - 0.024)], [(0, 1, 2, 3)], c, 'e%g' % glow)
        s.lamp((x0 + x1) / 2, (y0 + y1) / 2, z - 0.04, x1 - x0, y1 - y0, power, c)
    def lamp(s, x, y, z, w, d, power, c=0xffffff, rot=(0, 0, 0)):
        p = s.T[-1] @ np.array([x, y, z, 1.0]); s.lights.append((tuple(p[:3]), w, d, power, lin(c), rot))
    def spot(s, x, y, z, power=25, c=0xfff0dd): s.cyl(x, y, z - 0.02, z, 0.06, 0xe8e8e6); s.cyl(x, y, z - 0.024, z - 0.02, 0.045, c, 'e12'); s.lamp(x, y, z - 0.05, 0.12, 0.12, power, c)
    def pendant(s, x, y, z, top, r=0.18, c=0x222222, power=25, light=0xffd9a8, h=0.16):
        s.rod((x, y, z + h), (x, y, top), 0.006, 0x222222); s.cyl(x, y, z, z + h, r, c, 'm', 20, r * 0.3)
        s.ball(x, y, z + 0.02, r * 0.38, r * 0.38, r * 0.38, light, 'e10'); s.lamp(x, y, z - 0.03, r * 1.4, r * 1.4, power, light)

    # —— 家具 ——
    def pal(s, P): return P[s.R.randrange(len(P))]
    def goods(s, x0, x1, y0, y1, z, h, kind='box', P=None):
        R, x = s.R, x0; P = P or PACK
        while x < x1 - 0.04:
            c = mul(s.pal(P), R.uniform(0.75, 1.1))
            if kind == 'box':
                w, hh, n = R.uniform(0.07, 0.2), h * R.uniform(0.5, 0.92), R.randint(1, 3)
                for _ in range(n):
                    if x + w > x1: x = x1; break
                    with s.group(x + w / 2, item=True): s.box(x, x + w * 0.94, y0 + R.uniform(0, 0.02), y1, z, z + hh, c); s.box(x + w * 0.12, x + w * 0.8, y0 - 0.003, y0, z + hh * 0.35, z + hh * 0.75, mix(c, 0xffffff, R.choice((0.15, 0.75)))); x += w
            elif kind == 'bottle':
                w, hh = R.uniform(0.06, 0.09), h * R.uniform(0.6, 0.9); n = R.randint(2, 5)
                for _ in range(n):
                    if x + w > x1: x = x1; break
                    with s.group(x + w / 2, item=True): s.cyl(x + w / 2, y0 + w / 2 + 0.01, z, z + hh * 0.72, w * 0.42, c, 'g', 8); s.cyl(x + w / 2, y0 + w / 2 + 0.01, z + hh * 0.72, z + hh, w * 0.18, mix(c, 0xffffff, 0.4), 'g', 6); x += w
            elif kind == 'book':
                w = R.uniform(0.018, 0.05); hh = h * R.uniform(0.62, 0.95)
                with s.group(x + w / 2, item=True): s.box(x, x + w * 0.93, y0 + R.uniform(0, 0.05), y1, z, z + hh, c)
                x += w
                if R.random() < 0.05: x += R.uniform(0.03, 0.12)
            elif kind == 'bread':
                w = R.uniform(0.1, 0.24)
                s.ball(x + w / 2, (y0 + y1) / 2, z + 0.01, w * 0.48, min(0.14, (y1 - y0) * 0.45), h * R.uniform(0.25, 0.5), c, 'm', 12, 5, True); x += w
            elif kind == 'fold':
                w = 0.3
                with s.group(x + w / 2, item=True):
                  for j in range(R.randint(2, max(2, int(h / 0.045)))): s.box(x + 0.01, x + w - 0.02, y0, y1, z + j * 0.04, z + j * 0.04 + 0.035, mul(s.pal(P), R.uniform(0.8, 1.1)))
                x += w
            elif kind == 'shoe':
                w = 0.26
                with s.group(x + w / 2, item=True):
                  for q in (0.03, 0.14): s.ball(x + q + 0.045, (y0 + y1) / 2, z, 0.045, (y1 - y0) * 0.45, 0.07, c, 'm', 10, 4, True)
                x += w
    # 架子：背板、层板、侧板，里面摆货；正面朝 −y
    def shelf(s, x0, x1, y0, y1, h, n, c=0xe6e4de, kind='box', P=None, z0=0.12, back=True, frame=0.025, fill=1.0):
        s.box(x0, x0 + frame, y0, y1, 0, h, c); s.box(x1 - frame, x1, y0, y1, 0, h, c)
        if back: s.box(x0, x1, y1 - 0.02, y1, 0, h, mul(c, 0.85))
        s.box(x0, x1, y0 + 0.02, y1, 0, z0 - 0.02, mul(c, 0.7)); s.box(x0, x1, y0, y1, h - 0.02, h, c)
        st = (h - z0) / n
        for i in range(n):
            z = z0 + i * st; s.box(x0 + frame, x1 - frame, y0, y1 - 0.02, z - 0.02, z, c)
            if s.R.random() < fill: s.goods(x0 + frame + 0.02, x1 - frame - 0.02, y0 + 0.03, y1 - 0.04, z, st - 0.05, kind, P)
    def table(s, x, y, w, d, h=0.74, c=0x8a5a34, leg=0x2a2a2c, cls='w', rz=0):
        with s.at(x, y, 0, rz):
            s.box(-w / 2, w / 2, -d / 2, d / 2, h - 0.04, h, c, cls)
            for a in (-1, 1):
                for b in (-1, 1): s.box(a * (w / 2 - 0.05) - 0.02, a * (w / 2 - 0.05) + 0.02, b * (d / 2 - 0.05) - 0.02, b * (d / 2 - 0.05) + 0.02, 0, h - 0.04, leg)
    def rtable(s, x, y, r=0.36, h=0.74, c=0x9a6a40, leg=0x222224):
        s.cyl(x, y, h - 0.03, h, r, c, 'w', 24); s.cyl(x, y, 0.02, h - 0.03, 0.03, leg, 's'); s.cyl(x, y, 0, 0.02, r * 0.6, leg)
    def chair(s, x, y, rz=0, c=0x7a4a2a, leg=0x222224, seat=0.45, back=0.86, cls='w'):
        with s.at(x, y, 0, rz):
            s.box(-0.2, 0.2, -0.2, 0.2, seat - 0.04, seat, c, cls)
            for a in (-0.18, 0.18):
                for b in (-0.18, 0.18): s.rod((a, b, 0), (a, b, seat - 0.03), 0.014, leg)
                s.rod((a, 0.19, seat - 0.02), (a, 0.23, back), 0.014, leg)
            s.box(-0.2, 0.2, 0.2, 0.235, back - 0.24, back, c, cls)
    def stool(s, x, y, h=0.46, c=0x9a6a40, r=0.17):
        s.cyl(x, y, h - 0.04, h, r, c, 'w')
        for i in range(4): a = 0.785 + i * 1.571; s.rod((x + r * 0.7 * math.cos(a), y + r * 0.7 * math.sin(a), h - 0.03), (x + r * math.cos(a), y + r * math.sin(a), 0), 0.014, 0x2a2a2c)
    def sofa(s, x, y, w=1.9, rz=0, c=0x6a6f76, d=0.85):
        with s.at(x, y, 0, rz):
            s.box(-w / 2 + 0.012, w / 2 - 0.012, -d / 2 + 0.012, d / 2 - 0.012, 0.085, 0.3, mul(c, 0.8)); n = 2 if w < 1.7 else 3
            for i in range(n):
                a, b = -w / 2 + 0.16 + (w - 0.32) * i / n, -w / 2 + 0.16 + (w - 0.32) * (i + 1) / n
                s.box(a + 0.01, b - 0.01, -d / 2, d / 2 - 0.2, 0.3, 0.44, c); s.box(a + 0.01, b - 0.01, d / 2 - 0.28, d / 2 - 0.05, 0.42, 0.82, mul(c, 1.05))
            s.box(-w / 2, w / 2, d / 2 - 0.12, d / 2, 0.08, 0.76, mul(c, 0.9))
            for q in (-1, 1): s.box(min(q * (w / 2 + 0.008), q * (w / 2 - 0.15)), max(q * (w / 2 + 0.008), q * (w / 2 - 0.15)), -d / 2 - 0.008, d / 2 + 0.008, 0.075, 0.6, mul(c, 0.95))
    def plant(s, x, y, h=1.4, pot=0xb8b0a4, c=0x2f5a2a, r=0.4):
        R = s.R; s.cyl(x, y, 0, 0.34 * min(1, h), 0.13, pot, 'm', 16, 0.17); s.rod((x, y, 0.3), (x, y, h * 0.6), 0.015, 0x5a4430)
        for i in range(34):
            a, e, L = R.uniform(0, 6.28), R.uniform(0.1, 1.4), R.uniform(0.5, 1) * r; z = h * R.uniform(0.35, 0.8)
            p = np.array((x, y, z)); q = p + np.array((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) * L; u = np.array((-math.sin(a), math.cos(a), 0)) * L * 0.2; m = (p + q) / 2 + np.array((0, 0, L * 0.12))
            s.add([p, m + u, q - np.array((0, 0, L * 0.15)), m - u], [(0, 1, 2, 3)], mul(c, R.uniform(0.6, 1.5)))
    def frame(s, x, z, w, h, y, c=0x222222, art=None):
        s.box(x - w / 2, x + w / 2, y - 0.03, y, z - h / 2, z + h / 2, c); a, R = art or s.pal(ART), s.R
        s.box(x - w / 2 + 0.03, x + w / 2 - 0.03, y - 0.034, y - 0.03, z - h / 2 + 0.03, z + h / 2 - 0.03, 0xf2efe8)
        x0, x1, z0, z1 = x - w / 2 + 0.07, x + w / 2 - 0.07, z - h / 2 + 0.07, z + h / 2 - 0.07
        s.box(x0, x1, y - 0.036, y - 0.034, z0, z1, a[0]); s.box(x0, x1, y - 0.038, y - 0.036, z0, z0 + (z1 - z0) * R.uniform(0.3, 0.5), a[1]); s.disc(x + w * R.uniform(-0.15, 0.15), y - 0.04, z + h * 0.08, min(w, h) * 0.12, a[2], 'm', 0.002)
    def monitor(s, x, y, z, w=0.55, rz=0, c=0x9ab8d8, on=True):
        with s.at(x, y, z, rz):
            s.box(-0.1, 0.1, -0.08, 0.08, 0, 0.015, 0x222224); s.box(-0.02, 0.02, 0, 0.02, 0, 0.16, 0x222224); s.box(-w / 2, w / 2, -0.02, 0.02, 0.12, 0.12 + w * 0.6, 0x18181a)
            if on: s.box(-w / 2 + 0.015, w / 2 - 0.015, -0.023, -0.02, 0.135, 0.105 + w * 0.6, c, 'e1.2')
    def officechair(s, x, y, rz=0, c=0x26282c):
        with s.at(x, y, 0, rz):
            s.box(-0.23, 0.23, -0.23, 0.23, 0.44, 0.52, c); s.box(-0.21, 0.21, 0.2, 0.26, 0.58, 1.05, c); s.cyl(0, 0, 0.1, 0.44, 0.03, 0x88888a, 's')
            for i in range(5): a = i * 1.2566; s.rod((0, 0, 0.1), (0.27 * math.cos(a), 0.27 * math.sin(a), 0.05), 0.018, 0x3a3a3c)
    # 橱窗模特：直接用游戏里的人物衣服模型（没有头发、皮肤是白色塑料）
    def mannequin(s, x, y, name, cols, rz=180, z=0.12, skin=0xe9e5de, path='/tmp/hum/kit'):
        try: d = pickle.load(open(f'{path}/{name}.pkl', 'rb'))['near']
        except OSError: return
        V = np.c_[d['V'][:, 0], -d['V'][:, 2], d['V'][:, 1]] * 1.0; R, F = d['R'], d['F']
        s.cyl(x, y, z - 0.03, z, 0.2, 0xd8d8d8, 's'); 
        with s.at(x, y, z, rz - 180):
            top = V[:, 2].max()
            s.ball(0, 0.01, top + 0.1, 0.075, 0.095, 0.125, skin, 'g', 18, 12)
            for r in np.unique(R):
                f = F[R[F[:, 0]] == r]
                if not len(f): continue
                u, i = np.unique(f, return_inverse=True); s.add(V[u], [tuple(t) for t in i.reshape(-1, 3)], cols.get(int(r), skin), 'g' if r == 0 else 'm')

    # 游戏里的武器模型（guns.mjs 导出、mesh.py 减面）：muz 枪口朝哪（弧度，0 朝 +x），flat 平放在柜台里，up 竖着靠在架上
    def gun(s, x, y, z, name, muz=0.0, flat=False, up=False, sc=1.0):
        global GUNS
        if GUNS is None: GUNS = dict(np.load(GUN_FILE, allow_pickle=True)) if os.path.exists(GUN_FILE) else {}
        if name + '_V' not in GUNS: return
        P, F, C, M = GUNS[name + '_V'] * sc, GUNS[name + '_F'], GUNS[name + '_C'], GUNS[name + '_M']
        # 模型里 +z 枪口、+y 上、+x 左 → 墙上：枪口朝 +x，上朝 +z，右侧朝屋里 −y；三种摆法都只是转，不能镜像（镜像了面就朝里翻）
        V = np.c_[P[:, 2], P[:, 0], P[:, 1]]
        if flat: V = np.c_[P[:, 2], P[:, 1], -P[:, 0]]
        if up: V = np.c_[-P[:, 1], P[:, 0], P[:, 2]]
        c, n = math.cos(muz), math.sin(muz)
        if muz: V = np.c_[V[:, 0] * c - V[:, 1] * n, V[:, 0] * n + V[:, 1] * c, V[:, 2]]
        with s.group(x, y):
            with s.at(x, y, z):
                key = np.c_[(C * 40).round(), M[:, None]]
                for q in np.unique(key, axis=0):
                    f = F[(key == q).all(1)]; u, i = np.unique(f, return_inverse=True)
                    s.add(V[u], [tuple(t) for t in i.reshape(-1, 3)], tuple(C[(key == q).all(1)].mean(0)), 's' if q[-1] else 'g')

GUN_FILE, GUNS = os.environ.get('GUN_FILE', '/tmp/rm/guns_lo.npz'), None
def _solo(name, item=False):
    f = getattr(Kit, name)
    def g(s, *a, **k):
        x, y = ((a[0] + a[1]) / 2, (a[2] + a[3]) / 2) if name == 'panel' else (a[0], a[4]) if name == 'frame' else (a[0], a[1])
        r = {'cyl': lambda: a[4], 'ball': lambda: a[3], 'disc': lambda: a[3], 'cb': lambda: a[3] / 2}.get(name, lambda: 0)()
        if r > 0.7: return f(s, *a, **k)
        with s.group(x, y, item=item): return f(s, *a, **k)
    setattr(Kit, name, g)
for n in ('table', 'rtable', 'chair', 'stool', 'sofa', 'plant', 'monitor', 'officechair', 'mannequin', 'panel', 'spot', 'pendant', 'frame'): _solo(n)
for n in ('cyl', 'ball', 'disc', 'cb'): _solo(n, True)
_rod = Kit.rod
def rod(s, p, q, r, c, cls='m', n=8):
    if abs(p[0] - q[0]) > 0.7: return _rod(s, p, q, r, c, cls, n)
    with s.group((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, item=True): return _rod(s, p, q, r, c, cls, n)
Kit.rod = rod

# —— 酒馆用的零件（房间和橱窗都用） ——
BRASS, OXBLOOD, MINT, PINK, AMBER = 0xb8924a, 0x581b20, 0x18ff8c, 0xff2068, 0xff9a30
LIQUOR = [0x7a3a10, 0x8a4c16, 0x5a240a, 0x1a3220, 0x274c2c, 0x64787c, 0x7a8886, 0x661618, 0x9a6820, 0x1a3472, 0x24130e, 0xa07c3c, 0x4a1a30, 0x1a3220]
def tube(k, P, y, r, c, glow=0.15, close=False, sub=5):      # 弯成一条线的霓虹灯管：P 是 (x, z) 的点，中间顺滑地弯过去
    P = [np.array(p, float) for p in P]; n = len(P); L = []
    at = (lambda i: P[i % n]) if close else (lambda i: P[max(0, min(n - 1, i))])
    for i in range(n if close else n - 1):
        a, b, c_, d = at(i - 1), at(i), at(i + 1), at(i + 2)
        for j in range(sub): t = j / sub; L.append(0.5 * (2 * b + (c_ - a) * t + (2 * a - 5 * b + 4 * c_ - d) * t * t + (3 * b - a - 3 * c_ + d) * t ** 3))
    L.append(at(0) if close else P[-1])
    for a, b in zip(L, L[1:]):
        if np.hypot(*(b - a)) > 1e-4: k.rod((a[0], y, a[1]), (b[0], y, b[1]), r, c, 'e%g' % glow, 6)
def liquor(k, x, y, z, h=0.3, q=None, c=None):      # 一瓶酒：瓶身、瓶肩、瓶颈、瓶盖、酒标
    R = k.R; q = R.randrange(4) if q is None else q; c = c or mul(k.pal(LIQUOR), R.uniform(0.8, 1.15)); lab = k.pal([0xefe6d2, 0xefe6d2, 0x17130f, 0xd8c8a0, 0x7a2a20, 0x23402f]); cap = k.pal([0x17130f, BRASS, 0x7a1a1c, 0xd8d8d4])
    with k.group(x, y, item=True):
        if q == 3:      # 方瓶
            w = 0.038; k.box(x - w, x + w, y - w, y + w, z, z + h * 0.58, c, 'g'); k.cyl(x, y, z + h * 0.58, z + h * 0.68, 0.034, c, 'g', 8, 0.014); k.box(x - w * 0.86, x + w * 0.86, y - w - 0.002, y - w, z + h * 0.14, z + h * 0.44, lab)
        else:
            r, b, s = ((0.038, 0.6, 0.76), (0.052, 0.44, 0.62), (0.034, 0.56, 0.8))[q]
            k.cyl(x, y, z, z + h * b, r, c, 'g', 10); k.cyl(x, y, z + h * b, z + h * s, r, c, 'g', 10, 0.014); k.cyl(x, y, z + h * b * 0.22, z + h * b * 0.76, r + 0.0015, lab, 'm', 10)
        k.cyl(x, y, z + h * (0.68 if q == 3 else s), z + h * 0.93, 0.013, c, 'g', 6); k.cyl(x, y, z + h * 0.9, z + h, 0.016, cap, 's' if cap == BRASS else 'g', 6)
def mug(k, x, y, z, full=1.0, a=0.0):      # 一扎啤酒
    with k.group(x, y, item=True):
        k.cyl(x, y, z, z + 0.012, 0.043, 0xc8d4d4, 'g', 10); k.cyl(x, y, z + 0.012, z + 0.012 + 0.1 * full, 0.04, 0xc8801c, 'g', 10); k.cyl(x, y, z + 0.012 + 0.1 * full, z + 0.036 + 0.1 * full, 0.043, 0xf6efdc, 'm', 10)
        P = [(x + math.cos(a) * d, y + math.sin(a) * d, z + e) for d, e in ((0.04, 0.03), (0.075, 0.04), (0.078, 0.085), (0.04, 0.1))]
        for p, q in zip(P, P[1:]): k.rod(p, q, 0.006, 0xc8d4d4, 'g')
def cask(k, x, y, z, r, l, tap=True):      # 横躺的小木桶（桶底朝 −y），带木架和龙头
    for a, b, p, q in ((0, 0.3, 0.84, 0.98), (0.3, 0.7, 0.98, 0.98), (0.7, 1, 0.98, 0.84)):
        A = [(x + r * p * math.cos(6.2832 * i / 18), y + l * a, z + r * p * math.sin(6.2832 * i / 18)) for i in range(18)]; B = [(x + r * q * math.cos(6.2832 * i / 18), y + l * b, z + r * q * math.sin(6.2832 * i / 18)) for i in range(18)]
        k.add(A + B, [(18 + i, 18 + (i + 1) % 18, (i + 1) % 18, i) for i in range(18)], 0x8a5a32, 'w')
    k.disc(x, y + 0.012, z, r * 0.8, 0x7a4c2a, 'w', 0.02, 18); b = [(x + r * 0.84 * math.cos(6.2832 * i / 18), y + l - 0.014, z + r * 0.84 * math.sin(6.2832 * i / 18)) for i in range(18)]; k.add(b, [tuple(range(17, -1, -1))], 0x7a4c2a, 'w')      # 前后桶底
    for a, q in ((0.04, 0.88), (0.27, 0.985), (0.7, 0.985), (0.93, 0.88)):
        A = [(x + r * (q + e) * math.cos(6.2832 * i / 18), y + l * a + d, z + r * (q + e) * math.sin(6.2832 * i / 18)) for d, e in ((0, 0.02), (0.028, 0.02), (0, -0.03), (0.028, -0.03)) for i in range(18)]
        k.add(A, [(18 + i, 18 + (i + 1) % 18, (i + 1) % 18, i) for i in range(18)] + [(i, (i + 1) % 18, 36 + (i + 1) % 18, 36 + i) for i in range(18)] + [(54 + i, 54 + (i + 1) % 18, 18 + (i + 1) % 18, 18 + i) for i in range(18)], 0x3a3634, 's')
    if tap: k.rod((x, y + 0.02, z - r * 0.5), (x, y - 0.09, z - r * 0.5), 0.013, BRASS, 's', 8); k.rod((x, y - 0.075, z - r * 0.5), (x, y - 0.075, z - r * 0.5 - 0.05), 0.011, BRASS, 's', 8); k.box(x - 0.028, x + 0.028, y - 0.062, y - 0.05, z - r * 0.5 + 0.01, z - r * 0.5 + 0.045, BRASS, 's')

PACK = [0xd23b2e, 0xe8a02a, 0xf2d24a, 0x3f8a4a, 0x2f63a8, 0xf4f2ec, 0xf4f2ec, 0xe9e2d2, 0x7a3a86, 0xd86a9a, 0x1f2f55, 0x8a5a34, 0xc8d2da, 0x57a8b8]
DRINK = [0x8a1f1a, 0x2f6a2a, 0xd88a1f, 0xe8e6de, 0x274a86, 0x3a2416, 0xc8d8d2, 0x8fbf3a, 0xb8c8e0]
BOOK = [0x6a2a24, 0x2a3a5a, 0xb89a6a, 0x3a5a42, 0xe8e0cc, 0x8a3a2a, 0x222428, 0xc88a3a, 0x5a6a7a, 0xd8d2c4, 0x4a2a4a, 0x9a4a3a]
MED = [0xf6f8f8, 0xf6f8f8, 0xeaf2f6, 0x6ab0d0, 0x4aa07a, 0xf0c8c0, 0x3a7ab0, 0xe8e8ea, 0xe07a4a]
CLOTH = [0x22262e, 0xe8e4da, 0x7a8796, 0x5a4a3c, 0x8a3a34, 0x35506a, 0xc9b79a, 0x47553f, 0xb8b4b0, 0xc88f8a]
BREAD = [0xc88a44, 0xb0702e, 0xd9a866, 0x9a5a28, 0xe2bd84, 0xc07a3a]
ART = [(0x9fc4d6, 0x3f6f7e, 0xf2c65a), (0xf0d8b8, 0xb8593a, 0xe8ece8), (0x2a3a4e, 0x8a9aa8, 0xf0ece0), (0xe9e4d8, 0x5a6a4a, 0xc84a34), (0xf2b98a, 0x6a3a5a, 0xffe2a0)]

# —— 材质 ——
def material(cls):
    m = bpy.data.materials.new(cls); m.use_nodes = True; nt = m.node_tree; N, L = nt.nodes, nt.links
    b = N['Principled BSDF']; col = N.new('ShaderNodeVertexColor'); col.layer_name = 'Col'; src = col.outputs['Color']
    uv = N.new('ShaderNodeUVMap'); uv.uv_map = 'UV'
    def noise(sx, sy, detail=4, coord=None):
        mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (sx, sy, 1); L.new(coord or uv.outputs[0], mp.inputs[0])
        n = N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = detail; L.new(mp.outputs[0], n.inputs['Vector']); return n.outputs['Fac']
    def ramp(f, a, c):
        r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = 0.3; r.inputs['From Max'].default_value = 0.7; r.inputs['To Min'].default_value = a; r.inputs['To Max'].default_value = c; L.new(f, r.inputs['Value']); return r.outputs[0]
    def times(c, f):
        v = N.new('ShaderNodeVectorMath'); v.operation = 'SCALE'; L.new(c, v.inputs[0]); L.new(f, v.inputs['Scale']); return v.outputs[0]
    def brick(w, h, off, mort, c2, cm, sq=0):
        t = N.new('ShaderNodeTexBrick'); t.offset = off; t.inputs['Scale'].default_value = 1; t.inputs['Brick Width'].default_value = w; t.inputs['Row Height'].default_value = h; t.inputs['Mortar Size'].default_value = mort; t.inputs['Bias'].default_value = sq
        L.new(uv.outputs[0], t.inputs['Vector']); L.new(src, t.inputs['Color1']); L.new(times2(src, c2), t.inputs['Color2']); t.inputs['Mortar'].default_value = (*lin(cm), 1); return t.outputs['Color']
    def times2(c, k):
        v = N.new('ShaderNodeVectorMath'); v.operation = 'SCALE'; L.new(c, v.inputs[0]); v.inputs['Scale'].default_value = k; return v.outputs[0]
    rough, out = 0.65, src
    if cls == 'g': rough = 0.18
    elif cls == 's': rough = 0.32; b.inputs['Metallic'].default_value = 0.9
    elif cls == 'mirror': rough = 0.03; b.inputs['Metallic'].default_value = 1
    elif cls == 'w':        # 木家具：顺着 x 的纹理
        g = N.new('ShaderNodeNewGeometry'); out = times(src, ramp(noise(3, 40, 5, g.outputs['Position']), 0.7, 1.2)); rough = 0.4
    elif cls == 'plank': out = times(brick(1.4, 0.13, 0.37, 0.004, 0.72, 0x2a1a10), ramp(noise(2, 34, 5), 0.78, 1.18)); rough = 0.35
    elif cls == 'panelw': out = times(brick(0.16, 9.0, 0.0, 0.004, 0.86, 0x2a1a10), ramp(noise(30, 1.6, 5), 0.78, 1.16)); rough = 0.5
    elif cls == 'brick': out = times(brick(0.24, 0.076, 0.5, 0.009, 0.7, MORTAR[0]), ramp(noise(5, 5), 0.8, 1.15)); rough = 0.85
    elif cls == 'subway': out = brick(0.2, 0.1, 0.5, 0.004, 0.96, 0xb0b0aa); rough = 0.12
    elif cls == 'tile': out = brick(0.45, 0.45, 0.0, 0.005, 0.95, 0x8a8a86); rough = 0.2
    elif cls == 'bigtile': out = times(brick(0.9, 0.9, 0.0, 0.004, 0.94, 0x77757a), ramp(noise(2.2, 2.2, 8), 0.88, 1.1)); rough = 0.12
    elif cls == 'ceil': out = brick(0.6, 0.6, 0.0, 0.012, 0.97, 0x8c8c88); rough = 0.9
    elif cls == 'check':
        t = N.new('ShaderNodeTexChecker'); t.inputs['Scale'].default_value = 2.2; L.new(uv.outputs[0], t.inputs['Vector']); L.new(src, t.inputs['Color1']); t.inputs['Color2'].default_value = (0.02, 0.02, 0.022, 1); out = t.outputs['Color']; rough = 0.15
    elif cls == 'carpet': out = times(src, ramp(noise(60, 60, 2), 0.75, 1.2)); rough = 1.0
    elif cls == 'marble': out = times(src, ramp(noise(1.3, 1.3, 10), 0.72, 1.12)); rough = 0.12
    elif cls == 'plaster': out = times(src, ramp(noise(3, 3, 6), 0.9, 1.06)); rough = 0.9
    if cls == 'glass':
        t = N.new('ShaderNodeBsdfTransparent'); g = N.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = 0.02; f = N.new('ShaderNodeFresnel'); f.inputs['IOR'].default_value = 1.45
        x = N.new('ShaderNodeMixShader'); L.new(f.outputs[0], x.inputs[0]); L.new(t.outputs[0], x.inputs[1]); L.new(g.outputs[0], x.inputs[2]); L.new(x.outputs[0], N['Material Output'].inputs['Surface']); return m
    if cls[0] == 'e' and cls[1:].replace('.', '').isdigit():
        e = N.new('ShaderNodeEmission'); e.inputs['Strength'].default_value = float(cls[1:]); L.new(src, e.inputs['Color']); L.new(e.outputs[0], N['Material Output'].inputs['Surface']); m.cycles.emission_sampling = 'NONE'; return m
    L.new(out, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    return m

def build(k):
    for cls, g in k.g.items():
        me = bpy.data.meshes.new(cls); me.from_pydata(np.concatenate(g['V']).tolist(), [], g['F']); me.update()
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); a.data.foreach_set('color', np.c_[np.array(g['C']), np.ones(len(g['C']))].astype(np.float32).ravel())
        u = me.uv_layers.new(name='UV'); u.data.foreach_set('uv', np.array(g['U'], np.float32).ravel())
        o = bpy.data.objects.new(cls, me); bpy.context.scene.collection.objects.link(o); me.materials.append(material(cls))
    for i, (p, w, d, pw, c, rot) in enumerate(k.lights):
        l = bpy.data.lights.new('L%d' % i, 'AREA'); l.shape = 'RECTANGLE'; l.size = max(w, 0.05); l.size_y = max(d, 0.05); l.energy = pw; l.color = c
        o = bpy.data.objects.new('L%d' % i, l); o.location = p; o.rotation_euler = rot; o.visible_camera = False; bpy.context.scene.collection.objects.link(o)

def shoot(fn, seed, W, H, D, cy, dc, px, py, spp, path, sky=0.25, threads=3):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; k = Kit(seed); fn(k, W, H, D); build(k)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.87, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = sky; s.world = w
    cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); s.collection.objects.link(o); s.camera = o
    o.location = (W / 2, -dc, cy); o.rotation_euler = (math.pi / 2, 0, 0); cam.sensor_fit = 'HORIZONTAL'; cam.angle = 2 * math.atan(W / 2 / dc); cam.shift_y = (H / 2 - cy) / W; cam.clip_start = dc - 0.001
    r = s.render; r.engine = 'CYCLES'; r.threads_mode = 'FIXED'; r.threads = threads; r.resolution_x = px; r.resolution_y = py; q = (H / W) / (py / px); r.pixel_aspect_x, r.pixel_aspect_y = (1, q) if q >= 1 else (1 / q, 1)      # 这两个值不能小于 1
    c = s.cycles; c.device = 'CPU'; c.samples = spp; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.03; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; c.diffuse_bounces = 4; c.glossy_bounces = 3; c.caustics_reflective = False; c.sample_clamp_indirect = 4
    s.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_depth = '16'; r.filepath = path
    bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path); a = np.array(im.pixels[:], np.float32).reshape(py, px, -1)[::-1, :, :3]
    return a
