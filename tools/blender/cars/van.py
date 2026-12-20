# 货运厢车：原创大号厢式货车（长 5.4 m、宽 2.05 m、高约 2.3 m），短斜车头、高顶货厢、侧滑门、后对开门带小窗。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax, smin
from carbody import poly, circ, MI

LABEL = '厢车（货运厢车）'
L, HW = 5.4, 1.025

P = dict(
    L=L, HW=HW, axles=(-0.30, 0.34), WR=0.36, TW=0.24, arch_r=0.44,
    seat=[0.46, 1.05, 1.00], view_h=1.45, under_y=0.45, max_edge=0.45,
    view_far=dict(front=1.75, rear=1.75, f34=1.15, r34=1.15, side=1.08),
    # 下车身：顶面中线（车尾 -> 车头，货厢段就是窗台线）、横向拱起、侧面半宽（随高度）、车头 / 车尾轮廓、底面
    top=[[-2.66, 1.30], [-2.64, 1.325], [-2.60, 1.335], [1.70, 1.34], [1.90, 1.355], [2.00, 1.36], [2.15, 1.335],
         [2.30, 1.295], [2.42, 1.25], [2.52, 1.20], [2.60, 1.145], [2.66, 1.075], [2.70, 0.98]],
    crown=[[-2.66, 0.01], [1.80, 0.01], [2.05, 0.035], [2.70, 0.045]],
    side=[[0.36, 0.975], [0.42, 0.995], [0.50, 1.008], [0.65, 1.018], [0.90, 1.024], [1.15, 1.025], [1.30, 1.022],
          [1.38, 1.015]],
    flare=(0.010, 0.010), flare_band=(0.40, 0.55, 0.95, 1.10),
    front=[[0.36, 2.60], [0.40, 2.66], [0.46, 2.69], [0.55, 2.70], [0.68, 2.70], [0.72, 2.69], [0.76, 2.672],
           [0.90, 2.668], [1.00, 2.662], [1.05, 2.652], [1.09, 2.635], [1.12, 2.61]],
    front_round=(0.15, 0.05, 2.4, 0.6, 1.1),
    back=[[0.40, -2.60], [0.46, -2.645], [0.55, -2.66], [1.40, -2.66]],
    back_round=(0.05, 0.0, 4.0, 0.6, 1.3),
    bot=[[-2.66, 0.50], [-2.58, 0.44], [-2.40, 0.40], [-2.10, 0.37], [2.10, 0.37], [2.40, 0.37], [2.60, 0.38],
         [2.70, 0.42]],
    k_sh=(0.04, 0.02, -2.6, 1.95),
    k_ends=(0.06, 0.035, 0.04),
    # 上半截（货厢上部 + 驾驶室）：车顶中线（含风挡）、车顶拱起、窗台处半宽、侧面内倾
    roof=[[-2.72, 2.00], [-2.68, 2.20], [-2.65, 2.245], [-2.60, 2.27], [-2.45, 2.282], [-1.5, 2.285], [0.8, 2.285],
          [1.15, 2.278], [1.28, 2.258], [1.37, 2.22], [1.44, 2.155], [1.58, 1.975], [1.76, 1.745], [1.92, 1.535],
          [2.02, 1.40], [2.10, 1.29]],
    crown_gh=[[-2.7, 0.035], [1.0, 0.035], [1.4, 0.03], [2.1, 0.03]],
    xbelt=[[-2.70, 1.022], [1.30, 1.022], [1.60, 1.015], [1.85, 1.0], [2.05, 0.975], [2.15, 0.955]],
    tumble=0.06, gh_w=0.85, gh_yref=1.32, gh_z=(-0.32, 2.40), gh_floor=1.25, gh_floor_rel=0.035,
    gh_back_clip=(1.30, 0.0, 0.03), k_gh=0.07,
    ws_shift=(0.05, 1.0, 1.6, 0.0, -5.0, -4.9, 0.9),
    # 小部件
    mirror=dict(c=(1.20, 1.63, 1.84), r=(0.085, 0.17, 0.075), arm=((1.08, 1.50, 1.86), (0.09, 0.022, 0.03)), mat='trim'),
    handles=[(1.06, 1.22), (0.74, 1.12)],
    handle_mat='trim',
    exhaust=dict(pts=[(0.58, 0.47)], r=0.035, mirror=False),
    plates=dict(front=0.63, rear=0.78, front_off=0.006, rear_off=0.004),
    wipers=dict(z=2.07, items=[(0.30, 0.46), (-0.44, 0.40)], ang=49),
    # 内饰（两个前座，座椅下面有底座；座椅后面是隔板）
    seats=[dict(x=0.46, z=1.00, y=1.05, w=0.25, back=0.33, head='big', rake=0.18)],
    dash=dict(ytop=1.40, zr=1.56, zf=2.02, ybot=0.95),
    console=dict(low=(0.95, 1.12, 0.25), stack=(1.22, 1.70, 0.18)),
    steer=dict(c=(0.46, 1.38, 1.52), tilt=0.70, hood=[0.46, 1.43, 1.72]),
    imirror=[0, 2.02, 1.48],
    floor=(0.74, -2.60, 1.95, 0.96),
    quads=[([0, 0.74, 0.56], [0.97, 0.74, 0.56], [0.93, 2.20, 0.56], [0, 2.20, 0.56], [0, 0, 1], 'dash'),
           ([0, 0.74, 0.555], [0, 2.20, 0.555], [0.93, 2.20, 0.555], [0.97, 0.74, 0.555], [0, 0, -1], 'dash')],
    cabin=(-2.64, 2.02, 0.70),
)


def bumper(c, x, y, z):
    """后保险杠（带踏步）"""
    return ck.box_sdf(x, y, z, (0.0, 0.53, -2.64), (0.99, 0.09, 0.07), 0.02)


def pedestal(c, lod):
    """座椅底座、后门把手"""
    if lod:
        return [], []
    zh = float(c.surf_z(0.14, 1.22, front=False)[0])
    return [ck.box_mesh([0.46, 0.83, 1.04], [0.21, 0.09, 0.21], MI['dash']),
            ck.box_mesh([0.14, 1.22, zh - 0.006], [0.07, 0.02, 0.01], MI['trim'])], []


P['add'] = [(bumper, 0.01)]
P['extra_parts'] = [pedestal]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.12), c.back_dom(0.06)

    def dlo(x, y, z):                     # 驾驶室门窗：下沿在窗台、前沿顺着 A 柱、上沿水平
        a = (TOP(z) + 0.03) - y
        b = 0.075 - (c.y_roof(x, z) - y)
        d = smax(smax(a, b, 0.03), y - 2.0, 0.04)
        d = smax(d, 0.98 - z, 0.04)
        return smax(d, 0.75 - x, 0.01)

    def ws(x, y, z):
        d = smax(1.40 - y, y - 2.125, 0.03)
        d = smax(d, 1.25 - z, 0.03)
        return smax(d, x - (c.x_gh(y, z) - 0.075), 0.04)

    def rw(x, y, z):                      # 后门上的两块小窗
        d = smax(1.50 - y, y - 2.02, 0.02)
        d = smax(d, smax(x - 0.80, 0.055 - x, 0.02), 0.02)
        return smax(d, z + 2.55, 0.01)

    def hl(x, y, z):
        return np.maximum(poly(x, y, [(0.53, 0.94), (0.955, 0.925), (0.985, 1.07), (0.62, 1.135)], 0.015), fd(x, y, z))

    def grille(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.78), (0.50, 0.78), (0.52, 1.045), (-0.1, 1.055)], 0.025), c.front_dom(0.12)(x, y, z))

    def lower(x, y, z):                   # 保险杠下面的进气口
        return np.maximum(poly(x, y, [(-0.1, 0.44), (0.56, 0.445), (0.58, 0.545), (-0.1, 0.55)], 0.015), c.front_dom(0.2)(x, y, z))

    def fog(x, y, z):
        return np.maximum(circ(x, y, (0.80, 0.50), 0.036), c.front_dom(0.25)(x, y, z))

    def tl(x, y, z):                      # 竖条尾灯（后角柱上）
        return np.maximum(poly(x, y, [(0.885, 0.70), (1.0, 0.70), (1.0, 1.34), (0.885, 1.34)], 0.012), bd(x, y, z))

    def clad(x, y, z):                    # 轮拱、侧裙和前后保险杠的黑色护板
        side = np.minimum(c.arch_dist(y, z) - (c.ARCH_R + 0.075), y - 0.47)
        side = np.maximum(side, 0.86 - x)
        fb = np.maximum(y - 0.72, 2.33 - z)
        rb = np.maximum(y - 0.635, z + 2.52)
        return np.minimum(np.minimum(side, fb), rb)

    def track(x, y, z):                   # 滑门导轨
        return np.maximum(np.maximum(np.abs(y - 1.315) - 0.011, np.abs(z + 1.165) - 0.685), 0.90 - x)

    def r_hood(x, y, z):
        return smax(smax(x - 0.93, 2.10 - z, 0.06), 1.135 - y, 0.03)

    def r_fdoor(x, y, z):                 # 前门：前沿竖直，下沿绕开前轮拱
        fa = (c.ARCH_R + 0.095) - np.hypot(z - c.AXF, y - c.ARCH_Y)
        return smax(smax(z - (1.945 - 0.02 * (y - 0.9)), fa, 0.02), 0.47 - y, 0.02)

    def r_dtop(x, y, z):                  # 前门上沿：水平段 + 顺着 A 柱
        return smax(y - 2.035, 0.05 - (c.y_roof(x, z) - y), 0.02)

    def r_slide(x, y, z):                 # 侧滑门
        return smax(smax(z - 0.86, -0.48 - z, 0.03), smax(y - 2.035, 0.47 - y, 0.03), 0.03)

    side_dom = lambda x, y, z: 0.85 - x
    rear_dom = lambda x, y, z: np.maximum(np.maximum(0.66 - y, y - 2.13), bd(x, y, z))
    seams = [
        (r_hood, lambda x, y, z: np.maximum(1.04 - y, 2.02 - z)),
        (r_fdoor, lambda x, y, z: np.maximum(np.maximum(side_dom(x, y, z), 0.50 - y), np.maximum(y - (TOP(z) + 0.01), 0.98 - z))),
        (lambda x, y, z: z - 0.92, lambda x, y, z: np.maximum(np.maximum(side_dom(x, y, z), 0.50 - y), y - 2.035)),
        (r_dtop, lambda x, y, z: np.maximum(np.maximum(0.60 - x, (TOP(z) + 0.0) - y), np.maximum(0.90 - z, z - 2.12))),
        (r_slide, lambda x, y, z: np.maximum(0.60 - x, 0.50 - y)),
        (lambda x, y, z: x, rear_dom),
        (lambda x, y, z: x - 0.875, rear_dom),
        (lambda x, y, z: y - 2.14, lambda x, y, z: np.maximum(x - 0.875, bd(x, y, z))),
        (lambda x, y, z: y - 0.655, lambda x, y, z: np.maximum(x - 0.875, bd(x, y, z))),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.85 - x, np.abs(z - 1.50) - 0.65))
    return dict(
        pre=[(clad, 'trim')], mid=[(track, 'trim')],
        dlo=dlo, pillars=[],
        ws=ws, ws_frit=0.035, rw=rw, rw_frit=0.025,
        hl=dict(f=hl, drl=lambda x, y, z: (1.135 - 0.178 * (x - 0.62) - 0.022) - y,
                proj=[(0.66, 1.03, 0.034), (0.80, 1.015, 0.034)], amber=lambda x, y, z: 0.90 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: y - 0.85],
                bar=(2.20, 0.012, lambda x, y, z: np.maximum(np.abs(x) - 0.16, bd(x, y, z)))),
        grille=dict(f=grille, depth=0.03, surround=0,
                    slats=dict(ys=[0.87, 0.96], x1=0.49, t=0.012, mat='steel')),
        intakes=[dict(f=lower, mat='grille', depth=0.02)],
        fogpanel=[], fog=[fog],
        seams=seams, cuts=[belt], lod_cuts=[belt],
    )
