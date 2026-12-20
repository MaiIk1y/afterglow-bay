# 小石子：原创五门两厢小车（长 3.9 m、宽 1.76 m）。坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
from carkit import smax, smin
from carbody import poly, line, circ

LABEL = '两厢车（小石子）'
L, HW = 3.9, 0.88

P = dict(
    L=L, HW=HW, axles=(-0.341, 0.308), WR=0.31, TW=0.20,
    seat=[0.34, 0.55, -0.04],
    # 下车身：顶面中线（车尾 -> 车头）、横向拱起、侧面半宽（随高度）、车头 / 车尾轮廓、底面
    top=[[-1.95, 0.94], [-1.92, 0.99], [-1.88, 1.02], [-1.75, 1.04], [-1.4, 1.035], [-0.8, 1.012], [0.0, 0.985], [0.6, 0.968],
         [0.95, 0.955], [1.10, 0.940], [1.30, 0.910], [1.50, 0.868], [1.68, 0.822], [1.82, 0.775], [1.92, 0.730], [1.95, 0.70]],
    crown=[[-1.95, 0.02], [-1.6, 0.016], [0.8, 0.016], [1.1, 0.03], [1.95, 0.03]],
    side=[[0.15, 0.80], [0.20, 0.822], [0.28, 0.845], [0.40, 0.860], [0.55, 0.867], [0.68, 0.868], [0.78, 0.864],
          [0.86, 0.857], [0.90, 0.850], [0.95, 0.838], [1.02, 0.82], [1.10, 0.80]],
    flare=(0.010, 0.012),
    front=[[0.18, 1.855], [0.22, 1.895], [0.28, 1.925], [0.36, 1.945], [0.46, 1.950], [0.56, 1.945], [0.64, 1.932],
           [0.70, 1.912], [0.74, 1.89], [0.77, 1.86]],
    front_round=(0.16, 0.10, 2.8, 0.2, 0.75),
    back=[[0.26, -1.865], [0.30, -1.900], [0.36, -1.928], [0.45, -1.945], [0.55, -1.950], [0.70, -1.948], [0.82, -1.940],
          [0.90, -1.930], [0.96, -1.915], [1.02, -1.895], [1.06, -1.875]],
    back_round=(0.14, 0.06, 2.6, 0.3, 1.0),
    bot=[[-1.95, 0.36], [-1.80, 0.30], [-1.60, 0.235], [-1.40, 0.18], [1.40, 0.17], [1.60, 0.19], [1.80, 0.215], [1.95, 0.24]],
    k_sh=(0.05, 0.02, -1.88, 1.1),
    k_ends=(0.06, 0.05, 0.05),
    # 玻璃舱：车顶中线（含风挡、后窗）、车顶拱起、窗台处半宽、侧窗内倾
    roof=[[-1.95, 0.80], [-1.92, 0.94], [-1.88, 1.00], [-1.84, 1.08], [-1.78, 1.19], [-1.71, 1.30], [-1.65, 1.370], [-1.59, 1.408], [-1.50, 1.428],
          [-1.2, 1.452], [-0.7, 1.474], [-0.2, 1.484], [0.15, 1.478], [0.32, 1.455], [0.45, 1.41], [0.62, 1.31], [0.80, 1.18],
          [0.97, 1.04], [1.08, 0.96], [1.20, 0.86]],
    crown_gh=[[-1.9, 0.02], [-1.6, 0.03], [-0.6, 0.05], [0.2, 0.05], [0.6, 0.03], [1.2, 0.03]],
    xbelt=[[-1.92, 0.72], [-1.80, 0.765], [-1.6, 0.788], [-1.2, 0.795], [0.0, 0.795], [0.6, 0.785], [0.95, 0.76], [1.1, 0.70]],
    tumble=0.40, gh_w=0.62, gh_z=(-0.39, 1.54), gh_floor=0.80, gh_floor_rel=0.035, gh_back_clip=(1.0, 0.004, 0.035),
    ws_shift=(0.05, 0.25, 0.65, 0.08, -1.35, -1.75, 0.8),
    # 小部件
    mirror=dict(c=(0.95, 1.035, 0.70), r=(0.105, 0.06, 0.07), arm=((0.83, 1.01, 0.705), (0.06, 0.02, 0.028))),
    handles=[(-0.14, 0.893), (-1.06, 0.925)],
    exhaust=dict(pts=[(-0.48, 0.30)], r=0.03, mirror=False),
    plates=dict(front=0.42, rear=0.79),
    wipers=dict(z=1.0, items=[(0.20, 0.30), (-0.36, 0.25)], ang=33),
    # 内饰
    seats=[dict(x=0.34, z=-0.04, y=0.55, w=0.235, back=0.30, head='big'),
           dict(x=0.34, z=-0.92, y=0.57, w=0.34, back=0.25, head='small', hx=0.38)],
    dash=dict(ytop=0.95, zr=0.55, zf=1.15, ybot=0.45),
    console=dict(low=(0.48, 0.15, 0.5), stack=(0.60, 0.65, 0.24)),
    steer=dict(c=(0.34, 0.92, 0.39), tilt=0.45, hood=[0.34, 0.94, 0.61]),
    imirror=[0, 1.28, 0.46],
    floor=(0.385, 1.0, -1.80, 0.80),
    quads=[([0, 1.0, -1.22], [0.78, 1.0, -1.22], [0.78, 1.0, -1.80], [0, 1.0, -1.80], [0, 1, 0], 'dash')],
    cabin=(-1.85, 1.02, 0.36),
)


def spoiler(c, x, y, z):
    """车顶尾翼：顺着车顶往后伸出一截，跟着车顶横向拱起"""
    yy = y + c.CROWN_GH(z) * (x / c.P['gh_w']) ** 2
    d = poly(z, yy, [(-1.46, 1.446), (-1.725, 1.418), (-1.735, 1.392), (-1.56, 1.40)], 0.012)
    return smax(d, x - 0.57, 0.03)


P['add'] = [(spoiler, 0.025)]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.12), c.back_dom(0.15)

    def dlo(x, y, z):                     # 侧窗整体开口（含黑框）
        a = (TOP(z) + 0.024) - y
        b = 0.045 - (c.y_roof(x, z) - y)
        r = (-1.55 + 0.47 * (y - 1.04)) - z
        return smax(smax(smax(a, b, 0.03), r, 0.05), 0.5 - x, 0.01)

    z_bp = lambda y: -0.33 + 0.08 * (y - 1.0)

    def ws(x, y, z):
        d = smax((0.44 - 0.05 * (x / 0.6) ** 2) - z, 0.985 - y, 0.03)
        d = smax(d, x - (c.x_gh(y, z) - 0.065), 0.04)
        return smax(d, 0.2 - z, 0.01)

    def rw(x, y, z):
        d = smax(1.075 - y, y - (1.345 - 0.05 * (x / 0.6) ** 2), 0.03)
        d = smax(d, x - (c.x_gh(y, z) - 0.085), 0.05)
        return smax(d, z + 1.5, 0.01)

    def hl(x, y, z):
        return np.maximum(poly(x, y, [(0.36, 0.695), (0.79, 0.725), (0.80, 0.785), (0.40, 0.765)], 0.015), fd(x, y, z))

    def tl(x, y, z):
        back = np.maximum(poly(x, y, [(0.46, 0.885), (0.87, 0.875), (0.87, 0.995), (0.48, 1.005)], 0.015), bd(x, y, z))
        side = np.maximum(poly(z, y, [(-1.97, 0.875), (-1.80, 0.888), (-1.80, 0.982), (-1.97, 0.995)], 0.012), 0.80 - x)
        return np.minimum(back, side)

    def grille(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.30), (0.40, 0.31), (0.47, 0.56), (-0.1, 0.575)], 0.03), c.front_dom(0.15)(x, y, z))

    def slot(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.655), (0.30, 0.665), (0.33, 0.70), (-0.1, 0.708)], 0.01), fd(x, y, z))

    def fogp(x, y, z):
        return np.maximum(poly(x, y, [(0.60, 0.26), (0.77, 0.27), (0.79, 0.40), (0.62, 0.40)], 0.02), c.front_dom(0.25)(x, y, z))

    def fog(x, y, z):
        return np.maximum(circ(x, y, (0.70, 0.33), 0.03), c.front_dom(0.25)(x, y, z))

    def door_dom(x, y, z, top=0.03, bot=0.235):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.72 - x)

    def r_hood(x, y, z):
        return smax(smax(x - 0.70, 1.02 - z, 0.05), 0.79 - y, 0.03)

    def r_gate(x, y, z):                  # 尾门（上沿在车顶、尾翼前面；两边在窗台以上沿着 D 柱的后表面走）
        xs = np.minimum(0.70, c.x_gh(y, z) - 0.06)
        return smax(smax(x - xs, z + 1.47, 0.04), 0.62 - y, 0.03)

    def r_rdoor(x, y, z):
        return smax(-1.27 - z, c.ARCH_R + 0.04 - np.hypot(z - c.AXR, y - c.ARCH_Y), 0.02)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(0.68 - y, 0.92 - z)),
        (r_gate, lambda x, y, z: np.maximum(0.50 - y, z + 1.30)),
        (lambda x, y, z: z - (0.80 - 0.03 * (y - 0.26)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - z_bp(y), lambda x, y, z: door_dom(x, y, z)),
        (r_rdoor, lambda x, y, z: np.maximum(door_dom(x, y, z), np.abs(z + 1.10) - 0.40)),
        (lambda x, y, z: y - 0.25, lambda x, y, z: np.maximum(0.78 - x, np.maximum(c.AXR + 0.36 - z, z - (c.AXF - 0.36)))),
        (lambda x, y, z: z - (1.66 + 1.0 * (y - 0.60)), lambda x, y, z: np.maximum(np.maximum(0.50 - y, y - 0.75), 0.62 - x)),
        (lambda x, y, z: z + 1.74, lambda x, y, z: np.maximum(np.maximum(0.36 - y, y - 0.62), 0.66 - x)),
    ]
    trims = [
        (lambda x, y, z: y - 0.20, lambda x, y, z: np.maximum(0.76 - x, np.abs(z + 0.065) - 0.86)),
        (lambda x, y, z: y - 0.215, lambda x, y, z: 1.6 - z),
        (lambda x, y, z: y - 0.34, lambda x, y, z: z + 1.75),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.72 - x, np.abs(z + 0.25) - 1.05))
    return dict(
        dlo=dlo, pillars=[(lambda x, y, z: z - z_bp(y), 0.042)],
        ws=ws, ws_frit=0.03, rw=rw, rw_frit=0.025,
        hl=dict(f=hl, drl=lambda x, y, z: (0.765 + 0.05 * (x - 0.40) - 0.018) - y,
                proj=[(0.50, 0.729, 0.021), (0.62, 0.735, 0.021)], amber=lambda x, y, z: 0.735 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: y - 0.915, lambda x, y, z: x - 0.62]),
        grille=dict(f=grille, depth=0.025, slats=dict(ys=[0.37, 0.42, 0.47, 0.52], x1=lambda y: 0.39 + (y - 0.31) * 0.28 - 0.02)),
        intakes=[dict(f=slot, mat='gloss', depth=0.006, wall='gloss')],
        fogpanel=[fogp], fog=[fog],
        seams=seams, trims=trims, cuts=[belt], lod_cuts=[belt],
    )
