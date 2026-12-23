"""别墅二号：长檐。又低又长的一层，薄屋顶四面挑出很远，正面木墙顶上一溜高窗，屋顶像浮着；石墙烟囱穿过屋顶；
左后方收进去一个小二楼；右边车库单独一座，中间是能看见后院的过道；背面整排玻璃，圆钢柱撑着深深的廊檐。"""
from villakit import *
from parts import Op

SPEC = dict(cn='山上别墅：长檐', W=22.4, D=11.4, w=(21.4, 23.4), d=(11.4, 11.4), floors=2, roof='flat')


def make(lod=0):
    m = begin(SPEC['W'], SPEC['D'], lod)
    F0, YC, H = 0.15, 3.0, 2.72
    F1 = 3.42
    m.floor = [F0, F1]
    gl = lambda a, w, n=3, b=F0, h=H, **k: Op(a, b, w, h, glazing, n=n, **k)

    # ---- 主屋一层 ----
    x0, x1, z0, z1 = -10.4, 4.0, -4.0, 3.9
    xs0, xs1 = -3.2, -0.9          # 石墙
    hb, hh = 2.28, 0.62            # 高窗
    wall(m, front(x0, z1), xs0 - x0, YC, [gl(1.95, 3.5, 3, hb, hh, sill=True), gl(5.45, 3.1, 3, hb, hh, sill=True)], CEDAR, None, 0)
    # 入口退进去；右边是客厅的玻璃
    zi = 2.4
    wall(m, front(xs1, zi), 2.5, YC, [Op(1.25, F0, 2.36, H, pivot, leaf=1.3, side=1, mat=DOOR)], WALL2, None, 0)
    wall(m, left(1.6, zi), z1 - zi, YC, [], WALL, None, 0)
    wall(m, front(1.6, z1), x1 - 1.6, YC, [gl(1.2, 2.2, 2)], WALL, None, 0)
    wall(m, right(x1, z1), z1 - z0, YC, [gl(1.35, 2.3, 2), gl(5.6, 2.4, 2, 1.05, 1.3, sill=True)], WALL, None, 0)
    wall(m, left(x0, z0), z1 - z0, YC, [gl(1.9, 2.2, 2, 0.95, 1.5, sill=True), gl(5.6, 3.0, 3, hb, hh, sill=True)], WALL, None, 0)
    wall(m, back(x1, z0), x1 - x0, YC, [gl(2.55, 4.6, 4, slide=(1, 2)), gl(7.4, 4.6, 4, slide=(1, 2)), gl(12.1, 3.9, 3, slide=(1,))], WALL, None, 0)
    # 屋顶：前 1.5、后 2.4、两侧 0.8
    X0, X1, Z0, Z1 = canopy(m, (x0, x1, z0, z1), (1.6, 0.85, 2.5, 0.8), YC, 0.34)
    ceiling(m, xs1, 1.6, zi, z1, YC, CEDAR, 1.0)
    for x in (-9.9, -5.4, -0.9, 3.6):
        column(m, x, Z0 + 0.35, F0, YC, 0.06)
    down(m, [(-9.6, Z1 - 0.6), (-7.3, Z1 - 0.6), (-5.0, Z1 - 0.6), (0.35, 3.3), (0.35, Z1 - 0.5), (3.0, Z1 - 0.6)], YC)
    down(m, [(-8.6, -5.4), (-5.9, -5.4), (-3.2, -5.4), (-0.6, -5.4), (2.2, -5.4)], YC)

    # ---- 石墙烟囱 ----
    mass(m, xs0, xs1, -0.9, 5.0, 0, 5.35, None, MASON, cell=1.1)
    if lod < 2:
        m.box(WORLD, -2.5, -1.6, 5.35, 5.6, 0.2, 1.6, METAL, 'D')

    # ---- 收进去的二楼 ----
    ux0, ux1, uz0, uz1 = -9.6, -3.2, -3.6, 1.9
    yt = YC + 0.34 - 0.12
    YU = 6.0
    walls(m, ux0, ux1, uz0, uz1, yt, YU, {
        'F': [Op(3.2, F1, 5.9, 2.4, glazing, n=5, slide=(1, 3))],
        'B': [gl(3.2, 4.6, 4, F1 + 0.5, 1.9, sill=True)],
        'L': [Op(3.95, F1, 2.7, 2.4, glazing, n=2), gl(1.1, 0.7, 1, F1 + 0.3, 2.0, sill=True)],
        'R': [Op(4.0, F1 + 0.9, 1.6, 1.1, glazing, n=2, sill=True)],
    }, WALL2, 'FRBL', None, 0.9)
    canopy(m, (ux0, ux1, uz0, uz1), (1.3, 0.6, 0.6, 0.7), YU, 0.26)
    down(m, [(-8.6, 2.6), (-6.4, 2.6), (-4.2, 2.6)], YU)
    # 二楼门前的屋顶露台
    zt = 4.7
    slab(m, ux0, ux1, uz1, zt, F1, 0.24, PAVE, TRIM, 'UFRL', 1.1)
    m.pad(ux0, ux1, uz1, zt, F1)
    glass_rail(m, (ux0 + 0.1, zt - 0.1), (ux1, zt - 0.1), F1)
    glass_rail(m, (ux0 + 0.1, uz1), (ux0 + 0.1, zt - 0.1), F1)
    sofa(m, -8.3, 3.1, F1, pi / 2, 1.5); low_table(m, -7.2, 3.1, F1, 0.6, 0.6)
    planter(m, -4.6, -3.6, 4.0, 4.4, 0.5, ['agave', 'tuft'], F1, METAL, s=0.75)

    # ---- 车库和过道 ----
    gx0, gx1, gz0, gz1 = 5.7, 11.2, -1.6, 5.0
    YG = 2.72
    walls(m, gx0, gx1, gz0, gz1, 0, YG, {'F': [Op(2.75, 0.03, 4.9, 2.4, autodoor, style='frost', cols=5)], 'R': [gl(3.3, 3.0, 3, 1.75, 0.6, sill=True)],
                                         'B': [Op(1.2, 0.05, 0.95, 2.15, pivot, leaf=0.95), gl(3.6, 2.0, 2, 1.1, 1.0, sill=True)]}, WALL2, 'FRBL', None, 0.9)
    canopy(m, (gx0, gx1, gz0, gz1), (0.7, 0.35, 0.4, 1.0), YG, 0.28, strips='FBR')
    # 过道顶上的木格条，架在主屋和车库之间
    xa, xb = x1 + 0.85, gx0 - 1.0
    ceiling(m, xb, gx0, gz0, gz1, YG, CEDAR, 1.0)
    if xb - xa > 0.05:
        n = 12 if lod == 0 else 5
        for k in range(n if lod < 2 else 0):
            z = gz0 + 0.3 + (gz1 - gz0 - 0.6) * k / (n - 1)
            m.box(WORLD, xa - 0.4, xb + 0.4, YG + 0.02, YG + 0.2, z - 0.03, z + 0.03, CEDARH, 'RL')
    if lod < 2:
        slats(m, front(x1, gz0 + 0.3), 0.05, gx0 - x1 - 0.05, 0.05, 2.1, -0.05, 0.02, 0.15, 0.05, back=True)
    m.solid(x1, gx0, gz0 + 0.2, gz0 + 0.36, 2.1)
    down(m, [(6.6, 5.4), (8.4, 5.4), (10.2, 5.4)], YG)
    down(m, [(5.2, 1.0), (5.2, 3.6)], YG)

    # ---- 地面 ----
    pave(m, xs1, 1.6, zi, 6.4)
    pave(m, x1, gx0, gz0, 6.4, 0.12, only='UFBL')
    if lod < 2:
        for k in range(2):
            a = 1.7 + 1.15 * k
            m.box(WORLD, a, a + 1.06, 0, 0.12, 5.2, 6.4, PAVE, 'D')
            m.pad(a - 0.05, a + 1.1, 5.2, 6.4, 0.12)
    led(m, front(xs1, 6.4), 0.1, 2.4, 0.03)
    planter(m, -9.8, -3.9, z1 + 0.18, z1 + 0.72, 0.4, ['tuft', 'agave', 'tuft', 'lav'], 0, MASON, step=0.7)
    bed(m, 1.8, 3.9, z1 + 0.1, z1 + 1.05)
    pave(m, X0 + 0.1, X1 - 0.1, -9.0, z0)
    dining(m, -0.6, -5.7, F0, 3)
    sofa(m, -7.6, -8.1, F0, pi, 2.3); sofa(m, -9.3, -6.7, F0, pi / 2, 1.6); low_table(m, -7.6, -6.8, F0, 1.2, 0.7, fire=True)
    grill(m, 3.0, -8.9, F0, 2.4)
    planter(m, X0 + 0.25, X0 + 0.75, -8.8, -7.2, 0.5, ['tuft', 'agave', 'lav'], F0)

    # ---- 壁灯、落水管 ----
    sconce(m, front(xs1, z1).move(-0.55, 0, 5.0 - z1), 2.0)
    for x in (gx0 + 0.16, gx1 - 0.16):
        sconce(m, front(x, gz1), 1.95)
    for a in (4.97, 9.86):
        sconce(m, back(x1, z0).move(a, 0), 2.1)
    spout(m, right(x1, z0 + 0.3), YC); spout(m, left(x0, z0 + 0.35), YC); spout(m, right(gx1, gz0 + 0.35), YG)

    # ---- 屋顶设备 ----
    yr = YC + 0.34 - 0.12
    condenser(m, 2.9, -2.6, yr); condenser(m, 2.9, -1.4, yr)
    skylight(m, 0.2, 2.0, 0.2, 1.3, yr)
    panels(m, -8.9, -3.0, 4, 2, YU + 0.26 - 0.12)

    # ---- 碰撞 ----
    m.solid(x0, xs0, z0, z1, YC + 0.3)
    m.solid(xs0, xs1, z0, 5.0, 5.4)
    m.solid(xs1, 1.6, z0, zi, YC + 0.3); m.solid(1.6, x1, z0, z1, YC + 0.3)
    m.solid(ux0, ux1, uz0, uz1, YU + 0.2, 3.0)
    m.solid(gx0, gx1, gz0, gz1, YG + 0.25)
    for x in (-9.9, -5.4, -0.9, 3.6):
        m.solid(x - 0.08, x + 0.08, Z0 + 0.27, Z0 + 0.43, YC)
    m.info = dict(drive=(8.45, 5.0), entry=(0.35, 6.4), rear=(X0 + 0.1, X1 - 0.1, 9.0))
    return m
