"""别墅一号：悬挑盒子。白色的二楼整个往街上挑出两米，盖住入口和车库；石头高墙从客厅一直穿到屋顶；背面整排落地玻璃、阳台和露台。"""
from villakit import *
from parts import Op

SPEC = dict(cn='山上别墅：悬挑盒子', W=17.6, D=11.4, w=(16.6, 18.8), d=(11.4, 11.4), floors=2, roof='flat')


def make(lod=0):
    m = begin(SPEC['W'], SPEC['D'], lod)
    F0, F1, YC, YT = 0.15, 3.36, 3.0, 6.7
    m.floor = [F0, F1]
    gl = lambda a, w, n=3, b=F0, h=2.72, **k: Op(a, b, w, h, glazing, n=n, **k)
    H = 2.72

    # ---- 一楼：左边低的客厅 ----
    x0, xs, zb, zl = -8.0, -4.6, -4.9, 3.5
    wall(m, front(x0, zl), xs - x0, YC, [gl(1.72, 3.2, 2)], WALL, None, 0)
    wall(m, left(x0, zb), zl - zb, YC, [gl(6.2, 4.2, 3), gl(1.7, 1.5, 1, 1.0, 1.4, sill=True)], WALL, None, 0)
    canopy(m, (x0, xs, zb, zl), (1.0, 0, 1.0, 0.95), YC, 0.3, faces='FBL', strips='FBL', deck=PAVE, up=0.05)
    # 客厅屋顶是二楼的露台
    X0, Z0, Z1 = x0 - 0.95, zb - 1.0, zl + 1.0
    yr = YC + 0.3
    e = 0.14
    glass_rail(m, (X0 + e, Z1 - e), (xs, Z1 - e), yr)
    glass_rail(m, (X0 + e, Z0 + e), (X0 + e, Z1 - e), yr)
    glass_rail(m, (-3.9, Z0 + e), (X0 + e, Z0 + e), yr)
    m.pad(X0, -3.9, Z0, Z1, yr)
    planter(m, X0 + 0.35, X0 + 0.8, -3.2, 0.6, 0.55, ['tuft', 'agave', 'tuft'], yr, METAL, s=0.8)
    sofa(m, -6.0, -3.4, yr, 0.0, 2.1); low_table(m, -6.0, -2.1, yr, 1.0, 0.6)
    parasol(m, -7.2, 2.2, yr, 1.2)
    lounger(m, -5.9, 2.0, yr, 0.0)

    # ---- 石头高墙 ----
    mass(m, xs, -3.5, -0.4, 4.6, 0, 7.45, None, MASON, cell=1.1)
    if lod < 2:
        m.box(WORLD, -4.3, -3.8, 7.45, 7.62, 0.6, 2.2, METAL, 'D')

    # ---- 入口：退进去的木门 ----
    zi, zg = 2.2, 3.7
    wall(m, front(-3.5, zi), 2.6, YC, [Op(1.3, F0, 2.44, H, pivot, leaf=1.3, side=1)], WALL2, None, 0)
    wall(m, left(-0.9, zi), zg - zi, YC, [], CEDAR, None, 0)
    # 木墙上一条横长窗；右边车库
    wall(m, front(-0.9, zg), 3.2, YC, [gl(1.6, 2.4, 2, 1.85, 0.62, sill=True)], CEDAR, None, 0)
    wall(m, front(2.3, zg), 6.5, YC, [Op(3.3, 0.03, 5.5, 2.45, autodoor, style='wood')], WALL2, None, 0)
    # 侧面、背面
    wall(m, right(8.8, zg), zg - zb, YC, [gl(1.7, 0.6, 1, 1.55, 0.9, sill=True), Op(4.0, 0.05, 0.95, 2.2, pivot, leaf=0.95), gl(6.6, 1.8, 2, 1.1, 1.2, sill=True)], WALL, None, 0)
    wall(m, back(8.8, zb), 16.8, YC, [gl(2.1, 2.9, 3, 1.05, 1.3, sill=True), gl(7.3, 6.0, 4, slide=(1, 2)), gl(14.0, 5.2, 4, slide=(1, 2))], WALL, None, 0)

    # ---- 二楼的盒子 ----
    ux, uz, z1 = -3.9, zb, 5.7
    t = 0.3
    walls(m, ux, 8.8, uz, z1, YC, YT, {
        'R': [gl(2.9, 0.62, 1, F1 + 0.35, 2.1, sill=True), gl(4.1, 0.62, 1, F1 + 0.35, 2.1, sill=True), gl(7.9, 2.0, 2, F1 + 0.95, 1.2, sill=True)],
        'L': [gl(1.9, 2.8, 2, F1, 2.45, slide=(1,))],
        'B': [gl(2.0, 2.4, 2, F1 + 0.8, 1.35, sill=True), gl(6.2, 4.0, 3, F1, 2.45, slide=(1,)), gl(10.6, 3.0, 2, F1, 2.45, slide=(1,))],
    }, WALL, 'RLB', None, 0.9)
    cop(m, ux, 8.8, uz, z1, YT, 0.3, 0.3)
    # 正面像一个画框：左边是阳台，右边是木格栅
    fr = front(ux, z1, YC)
    W = 8.8 - ux
    m.ring(fr, 0, W, 0, YT - YC, (t, t, 0.36, 0.36), -1.3, 0, WALL, outer=False)
    xd = 3.8
    m.box(WORLD, xd, xd + 0.26, F1, YT - 0.36, z1 - 1.3, z1, WALL, 'BUD')
    zf = z1 - 1.3
    y1 = YT - 0.36
    wall(m, front(ux + t, zf), xd - ux - t, y1, [Op((xd - ux - t) / 2, F1 + 0.01, xd - ux - t - 0.12, y1 - F1 - 0.1, glazing, n=5, slide=(1, 3))], WALL, None, F1)
    slab(m, ux + t, xd, zf, z1 - 0.01, F1 + 0.012, 0.014, PAVE, None, 'UF', 1.2)
    ceiling(m, ux + t, xd, zf, z1 - 0.02, y1 - 0.01, CEDAR, 1.0)
    glass_rail(m, (ux + t, z1 - 0.1), (xd, z1 - 0.1), F1)
    zr = z1 - 0.62
    wall(m, front(xd + 0.26, zr), 8.8 - t - xd - 0.26, y1, [Op((8.8 - t - xd - 0.26) / 2, F1 + 0.3, 4.0, 2.3, glazing, n=3, sill=True)], WALL, None, F1)
    slats(m, front(xd + 0.26, z1), 0.02, 8.8 - t - xd - 0.28, F1, y1, -0.16, -0.06, 0.14, 0.045)
    # 挑出来的底面：木板吊顶、筒灯
    ceiling(m, -3.5, 8.8, zi, z1, YC, CEDAR, 1.0)
    ceiling(m, ux, -3.5, 4.6, z1, YC, CEDAR, 1.0)
    if lod == 0:
        m.box(WORLD, ux, 8.8, YC - 0.02, YC, z1 - 0.03, z1, TRIM, 'BU')
    down(m, [(-2.2, 3.4), (-2.2, 5.0), (0.7, 4.7), (3.4, 4.7), (5.6, 4.7), (7.8, 4.7)], YC)
    down(m, [(-2.0, z1 - 0.6), (0.2, z1 - 0.6), (2.4, z1 - 0.6)], y1 - 0.01)

    # ---- 背面的阳台、露台 ----
    zk = -6.3
    m.box(WORLD, ux, 6.2, YC + 0.02, F1 - 0.02, zk, uz, WALL, 'F' if lod else 'F')
    slab(m, ux, 6.2, zk, uz, F1, 0.02, PAVE, WALL, 'UBLR', 1.2)
    ceiling(m, ux, 6.2, zk + 0.01, zb, YC + 0.015, CEDAR, 1.0)
    glass_rail(m, (6.1, zk + 0.1), (ux + 0.1, zk + 0.1), F1)
    glass_rail(m, (6.1, uz), (6.1, zk + 0.1), F1)
    m.pad(ux, 6.2, zk, uz, F1)
    for x in (-3.6, 1.1, 5.9):
        column(m, x, zk + 0.2, F0, YC, 0.06)
    down(m, [(-2.2, -5.6), (1.2, -5.6), (4.4, -5.6)], YC + 0.015)
    down(m, [(-6.4, -5.5), (-8.5, -3.0), (-8.5, 1.6), (-6.4, 4.0)], YC)
    pave(m, -9.0, 7.0, -9.0, zb)
    dining(m, 1.6, -6.7, F0, 3)
    sofa(m, -6.4, -8.2, F0, pi, 2.3); sofa(m, -8.2, -6.9, F0, pi / 2, 1.6); low_table(m, -6.4, -6.9, F0, 1.2, 0.7, fire=True)
    grill(m, 6.6, zb, F0, 2.2, pi) if False else None
    planter(m, 5.3, 6.8, -8.8, -8.3, 0.5, ['tuft', 'lav', 'tuft'], F0)

    # ---- 正面的地面：门前平台、往车道去的石板 ----
    pave(m, -3.5, -0.9, zi, 6.2)
    if lod < 2:
        for k in range(3):
            a = -0.8 + 1.22 * k
            m.box(WORLD, a, a + 1.12, 0, 0.12, 4.95, 6.2, PAVE, 'D')
            m.pad(a - 0.05, a + 1.17, 4.95, 6.2, 0.12)
    led(m, front(-3.5, 6.2), 0.1, 2.5, 0.03)
    planter(m, -0.72, 2.1, zg + 0.12, zg + 0.62, 0.42, ['tuft', 'box', 'tuft', 'box', 'tuft'], 0, METAL)
    bed(m, -8.7, -4.8, zl + 0.15, zl + 1.25)

    # ---- 壁灯、落水管 ----
    for a in (0.42, 6.12):
        sconce(m, front(2.3 + a, zg), 2.0)
    sconce(m, left(-0.9, zi).move(1.05, 0), 1.95)
    sconce(m, back(8.8, zb).move(4.05, 0), 2.1); sconce(m, back(8.8, zb).move(10.85, 0), 2.1)
    spout(m, right(8.8, zb + 0.35), YT); spout(m, back(8.8, zb).move(0.35, 0), YT)

    # ---- 屋顶设备 ----
    yr2 = YT - 0.3
    condenser(m, 6.6, -2.4, yr2); condenser(m, 5.4, -2.4, yr2)
    skylight(m, -1.6, 0.4, 0.2, 1.4, yr2)
    panels(m, 1.6, -0.6, 5, 2, yr2)

    # ---- 碰撞 ----
    m.solid(x0, xs, zb, zl, YC + 0.25)
    m.solid(xs, -3.5, -0.4, 4.6, 7.5)
    m.solid(xs, -0.9, zb, zi, YC)
    m.solid(-0.9, 8.8, zb, zg, YC)
    m.solid(ux, 8.8, uz, zf, YT, YC)
    m.solid(xd, 8.8, zf, z1, YT, YC)
    m.solid(ux, xd, zf, z1, F1 - 0.05, YC)
    m.solid(ux, 6.2, zk, uz, F1 - 0.05, YC)
    for x in (-3.6, 1.1, 5.9):
        m.solid(x - 0.08, x + 0.08, zk + 0.12, zk + 0.28, YC)
    m.info = dict(drive=(5.6, 5.4), entry=(-2.2, 6.2), rear=(-9.0, 7.0, 9.0))
    return m
