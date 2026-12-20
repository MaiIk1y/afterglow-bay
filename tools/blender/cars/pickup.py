# 骡子：原创双排座皮卡（长 5.2 m、宽 2.0 m），开放式货斗带黑色内衬、方正前脸、竖条尾灯、后保险杠踏板。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
from carkit import smax, smin
from carbody import poly, circ
import carkit as ck

LABEL = '皮卡（骡子）'
L, HW = 5.2, 1.0
BED = (-2.50, -0.95, 0.83, 0.80)          # 货斗内腔：后端 z、前端 z、内半宽、底板高度

P = dict(
    L=L, HW=HW, axles=(-0.33, 0.30), WR=0.40, TW=0.27, arch_r=0.46,
    seat=[0.42, 0.82, 0.0], view_h=1.22,
    # 下车身：引擎盖 + 货斗边沿
    top=[[-2.6, 1.20], [-2.58, 1.255], [-2.54, 1.275], [-1.5, 1.28], [-0.8, 1.28], [0.0, 1.278], [0.8, 1.276], [1.1, 1.272],
         [1.3, 1.268], [1.8, 1.255], [2.2, 1.24], [2.45, 1.225], [2.55, 1.205], [2.6, 1.17]],
    crown=[[-2.6, 0.012], [1.0, 0.012], [1.25, 0.03], [2.6, 0.035]],
    side=[[0.38, 0.95], [0.45, 0.975], [0.55, 0.99], [0.70, 0.997], [0.90, 1.0], [1.05, 0.998], [1.15, 0.992],
          [1.22, 0.98], [1.28, 0.96], [1.32, 0.94]],
    flare=(0.02, 0.02), flare_band=(0.48, 0.62, 1.0, 1.12),
    front=[[0.52, 2.50], [0.58, 2.56], [0.66, 2.585], [0.80, 2.595], [1.00, 2.60], [1.10, 2.595], [1.16, 2.58],
           [1.20, 2.555], [1.23, 2.52]],
    front_round=(0.12, 0.05, 3.2, 0.6, 1.2),
    back=[[0.62, -2.54], [0.68, -2.585], [0.76, -2.598], [0.90, -2.60], [1.10, -2.60], [1.22, -2.598], [1.27, -2.59],
          [1.30, -2.575]],
    back_round=(0.06, 0.02, 4.0, 0.6, 1.3),
    bot=[[-2.6, 0.62], [-2.45, 0.52], [-2.2, 0.42], [-1.9, 0.33], [-1.5, 0.31], [1.5, 0.31], [1.8, 0.34], [2.15, 0.42],
         [2.45, 0.50], [2.6, 0.56]],
    k_sh=(0.045, 0.025, -2.7, 1.15),
    k_ends=(0.05, 0.025, 0.06),
    # 驾驶室
    roof=[[-0.86, 1.55], [-0.82, 1.74], [-0.79, 1.80], [-0.74, 1.828], [-0.6, 1.838], [0.0, 1.842], [0.35, 1.835],
          [0.50, 1.81], [0.62, 1.74], [0.80, 1.58], [0.95, 1.43], [1.06, 1.31], [1.12, 1.25], [1.20, 1.15]],
    crown_gh=[[-0.8, 0.03], [-0.4, 0.04], [0.3, 0.04], [0.7, 0.03], [1.2, 0.03]],
    xbelt=[[-0.85, 0.86], [-0.5, 0.88], [0.0, 0.885], [0.6, 0.875], [1.0, 0.85], [1.2, 0.80]],
    tumble=0.18, gh_w=0.80, gh_yref=1.27, gh_z=(0.205, 1.035), gh_floor=1.10, gh_floor_rel=0.035,
    ws_shift=(0.05, 0.45, 0.95, 0.0, -2.0, -2.1, 0.9),
    # 小部件
    mirror=dict(c=(1.10, 1.40, 0.95), r=(0.13, 0.10, 0.075), arm=((0.975, 1.36, 0.96), (0.08, 0.03, 0.035)), xtrim=1.10),
    handles=[(0.10, 1.17), (-0.68, 1.17)],
    handle_mat='trim',
    exhaust=dict(pts=[(0.55, 0.45)], r=0.04, mirror=False),
    plates=dict(front=0.715, rear=0.585, front_off=0.006, rear_off=0.004),
    wipers=dict(z=1.12, items=[(0.26, 0.40), (-0.46, 0.34)], ang=38),
    # 内饰（双排）
    seats=[dict(x=0.42, z=0.0, y=0.82, w=0.26, back=0.32, head='big'),
           dict(x=0.40, z=-0.45, y=0.84, w=0.38, back=0.26, head='small', hx=0.42, rake=0.10, depth=0.16)],
    dash=dict(ytop=1.30, zr=0.62, zf=1.30, ybot=0.80),
    console=dict(low=(0.95, 0.15, 0.45), stack=(1.08, 0.70, 0.24)),
    steer=dict(c=(0.42, 1.18, 0.40), tilt=0.55, hood=[0.42, 1.29, 0.66]),
    imirror=[0, 1.70, 0.58],
    floor=(0.64, 1.10, -0.82, 0.90),
    cabin=(-0.84, 1.15, 0.64),
)


def bed(c, x, y, z):
    """货斗内腔（从车身里挖掉）"""
    z0, z1, hw, yf = BED
    d = smax(x - hw, yf - y, 0.03)
    return smax(d, smax(z - z1, z0 - z, 0.03), 0.03)


def bumper(c, x, y, z):
    """后保险杠踏板"""
    return ck.box_sdf(x, y, z, (0.0, 0.585, -2.60), (0.96, 0.085, 0.07), 0.02)


def step(c, x, y, z):
    """侧踏板"""
    return ck.box_sdf(x, y, z, (0.93, 0.40, 0.10), (0.07, 0.022, 0.92), 0.012)


P['sub'] = [(bed, 0.012)]
P['add'] = [(bumper, 0.01), (step, 0.01)]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.10), c.back_dom(0.08)
    z0, z1, hw, yf = BED

    def dlo(x, y, z):                     # 侧窗
        a = (TOP(z) + 0.025) - y
        b = 0.055 - (c.y_roof(x, z) - y)
        r = (-0.76) - z
        return smax(smax(smax(a, b, 0.03), r, 0.04), 0.60 - x, 0.01)

    z_bp = lambda y: -0.04 + 0.03 * (y - 1.3)

    def ws(x, y, z):
        d = smax((0.53 - 0.04 * (x / 0.8) ** 2) - z, 1.30 - y, 0.03)
        return smax(d, x - (c.x_gh(y, z) - 0.07), 0.04)

    def rw(x, y, z):                      # 驾驶室后窗
        d = smax(1.42 - y, y - 1.72, 0.03)
        return smax(smax(d, x - 0.55, 0.04), z + 0.80, 0.01)

    def hl(x, y, z):
        return np.maximum(poly(x, y, [(0.60, 0.95), (0.95, 0.96), (0.965, 1.10), (0.62, 1.11)], 0.015), fd(x, y, z))

    def grille(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.80), (0.56, 0.80), (0.58, 1.11), (-0.1, 1.11)], 0.02), fd(x, y, z))

    def tl(x, y, z):                      # 竖条尾灯（货斗后柱上）
        return np.maximum(poly(x, y, [(0.875, 0.82), (0.99, 0.82), (0.99, 1.23), (0.875, 1.23)], 0.012), bd(x, y, z))

    def clad(x, y, z):                    # 轮拱、侧裙和前保险杠下半截的黑色护板
        side = np.minimum(c.arch_dist(y, z) - (c.ARCH_R + 0.08), y - 0.47)
        side = np.maximum(side, 0.84 - x)
        bump = np.maximum(y - 0.70, 2.30 - z)
        return np.minimum(side, bump)

    def skid(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.55), (0.48, 0.555), (0.50, 0.635), (-0.1, 0.64)], 0.012), c.front_dom(0.2)(x, y, z))

    def fogp(x, y, z):
        return np.maximum(circ(x, y, (0.78, 0.60), 0.045), c.front_dom(0.25)(x, y, z))

    def bumper_m(x, y, z):                # 后保险杠：银色
        return np.maximum(np.maximum(z + 2.555, 0.495 - y), y - 0.675)

    def bed_in(x, y, z):                  # 货斗内衬：黑色
        return np.maximum(np.maximum(np.abs(x) - (hw + 0.006), (yf - 0.01) - y),
                          np.maximum(np.maximum(z - (z1 + 0.006), (z0 - 0.006) - z), y - (TOP(z) - 0.012)))

    def gate_handle(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 1.165), (0.13, 1.165), (0.13, 1.215), (-0.1, 1.215)], 0.008), bd(x, y, z))

    def door_dom(x, y, z, top=0.03, bot=0.48):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.84 - x)

    def r_hood(x, y, z):
        return smax(smax(x - 0.86, 1.20 - z, 0.06), 1.135 - y, 0.03)

    def r_gate(x, y, z):                  # 尾门
        return np.maximum(x - 0.865, 0.68 - y)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(1.05 - y, 1.10 - z)),
        (r_gate, lambda x, y, z: np.maximum(np.maximum(0.60 - y, z + 2.50), y - 1.27)),
        (lambda x, y, z: z - (1.03 - 0.03 * (y - 0.5)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - z_bp(y), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z + 0.80, lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z + 0.875, lambda x, y, z: np.maximum(np.maximum(0.50 - y, y - 1.30), 0.82 - x)),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.84 - x, np.abs(z - 0.15) - 0.95))
    return dict(
        pre=[(clad, 'trim')], mid=[(skid, 'steel'), (bumper_m, 'steel'), (bed_in, 'trim'), (gate_handle, 'gloss')],
        dlo=dlo, pillars=[(lambda x, y, z: z - z_bp(y), 0.05)],
        ws=ws, ws_frit=0.035, rw=rw, rw_frit=0.025,
        hl=dict(f=hl, drl=lambda x, y, z: (1.10 - 0.016) - y, proj=[(0.70, 1.025, 0.033), (0.85, 1.028, 0.033)],
                amber=lambda x, y, z: 0.91 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: y - 0.96], bar=(1.765, 0.008, lambda x, y, z: np.maximum(np.abs(x) - 0.18, z + 0.78))),
        grille=dict(f=grille, depth=0.035, surround=0.03, smat='chrome',
                    slats=dict(ys=[0.86, 0.92, 0.98, 1.04], x1=0.55, t=0.008)),
        fogpanel=[], fog=[fogp],
        seams=seams, cuts=[belt], lod_cuts=[belt],
    )
