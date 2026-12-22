"""房子的主体：外墙、地基、墙角板、腰线、门廊地板等，各栋房子共用。"""
import numpy as np

from kit import (CONC, DARK, DECK, GUTT, MASON, SOFF, STEEL, TILE, TRIM, WALL, WALL2, WORLD, Frame, back, front, left, right, wall)
from parts import louver


def sides(x0, x1, z0, z1, y=0.0):
    """四面外墙的坐标框和长度：F 正面、R 右、B 后、L 左。"""
    return {'F': (front(x0, z1, y), x1 - x0), 'R': (right(x1, z1, y), z1 - z0), 'B': (back(x1, z0, y), x1 - x0), 'L': (left(x0, z0, y), z1 - z0)}


def walls(m, x0, x1, z0, z1, y0, y1, ops, mat=WALL, only='FRBL', tops=None, cell=0.8):
    """四面墙：ops = {'F': [Op…]…}，Op 的高度从 0（地面）算起。"""
    for k, (F, L) in sides(x0, x1, z0, z1).items():
        if k in only:
            wall(m, F, L, y1, ops.get(k, ()), mat, (tops or {}).get(k), y0, cell)


def foundation(m, x0, x1, z0, z1, h, only='FRBL', mat=CONC, vents=True, inset=0.02):
    """混凝土地基，带通风口；上面压一条泛水木板。"""
    for k, (F, L) in sides(x0, x1, z0, z1).items():
        if k not in only:
            continue
        G = F.move(0, 0, -inset)
        n = 1 if m.lod else max(1, int(L / 1.4))
        m.patch(G, [0, h], lambda _: 0, lambda _: L, mat, L / n)
        if vents and m.lod == 0 and h > 0.35:
            for a in np.arange(1.1, L - 0.8, 2.6):
                H = G.move(a, h * 0.38)
                m.box(H, -0.2, 0.2, 0, 0.17, 0, 0.012, STEEL, 'B')
                for i in range(3):
                    m.quad(H, [(-0.17, 0.025 + i * 0.045, 0.014), (0.17, 0.025 + i * 0.045, 0.014), (0.17, 0.05 + i * 0.045, 0.014), (-0.17, 0.05 + i * 0.045, 0.014)], DARK)


def water_table(m, x0, x1, z0, z1, y, only='FRBL', h=0.14, t=0.03, mat=TRIM, cuts=()):
    """墙根和地基之间的一圈横板。cuts：{面: [(a0, a1)…]} 门洞处断开。"""
    if m.lod == 2:
        return
    cuts = dict(cuts)
    for k, (F, L) in sides(x0, x1, z0, z1).items():
        if k not in only:
            continue
        e = t + (0.014 if m.lod == 0 else 0)
        segs, a = [], -e
        for c0, c1 in sorted(cuts.get(k, ())):
            segs.append((a, c0)); a = c1
        segs.append((a, L + e))
        for s0, s1 in segs:
            if s1 - s0 < 0.05:
                continue
            if m.lod:
                m.box(F, s0, s1, y, y + h, 0, t, mat, 'BLRD')
            else:
                m.sweep(F, [(y, 0), (y + h, 0), (y + h - 0.02, t + 0.014), (y + h - 0.035, t + 0.014), (y + h - 0.035, t), (y, t)], s0, s1, mat, skip=(0,))


def belt(m, x0, x1, z0, z1, y, only='FRBL', h=0.22, t=0.028, cap=True, mat=TRIM):
    """楼层之间的腰线。"""
    for k, (F, L) in sides(x0, x1, z0, z1).items():
        if k not in only:
            continue
        m.box(F, -t, L + t, y, y + h, 0, t, mat, 'BLR' if m.lod else 'B')
        if cap and m.lod == 0:
            m.box(F, -t - 0.02, L + t + 0.02, y + h, y + h + 0.022, 0, t + 0.03, mat, 'B')


def corner(m, x, z, y0, y1, sx, sz, w=0.11, t=0.022, mat=TRIM):
    """外墙角的两块竖板。sx、sz 是墙角朝外的方向。"""
    if m.lod == 2:
        return
    X = sorted((x + sx * t, x - sx * w))
    Z = sorted((z + sz * t, z - sz * w))
    x_, z_ = sorted((x, x + sx * t)), sorted((z, z + sz * t))
    F = WORLD
    f = 'F' if sz > 0 else 'B'
    r = 'R' if sx > 0 else 'L'
    al = 'FBRL'
    m.box(F, X[0], X[1], y0, y1, z_[0], z_[1], mat, 'UD' + ('B' if sz > 0 else 'F'))
    m.box(F, x_[0], x_[1], y0, y1, Z[0], Z[1], mat, 'UD' + ('L' if sx > 0 else 'R') + f)


def corners4(m, x0, x1, z0, z1, y0, y1, which=('FL', 'FR', 'BL', 'BR'), **kw):
    for c in which:
        corner(m, x0 if c[1] == 'L' else x1, z1 if c[0] == 'F' else z0, y0, y1, -1 if c[1] == 'L' else 1, 1 if c[0] == 'F' else -1, **kw)


def quoins(m, x, z, y0, y1, sx, sz, mat=TRIM, h=0.3, a=0.42, b=0.26, t=0.03):
    """墙角的隅石：一长一短交错。"""
    if m.lod:
        return
    n = int((y1 - y0) / (h + 0.03))
    for k in range(n):
        lx, lz = (a, b) if k % 2 else (b, a)
        y = y0 + (y1 - y0) * k / n
        X = sorted((x + sx * t, x - sx * lx)); Z = sorted((z + sz * t, z - sz * lz))
        m.box(WORLD, X[0], X[1], y + 0.012, y + (y1 - y0) / n - 0.012, Z[0], Z[1], mat, ('B' if sz > 0 else 'F') + ('L' if sx > 0 else 'R'))


def slab(m, x0, x1, z0, z1, y, h, mat=DECK, side=None, only='UFRL', cell=1.0):
    """门廊、露台的地面：顶面 y，侧面往下 h。"""
    F = Frame((x0, y, z1), (1, 0, 0), (0, 0, -1))
    if 'U' in only:
        n = max(1, int((z1 - z0) / cell)) if m.lod == 0 else 1
        m.patch(F, [(z1 - z0) * k / n for k in range(n + 1)], lambda _: 0, lambda _: x1 - x0, mat, cell if m.lod == 0 else 99)
    skip = ''.join(c for c in 'BFLRUD' if c not in only or c == 'U')
    m.box(WORLD, x0, x1, y - h, y, z0, z1, mat if side is None else side, skip + ('' if 'D' in skip else 'D'))


def ceiling(m, x0, x1, z0, z1, y, mat=SOFF, cell=1.0):
    """门廊的吊顶（朝下）。"""
    F = Frame((x0, y, z0), (1, 0, 0), (0, 0, 1))
    n = max(1, int((z1 - z0) / cell)) if m.lod == 0 else 1
    m.patch(F, [(z1 - z0) * k / n for k in range(n + 1)], lambda _: 0, lambda _: x1 - x0, mat, cell if m.lod == 0 else 99)


def beam_x(m, x0, x1, z, y0, y1, w=0.2, mat=TRIM, skip='LR'):
    m.box(WORLD, x0, x1, y0, y1, z - w / 2, z + w / 2, mat, skip + ('U' if 'U' not in skip else ''))


def beam_z(m, x, z0, z1, y0, y1, w=0.2, mat=TRIM, skip='FB'):
    m.box(WORLD, x - w / 2, x + w / 2, y0, y1, z0, z1, mat, skip + ('U' if 'U' not in skip else ''))


def gable_top(L, yw, pitch_tan):
    """山墙的上沿折线。"""
    return [(0, yw), (L / 2, yw + L / 2 * pitch_tan), (L, yw)]


def door_lamp_pos(m):
    return [[round(float(v), 3) for v in p] for p in m.lamps]
