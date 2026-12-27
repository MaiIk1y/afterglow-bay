# 琥珀：原创四座敞篷旅行车（长 4.95 m、宽 1.97 m、风挡顶约 1.33 m）：长车头、平顺的水平腰线、镀铬腰线一直绕到车尾，
# 浅棕真皮四座座舱，后排后面是收好的软顶（皮罩），宽扁的横条格栅，尾灯中间一条镀铬。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax
from carbody import poly, band
from openkit import ell, Shield

LABEL = '四座敞篷（琥珀）'
L, HW = 4.95, 0.985


def cockpit(x, y, z):
    """座舱开口：四个座位，俯视是圆角矩形，竖直往下挖到地板"""
    return ck.box_sdf(x, y, z, (0.0, 1.08, -0.42), (0.745, 0.785, 0.90), 0.13)


def boot(x, y, z):
    """收起来的软顶：后排后面一条鼓起的皮罩"""
    return smax(ell(x, y, z, (0.0, 0.945, -1.60), (0.80, 0.105, 0.27)), np.abs(z + 1.60) - 0.262, 0.02)


P = dict(
    L=L, HW=HW, axles=(-0.303, 0.314), WR=0.368, TW=0.27, arch_r=0.408,
    seat=[0.39, 0.48, 0.00], open=True, ymax=1.14, view_h=1.0,
    top=[[-2.56, 0.72], [-2.51, 0.84], [-2.46, 0.905], [-2.38, 0.942], [-2.15, 0.965], [-1.7, 0.978], [-1.3, 0.978], [-0.8, 0.966],
         [-0.2, 0.953], [0.4, 0.946], [0.75, 0.940], [1.1, 0.928], [1.45, 0.906], [1.8, 0.873], [2.1, 0.828], [2.28, 0.785], [2.38, 0.735],
         [2.46, 0.66], [2.54, 0.53]],
    crown=[[-2.45, 0.02], [-2.0, 0.0], [-1.4, -0.008], [-0.5, 0.0], [0.5, 0.0], [0.9, -0.018], [1.4, -0.042], [1.9, -0.045], [2.2, -0.03],
           [2.45, -0.01]],
    side=[[0.14, 0.865], [0.20, 0.905], [0.30, 0.930], [0.44, 0.942], [0.58, 0.947], [0.70, 0.945], [0.80, 0.936], [0.88, 0.920],
          [0.94, 0.898], [1.00, 0.865], [1.08, 0.80]],
    flare=(0.022, 0.034), scallop=(0.012, 0.44, 0.09, -1.15, 1.25),
    front=[[0.12, 2.26], [0.17, 2.36], [0.24, 2.425], [0.33, 2.465], [0.44, 2.475], [0.55, 2.470], [0.64, 2.450], [0.71, 2.410],
           [0.77, 2.350], [0.83, 2.255], [0.90, 2.10], [0.98, 1.86], [1.08, 1.5]],
    front_round=(0.20, 0.09, 2.5, 0.3, 0.8),
    back=[[0.14, -2.24], [0.22, -2.35], [0.32, -2.425], [0.46, -2.465], [0.62, -2.475], [0.76, -2.470], [0.86, -2.450], [0.93, -2.415],
          [0.98, -2.35], [1.05, -2.20]],
    back_round=(0.22, 0.07, 2.6, 0.3, 0.9),
    bot=[[-2.475, 0.35], [-2.3, 0.26], [-2.0, 0.185], [-1.7, 0.155], [1.7, 0.155], [2.0, 0.17], [2.3, 0.205], [2.475, 0.265]],
    k_sh=(0.060, 0.034, -2.1, 1.9),
    k_ends=(0.07, 0.06, 0.05),
    add=[(lambda c, x, y, z: boot(x, y, z), 0.018)],
    sub=[(lambda c, x, y, z: cockpit(x, y, z), 0.028)],
    mirror=dict(c=(1.020, 1.035, 0.66), r=(0.090, 0.052, 0.060), arm=((0.915, 0.990, 0.68), (0.08, 0.013, 0.026)), xtrim=0.96),
    handles=[(-0.34, 0.845)], handle_x0=0.80,
    exhaust=dict(pts=[(0.56, 0.265)], r=(0.075, 0.028), shape='rect'),
    plates=dict(front=0.335, rear=0.555, front_off=0.008),
    wipers=dict(z=0.925, items=[(0.22, 0.34), (-0.36, 0.30)], ang=32),
    seats=[dict(x=0.39, z=0.00, y=0.48, w=0.25, back=0.31, head='big', rake=0.27, depth=0.25),
           dict(x=0.36, z=-0.98, y=0.52, w=0.26, back=0.25, head='small', hx=0.36, rake=0.26, depth=0.22)],
    seat_mat='leather',
    dash=dict(ytop=0.925, zr=0.52, zf=0.90, ybot=0.48),
    console=dict(low=(0.46, 0.12, 0.55), stack=(0.68, 0.56, 0.20)),
    steer=dict(c=(0.39, 0.81, 0.42), tilt=0.44, hood=[0.39, 0.915, 0.64]),
    imirror=[0, 1.235, 0.44],
    floor=(0.31, 0.52, -1.24, 0.66),
    cabin=None,
)

WS = Shield(yb=0.930, yt=1.320, z0=0.895, tn=1.30, zc=0.13, xb=0.79, xt=0.70, rc=0.07, mat='chrome', rp=0.021, rt=0.018)
P['extra_parts'] = [WS.part]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.25), c.back_dom(0.16)

    def hl(x, y, z):                      # 水滴形大灯
        return np.maximum(poly(x, y, [(0.55, 0.595), (0.84, 0.615), (0.905, 0.665), (0.885, 0.715), (0.80, 0.725), (0.58, 0.675)], 0.02), fd(x, y, z))

    def grille(x, y, z):                  # 宽扁的六边形格栅
        return np.maximum(poly(x, y, [(-0.1, 0.415), (0.36, 0.415), (0.475, 0.525), (0.41, 0.640), (-0.1, 0.650)], 0.035), c.front_dom(0.2)(x, y, z))

    def lower(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.215), (0.66, 0.225), (0.74, 0.335), (0.62, 0.33), (-0.1, 0.315)], 0.02), c.front_dom(0.3)(x, y, z))

    def tl(x, y, z):                      # 横向的细长尾灯
        return np.maximum(poly(x, y, [(0.40, 0.735), (0.86, 0.725), (0.92, 0.775), (0.89, 0.825), (0.44, 0.80)], 0.014), bd(x, y, z))

    def strip(x, y, z):                   # 尾灯中间的镀铬饰条
        return np.maximum(np.maximum(np.abs(y - 0.768) - 0.009, x - 0.385), bd(x, y, z))

    y_ch = lambda z: TOP(z) - 0.046

    def waist(x, y, z):                   # 镀铬腰线：从风挡根部一直拉到车尾
        return np.maximum(np.maximum(np.abs(y - y_ch(z)) - 0.0085, 0.80 - x), np.abs(z + 0.62) - 1.50)

    def skirt(x, y, z):
        return np.maximum(np.maximum(y - 0.205, 0.80 - x), np.maximum(c.AXR + 0.41 - z, z - (c.AXF - 0.41)))

    def apron(x, y, z):
        return np.maximum(y - (0.235 + 0.10 * ck.sstep(0.86, 0.70, x)), c.back_dom(0.3)(x, y, z))

    def cowl(x, y, z):                    # 风挡根部的黑色密封条
        return np.maximum(np.maximum(np.abs(z - (WS.z(x, WS.yb) + 0.014)) - 0.024, 0.90 - y), x - 0.80)

    def leather(x, y, z):                 # 座舱四壁
        return cockpit(x, y, z) - 0.004

    def cover(x, y, z):                   # 软顶皮罩
        return np.maximum(boot(x, y, z) - 0.006, (TOP(z) + 0.004) - y)

    def r_hood(x, y, z):
        return smax(smax(x - 0.74, 0.97 - z, 0.06), z - 2.33, 0.06)

    def r_trunk(x, y, z):
        xs = 0.50 + 0.16 * ck.sstep(0.80, 0.90, y)
        return smax(smax(x - xs, z + 1.93, 0.05), 0.70 - y, 0.03)

    def door_dom(x, y, z, top=0.03, bot=0.24):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.76 - x)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(np.maximum(0.70 - y, 0.90 - z), z - (c.z_front(x, y) - 0.05))),
        (r_trunk, lambda x, y, z: np.maximum(0.64 - y, z + 1.86)),
        (lambda x, y, z: z - (0.72 + 0.10 * (0.95 - y)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - (-0.52 + 0.05 * (0.95 - y)), lambda x, y, z: door_dom(x, y, z)),
    ]
    return dict(
        mid=[(skirt, 'gloss'), (apron, 'gloss'), (cowl, 'gloss'), (strip, 'chrome'), (waist, 'chrome')],
        hl=dict(f=hl, drl=lambda x, y, z: (0.690 + 0.16 * (x - 0.58) - 0.014) - y,
                proj=[(0.70, 0.652, 0.026), (0.81, 0.664, 0.026)], amber=lambda x, y, z: 0.862 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: x - 0.505]),
        grille=dict(f=grille, depth=0.04, surround=0.020, smat='chrome',
                    slats=dict(ys=[0.460, 0.496, 0.532, 0.568, 0.604], x1=lambda y: 0.44 - 0.75 * np.abs(y - 0.525), depth=0.04, out=0.018, t=0.0055, mat='chrome')),
        intakes=[dict(f=lower, mat='grille', depth=0.03)],
        post=[(leather, 'leather'), (cover, 'leather')],
        seams=seams,
        cuts=band(lambda x, y, z: y - 0.768, 0.009, lambda x, y, z: np.maximum(x - 0.40, bd(x, y, z)))
        + band(lambda x, y, z: y - y_ch(z), 0.0085, lambda x, y, z: np.maximum(0.78 - x, np.abs(z + 0.62) - 1.52))
        + band(lambda x, y, z: z - (WS.z(x, WS.yb) + 0.014), 0.024, lambda x, y, z: np.maximum(0.86 - y, x - 0.80)),
    )
