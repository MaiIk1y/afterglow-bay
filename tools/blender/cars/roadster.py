# 海燕 RS：原创前置引擎双座敞篷跑车（长 4.2 m、宽 1.82 m、风挡顶约 1.15 m），长车头、座舱靠后、短车尾，
# 前翼子板高出引擎盖，车头一张圆角梯形大嘴，细长大灯沿翼子板往后挑，座椅后面两道头枕导流鼓包，棕色真皮座舱。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax
from carbody import poly, band, sdf_part, MI

LABEL = '敞篷跑车（海燕 RS）'
L, HW = 4.2, 0.91


def ell(x, y, z, c, r):
    """椭球距离（梯度接近 1 的那种近似，拉长了也不会太弱）"""
    px, py, pz = (x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]
    k0 = np.sqrt(px * px + py * py + pz * pz)
    k1 = np.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def cockpit(x, y, z):
    """座舱开口：俯视是圆角矩形，竖直往下挖到地板"""
    return ck.box_sdf(x, y, z, (0.0, 1.0, -0.275), (0.70, 0.75, 0.575), 0.10)


def ducktail(x, y, z):
    """尾箱盖后沿一道小鸭尾（沿着车尾的圆角往前弯）"""
    zc = -2.035 + 0.27 * (np.minimum(x, 0.6) / 0.91) ** 2.4
    return smax(np.hypot(y - 0.868, z - zc) - 0.014, x - 0.56, 0.04)


def fairing(c, x, y, z):
    """座椅后面的头枕导流鼓包，往后顺到尾箱盖"""
    return ell(x, y, z, (0.36, 0.87, -0.86), (0.16, 0.19, 0.58))


P = dict(
    L=L, HW=HW, axles=(-0.31, 0.33), WR=0.32, TW=0.24, arch_r=0.36,
    seat=[0.36, 0.40, -0.36], open=True, ymax=1.18,      # 鼓包比车身轮廓高：建模范围要包住它
    # 下车身（轮廓两端都越过车头 / 车尾一点：到头被截平会留下薄鳍）
    top=[[-2.20, 0.66], [-2.14, 0.77], [-2.10, 0.83], [-2.05, 0.865], [-1.95, 0.885], [-1.7, 0.895], [-1.4, 0.90],
         [-1.1, 0.90], [-0.8, 0.895], [-0.4, 0.885], [0.0, 0.875], [0.3, 0.865], [0.5, 0.855], [0.8, 0.835],
         [1.1, 0.81], [1.4, 0.775], [1.65, 0.735], [1.85, 0.685], [1.97, 0.635], [2.05, 0.58], [2.10, 0.52],
         [2.15, 0.44], [2.20, 0.35]],
    crown=[[-2.1, 0.02], [-1.8, 0.0], [-1.5, -0.02], [-1.2, -0.03], [-0.9, -0.01], [-0.5, 0.0], [0.0, 0.0],
           [0.4, -0.005], [0.8, -0.02], [1.1, -0.045], [1.4, -0.06], [1.7, -0.06], [1.95, -0.04], [2.1, -0.02]],
    side=[[0.10, 0.80], [0.16, 0.845], [0.24, 0.87], [0.34, 0.88], [0.46, 0.885], [0.56, 0.88], [0.66, 0.868],
          [0.74, 0.85], [0.82, 0.825], [0.88, 0.80], [0.94, 0.765], [1.02, 0.71], [1.12, 0.62]],
    flare=(0.022, 0.032),
    scallop=(0.016, 0.47, 0.10, -0.95, 1.10),           # 车门上一道浅浅的内凹腰带
    front=[[0.10, 1.96], [0.15, 2.03], [0.22, 2.075], [0.30, 2.095], [0.37, 2.10], [0.44, 2.09], [0.50, 2.065],
           [0.55, 2.03], [0.60, 1.975], [0.66, 1.89], [0.73, 1.76], [0.81, 1.57], [0.90, 1.32], [1.00, 1.01]],
    front_round=(0.20, 0.10, 2.2, 0.3, 0.7),
    back=[[0.12, -1.88], [0.20, -1.975], [0.30, -2.05], [0.42, -2.09], [0.55, -2.10], [0.68, -2.10], [0.76, -2.09],
          [0.82, -2.07], [0.87, -2.04], [0.93, -1.97], [1.01, -1.82], [1.11, -1.58]],
    back_round=(0.20, 0.08, 2.4, 0.3, 0.9),
    bot=[[-2.1, 0.30], [-1.95, 0.21], [-1.7, 0.15], [-1.4, 0.13], [1.4, 0.13], [1.7, 0.145], [1.95, 0.18], [2.1, 0.24]],
    k_sh=(0.07, 0.04, -1.7, 1.5),
    k_ends=(0.07, 0.06, 0.05),
    add=[(fairing, 0.08), (lambda c, x, y, z: ducktail(x, y, z), 0.03)],
    sub=[(lambda c, x, y, z: cockpit(x, y, z), 0.025)],
    # 小部件
    mirror=dict(c=(0.93, 0.935, 0.25), r=(0.08, 0.042, 0.058), arm=((0.83, 0.885, 0.27), (0.07, 0.012, 0.025))),
    handles=[(-0.55, 0.76)], handle_x0=0.74,
    exhaust=dict(pts=[(0.40, 0.25)], r=0.036),
    plates=dict(front=0.315, rear=0.50, front_off=0.004),
    wipers=dict(z=0.445, items=[(0.20, 0.30), (-0.30, 0.28)], ang=30),
    # 内饰（双座，真皮）
    seats=[dict(x=0.36, z=-0.36, y=0.40, w=0.24, back=0.29, head='big', rake=0.30, depth=0.24)],
    seat_mat='leather',
    dash=dict(ytop=0.83, zr=0.10, zf=0.44, ybot=0.40),
    console=dict(low=(0.34, -0.22, 0.30), stack=(0.58, 0.16, 0.19)),
    steer=dict(c=(0.36, 0.68, -0.02), tilt=0.42, hood=[0.36, 0.82, 0.20]),
    imirror=[0, 1.07, 0.045],
    floor=(0.256, -0.74, 0.18, 0.58),
    cabin=None,
)

# 前风挡：玻璃面 z = Z0 - TN·(y - YB) - ZC·(x / XB)²（后倾约 60°、横向往后包）
YB, YT, Z0, TN, ZC = 0.845, 1.160, 0.42, 1.55, 0.12
XB, XT, RC = 0.73, 0.665, 0.07


def ws_z(x, y):
    return Z0 - TN * (y - YB) - ZC * (x / XB) ** 2


def ws_x(v):
    """玻璃在高度比例 v 处的半宽（顶上两角倒圆）"""
    t = np.clip((v - 0.84) / 0.16, 0.0, 1.0)
    return XB + (XT - XB) * v - RC * (1.0 - np.sqrt(1.0 - t * t))


def seg(x, y, z, a, b, r):
    """到线段 ab 的距离减半径（圆管）"""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ab = b - a
    t = np.clip(((x - a[0]) * ab[0] + (y - a[1]) * ab[1] + (z - a[2]) * ab[2]) / (ab @ ab), 0.0, 1.0)
    return np.sqrt((x - a[0] - t * ab[0]) ** 2 + (y - a[1] - t * ab[1]) ** 2 + (z - a[2] - t * ab[2]) ** 2) - r


def windshield(c, lod):
    """玻璃（两层：前后都看得见）+ 黑色窗框（两根 A 柱和顶梁）"""
    nu, nv = (5, 3) if lod else (16, 10)
    V = []
    for v in np.linspace(0.0, 1.0, nv + 1):
        y = YB + (YT - YB) * v
        for u in np.linspace(0.0, 1.0, nu + 1):
            x = u * ws_x(v)
            V.append([x, y, ws_z(x, y)])
    V = np.array(V)
    N = ck.unit(np.stack([2 * ZC * V[:, 0] / XB ** 2, np.full(len(V), TN), np.ones(len(V))], 1))
    F = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            F += [[a, a + 1, a + nu + 2], [a, a + nu + 2, a + nu + 1]]
    F = np.array(F)
    g = ck.Mesh(V, F, np.full(len(F), MI['glass']), N)
    if (g.fnorm()[0] @ N[F[0, 0]]) < 0:
        F = F[:, ::-1].copy()
    front = ck.Mesh(V + 0.002 * N, F, np.full(len(F), MI['glass']), N)
    back = ck.Mesh(V - 0.002 * N, F[:, ::-1].copy(), np.full(len(F), MI['glass']), -N)
    # 窗框：沿玻璃侧边和顶边的一串圆管
    pts = []
    for v in np.linspace(-0.10, 1.0, 14):
        y = YB + (YT - YB) * v
        x = float(ws_x(max(v, 0.0)))
        pts.append((x, y, ws_z(x, y)))
    for x in np.linspace(float(ws_x(1.0)), -0.03, 8)[1:]:
        pts.append((x, YT, ws_z(x, YT)))

    def frame(x, y, z):
        d = 9.0
        for i in range(len(pts) - 1):
            r = 0.019 if pts[i][1] < YT - 0.01 else 0.017
            d = np.minimum(d, seg(x, y, z, pts[i], pts[i + 1], r))
        return d
    lo = (-0.03, YB - 0.06, ws_z(0.66, YT) - 0.05)
    hi = (XB + 0.04, YT + 0.03, Z0 + 0.05)
    fr = sdf_part(frame, lo, hi, 0.010 if lod else 0.004, 160 if lod else 1600, True, 'gloss')
    return [fr], [], [front, back]


P['extra_parts'] = [windshield]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.25), c.back_dom(0.15)

    def hl(x, y, z):                      # 细长杏仁形大灯，外端沿翼子板往上挑
        return np.maximum(poly(x, y, [(0.44, 0.525), (0.80, 0.555), (0.875, 0.61), (0.84, 0.635), (0.50, 0.585)], 0.015),
                          fd(x, y, z))

    def mouth(x, y, z):                   # 车头圆角梯形大嘴
        return np.maximum(poly(x, y, [(-0.1, 0.20), (0.40, 0.20), (0.47, 0.30), (0.41, 0.43), (-0.1, 0.43)], 0.05),
                          c.front_dom(0.3)(x, y, z))

    def gill(x, y, z):                    # 前翼子板后面的小侧鳃
        return np.maximum(poly(z, y, [(1.00, 0.56), (0.82, 0.565), (0.82, 0.59), (0.99, 0.60)], 0.008), 0.84 - x)

    def gill_frame(x, y, z):
        return np.maximum(poly(z, y, [(1.02, 0.545), (0.80, 0.55), (0.80, 0.605), (1.01, 0.615)], 0.01), 0.84 - x)

    def tl(x, y, z):                      # 车尾两角横向尾灯
        return np.maximum(poly(x, y, [(0.47, 0.70), (0.84, 0.69), (0.89, 0.755), (0.86, 0.805), (0.51, 0.80)], 0.015),
                          bd(x, y, z))

    def lip(x, y, z):
        return np.maximum(y - 0.17, c.front_dom(0.3)(x, y, z))

    def diffuser(x, y, z):
        return np.maximum(y - 0.32, c.back_dom(0.3)(x, y, z))

    def cowl(x, y, z):                    # 风挡根部的黑色密封条
        return np.maximum(np.maximum(np.abs(z - (ws_z(x, YB) + 0.012)) - 0.022, 0.84 - y), x - 0.74)

    def leather(x, y, z):                 # 座舱四壁（包括鼓包前脸）
        return cockpit(x, y, z) - 0.004

    def r_hood(x, y, z):
        return smax(smax(x - 0.62, 0.50 - z, 0.06), z - 1.99, 0.06)

    def r_trunk(x, y, z):                 # 尾箱盖：前沿在鼓包后面，甲板上宽，到车尾立面收进两个尾灯中间，下沿在车牌上面
        xs = 0.45 + 0.17 * ck.sstep(0.78, 0.86, y)
        return smax(smax(x - xs, z + 1.46, 0.05), 0.60 - y, 0.03)

    def strip(x, y, z):                   # 箱盖下沿的镀铬饰条
        return np.maximum(np.maximum(np.abs(y - 0.632) - 0.007, x - 0.30), bd(x, y, z))

    def door_dom(x, y, z, top=0.03, bot=0.22):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.705 - x)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(np.maximum(0.53 - y, 0.44 - z), z - (c.z_front(x, y) - 0.05))),
        (r_trunk, lambda x, y, z: np.maximum(0.55 - y, z + 1.40)),
        (lambda x, y, z: z - (0.20 + 0.20 * (0.90 - y)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - (-0.72 + 0.05 * (0.90 - y)), lambda x, y, z: door_dom(x, y, z)),
    ]
    return dict(
        mid=[(lip, 'gloss'), (diffuser, 'gloss'), (gill_frame, 'chrome'), (cowl, 'gloss'), (strip, 'chrome')],
        hl=dict(f=hl, drl=lambda x, y, z: (0.585 + 0.15 * (x - 0.50) - 0.012) - y,
                proj=[(0.62, 0.564, 0.02), (0.73, 0.577, 0.02)], amber=lambda x, y, z: 0.83 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: x - 0.565]),
        grille=dict(f=mouth, depth=0.04,
                    slats=dict(ys=[0.315], x1=0.43, depth=0.04, out=0.012, t=0.007, mat='chrome')),
        intakes=[dict(f=gill, mat='grille', depth=0.02)],
        post=[(leather, 'leather')],
        seams=seams,
        # 细长条（饰条、密封条）要两边各切一刀，不然整条落在一个三角形里切不出来
        cuts=band(lambda x, y, z: y - 0.632, 0.007, lambda x, y, z: np.maximum(x - 0.30, bd(x, y, z)))
        + band(lambda x, y, z: z - (ws_z(x, YB) + 0.012), 0.022, lambda x, y, z: np.maximum(0.80 - y, x - 0.74))
        + [(lambda x, y, z: x - 0.30, lambda x, y, z: np.maximum(np.abs(y - 0.632) - 0.02, bd(x, y, z)))],
    )
