"""别墅三号：层叠露台。清水混凝土的底层；二楼一个深色的长盒子往左挑出去，带一圈遮阳的外框；中间一座竖着通高磨砂玻璃的楼梯间，入口在它左边；
右边车库顶上是大露台，架着木格凉棚，清水墙前面的室外楼梯能走上去。"""
from villakit import *
from parts import Op

SPEC = dict(cn='山上别墅：层叠露台', W=21.2, D=11.4, w=(20.4, 22.4), d=(11.4, 11.4), floors=2, roof='flat')


def make(lod=0):
    m = begin(SPEC['W'], SPEC['D'], lod)
    F0, F1, YC, H = 0.15, 3.36, 3.0, 2.72
    YU = 6.2
    m.floor = [F0, F1]
    gl = lambda a, w, n=3, b=F0, h=H, **k: Op(a, b, w, h, glazing, n=n, **k)

    # ---- 底层 ----
    x0, x1, z0, z1 = -9.0, 10.6, -4.6, 3.6
    tx0, tx1 = -2.0, -0.4             # 楼梯间
    ex, zi, zg = -4.7, 2.4, 5.0
    wall(m, front(x0, z1), ex - x0, YC, [gl(2.15, 3.8, 3)], MASON, None, 0)
    # 入口退进去，在楼梯间左边
    wall(m, front(ex, zi), tx0 - ex, YC, [Op(1.35, F0, 2.5, H, pivot, leaf=1.3, side=-1)], WALL2, None, 0)
    wall(m, right(ex, z1), z1 - zi, YC, [], MASON, None, 0)
    # 清水墙，前面是上露台的楼梯；右边两个车位的车库往前凸
    wall(m, front(tx1, z1), 4.6 - tx1, YC, [], MASON, None, 0)
    wall(m, front(4.6, zg), x1 - 4.6, YC, [Op(3.0, 0.03, 5.2, 2.42, autodoor, style='metal')], WALL, None, 0)
    wall(m, left(4.6, z1), zg - z1, YC, [], WALL, None, 0)
    wall(m, right(x1, zg), zg - z0, YC, [gl(2.6, 2.2, 2, 1.7, 0.6, sill=True), Op(5.6, 0.05, 0.95, 2.2, pivot, leaf=0.95), gl(7.8, 1.8, 2, 1.1, 1.2, sill=True)], WALL, None, 0)
    wall(m, left(x0, z0), z1 - z0, YC, [gl(1.7, 1.6, 2, 1.0, 1.4, sill=True), gl(5.9, 3.6, 3)], MASON, None, 0)
    wall(m, back(x1, z0), x1 - x0, YC, [gl(2.6, 2.6, 2, 1.05, 1.3, sill=True), gl(7.6, 5.6, 4, slide=(1, 2)), gl(13.2, 4.6, 4, slide=(1, 2)), gl(17.4, 2.6, 2)], WALL, None, 0)

    # ---- 二楼的长盒子 ----
    ux0, ux1, uz0, uz1 = -10.6, 3.6, -5.6, 3.7        # 正面和楼下齐平：室外楼梯从前面上去，头顶要空着
    walls(m, ux0, ux1, uz0, uz1, YC, YU, {
        'F': [Op(4.35, F1 + 0.62, 7.6, 1.75, glazing, n=6, sill=True), Op(12.2, F1 + 0.62, 2.9, 1.75, glazing, n=2, sill=True)],
        'R': [gl(3.0, 3.6, 3, F1, 2.45, slide=(1,)), gl(7.6, 1.6, 2, F1 + 0.8, 1.4, sill=True)],
        'L': [gl(2.4, 0.62, 1, F1 + 0.3, 2.2, sill=True), gl(7.4, 2.8, 2, F1 + 0.62, 1.75, sill=True)],
        'B': [gl(3.2, 3.6, 3, F1, 2.45, slide=(1,)), gl(7.4, 1.8, 2, F1 + 0.8, 1.4, sill=True), gl(11.2, 4.4, 4, F1, 2.45, slide=(1, 2))],
    }, WALL2, 'FRBL', None, 0.9)
    ceiling(m, ux0, x0, uz0, uz1, YC, CEDAR, 1.0); ceiling(m, x0, ux1, uz0, z0, YC, CEDAR, 1.0)
    ceiling(m, ex, tx0, zi, uz1, YC, CEDAR, 1.0)
    canopy(m, (ux0, ux1, uz0, uz1), (0.75, 0.6, 0.6, 0.6), YU, 0.3)
    # 横窗外面的遮阳框
    A = front(ux0, uz1, F1 + 0.62)
    if lod < 2:
        m.ring(A, 0.4, 8.3, -0.12, 1.87, 0.12, 0, 0.55, TRIM)
    # 左边挑空的角上一根柱子
    for z in (3.3, -5.0):
        column(m, -10.2, z, 0, YC, 0.07)

    # ---- 楼梯间：竖着一条通高的磨砂玻璃 ----
    yt = 7.3
    walls(m, tx0, tx1, 1.2, 5.1, 0, yt, {'F': [Op(0.8, 0.5, 0.86, 6.3, glazing, n=1, frost=True, head=0, sill=True, rd=0.18)]}, WALL, 'FRBL', None, 0.9)
    cop(m, tx0, tx1, 1.2, 5.1, yt, 0.22)

    # ---- 车库顶上的露台 ----
    yr = 3.36
    sx1 = 4.62                        # 楼梯上到这里；它左边、清水墙前面是空的（楼梯口）
    slab(m, ux1, sx1, uz0 + 1.0, z1 + 0.1, yr, 0.36, PAVE, TRIM, 'UFB', 1.1)
    slab(m, sx1, x1 + 0.12, uz0 + 1.0, zg + 0.12, yr, 0.36, PAVE, TRIM, 'UFRBL', 1.1)
    m.quad(Frame((4.6, YC, zg), (1, 0, 0), (0, 0, 1)), [(0, 0, 0), (x1 + 0.12 - 4.6, 0, 0), (x1 + 0.12 - 4.6, 0.12, 0), (0, 0.12, 0)], TRIM)
    m.quad(Frame((x1, YC, z0), (1, 0, 0), (0, 0, 1)), [(0, 0, 0), (0.12, 0, 0), (0.12, zg - z0, 0), (0, zg - z0, 0)], TRIM)
    m.pad(ux1, sx1, uz0 + 1.0, z1 + 0.1, yr); m.pad(sx1, x1 + 0.12, uz0 + 1.0, zg + 0.12, yr)
    r = x1 + 0.02
    glass_rail(m, (4.75, zg + 0.02), (r, zg + 0.02), yr)
    glass_rail(m, (r, zg + 0.02), (r, uz0 + 1.1), yr)
    glass_rail(m, (r, uz0 + 1.1), (ux1, uz0 + 1.1), yr)
    glass_rail(m, (ux1, z1 + 0.05), (sx1 - 0.02, z1 + 0.05), yr)
    # 凉棚：四根方钢柱、两道梁、一排木条
    px0, px1, pz0, pz1, py = 4.6, 9.8, -3.2, 1.6, 5.95
    for x in (px0, px1):
        for z in (pz0, pz1):
            column(m, x, z, yr, py, 0.05, METAL, True)
            m.solid(x - 0.06, x + 0.06, z - 0.06, z + 0.06, py, yr - 0.05)
    for z in (pz0, pz1):
        m.box(WORLD, px0 - 0.3, px1 + 0.3, py, py + 0.18, z - 0.04, z + 0.04, METAL)
    n = 22 if lod == 0 else 9
    if lod < 2:
        for k in range(n):
            x = px0 - 0.2 + (px1 - px0 + 0.4) * k / (n - 1)
            m.box(WORLD, x - 0.025, x + 0.025, py + 0.18, py + 0.32, pz0 - 0.35, pz1 + 0.35, CEDARH)
    else:
        m.box(WORLD, px0 - 0.2, px1 + 0.2, py + 0.2, py + 0.3, pz0 - 0.3, pz1 + 0.3, CEDARH)
    sofa(m, 7.6, -2.4, yr, 0.0, 2.3); sofa(m, 5.5, -1.0, yr, pi / 2, 1.6); low_table(m, 7.4, -1.0, yr, 1.2, 0.7, fire=True)
    lounger(m, 8.0, 3.2, yr, 0.2); lounger(m, 9.2, 3.2, yr, 0.1)
    planter(m, 9.9, 10.4, -4.2, 0.2, 0.55, ['tuft', 'agave', 'tuft', 'lav'], yr, METAL)
    down(m, [(-9.8, 2.4), (-9.8, -0.6), (-9.8, -3.6), (-3.9, 3.05), (-2.8, 3.05)], YC)
    down(m, [(-7.5, -5.1), (-3.0, -5.1), (1.4, -5.1)], YC)

    # ---- 上露台的室外楼梯：在清水墙前面，从左往右上 ----
    # 平台接到露台边上
    nx = 18
    sx0 = sx1 - 0.28 * (nx - 1)
    zs0, zs1 = z1 + 0.22, z1 + 1.42
    flight(m, sx0, sx1, zs0, zs1, yr, nx)

    # ---- 地面 ----
    pave(m, ex, tx0, zi, 6.5)
    pave(m, tx0, 4.4, 5.14, 6.5, only='UFR')
    led(m, front(ex, 6.5), 0.1, 8.9, 0.03)
    planter(m, 1.9, 4.4, z1 + 0.1, zs1 - 0.2, 0.36, ['tuft', 'agave', 'tuft'], 0, MASON, step=0.7)
    bed(m, -8.9, ex - 0.1, uz1 + 0.05, uz1 + 1.15)
    pave(m, x0, 6.6, -9.0, z0)
    dining(m, 3.0, -6.7, F0, 4)
    sofa(m, -5.6, -8.1, F0, pi, 2.3); sofa(m, -7.4, -6.8, F0, pi / 2, 1.6); low_table(m, -5.6, -6.8, F0, 1.2, 0.7)
    planter(m, 5.9, 6.4, -8.8, -7.0, 0.5, ['tuft', 'lav', 'agave'], F0)

    # ---- 壁灯、落水管 ----
    for x in (4.8, x1 - 0.2):
        sconce(m, front(x, zg), 1.95)
    sconce(m, right(ex, z1).move(0.6, 0), 1.95)
    for a in (4.35, 10.65):
        sconce(m, back(x1, z0).move(a, 0), 2.1)
    spout(m, right(ux1, uz0 + 0.3), YU, F1); spout(m, left(ux0, uz0 + 0.35), YU, YC); spout(m, right(x1, z0 + 0.35), YC)

    # ---- 屋顶设备 ----
    y2 = YU + 0.3 - 0.12
    condenser(m, 2.2, -3.8, y2); condenser(m, 1.0, -3.8, y2)
    panels(m, -8.6, -3.6, 6, 2, y2)

    # ---- 碰撞 ----
    m.solid(x0, ex, z0, z1, YC); m.solid(ex, tx0, z0, zi, YC)
    m.solid(tx0, tx1, z0, 5.1, yt)
    m.solid(tx1, 4.6, z0, z1, YC)
    m.solid(4.6, x1, z0, zg, YC - 0.1)
    m.solid(ux0, ux1, uz0, uz1, YU + 0.2, YC)
    for z in (3.3, -5.0):
        m.solid(-10.28, -10.12, z - 0.08, z + 0.08, YC)
    m.info = dict(drive=(7.6, 5.2), entry=(-3.35, 6.5), rear=(x0, 6.6, 9.0))
    return m
