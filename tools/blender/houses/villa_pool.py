"""别墅后院的泳池：一圈石材压顶、池边地面、躺椅、遮阳伞、不锈钢扶梯，一头是高出来的石头按摩池，水从缺口漫进泳池。
水面由 js/houses.js 单独画（材质 poolMat），这里只给位置；整套东西能拉宽、拉深。"""
from villakit import *

SPEC = dict(cn='山上别墅：泳池', W=14.4, D=5.6, w=(12.0, 17.5), d=(5.0, 6.2), floors=1, roof='flat')


def ladder(m, x, z, y):
    """泳池的不锈钢扶手。"""
    if m.lod == 2:
        return
    with m.rigid(x, z):
        for a in (-0.25, 0.25):
            P = [(x + a, y, z + 0.42), (x + a, y + 0.62, z + 0.36), (x + a, y + 0.78, z + 0.2), (x + a, y + 0.74, z + 0.02), (x + a, y + 0.45, z - 0.1), (x + a, y - 0.1, z - 0.12)]
            for p, q in zip(P[:-1], P[1:]):
                if m.lod == 0:
                    m.tube(p, q, 0.021, 7, STEEL)
                else:
                    m.bar(p, q, 0.05, 0.05, STEEL)


def make(lod=0):
    m = begin(SPEC['W'], SPEC['D'], lod)
    Y = 0.15
    X0, X1, Z0, Z1 = -7.2, 7.2, -2.8, 2.8
    px0, px1, pz0, pz1 = -4.0, 4.7, -2.0, 1.35          # 水面
    sx0, sx1, sz0, sz1 = -6.2, -4.0, -1.75, 0.45        # 按摩池（外皮）
    # 池边的地面：绕开水面和按摩池
    F = lambda x0, z1: UPF(x0, z1, Y)
    c = 0.32                                            # 压顶宽
    def flat(x0, x1, z0, z1, mat=PAVE):
        n = max(1, int(round((z1 - z0) / 1.3))) if lod == 0 else 1
        m.patch(F(x0, z1), [(z1 - z0) * k / n for k in range(n + 1)], lambda _: 0, lambda _: x1 - x0, mat, 1.3 if lod == 0 else 99)
    flat(X0, X1, pz1 + c, Z1)
    flat(px1 + c, X1, Z0, pz1 + c)
    flat(X0, px0 - c, Z0, pz1 + c)
    flat(px0 - c, px1 + c, Z0, pz0 - c)
    m.box(WORLD, X0, X1, -0.15, Y, Z0, Z1, PAVE, 'UD')
    m.pad(X0, X1, Z0, Z1, Y)
    # 压顶：水泥色，比地面高一点点，里沿往下到水面以下
    G = Frame((0, Y, 0), (1, 0, 0), (0, 0, -1))
    e = (0.012, 0, 0)[lod]
    m.ring(G, px0 - c, px1 + c, -pz1 - c, -pz0 + c, c, -0.11, e, CONC, outer=lod == 0)
    if lod == 0:                                         # 每隔一米多一道缝
        for k in range(1, 7):
            x = px0 + (px1 - px0) * k / 7
            for z0, z1 in ((pz1, pz1 + c), (pz0 - c, pz0)):
                m.box(WORLD, x - 0.004, x + 0.004, Y + e, Y + e + 0.001, z0, z1, DARK, 'D')
    # 高出来的按摩池
    h = 0.62
    with m.rigid(sx1, (sz0 + sz1) / 2):
        m.box(WORLD, sx0, sx1, 0.0, h, sz0, sz1, MASON, 'UD')
        m.ring(UPF(sx0, sz1, h), -0.03, sx1 - sx0 + 0.03, -0.03, sz1 - sz0 + 0.03, 0.3, -0.12 if lod < 2 else 0, 0.05, CONC, outer=lod < 2)
        if lod < 2:
            m.ring(Frame((sx0, h, sz0), (1, 0, 0), (0, 0, 1)), -0.03, sx1 - sx0 + 0.03, -0.03, sz1 - sz0 + 0.03, 0.03, 0, 0, CONC, inner=False, outer=False)
            # 出水口：不锈钢槽伸到泳池上面
            m.box(WORLD, sx1 - 0.3, sx1 + 0.1, h - 0.075, h - 0.05, -1.05, -0.25, STEEL)
        g = lambda f, v: [round(float(v), 3), round(float(f(v)), 3)]
        w = 0.27
        m.waters.append([g(m.gx, sx0 + w), g(m.gx, sx1 - w), g(m.gz, sz0 + w), g(m.gz, sz1 - w), round(h - 0.03, 3), 0.75, 1])
        m.falls.append([g(m.gx, sx1 + 0.1), g(m.gz, -1.05), g(m.gz, -0.25), round(h - 0.05, 3), round(Y - 0.09, 3)])
        m.solid(sx0, sx1, sz0, sz1, h + 0.05)
    g = lambda f, v: [round(float(v), 3), round(float(f(v)), 3)]
    m.waters.insert(0, [g(m.gx, px0), g(m.gx, px1), g(m.gz, pz0), g(m.gz, pz1), round(Y - 0.075, 3), 1.5, 0])
    # 家具：右边两张躺椅朝着风景，中间一把伞；左边花槽
    for x in (5.55, 6.55):
        lounger(m, x, -0.35, Y, pi)
    parasol(m, 6.05, 0.95, Y, 1.25)
    if lod < 2:
        with m.rigid(6.05, -0.2), detail(m):
            m.lathe(WORLD.move(6.05, Y, -0.2), [(0.03, 0), (0.03, 0.4), (0.17, 0.4), (0.17, 0.43)], 12 if lod == 0 else 6, METAL, cap1=True)
    ladder(m, 3.9, pz1 + 0.02, Y)
    planter(m, X0 + 0.15, X0 + 0.6, -2.4, 0.8, 0.5, ['tuft', 'agave', 'tuft', 'lav'], Y, CONC)
    m.info = dict(rear=(X0, X1, -Z0))
    return m
