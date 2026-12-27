# 云鹤：原创行政长轴轿车（长 5.60 m、宽 2.0 m、高约 1.50 m）：长车头、直立的竖条大格栅、平直腰线、
# 正式的三厢车顶、后排坐得很宽、侧窗一圈镀铬、门槛一条镀铬长饰条、竖直尾灯。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax
from carbody import poly, band, MI

LABEL = '行政轿车（云鹤）'
L, HW = 5.60, 1.0

P = dict(
    L=L, HW=HW, axles=(-0.302, 0.312), WR=0.385, TW=0.27, arch_r=0.428,
    seat=[0.41, 0.53, 0.20], view_h=1.05,
    top=[[-2.88, 0.80], [-2.83, 0.92], [-2.78, 0.985], [-2.70, 1.015], [-2.5, 1.030], [-2.1, 1.038], [-1.5, 1.036], [-0.8, 1.028],
         [0.0, 1.02], [0.6, 1.012], [1.0, 1.005], [1.4, 0.998], [1.8, 0.988], [2.2, 0.972], [2.5, 0.952], [2.64, 0.932], [2.73, 0.895],
         [2.79, 0.83], [2.86, 0.70]],
    crown=[[-2.8, 0.03], [-2.3, 0.015], [-1.6, 0.0], [0.8, 0.0], [1.3, -0.012], [1.8, -0.022], [2.3, -0.018], [2.7, 0.0]],
    side=[[0.17, 0.885], [0.23, 0.925], [0.32, 0.950], [0.46, 0.963], [0.62, 0.968], [0.76, 0.967], [0.87, 0.960], [0.95, 0.948],
          [1.00, 0.932], [1.05, 0.908], [1.10, 0.875]],
    flare=(0.020, 0.024), scallop=(0.006, 0.50, 0.07, -1.5, 1.4),
    front=[[0.14, 2.56], [0.20, 2.67], [0.27, 2.74], [0.36, 2.785], [0.50, 2.80], [0.66, 2.80], [0.79, 2.79], [0.87, 2.765],
           [0.93, 2.72], [0.98, 2.64], [1.05, 2.48]],
    front_round=(0.17, 0.05, 3.0, 0.3, 0.8),
    back=[[0.16, -2.55], [0.22, -2.66], [0.30, -2.74], [0.42, -2.785], [0.58, -2.80], [0.76, -2.80], [0.88, -2.79], [0.96, -2.77],
          [1.01, -2.735], [1.07, -2.65], [1.12, -2.53]],
    back_round=(0.17, 0.05, 3.0, 0.3, 0.9),
    bot=[[-2.8, 0.34], [-2.6, 0.26], [-2.3, 0.20], [-1.9, 0.17], [1.9, 0.17], [2.3, 0.185], [2.6, 0.22], [2.8, 0.28]],
    k_sh=(0.055, 0.026, -2.5, 2.2),
    k_ends=(0.06, 0.05, 0.05),
    # 玻璃舱：风挡立一些、车顶平、后窗也立一些
    roof=[[-2.42, 0.90], [-2.28, 0.985], [-2.12, 1.085], [-1.96, 1.195], [-1.80, 1.305], [-1.66, 1.392], [-1.50, 1.448], [-1.30, 1.478],
          [-0.9, 1.498], [-0.4, 1.507], [0.0, 1.507], [0.28, 1.498], [0.48, 1.478], [0.64, 1.435], [0.82, 1.345], [1.00, 1.238],
          [1.16, 1.132], [1.30, 1.040], [1.41, 0.965], [1.50, 0.90]],
    crown_gh=[[-2.1, 0.03], [-1.4, 0.045], [-0.4, 0.05], [0.4, 0.045], [1.0, 0.035], [1.4, 0.03]],
    xbelt=[[-2.4, 0.66], [-2.15, 0.765], [-1.85, 0.835], [-1.3, 0.870], [-0.4, 0.880], [0.4, 0.878], [0.9, 0.862], [1.2, 0.83], [1.45, 0.77]],
    tumble=0.32, gh_w=0.70, gh_yref=1.04, gh_z=(-0.46, 1.96), gh_floor=0.89, gh_floor_rel=0.03,
    ws_shift=(0.07, 0.50, 1.00, 0.08, -1.40, -1.95, 0.80),
    mirror=dict(c=(1.030, 1.120, 0.99), r=(0.098, 0.060, 0.062), arm=((0.925, 1.085, 1.00), (0.075, 0.014, 0.026)), xtrim=0.965),
    handles=[(0.04, 0.925), (-1.27, 0.932)],
    exhaust=dict(pts=[(0.60, 0.285)], r=(0.085, 0.030), shape='rect'),
    plates=dict(front=0.335, rear=0.60, front_off=0.012),
    wipers=dict(z=1.235, items=[(0.22, 0.36), (-0.42, 0.32)], ang=32),
    seats=[dict(x=0.41, z=0.20, y=0.53, w=0.26, back=0.34, head='big', rake=0.26),
           dict(x=0.36, z=-1.00, y=0.55, w=0.26, back=0.33, head='small', hx=0.38, rake=0.30, depth=0.27)],
    seat_mat='leather',
    dash=dict(ytop=1.005, zr=0.78, zf=1.40, ybot=0.52),
    console=dict(low=(0.60, 0.30, 0.55), stack=(0.76, 0.90, 0.20)),
    steer=dict(c=(0.41, 0.90, 0.66), tilt=0.42, hood=[0.41, 0.985, 0.90]),
    imirror=[0, 1.375, 0.60],
    floor=(0.32, 1.32, -1.95, 0.86),
    quads=[([0, 1.0, -1.62], [0.72, 1.0, -1.62], [0.72, 1.0, -2.10], [0, 1.0, -2.10], [0, 1, 0], 'dash'),
           ([0, 0.42, -1.18], [0.16, 0.42, -1.18], [0.16, 0.80, -1.18], [0, 0.80, -1.18], [0, 0, 1], 'dash')],
    cabin=(-2.18, 1.40, 0.32),
)


def bars(c, lod):
    """格栅里的竖条（镀铬）：从下往上向外展开，像收拢的鹤羽；越靠外越短一点"""
    if lod:
        return [], []
    out = []
    for i in range(8):
        k = (i + 0.5) / 8
        ys = np.linspace(0.452, 0.868 - 0.012 * k * k, 7)
        xs = (0.006 + 0.325 * k) + (0.080 * k) * (ys - 0.452) / 0.416
        zs = c.surf_z(xs, ys) - 0.012
        for j in range(6):
            a = np.arctan2(zs[j] - zs[j + 1], ys[j + 1] - ys[j])
            b = np.arctan2(xs[j + 1] - xs[j], ys[j + 1] - ys[j])
            out.append(ck.box_mesh([(xs[j] + xs[j + 1]) / 2, (ys[j] + ys[j + 1]) / 2, (zs[j] + zs[j + 1]) / 2],
                                   [0.0068, (ys[j + 1] - ys[j]) / 2 + 0.002, 0.012], MI['chrome'], ck.rot('z', -b) @ ck.rot('x', -a)))
    return out, []


P['extra_parts'] = [bars]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.2), c.back_dom(0.15)

    def dlo(x, y, z):                     # 侧窗：前门、后门、后三角窗
        a = (TOP(z) + 0.020) - y
        b = 0.050 - (c.y_roof(x, z) - y)
        r = (-1.93 + 0.95 * (y - 1.04)) - z
        return smax(smax(smax(a, b, 0.03), r, 0.05), 0.55 - x, 0.01)

    z_bp = lambda y: -0.36 + 0.05 * (y - 1.04)
    z_cp = lambda y: -1.40 + 0.12 * (y - 1.04)

    def ws(x, y, z):
        d = smax((0.545 - 0.05 * (x / 0.68) ** 2) - z, 1.04 - y, 0.03)
        return smax(d, x - (c.x_gh(y, z) - 0.065), 0.04)

    def rw(x, y, z):
        d = smax(1.085 - y, y - (1.405 - 0.03 * (x / 0.66) ** 2), 0.03)
        d = smax(d, x - (c.x_gh(y, z) - 0.09), 0.05)
        return smax(d, z + 1.40, 0.01)

    def hl(x, y, z):                      # 大灯：上下两层的横向方灯，外端包过去
        return np.maximum(poly(x, y, [(0.53, 0.705), (0.905, 0.705), (0.93, 0.83), (0.53, 0.835)], 0.014), fd(x, y, z))

    def grille(x, y, z):                  # 直立的大格栅，肩膀微微收
        return np.maximum(poly(x, y, [(-0.1, 0.43), (0.335, 0.43), (0.368, 0.47), (0.452, 0.815), (0.425, 0.875), (0.30, 0.898), (-0.1, 0.905)], 0.02), c.front_dom(0.2)(x, y, z))

    def lower(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.225), (0.70, 0.225), (0.735, 0.325), (-0.1, 0.325)], 0.02), c.front_dom(0.25)(x, y, z))

    def corner(x, y, z):
        return np.maximum(poly(x, y, [(0.60, 0.44), (0.86, 0.45), (0.875, 0.555), (0.60, 0.545)], 0.02), c.front_dom(0.25)(x, y, z))

    def corner_f(x, y, z):
        return np.maximum(poly(x, y, [(0.585, 0.425), (0.875, 0.435), (0.89, 0.57), (0.585, 0.56)], 0.022), c.front_dom(0.25)(x, y, z))

    def tl(x, y, z):                      # 竖直的长条尾灯，包到侧面一点
        return np.maximum(poly(x, y, [(0.755, 0.62), (0.925, 0.62), (0.945, 0.96), (0.80, 0.965)], 0.014), bd(x, y, z))

    def rear_bar(x, y, z):                # 箱盖下沿一条镀铬横条
        return np.maximum(np.maximum(np.abs(y - 0.735) - 0.011, x - 0.745), bd(x, y, z))

    def sill(x, y, z):                    # 门槛上一条镀铬长饰条
        return np.maximum(np.maximum(np.abs(y - 0.335) - 0.011, 0.84 - x), np.maximum(c.AXR + 0.47 - z, z - (c.AXF - 0.47)))

    def skirt(x, y, z):
        return np.maximum(np.maximum(y - 0.215, 0.82 - x), np.maximum(c.AXR + 0.43 - z, z - (c.AXF - 0.43)))

    def apron(x, y, z):
        return np.maximum(y - (0.255 + 0.09 * ck.sstep(0.86, 0.72, x)), c.back_dom(0.3)(x, y, z))

    def r_hood(x, y, z):
        return smax(smax(x - 0.80, 1.20 - z, 0.05), z - 2.70, 0.05)

    def r_trunk(x, y, z):
        return smax(smax(x - 0.72, z + 2.16, 0.05), 0.72 - y, 0.03)

    def door_dom(x, y, z, top=0.03, bot=0.24):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.78 - x)

    def r_rdoor(x, y, z):
        return smax(-1.52 - z, c.ARCH_R + 0.04 - np.hypot(z - c.AXR, y - c.ARCH_Y), 0.02)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(np.maximum(0.86 - y, 1.10 - z), z - (c.z_front(x, y) - 0.03))),
        (r_trunk, lambda x, y, z: np.maximum(0.64 - y, z + 2.06)),
        (lambda x, y, z: z - (1.02 - 0.05 * (y - 0.3)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - z_bp(y), lambda x, y, z: door_dom(x, y, z)),
        (r_rdoor, lambda x, y, z: np.maximum(door_dom(x, y, z), np.abs(z + 1.45) - 0.5)),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.72 - x, np.abs(z + 0.4) - 1.9))
    return dict(
        mid=[(skirt, 'gloss'), (apron, 'gloss'), (sill, 'chrome'), (corner_f, 'chrome'), (rear_bar, 'chrome')],
        dlo=dlo, pillars=[(lambda x, y, z: z - z_bp(y), 0.035), (lambda x, y, z: z - z_cp(y), 0.022)], dlo_frame=0.013, dlo_frame_mat='chrome',
        ws=ws, ws_frit=0.032, rw=rw, rw_frit=0.03,
        hl=dict(f=hl, drl=lambda x, y, z: 0.812 - y,
                proj=[(0.62, 0.765, 0.026), (0.74, 0.765, 0.026)], amber=lambda x, y, z: 0.875 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: y - 0.70]),
        grille=dict(f=grille, depth=0.05, surround=0.030, smat='chrome'),
        intakes=[dict(f=lower, mat='grille', depth=0.025), dict(f=corner, mat='grille', depth=0.02)],
        # 细长饰条两边各切一刀，不然整条落在一个三角形里切不出来
        seams=seams, cuts=[belt] + band(lambda x, y, z: y - 0.735, 0.011, lambda x, y, z: np.maximum(x - 0.76, bd(x, y, z)))
        + band(lambda x, y, z: y - 0.335, 0.011, lambda x, y, z: np.maximum(0.82 - x, np.maximum(c.AXR + 0.45 - z, z - (c.AXF - 0.45)))),
        lod_cuts=[belt],
    )
