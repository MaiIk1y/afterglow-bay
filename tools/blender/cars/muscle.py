# 雷蹄：原创双门肌肉车（长 4.9 m、宽 1.98 m），长引擎盖、溜背、鸭尾、引擎盖进气口和双条纹。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
from carkit import smax, smin, sstep
from carbody import poly, circ

LABEL = '肌肉车（雷蹄）'
L, HW = 4.9, 0.99

P = dict(
    L=L, HW=HW, axles=(-0.30, 0.31), WR=0.35, TW=0.27,
    seat=[0.40, 0.48, -0.30],
    # 下车身
    top=[[-2.45, 0.90], [-2.43, 0.985], [-2.40, 1.005], [-2.30, 0.998], [-2.0, 0.99], [-1.6, 0.985], [-1.0, 0.975],
         [-0.4, 0.970], [0.3, 0.965], [0.8, 0.958], [1.2, 0.948], [1.6, 0.932], [1.95, 0.912], [2.2, 0.892], [2.35, 0.872],
         [2.42, 0.85], [2.45, 0.80]],
    crown=[[-2.45, 0.03], [-1.8, 0.025], [0.5, 0.02], [0.8, 0.04], [2.45, 0.045]],
    side=[[0.17, 0.925], [0.24, 0.952], [0.33, 0.968], [0.45, 0.976], [0.60, 0.978], [0.72, 0.976], [0.82, 0.970],
          [0.90, 0.958], [0.96, 0.940], [1.01, 0.915]],
    flare=(0.010, 0.030), flare_band=(0.40, 0.55, 0.85, 0.97),
    front=[[0.27, 2.30], [0.32, 2.38], [0.40, 2.42], [0.50, 2.437], [0.62, 2.443], [0.74, 2.448], [0.82, 2.45],
           [0.86, 2.44], [0.88, 2.425], [0.90, 2.40]],
    front_round=(0.14, 0.06, 3.2, 0.4, 0.9),
    back=[[0.34, -2.36], [0.40, -2.41], [0.50, -2.44], [0.62, -2.45], [0.75, -2.45], [0.86, -2.448], [0.94, -2.44],
          [0.99, -2.425], [1.01, -2.40]],
    back_round=(0.13, 0.05, 3.2, 0.4, 1.0),
    bot=[[-2.45, 0.34], [-2.3, 0.27], [-2.1, 0.20], [-1.8, 0.16], [1.8, 0.15], [2.1, 0.17], [2.3, 0.21], [2.45, 0.27]],
    k_sh=(0.05, 0.025, -2.2, 1.2),
    k_ends=(0.05, 0.04, 0.05),
    # 玻璃舱：溜背
    roof=[[-2.05, 0.90], [-1.85, 0.98], [-1.72, 1.025], [-1.55, 1.09], [-1.35, 1.165], [-1.15, 1.235], [-0.95, 1.29],
          [-0.75, 1.325], [-0.50, 1.348], [-0.25, 1.352], [-0.08, 1.34], [0.05, 1.305], [0.18, 1.245], [0.32, 1.16],
          [0.45, 1.065], [0.52, 1.0], [0.60, 0.93]],
    crown_gh=[[-1.9, 0.03], [-1.2, 0.05], [-0.4, 0.06], [0.2, 0.05], [0.6, 0.03]],
    xbelt=[[-1.95, 0.60], [-1.75, 0.70], [-1.4, 0.76], [-0.8, 0.79], [-0.2, 0.795], [0.3, 0.785], [0.55, 0.76], [0.7, 0.70]],
    tumble=0.45, gh_w=0.62, gh_yref=0.98, gh_z=(-0.625, 1.375), gh_floor=0.80, gh_floor_rel=0.03,
    ws_shift=(0.07, -0.10, 0.45, 0.10, -0.90, -1.60, 0.75),
    # 小部件
    mirror=dict(c=(1.04, 1.04, 0.42), r=(0.11, 0.058, 0.072), arm=((0.895, 1.01, 0.43), (0.08, 0.02, 0.028))),
    handles=[(-0.38, 0.905)],
    exhaust=dict(pts=[(0.50, 0.37), (0.62, 0.37)], r=0.04),
    plates=dict(front=0.635, rear=0.64, front_off=0.006),
    wipers=dict(z=0.56, items=[(0.20, 0.34), (-0.40, 0.30)], ang=27),
    # 内饰（2+2）
    seats=[dict(x=0.40, z=-0.30, y=0.48, w=0.25, back=0.31, head='big', rake=0.32),
           dict(x=0.38, z=-1.05, y=0.50, w=0.30, back=0.24, head='small', hx=0.40, rake=0.35)],
    dash=dict(ytop=0.97, zr=0.30, zf=0.75, ybot=0.45),
    console=dict(low=(0.58, -0.10, 0.45), stack=(0.72, 0.40, 0.22)),
    steer=dict(c=(0.40, 0.86, 0.12), tilt=0.40, hood=[0.40, 0.96, 0.36]),
    imirror=[0, 1.25, -0.06],
    floor=(0.30, 0.70, -1.85, 0.86),
    quads=[([0, 0.98, -1.30], [0.78, 0.98, -1.30], [0.78, 0.98, -1.70], [0, 0.98, -1.70], [0, 1, 0], 'dash')],
    cabin=(-1.75, 0.62, 0.30),
)


def bulge(c, x, y, z):
    """引擎盖中间隆起的一块"""
    d = y - (c.y_top(x, z) + 0.022)
    d = smax(smax(d, x - 0.34, 0.05), 0.60 - y, 0.02)      # 下面封住（只在引擎盖那一层）
    return smax(smax(d, z - 2.22, 0.08), 0.70 - z, 0.12)


def scoop(c, x, y, z):
    """引擎盖进气口：后面顺进引擎盖，前面是开口"""
    h = y - (c.y_top(0.0 * x, z) + 0.022)
    d = poly(z, h, [(0.92, -0.05), (1.44, -0.05), (1.44, 0.070), (1.40, 0.075), (0.92, 0.0)], 0.01)
    return smax(d, x - 0.25, 0.02)


P['add'] = [(bulge, 0.05), (scoop, 0.03)]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.10), c.back_dom(0.12)

    def dlo(x, y, z):                     # 侧窗（无框车门窗 + 后三角窗）
        a = (TOP(z) + 0.02) - y
        b = 0.045 - (c.y_roof(x, z) - y)
        r = (-1.25 + 1.43 * (y - 1.0)) - z
        return smax(smax(smax(a, b, 0.03), r, 0.06), 0.55 - x, 0.01)

    z_q = lambda y: -0.62 + 0.15 * (y - 1.0)          # 门窗和后三角窗的分隔

    def ws(x, y, z):
        d = smax((-0.04 - 0.05 * (x / 0.6) ** 2) - z, 0.995 - y, 0.03)
        return smax(d, x - (c.x_gh(y, z) - 0.065), 0.04)

    def rw(x, y, z):
        d = smax(1.045 - y, y - (1.315 - 0.03 * (x / 0.6) ** 2), 0.03)
        d = smax(d, x - (c.x_gh(y, z) - 0.09), 0.05)
        return smax(d, z + 0.85, 0.01)

    def hl(x, y, z):                      # 方灯框，里面两个圆灯
        return np.maximum(poly(x, y, [(0.58, 0.725), (0.90, 0.725), (0.92, 0.835), (0.60, 0.84)], 0.015), fd(x, y, z))

    def grille(x, y, z):                  # 和大灯连成一整条的黑色格栅
        return np.maximum(poly(x, y, [(-0.1, 0.71), (0.57, 0.715), (0.59, 0.845), (-0.1, 0.85)], 0.012), fd(x, y, z))

    def mouth(x, y, z):                   # 下面的大进气口
        return np.maximum(poly(x, y, [(-0.1, 0.40), (0.62, 0.41), (0.66, 0.555), (-0.1, 0.56)], 0.03), c.front_dom(0.2)(x, y, z))

    def splitter(x, y, z):
        return np.maximum(y - 0.355, c.front_dom(0.25)(x, y, z))

    def tpanel(x, y, z):                  # 车尾整条黑色灯板
        return np.maximum(poly(x, y, [(-0.1, 0.78), (0.935, 0.78), (0.935, 0.945), (-0.1, 0.945)], 0.01), c.back_dom(0.10)(x, y, z))

    def tl(x, y, z):
        return np.maximum(poly(x, y, [(0.55, 0.80), (0.925, 0.80), (0.925, 0.925), (0.55, 0.925)], 0.012), bd(x, y, z))

    def diffuser(x, y, z):
        return np.maximum(y - 0.42, c.back_dom(0.25)(x, y, z))

    def vent(x, y, z):                    # 后轮前面的装饰侧进气口
        return np.maximum(poly(z, y, [(-0.74, 0.625), (-0.98, 0.60), (-0.98, 0.70), (-0.80, 0.695)], 0.012), 0.90 - x)

    def scoop_open(x, y, z):              # 引擎盖进气口的开口
        h = y - (c.y_top(0.0 * x, z) + 0.022)
        return np.maximum(np.maximum(np.abs(x) - 0.215, 1.405 - z), 0.012 - h)

    def stripe(x, y, z):                  # 两条贯穿车顶的白色条纹
        return np.maximum(np.abs(x - 0.155) - 0.075, (c.y_top(x, z) - 0.045) - y)

    def r_hood(x, y, z):
        return smax(smax(x - 0.84, 0.62 - z, 0.06), 0.865 - y, 0.03)

    def r_trunk(x, y, z):
        return smax(smax(x - 0.80, z + 1.80, 0.05), 0.955 - y, 0.03)

    def door_dom(x, y, z, top=0.03, bot=0.25):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.78 - x)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(0.78 - y, 0.55 - z)),
        (r_trunk, lambda x, y, z: np.maximum(0.88 - y, z + 1.72)),
        (lambda x, y, z: z - (1.05 - 0.04 * (y - 0.3)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - (-0.58 + 0.10 * (y - 0.5)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: y - 0.26, lambda x, y, z: np.maximum(0.80 - x, np.maximum(c.AXR + 0.42 - z, z - (c.AXF - 0.42)))),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.78 - x, np.abs(z + 0.3) - 1.4))
    return dict(
        mid=[(stripe, 'stripe'), (tpanel, 'gloss'), (splitter, 'gloss'), (diffuser, 'gloss'), (vent, 'gloss')],
        dlo=dlo, pillars=[(lambda x, y, z: z - z_q(y), 0.018)], dlo_frame=0.012,
        ws=ws, ws_frit=0.03, rw=rw, rw_frit=0.028,
        hl=dict(f=hl, drl=lambda x, y, z: y - 0.742, proj=[(0.675, 0.782, 0.036), (0.825, 0.782, 0.036)],
                amber=lambda x, y, z: 0.885 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: x - 0.615], bar=(0.862, 0.008, lambda x, y, z: np.maximum(x - 0.53, c.back_dom(0.10)(x, y, z)))),
        grille=dict(f=grille, depth=0.03, slats=dict(ys=[0.75, 0.78, 0.81], x1=0.55)),
        intakes=[dict(f=mouth, mat='grille', depth=0.035)],
        last=[(scoop_open, 'grille')],
        seams=seams, cuts=[belt], lod_cuts=[belt],
    )
