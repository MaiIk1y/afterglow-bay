"""山上现代别墅的零件：落地玻璃、平屋顶、木格栅、玻璃栏板、室外楼梯、筒灯、户外家具……
约定同 parts.py：m.lod 0 近处、1 中距离、2 远处；洞口零件的原点在下沿正中、外墙面上。
玻璃栏板的玻璃是透明的，不进这张网格，只把位置记在 m.panes 里，由 js/houses.js 另画；水面在 m.waters、m.falls 里，花盆、花坛里的植物在 m.plants、m.beds 里。"""
from contextlib import contextmanager
from math import cos, hypot, pi, sin

import numpy as np

from kit import *
from body import ceiling, sides, slab, walls
from parts import _win, pane, plate, reveal, sash

FABRIC = TILE        # 别墅不用陶砖，这个编号改当户外家具的布料（materials.js 的 houseMat 里分开画）

FROST = GLASS + 200                      # 磨砂玻璃的窗号从这里起：不画房间，夜里整块透亮
UPF = lambda x0, z1, y: Frame((x0, y, z1), (1, 0, 0), (0, 0, -1))      # 朝上的平面：a 向右，b 往后


def begin(W, D, lod):
    m = Mesh(W, D, lod)
    m.gu = 0.04                          # 大玻璃：窗内坐标 4 厘米一格
    m.panes, m.plants, m.waters, m.falls = [], [], [], []
    return m


@contextmanager
def detail(m):
    """贴在墙前面的小东西：中远档烘焙遮蔽时不算它们挡光（墙面格子大，会染黑一片）。"""
    old, m.tag = m.tag, 1
    yield
    m.tag = old


# ---------- 玻璃 ----------
def glazing(m, F, w, h, wm, n=4, slide=(), rd=0.12, head=0.0, sill=False, frost=False, t=0.045):
    """黑铝框的大玻璃，n 扇；slide 里的扇错后一层，是推拉门，边上有长把手；head > 0：上面再分一排矮的亮窗；sill：是窗不是门。"""
    wid = _win(m)
    if frost:
        wid = FROST + wid % 20
    a = w / 2
    q = w / n
    if m.lod == 2:
        plate(m, F, -a, a, 0, h, 0.05, SASH)
        pane(m, F, -a + 0.07, a - 0.07, 0.06, h - 0.08, 0.1, wid, a)
        if w > 2.6:
            for k in range(1, n):
                plate(m, F, -a + q * k - 0.05, -a + q * k + 0.05, 0, h, 0.15, SASH)
        return
    if m.lod == 1:
        m.ring(F, -a, a, 0, h, (0.06, 0.06, 0.06, 0.08), 0, 0.022, SASH, inner=False, outer=False)
        pane(m, F, -a + 0.06, a - 0.06, 0.06, h - 0.08, 0.008, wid, a)
        for k in range(1, n):
            plate(m, F, -a + q * k - 0.035, -a + q * k + 0.035, 0.06, h - 0.08, 0.022, SASH)
        if head:
            plate(m, F, -a + 0.06, a - 0.06, h - head - 0.035, h - head + 0.035, 0.03, SASH)
        return
    reveal(m, F, w, h, rd, wm, bottom=sill)
    c = -rd + 0.055
    m.ring(F, -a, a, 0, h, (t, t, 0.035, 0.06), -rd, c, SASH, outer=False)
    q = (w - 2 * t) / n
    top = h - 0.06
    if head:
        m.box(F, -a + t, a - t, top - head - 0.03, top - head + 0.03, -rd, c - 0.004, SASH, 'BLR')
        for k in range(n):
            sash(m, F, -a + t + q * k, -a + t + q * (k + 1), top - head + 0.03, top, c - 0.012, wid, a, (1, 1), 0.03, 0.03)
        top = top - head - 0.03
    for k in range(n):
        x0, x1 = -a + t + q * k, -a + t + q * (k + 1)
        s = k in slide
        cc = c - 0.01 - (0.045 if s else 0)
        if s:
            x0, x1 = x0 - (0.03 if k else 0), x1 + (0.03 if k < n - 1 else 0)
        sash(m, F, x0, x1, 0.035, top, cc, wid, a, (1, 1), (0.05, 0.05, 0.07, 0.055), 0.03, outer=bool(slide) and not s)
        if s and not sill:
            hx = x1 - 0.025 if (k + 1) not in slide and k < n - 1 else x0 + 0.025
            m.box(F, hx - 0.011, hx + 0.011, 0.8, 1.35, cc, cc + 0.04, STEEL, 'B')
    if sill:
        m.box(F, -a - 0.015, a + 0.015, -0.025, 0.0, -rd, 0.035, SASH, 'B')
    else:
        m.box(F, -a, a, -0.012, 0.018, -rd - 0.02, 0.03, STEEL, 'BLR')


def pivot(m, F, w, h, wm, leaf=1.3, side=1, rd=0.14, mat=CEDARH):
    """入户门：一整扇落地大木门（横纹），旁边通高的玻璃，竖长的不锈钢拉手。side = 1 玻璃在右边。"""
    wid = _win(m)
    a = w / 2
    x0, x1 = (-a, -a + leaf) if side > 0 else (a - leaf, a)
    g0, g1 = (x1, a) if side > 0 else (-a, x0)
    if m.lod == 2:
        plate(m, F, -a, a, 0, h, 0.05, SASH)
        plate(m, F, x0 + 0.05, x1 - 0.05, 0.03, h - 0.06, 0.1, mat)
        if g1 - g0 > 0.2:
            pane(m, F, g0 + 0.06, g1 - 0.06, 0.06, h - 0.08, 0.1, wid, a)
        return
    c = 0.0
    if m.lod == 0:
        reveal(m, F, w, h, rd, wm, bottom=False)
        c = -rd
        m.ring(F, -a, a, 0, h, (0.045, 0.045, 1e-9, 0.05), c, c + 0.06, SASH, outer=False)
        m.box(F, -a, a, -0.012, 0.02, -rd - 0.02, 0.05, STEEL, 'BLR')
    else:
        m.ring(F, -a, a, 0, h, (0.05, 0.05, 1e-9, 0.06), 0, 0.02, SASH, inner=False, outer=False)
        c = -0.03
    d = c + 0.05
    if g1 - g0 > 0.2:
        jx = g0 if side > 0 else g1
        m.box(F, jx - 0.03, jx + 0.03, 0, h - 0.05, c, c + 0.06, SASH, 'BUD')
        if m.lod == 0:
            sash(m, F, g0 + (0.03 if side > 0 else 0.045), g1 - (0.045 if side > 0 else 0.03), 0.02, h - 0.05, d, wid, a, (1, 1), 0.035, 0.03)
        else:
            pane(m, F, g0 + 0.05, g1 - 0.05, 0.05, h - 0.06, 0.012, wid, a)
    l, r = x0 + (0.05 if side > 0 else 0.035), x1 - (0.035 if side > 0 else 0.05)
    # 门板分成几条横板，之间一道细缝
    n = 1 if m.lod else 7
    for k in range(n):
        y0, y1 = 0.03 + (h - 0.09) * k / n, 0.03 + (h - 0.09) * (k + 1) / n
        m.box(F, l, r, y0 + (0.004 if n > 1 else 0), y1 - (0.004 if n > 1 else 0), d - 0.02, d, mat, 'BLR' if n > 1 else 'BLRUD')
    if n > 1:
        plate(m, F, l, r, 0.03, h - 0.06, d - 0.012, DARK)
        hx = r - 0.14 if side > 0 else l + 0.14
        for y in (0.75, 1.95):
            m.box(F, hx - 0.012, hx + 0.012, y - 0.012, y + 0.012, d, d + 0.055, STEEL, 'BF')
        m.box(F, hx - 0.016, hx + 0.016, 0.55, 2.15, d + 0.055, d + 0.08, STEEL)


def autodoor(m, F, w, h, wm, style='wood', rd=0.16, rows=4, cols=4):
    """车库门：wood 横木板；frost 铝框嵌磨砂玻璃（夜里透光）；metal 平板。"""
    wid = FROST + _win(m) % 20
    a = w / 2
    mat = CEDARH if style == 'wood' else GARAGE
    if m.lod == 2:
        plate(m, F, -a, a, 0, h, 0.05, mat if style != 'frost' else SASH)
        if style == 'frost':
            pane(m, F, -a + 0.1, a - 0.1, 0.08, h - 0.08, 0.1, wid, a)
            for i in range(1, cols):
                plate(m, F, -a + w * i / cols - 0.06, -a + w * i / cols + 0.06, 0.08, h - 0.08, 0.15, SASH)
            for j in range(1, rows):
                plate(m, F, -a + 0.1, a - 0.1, h * j / rows - 0.06, h * j / rows + 0.06, 0.2, SASH)
        return
    c = 0.0
    if m.lod == 0:
        reveal(m, F, w, h, rd, wm, bottom=False)
        c = -rd + 0.03
    else:
        c = 0.01
    if style == 'frost':
        H, W = h / rows, w / cols
        if m.lod == 0:
            for i in range(cols):
                for j in range(rows):
                    x0, y0 = -a + W * i, H * j
                    m.ring(F, x0, x0 + W, y0 + 0.003, y0 + H - 0.003, 0.05, c - 0.03, c, SASH, outer=False)
                    pane(m, F, x0 + 0.05, x0 + W - 0.05, y0 + 0.053, y0 + H - 0.053, c - 0.025, wid, a)
        else:
            pane(m, F, -a, a, 0, h, c, wid, a)
            for i in range(cols + 1):
                x = min(max(-a + W * i, -a + 0.04), a - 0.04)
                plate(m, F, x - 0.04, x + 0.04, 0, h, c + 0.012, SASH)
            for j in range(rows + 1):
                y = min(max(H * j, 0.04), h - 0.04)
                plate(m, F, -a, a, y - 0.04, y + 0.04, c + 0.022, SASH)
        return
    n = (9 if style == 'wood' else 4) if m.lod == 0 else 1
    if n > 1:
        plate(m, F, -a, a, 0, h, c - 0.016, DARK)
    for k in range(n):
        y0, y1 = h * k / n, h * (k + 1) / n
        g = 0.006 if n > 1 else 0
        m.box(F, -a + 0.01, a - 0.01, y0 + g, y1 - g, c - 0.02, c, mat, 'BLR' if n > 1 else 'BLRUD')
    if m.lod == 1 and style == 'metal':
        for k in range(1, 4):
            plate(m, F, -a + 0.01, a - 0.01, h * k / 4 - 0.012, h * k / 4 + 0.012, c + 0.01, GROOVE)


# ---------- 平屋顶、挑檐、女儿墙 ----------
def cop(m, x0, x1, z0, z1, y, w=0.26, up=0.16, mat=TRIM, e=0.03, deck=ROOF, inner=True):
    """屋顶边上的金属压顶，里面低 up 的屋面。"""
    if m.lod == 2:
        m.quad(UPF(x0, z1, y), [(0, 0, 0), (x1 - x0, 0, 0), (x1 - x0, z1 - z0, 0), (0, z1 - z0, 0)], deck)
        return
    F = UPF(x0, z1, y)
    L, B = x1 - x0, z1 - z0
    if m.lod == 1:
        m.ring(F, -e, L + e, -e, B + e, w, 0, 0.035, mat)
        m.quad(F, [(w - 0.02, w - 0.02, 0.0), (L - w + 0.02, w - 0.02, 0.0), (L - w + 0.02, B - w + 0.02, 0.0), (w - 0.02, B - w + 0.02, 0.0)], deck)
        return
    m.ring(F, -e, L + e, -e, B + e, w, 0, 0.035, mat, inner=False)
    m.ring(Frame((x0, y, z0), (1, 0, 0), (0, 0, 1)), -e, L + e, -e, B + e, e, 0, 0, mat, inner=False, outer=False)      # 压顶伸出墙面的底边
    P = [(w - e, w - e), (L - w + e, w - e), (L - w + e, B - w + e), (w - e, B - w + e)]
    for k in range(4):
        p, q = P[k], P[(k + 1) % 4]
        m.quad(F, [(p[0], p[1], 0.035), (q[0], q[1], 0.035), (q[0], q[1], -up), (p[0], p[1], -up)], mat)
    nb = max(1, int((B - 2 * w) / 1.6))
    m.patch(F.move(0, 0, -up), [w - e + (B - 2 * w + 2 * e) * k / nb for k in range(nb + 1)], lambda _: w - e, lambda _: L - w + e, deck, 1.8)


def canopy(m, body, over, y, t=0.28, soff=CEDAR, fascia=TRIM, up=0.12, deck=ROOF, cell=1.0, faces='FRBL', strips='FRBL'):
    """挑檐的平屋顶：body = 墙外皮 (x0, x1, z0, z1)，over = 前、右、后、左各挑出多少，y 是檐底，t 是檐口厚。"""
    x0, x1, z0, z1 = body
    f, r, b, l = over
    X0, X1, Z0, Z1 = x0 - l, x1 + r, z0 - b, z1 + f
    skip = 'UD' + ''.join(c for c in 'FRBL' if c not in faces)
    if m.lod == 0:           # 檐口：下半截退进去一点，有一道影子
        m.box(WORLD, X0, X1, y + 0.07, y + t, Z0, Z1, fascia, skip + 'D')
        g = 0.025
        m.box(WORLD, X0 + g, X1 - g, y, y + 0.07, Z0 + g, Z1 - g, fascia, skip)
        m.ring(Frame((X0, y + 0.07, Z0), (1, 0, 0), (0, 0, 1)), 0, X1 - X0, 0, Z1 - Z0, g, 0, 0, fascia, inner=False, outer=False)
    else:
        m.box(WORLD, X0, X1, y, y + t, Z0, Z1, fascia, skip)
    cop(m, X0, X1, Z0, Z1, y + t, 0.24, up, fascia, 0.025, deck)
    c = cell if m.lod == 0 else 99
    g = 0.025 if m.lod == 0 else 0
    rs = {'F': (X0 + g, X1 - g, z1, Z1 - g), 'B': (X0 + g, X1 - g, Z0 + g, z0), 'L': (X0 + g, x0, z0, z1), 'R': (x1, X1 - g, z0, z1)}
    for k, (a0, a1, b0, b1) in rs.items():
        if k in strips and a1 - a0 > 0.05 and b1 - b0 > 0.05:
            ceiling(m, a0, a1, b0, b1, y, soff, c)
    return X0, X1, Z0, Z1


def down(m, pts, y, s=0.055):
    """天花上嵌的筒灯：pts = [(x, z)…]，照亮下面的墙和地。"""
    for x, z in pts:
        m.lamps.append(np.array([x, y - 0.1, z]))
        if m.lod == 2:
            continue
        with m.rigid(x, z):
            e = 0.004 if m.lod == 0 else 0.012
            m.quad(Frame((x, y - e, z), (1, 0, 0), (0, 0, 1)), [(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], LAMP)
            if m.lod == 0:
                m.ring(Frame((x, y, z), (1, 0, 0), (0, 0, 1)), -s - 0.02, s + 0.02, -s - 0.02, s + 0.02, 0.02, 0, 0.008, TRIM)


def led(m, F, a0, a1, b, h=0.02, c=0.01):
    """一条灯带。"""
    if m.lod < 2:
        m.box(F, a0, a1, b, b + h, 0, c, LAMP, 'B')


# ---------- 格栅、柱子、栏板 ----------
def slats(m, F, a0, a1, b0, b1, c0, c1, pitch=0.135, w=0.045, mat=CEDAR, back=False):
    """一排竖木条。远处并成宽一点的几条，留着缝。"""
    L = a1 - a0
    if m.lod == 2:
        n = max(2, int(round(L / 0.45)))
        for k in range(n):
            x = a0 + L * (k + 0.5) / n
            plate(m, F, x - 0.1, x + 0.1, b0, b1, c1, mat)
        return
    n = max(2, int(round(L / (pitch if m.lod == 0 else pitch * 2))))
    q = w / 2 if m.lod == 0 else w * 0.9
    for k in range(n):
        x = a0 + L * (k + 0.5) / n
        with detail(m):
            if m.lod == 0:
                m.box(F, x - q, x + q, b0, b1, c0, c1, mat, 'UD' + ('' if back else 'B'))
            else:
                m.box(F, x - q, x + q, b0, b1, c0, c1, mat, 'UDLR' + ('' if back else 'B'))


def column(m, x, z, y0, y1, r=0.055, mat=METAL, square=False):
    with m.rigid(x, z):
        if square or m.lod == 2:
            m.box(WORLD, x - r, x + r, y0, y1, z - r, z + r, mat, 'UD')
        else:
            m.lathe(WORLD.move(x, 0, z), [(r, y0), (r, y1)], 12 if m.lod == 0 else 6, mat)
        if m.lod == 0:
            m.box(WORLD, x - r - 0.05, x + r + 0.05, y0, y0 + 0.015, z - r - 0.05, z + r + 0.05, mat, 'D')


def glass_rail(m, p0, p1, y, h=1.0, y1=None, step=1.35, solid=True):
    """玻璃栏板：铝底槽、玻璃、细扶手。p = (x, z)；y1 不同就是顺着楼梯斜上去的。"""
    y1 = y if y1 is None else y1
    A, B = np.array([p0[0], y, p0[1]], float), np.array([p1[0], y1, p1[1]], float)
    L = hypot(B[0] - A[0], B[2] - A[2])
    n = max(1, int(round(L / step)))
    g = lambda f, v: [round(float(v), 3), round(float(f(v)), 3)]
    for k in range(n):
        s = 0.008 / L
        P, Q = A + (B - A) * (k / n + s), A + (B - A) * ((k + 1) / n - s)
        m.panes.append([g(m.gx, P[0]), g(m.gz, P[2]), g(m.gx, Q[0]), g(m.gz, Q[2]), round(float(P[1]) + 0.06, 3), round(float(Q[1]) + 0.06, 3), round(h - 0.05, 3)])
    if m.lod == 2:
        return
    with detail(m):
        if y1 == y:
            F = Frame(A, B - A)
            m.box(F, 0, L, 0, 0.09, -0.03, 0.03, ALU2, 'DLR')
            m.box(F, 0, L, h, h + 0.03, -0.022, 0.022, ALU2, 'LR')
            if m.lod == 0:
                for e in (0, L):
                    m.box(F, e - 0.004, e + 0.004, 0, h + 0.03, -0.022, 0.022, ALU2, 'UD')
        else:
            m.bar(A + UP * (h + 0.015), B + UP * (h + 0.015), 0.044, 0.03, ALU2)
    if solid and y1 == y:
        t = 0.05
        x0, x1 = sorted((p0[0], p1[0])); z0, z1 = sorted((p0[1], p1[1]))
        m.solid(x0 - (t if x1 - x0 < 0.1 else 0), x1 + (t if x1 - x0 < 0.1 else 0), z0 - (t if z1 - z0 < 0.1 else 0), z1 + (t if z1 - z0 < 0.1 else 0), y + h - 0.1, max(0.0, y - 0.05))


ALU2 = STEEL


def flight(m, x0, x1, z0, z1, y1, n, tread=PAVE, rail='F', y0=0.0):
    """外面的直跑楼梯：沿 x 从 x0 处的地面上到 x1 处高 y1 的平台，n 级；厚踏板、两边钢梁、一侧玻璃栏板。"""
    rise, run = (y1 - y0) / n, (x1 - x0) / (n - 1)
    sg = 1 if x1 > x0 else -1
    for k in range(1, n):
        a, b = sorted((x0 + run * (k - 1), x0 + run * k))
        top = y0 + rise * k
        with detail(m):
            if m.lod < 2:
                m.box(WORLD, a - (0.02 if sg > 0 else 0), b + (0 if sg > 0 else 0.02), top - 0.07, top, z0 + 0.04, z1 - 0.04, tread)
        m.pad(a, b, z0, z1, top)
        if top > 0.5:
            m.solid(a, b, z0, z1, top - 0.38, max(0.0, top - 0.6))      # 踏板底下：人上楼时前面第二级的盒子不能高过脚面
    F = Frame((x0, 0, z1), (1, 0, 0))
    # 钢梁：斜的长条
    for z in (z0, z1):
        A, B = np.array([x0, y0 - 0.02, z]), np.array([x1, y1 - 0.12, z])
        d = np.array([0, 0.24, 0])
        t = 0.02
        q = np.array([0, 0, t])
        P = [A - q, B - q, B + d - q, A + d - q, A + q, B + q, B + d + q, A + d + q]
        if sg < 0:
            P = [P[k] for k in (1, 0, 3, 2, 5, 4, 7, 6)]
        m.hexa(np.array(P), METAL)
    if m.lod == 2:
        P = F.pts([(0, y0, -0.03), (x1 - x0, y1 - 0.05, -0.03), (x1 - x0, y1 - 0.05, -(z1 - z0) + 0.03), (0, y0, -(z1 - z0) + 0.03)])
        m.add(P, [0, 1, 2, 3] if sg > 0 else [3, 2, 1, 0], tread)
        m.add(P - UP * 0.01, [3, 2, 1, 0] if sg > 0 else [0, 1, 2, 3], METAL)
    z = z1 - 0.04 if rail == 'F' else z0 + 0.04
    with detail(m):
        glass_rail(m, (x0, z), (x1, z), y0 + rise, 0.92, y1, 1.2, False)
    for k in range(1, n):
        a, b = sorted((x0 + run * (k - 1), x0 + run * k))
        top = y0 + rise * k
        m.solid(a, b, z - 0.04, z + 0.04, top + 0.8, max(0.0, top - 0.1))


# ---------- 体块 ----------
def mass(m, x0, x1, z0, z1, y0, y1, ops=None, mat=WALL, only='FRBL', cap=True, cell=0.9, tw=0.26):
    """一个体块：四面墙加压顶。"""
    walls(m, x0, x1, z0, z1, y0, y1, ops or {}, mat, only, None, cell)
    if cap:
        cop(m, x0, x1, z0, z1, y1, tw)


def pave(m, x0, x1, z0, z1, y=0.15, mat=PAVE, only='UFRBL', pad=True, cell=1.1):
    slab(m, x0, x1, z0, z1, y, y + 0.02, mat, None, only, cell)
    if pad:
        m.pad(x0, x1, z0, z1, y)


# ---------- 花盆、花坛 ----------
def plant(m, kind, x, z, y, s=1.0):
    g = lambda f, v: [round(float(v), 3), round(float(f(v)), 3)]
    m.plants.append([g(m.gx, x), g(m.gz, z), round(y, 3), kind, round(s, 2)])


def planter(m, x0, x1, z0, z1, h, kinds, y=0.0, mat=CONC, t=0.06, s=0.8, step=0.62, solid=True):
    """长方形的种植槽。kinds：里面轮流种什么（box leafy bloom lav daisy tuft agave）。"""
    with m.rigid((x0 + x1) / 2, (z0 + z1) / 2):
        if m.lod == 2:
            m.box(WORLD, x0, x1, y, y + h, z0, z1, mat, 'D')
        else:
            m.box(WORLD, x0, x1, y, y + h, z0, z1, mat, 'UD')
            F = UPF(x0, z1, y + h)
            m.ring(F, 0, x1 - x0, 0, z1 - z0, t, -0.05, 0, mat, outer=False)
            e = t - 0.005
            m.quad(F, [(e, e, -0.045), (x1 - x0 - e, e, -0.045), (x1 - x0 - e, z1 - z0 - e, -0.045), (e, z1 - z0 - e, -0.045)], SOIL)
        L, B = x1 - x0, z1 - z0
        n = max(1, int(round(max(L, B) / step)))
        for k in range(n):
            f = (k + 0.5) / n
            px, pz = (x0 + L * f, (z0 + z1) / 2) if L >= B else ((x0 + x1) / 2, z0 + B * f)
            plant(m, kinds[k % len(kinds)], px, pz, y + h - 0.06, s)
        if solid:
            m.solid(x0, x1, z0, z1, y + h, y)


def bed(m, x0, x1, z0, z1, n=(0, 1)):
    """地上的花坛，只记范围，n 是朝外的方向。"""
    g = lambda f, v: [round(float(v), 3), round(float(f(v)), 3)]
    m.beds.append([g(m.gx, x0), g(m.gx, x1), g(m.gz, z0), g(m.gz, z1), n[0], n[1]])


# ---------- 壁灯、落水管 ----------
def sconce(m, F, b, up=True):
    """方筒壁灯：上下都透光。F 原点在墙面上。"""
    p = F.at(0, b, 0.1)
    m.lamps += [F.at(0, b - 0.16, 0.1)] + ([F.at(0, b + 0.16, 0.1)] if up else [])
    if m.lod == 2:
        return
    with detail(m):
        m.box(F, -0.045, 0.045, b - 0.11, b + 0.11, 0.0, 0.105, METAL, 'BUD')
        for y, s in ((b + 0.11, 1), (b - 0.11, -1)):
            G = Frame(F.at(0, y, 0), F.u, -F.n * s)
            m.quad(G, [(-0.045, -0.105 if s > 0 else 0, 0), (0.045, -0.105 if s > 0 else 0, 0), (0.045, 0 if s > 0 else 0.105, 0), (-0.045, 0 if s > 0 else 0.105, 0)], LAMP)


def spout(m, F, y1, y0=0.0, w=0.09):
    """女儿墙上的雨水斗和方形落水管。F 原点在墙面上、管子中线处。"""
    if m.lod == 2:
        return
    with detail(m):
        m.box(F, -w / 2, w / 2, y0 + 0.12, y1 - 0.3, 0.012 if m.lod == 0 else 0, 0.085, TRIM, 'BUD')
        m.frustum(F, (0, y1 - 0.3, 0.06), (0.06, 0.05), (0, y1 - 0.12, 0.075), (0.13, 0.07), TRIM, 'UD')
        m.box(F, -0.13, 0.13, y1 - 0.12, y1 + 0.02, 0.0, 0.145, TRIM, 'BD')
        if m.lod == 0:
            m.quad(Frame(F.at(0, y1 + 0.022, 0), F.u, -F.n), [(-0.11, -0.125, 0), (0.11, -0.125, 0), (0.11, -0.02, 0), (-0.11, -0.02, 0)], DARK)
            for k in range(1, max(2, int((y1 - y0) / 1.6))):
                y = y0 + (y1 - y0) * k / max(2, int((y1 - y0) / 1.6))
                m.box(F, -w / 2 - 0.012, w / 2 + 0.012, y, y + 0.035, 0, 0.095, TRIM, 'B')
            m.hexa(F.pts([(-w / 2, y0 + 0.04, 0.02), (w / 2, y0 + 0.04, 0.02), (w / 2, y0 + 0.13, 0.012), (-w / 2, y0 + 0.13, 0.012), (-w / 2, y0 + 0.02, 0.2), (w / 2, y0 + 0.02, 0.2), (w / 2, y0 + 0.13, 0.085), (-w / 2, y0 + 0.13, 0.085)]), TRIM, 'U')


def edge_under(m, x0, x1, z0, z1, y, e, mat=TRIM):
    """楼板比墙多伸出去的 e 那一圈底面。"""
    m.ring(Frame((x0, y, z0), (1, 0, 0), (0, 0, 1)), 0, x1 - x0, 0, z1 - z0, e, 0, 0, mat, inner=False, outer=False)


# ---------- 户外家具（远处不画） ----------
def _at(x, z, y, ang):
    return Frame((x, y, z), (cos(ang), 0, -sin(ang)))


def cushion(m, F, a0, a1, b0, b1, c0, c1, mat=FABRIC):
    """软垫：棱角收一点。"""
    if m.lod:
        m.box(F, a0, a1, b0, b1, c0, c1, mat, 'D')
        return
    e = min(0.035, (b1 - b0) * 0.3)
    m.box(F, a0, a1, b0 + e, b1 - e, c0, c1, mat, 'UD')
    am, cm = (a0 + a1) / 2, (c0 + c1) / 2
    ha, hc = (a1 - a0) / 2, (c1 - c0) / 2
    m.frustum(F, (am, b1 - e, cm), (ha, hc), (am, b1, cm), (ha - e, hc - e), mat, 'D')
    m.frustum(F, (am, b0, cm), (ha - e, hc - e), (am, b0 + e, cm), (ha, hc), mat, 'U')


def sofa(m, x, z, y, ang=0.0, w=2.1, frame=CEDAR):
    """户外沙发，正面朝 +c。"""
    if m.lod == 2:
        return
    F = _at(x, z, y, ang)
    h = w / 2
    with m.rigid(x, z), detail(m):
        m.box(F, -h, h, 0.1, 0.22, -0.42, 0.42, frame, '')
        for a in (-h + 0.06, h - 0.06):
            for c in (-0.36, 0.36):
                if m.lod == 0:
                    m.box(F, a - 0.03, a + 0.03, 0, 0.1, c - 0.03, c + 0.03, frame, 'UD')
        for a in (-1, 1):
            m.box(F, min(a * h, a * (h - 0.07)), max(a * h, a * (h - 0.07)), 0.22, 0.6, -0.42, 0.42, frame, 'D')
        m.box(F, -h + 0.07, h - 0.07, 0.22, 0.66, -0.42, -0.36, frame, 'D')
        n = max(1, int(round(w / 0.75)))
        g = (w - 0.14) / n
        for k in range(n):
            a = -h + 0.07 + g * k
            cushion(m, F, a + 0.008, a + g - 0.008, 0.22, 0.42, -0.2, 0.41)
            T_ = Frame(F.at(a + g / 2, 0.4, -0.27), F.u, F.v * cos(0.16) - F.n * sin(0.16))
            cushion(m, T_, -g / 2 + 0.02, g / 2 - 0.02, 0, 0.42, -0.08, 0.08)
        r = max(w, 0.9) / 2
        c, s = abs(cos(ang)), abs(sin(ang))
        ex, ez = h * c + 0.42 * s, h * s + 0.42 * c
        m.solid(x - ex, x + ex, z - ez, z + ez, y + 0.5, y)


def low_table(m, x, z, y, w=1.1, d=0.65, h=0.34, mat=CONC, fire=False):
    if m.lod == 2:
        return
    with m.rigid(x, z), detail(m):
        F = _at(x, z, y, 0)
        m.box(F, -w / 2 + 0.08, w / 2 - 0.08, 0, h - 0.08, -d / 2 + 0.08, d / 2 - 0.08, mat if fire else METAL, 'UD')
        m.box(F, -w / 2, w / 2, h - 0.08, h, -d / 2, d / 2, mat)
        if fire and m.lod == 0:
            m.box(F, -w * 0.3, w * 0.3, h, h + 0.012, -0.09, 0.09, METAL, 'D')
            m.quad(Frame(F.at(0, h + 0.014, 0), F.u, -F.n), [(-w * 0.27, -0.06, 0), (w * 0.27, -0.06, 0), (w * 0.27, 0.06, 0), (-w * 0.27, 0.06, 0)], LAMP)
        m.solid(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h, y)


def dining(m, x, z, y, n=3, ang=0.0):
    """长餐桌和两边的椅子。"""
    if m.lod == 2:
        return
    F = _at(x, z, y, ang)
    L = 0.68 * n + 0.2
    with m.rigid(x, z), detail(m):
        m.box(F, -L / 2, L / 2, 0.7, 0.75, -0.46, 0.46, CEDARH)
        for a in (-L / 2 + 0.25, L / 2 - 0.25):
            m.box(F, a - 0.03, a + 0.03, 0, 0.7, -0.36, 0.36, METAL, 'UD')
        for k in range(n):
            a = -L / 2 + 0.1 + (L - 0.2) * (k + 0.5) / n
            for g in (-1, 1):
                G = Frame(F.at(a, 0, g * 0.62), F.u * g, F.v)          # 椅子：背朝外
                m.box(G, -0.23, 0.23, 0.42, 0.47, -0.2, 0.24, FABRIC)
                m.box(G, -0.23, 0.23, 0.5, 0.84, 0.2, 0.24, FABRIC)
                for p in (-0.21, 0.21):
                    if m.lod == 0:
                        m.box(G, p - 0.012, p + 0.012, 0, 0.84, 0.215, 0.239, METAL, 'UD')
                        m.box(G, p - 0.012, p + 0.012, 0, 0.42, -0.19, -0.166, METAL, 'UD')
                    else:
                        m.box(G, p - 0.02, p + 0.02, 0, 0.42, -0.19, 0.23, METAL, 'UD')
        c, s = abs(cos(ang)), abs(sin(ang))
        ex, ez = L / 2 * c + 0.5 * s, L / 2 * s + 0.5 * c
        m.solid(x - ex, x + ex, z - ez, z + ez, y + 0.75, y)


def lounger(m, x, z, y, ang=0.0):
    """泳池边的躺椅，头朝 −c。"""
    if m.lod == 2:
        return
    F = _at(x, z, y, ang)
    with m.rigid(x, z), detail(m):
        m.box(F, -0.32, 0.32, 0.2, 0.27, -0.35, 0.98, CEDARH)
        for a in (-0.28, 0.28):
            for c in (-0.3, 0.9):
                m.box(F, a - 0.03, a + 0.03, 0, 0.2, c - 0.03, c + 0.03, CEDARH, 'UD')
        cushion(m, F, -0.3, 0.3, 0.27, 0.35, -0.3, 0.96)
        G = Frame(F.at(0, 0.29, -0.32), F.u, F.v * sin(0.75) - F.n * cos(0.75))
        m.box(G, -0.32, 0.32, 0, 0.72, -0.05, 0.0, CEDARH)
        cushion(m, G, -0.3, 0.3, 0.0, 0.7, 0.0, 0.08)
        c, s = abs(cos(ang)), abs(sin(ang))
        ex, ez = 0.3 * c + 0.85 * s, 0.3 * s + 0.85 * c
        m.solid(x - ex, x + ex, z - ez, z + ez, y + 0.36, y)


def parasol(m, x, z, y, r=1.45, h=2.45):
    """方形遮阳伞。"""
    if m.lod == 2:
        return
    F = WORLD.move(x, y, z)
    with m.rigid(x, z), detail(m):
        m.box(F, -0.28, 0.28, 0, 0.07, -0.28, 0.28, CONC, 'D')
        m.lathe(F, [(0.026, 0.05), (0.026, h + 0.42)], 8 if m.lod == 0 else 4, METAL)
        c = [(-r, -r), (r, -r), (r, r), (-r, r)]
        top = F.at(0, h + 0.4, 0)
        for k in range(4):
            p, q = c[k], c[(k + 1) % 4]
            A, B = F.at(p[0], h, p[1]), F.at(q[0], h, q[1])
            A2, B2 = F.at(p[0] * 0.12, h + 0.36, p[1] * 0.12), F.at(q[0] * 0.12, h + 0.36, q[1] * 0.12)
            # 伞面、垂边都是两面
            out = unit(np.array([A[0] + B[0] - 2 * x, 0, A[2] + B[2] - 2 * z])) * 0.006
            for o, d in (([0, 1, 2, 3], UP * 0.006), ([3, 2, 1, 0], UP * 0)):
                m.add(np.array([B, A, A2, B2]) + d, o, FABRIC)
                m.add(np.array([A, B, B - UP * 0.16, A - UP * 0.16]) + (out if d[1] else 0), o, FABRIC)
            m.add([A2 + UP * 0.006, B2 + UP * 0.006, top], [0, 2, 1, 1], FABRIC)
            if m.lod == 0:
                m.bar(F.at(0, h + 0.33, 0), A - UP * 0.01, 0.02, 0.02, METAL)


def grill(m, x, z, y, w=2.4, ang=0.0):
    """靠墙的户外厨房：石头台身、水泥台面、不锈钢烤炉。背面在 c = 0。"""
    F = _at(x, z, y, ang)
    if m.lod == 2:
        return
    with m.rigid(x, z), detail(m):
        m.box(F, -w / 2, w / 2, 0, 0.86, 0, 0.62, MASON, 'UD')
        m.box(F, -w / 2 - 0.03, w / 2 + 0.03, 0.86, 0.92, -0.02, 0.66, CONC)
        m.box(F, -w / 2 + 0.25, -w / 2 + 1.05, 0.92, 1.14, 0.08, 0.6, STEEL, 'D')
        if m.lod == 0:
            m.box(F, -w / 2 + 0.35, -w / 2 + 0.95, 1.02, 1.04, 0.6, 0.64, METAL, 'B')
            for a in (0.1, 0.62):
                m.box(F, a - 0.24, a + 0.24, 0.12, 0.76, 0.62, 0.64, CEDARH, 'B')
                m.box(F, a - 0.1, a + 0.1, 0.68, 0.7, 0.64, 0.665, STEEL, 'B')
        c, s = cos(ang), -sin(ang)
        p, q = F.at(-w / 2, 0, 0), F.at(w / 2, 0, 0.66)
        m.solid(min(p[0], q[0]), max(p[0], q[0]), min(p[2], q[2]), max(p[2], q[2]), y + 0.95, y)


# ---------- 屋顶上的东西 ----------
def condenser(m, x, z, y, s=1.0):
    if m.lod == 2:
        return
    with m.rigid(x, z), detail(m):
        F = WORLD.move(x, y, z)
        a = 0.42 * s
        m.box(F, -a, a, 0.06, 0.8 * s, -a, a, STEEL, 'D')
        if m.lod == 0:
            m.lathe(F.move(0, 0.8 * s), [(a * 0.8, 0.0), (a * 0.8, 0.05), (a * 0.7, 0.05), (a * 0.7, 0.01)], 14, METAL)
            m.poly([F.at(a * 0.7 * cos(2 * pi * k / 14), 0.8 * s + 0.012, -a * 0.7 * sin(2 * pi * k / 14)) for k in range(14)], DARK)
            for k in range(6):
                b = 0.14 + 0.1 * s * k
                for G in (Frame(F.at(0, b, a), F.u), Frame(F.at(0, b, -a), -F.u), Frame(F.at(a, b, 0), -F.n), Frame(F.at(-a, b, 0), F.n)):
                    m.quad(G, [(-a * 0.86, 0, 0.004), (a * 0.86, 0, 0.004), (a * 0.86, 0.045, 0.004), (-a * 0.86, 0.045, 0.004)], DARK)


def skylight(m, x0, x1, z0, z1, y):
    """平天窗：一圈翻边，上面一块玻璃。"""
    wid = _win(m)
    F = UPF(x0, z1, y)
    L, B = x1 - x0, z1 - z0
    if m.lod < 2:
        m.box(WORLD, x0, x1, y, y + 0.2, z0, z1, SASH, 'UD')
    c = 0.2 if m.lod < 2 else 0.12
    m.ring(F, 0, L, 0, B, 0.07, c, c, SASH, inner=False, outer=False)
    P = [(0.07, 0.07, c), (L - 0.07, 0.07, c), (L - 0.07, B - 0.07, c), (0.07, B - 0.07, c)]
    m.add(F.pts(P), [0, 1, 2, 3], wid, None, [[(L / 2, p[0] - L / 2, p[1]) for p in P]])


def panels(m, x0, z0, nx, nz, y, pw=1.05, ph=1.7, tilt=0.18):
    """平屋顶上微微仰起的太阳能板（可选件），朝 −z 低。"""
    if m.lod == 2:
        return
    for i in range(nx):
        for j in range(nz):
            x, z = x0 + i * (pw + 0.03), z0 + j * (ph + 0.45)
            F = Frame((x, y + 0.12, z + ph), (1, 0, 0), (0, sin(tilt), -cos(tilt)))
            with detail(m):
                m.box(F, 0, pw, 0, ph, 0, 0.04, ALU, '' if m.lod == 0 else 'D')
                m.quad(F, [(0.02, 0.02, 0.042 if m.lod == 0 else 0.052), (pw - 0.02, 0.02, 0.042 if m.lod == 0 else 0.052), (pw - 0.02, ph - 0.02, 0.042 if m.lod == 0 else 0.052), (0.02, ph - 0.02, 0.042 if m.lod == 0 else 0.052)], SOLAR)
