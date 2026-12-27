# 白虹：原创旗舰超跑（长 4.68 m、宽 2.06 m、高约 1.11 m）：水滴形座舱、一道贯穿到车尾的脊背、
# 车侧从前轮后面一直掏到后轮的大风道、车头两侧三层灯片、车尾一整条灯带、超大扩散器和两根竖排的排气，尾翼藏在车身里只露一片。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax, smin
from carbody import poly, band, sdf_part, MI

LABEL = '旗舰超跑（白虹）'
L, HW = 4.68, 1.03


def spine(c, x, y, z):
    """车顶往后的脊背：一条越来越窄的鲨鱼鳍，到尾翼前结束"""
    t = np.clip((-0.35 - z) / 1.65, 0.0, 1.0)
    h = 1.118 - 0.150 * t ** 1.3                                  # 脊顶高度
    w = 0.018 - 0.008 * t
    d = smax(smax(np.abs(x) - w - 0.30 * np.maximum(h - y, 0.0) ** 1.5, y - h, 0.015), np.abs(z + 1.20) - 0.90, 0.05)
    return smax(d, 0.80 - y, 0.02)


def tunnel(c, x, y, z):
    """车侧风道：前轮后面开始往里掏，越往后越深，上沿是腰线，进到后轮前面的进气口"""
    t = np.clip((0.72 - z) / 1.55, 0.0, 1.0)
    depth = 0.005 + 0.150 * ck.sstep(0.0, 1.0, t)
    yc, hh = 0.475 + 0.050 * t, 0.075 + 0.060 * t
    d = np.sqrt(((x - (c.HW - 0.055)) / np.maximum(depth, 0.02)) ** 2 + ((y - yc) / hh) ** 2) - 1.0
    d = d * np.minimum(depth, hh)
    return smax(smax(d, z - 0.74, 0.05), -0.93 - z, 0.03)


P = dict(
    L=L, HW=HW, axles=(-0.296, 0.300), WR=0.352, TW=0.32, arch_r=0.386,
    seat=[0.38, 0.30, -0.12], view_h=0.95,
    top=[[-2.42, 0.62], [-2.36, 0.74], [-2.30, 0.815], [-2.20, 0.850], [-1.95, 0.862], [-1.55, 0.868], [-1.1, 0.858], [-0.6, 0.835],
         [-0.1, 0.805], [0.3, 0.782], [0.7, 0.765], [1.1, 0.752], [1.45, 0.728], [1.75, 0.682], [1.98, 0.622], [2.15, 0.560],
         [2.26, 0.505], [2.34, 0.445], [2.42, 0.36]],
    crown=[[-2.3, -0.01], [-1.9, -0.03], [-1.45, -0.06], [-1.0, -0.055], [-0.4, -0.02], [0.4, -0.02], [0.9, -0.085], [1.35, -0.125],
           [1.75, -0.105], [2.05, -0.06], [2.3, -0.02]],
    side=[[0.11, 0.905], [0.17, 0.938], [0.25, 0.950], [0.38, 0.955], [0.52, 0.958], [0.64, 0.954], [0.74, 0.938], [0.82, 0.910],
          [0.89, 0.872], [0.95, 0.825], [1.01, 0.765]],
    flare=(0.045, 0.072), flare_band=(0.26, 0.42, 0.80, 0.93),
    front=[[0.08, 2.14], [0.12, 2.27], [0.16, 2.33], [0.22, 2.345], [0.30, 2.34], [0.37, 2.32], [0.43, 2.285], [0.49, 2.24],
           [0.55, 2.19], [0.61, 2.12], [0.68, 2.03], [0.76, 1.90], [0.85, 1.74], [0.96, 1.46]],
    front_round=(0.30, 0.16, 2.2, 0.25, 0.55),
    back=[[0.12, -1.98], [0.20, -2.14], [0.30, -2.24], [0.42, -2.30], [0.55, -2.335], [0.70, -2.34], [0.80, -2.325], [0.87, -2.29],
          [0.92, -2.23], [0.98, -2.12]],
    back_round=(0.22, 0.08, 2.8, 0.35, 0.85),
    bot=[[-2.34, 0.36], [-2.15, 0.24], [-1.9, 0.16], [-1.6, 0.11], [1.6, 0.10], [1.95, 0.115], [2.2, 0.13], [2.34, 0.15]],
    k_sh=(0.055, 0.025, -2.0, 1.6),
    k_ends=(0.06, 0.05, 0.04),
    # 座舱：水滴形，前移，后面一直顺到车尾
    roof=[[-2.05, 0.78], [-1.9, 0.815], [-1.65, 0.865], [-1.35, 0.920], [-1.05, 0.975], [-0.75, 1.030], [-0.45, 1.078], [-0.2, 1.104],
          [0.02, 1.110], [0.20, 1.098], [0.38, 1.062], [0.56, 1.000], [0.76, 0.912], [0.95, 0.818], [1.10, 0.738], [1.20, 0.68]],
    crown_gh=[[-1.9, 0.05], [-1.2, 0.09], [-0.4, 0.09], [0.4, 0.075], [1.1, 0.05]],
    xbelt=[[-2.0, 0.30], [-1.6, 0.44], [-1.2, 0.56], [-0.7, 0.665], [-0.2, 0.715], [0.3, 0.725], [0.7, 0.700], [1.0, 0.64], [1.18, 0.56]],
    tumble=0.62, gh_w=0.56, gh_yref=0.82, gh_z=(-0.43, 1.62), gh_floor=0.70, gh_floor_rel=0.03,
    ws_shift=(0.12, 0.15, 0.70, 0.10, -0.60, -1.40, 0.70),
    add=[(spine, 0.05)],
    sub=[(tunnel, 0.03)],
    mirror=dict(c=(1.035, 0.885, 0.78), r=(0.085, 0.034, 0.055), arm=((0.90, 0.845, 0.80), (0.105, 0.010, 0.022)), xtrim=0.96, mat='gloss'),
    handles=[],
    exhaust=dict(pts=[(0.075, 0.60)], r=0.052),
    plates=dict(front=None, rear=0.36, w=0.20, h=0.055),
    wipers=dict(z=1.02, items=[(0.0, 0.42)], ang=8),
    seats=[dict(x=0.38, z=-0.12, y=0.30, w=0.24, back=0.30, head='big', rake=0.46)],
    seat_mat='leather',
    dash=dict(ytop=0.735, zr=0.52, zf=1.05, ybot=0.32),
    console=dict(low=(0.38, 0.10, 0.42), stack=(0.52, 0.62, 0.14)),
    steer=dict(c=(0.38, 0.615, 0.40), tilt=0.42, hood=[0.38, 0.705, 0.60]),
    imirror=[0, 0.985, 0.42],
    floor=(0.17, 1.10, -0.62, 0.80),
    quads=[([0, 0.20, -0.60], [0.60, 0.20, -0.60], [0.60, 0.90, -0.60], [0, 0.90, -0.60], [0, 0, 1], 'dash')],
    cabin=(-0.72, 1.12, 0.19),
    view_far=dict(front=1.6, rear=1.5),
    ymax=1.20,
)


def wing(c, lod):
    """尾翼：一片宽翼板，两头垂下来收进后翼子板，中间接在脊背上"""
    zc, yc = -2.10, 0.995

    def blade(x, y, z):
        t = (y - (yc - 0.075 * (np.maximum(x - 0.30, 0) / 0.62) ** 2)) - 0.10 * (zc - z)
        d = (np.hypot((z - zc) / 0.150, t / 0.017) - 1.0) * 0.017
        return smax(d, x - 0.93, 0.01)

    def ends(x, y, z):
        zz = z - (zc + 0.06 - 0.35 * (y - 0.85))
        return smax(smax(ck.box_sdf(x, y, zz, (0.915, 0.86, 0.0), (0.009, 0.105, 0.115), 0.008), -y + 0.76, 0.01), 0, 0.001)
    h, nb, nl = (0.014, 260, 80) if lod else (0.005, 1500, 460)
    a = sdf_part(blade, (-0.02, yc - 0.13, zc - 0.20), (0.96, yc + 0.06, zc + 0.20), h, nb, True, 'gloss')
    b = sdf_part(ends, (0.88, 0.72, -2.32), (0.95, 1.00, -1.76), h, nl, False, 'gloss')
    return [a, b], []


def fins(c, lod):
    """扩散器里的竖片"""
    if lod:
        return [], []
    out = []
    for x in (0.13, 0.32, 0.51, 0.70):
        def fn(X, Y, Z, x0=x):
            t = np.clip((-1.80 - Z) / 0.45, 0, 1)
            d = np.maximum(np.abs(X - x0) - 0.006, np.abs(Y - (0.145 + 0.135 * t)) - (0.035 + 0.075 * t))
            return np.maximum(d, np.maximum(Z + 1.85, (c.z_back(X, Y) - 0.035) - Z))
        out.append(sdf_part(fn, (x - 0.02, 0.06, -2.38), (x + 0.02, 0.50, -1.82), 0.006, 70, False, 'gloss'))
    return out, []


P['extra_parts'] = [wing, fins]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.40), c.back_dom(0.20)

    def dlo(x, y, z):                     # 侧窗：和风挡连成一圈的水滴
        a = (TOP(z) + 0.022 - c.CROWN(z) * 0.5) - y
        b = 0.050 - (c.y_roof(x, z) - y)
        r = (-0.72 + 1.3 * (y - 0.84)) - z
        return smax(smax(smax(a, b, 0.03), r, 0.10), 0.44 - x, 0.01)

    def ws(x, y, z):
        d = smax((0.30 - 0.10 * (x / 0.58) ** 2) - z, 0.80 - y, 0.03)
        return smax(d, x - (c.x_gh(y, z) - 0.05), 0.04)

    def rw(x, y, z):                      # 发动机罩两侧的玻璃（脊背把它分成左右两块）
        d = smax(smax(-1.62 - z, z + 0.62, 0.04), 0.86 - y, 0.02)
        d = smax(d, x - (0.40 + 0.18 * (z + 1.6)), 0.05)
        return smax(d, 0.062 - x, 0.02)

    def hl(x, y, z):                      # 大灯：三层斜灯片
        a = poly(x, y, [(0.50, 0.545), (0.845, 0.650), (0.875, 0.690), (0.55, 0.590)], 0.008)
        b = poly(x, y, [(0.55, 0.500), (0.880, 0.600), (0.900, 0.635), (0.58, 0.535)], 0.008)
        return np.maximum(np.minimum(a, b), fd(x, y, z))

    def corner(x, y, z):                  # 车头两侧的竖向大进气口
        return np.maximum(poly(x, y, [(0.42, 0.155), (0.84, 0.175), (0.89, 0.44), (0.72, 0.435), (0.47, 0.30)], 0.03), c.front_dom(0.45)(x, y, z))

    def nose(x, y, z):                    # 鼻尖下面一道横口
        return np.maximum(poly(x, y, [(-0.1, 0.170), (0.31, 0.170), (0.345, 0.245), (-0.1, 0.275)], 0.02), c.front_dom(0.4)(x, y, z))

    def hood_vent(x, y, z):               # 车头盖上的出风口
        return smax(smax(np.abs(z - (1.52 - 0.35 * (x - 0.30))) - 0.055, np.abs(x - 0.34) - 0.17, 0.02), 0.60 - y, 0.01)

    def side_in(x, y, z):                 # 风道尽头的进气口
        return np.maximum(poly(z, y, [(-0.70, 0.635), (-1.00, 0.655), (-1.01, 0.40), (-0.78, 0.40)], 0.03), 0.70 - x)

    def rear_grille(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.425), (0.70, 0.425), (0.86, 0.60), (0.85, 0.735), (-0.1, 0.735)], 0.03), c.back_dom(0.3)(x, y, z))

    tlc = lambda x: 0.782 + 0.050 * np.clip((x - 0.52) / 0.40, 0, 1) ** 1.5       # 灯带中线：两头往上挑

    def tl(x, y, z):                      # 贯穿车尾的一条灯带
        return np.maximum(np.maximum(np.abs(y - tlc(x)) - 0.018, x - 0.90), c.back_dom(0.24)(x, y, z))

    def side_black(x, y, z):              # 车侧风道整个是黑的
        return np.maximum(tunnel(c, x, y, z) - 0.012, 0.60 - x)

    def splitter(x, y, z):
        return np.maximum(y - 0.145, c.front_dom(0.45)(x, y, z))

    def diffuser(x, y, z):
        return np.maximum(y - 0.405, c.back_dom(0.42)(x, y, z))

    def skirt(x, y, z):
        return np.maximum(np.maximum(y - (0.205 + 0.03 * np.clip((0.6 - z) / 1.5, 0, 1)), 0.80 - x), np.maximum(c.AXR + 0.40 - z, z - (c.AXF - 0.40)))

    def r_hood(x, y, z):
        return smax(smax(x - 0.60, 1.14 - z, 0.06), z - 2.02, 0.06)

    def door_dom(x, y, z, top=0.03, bot=0.24):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.66 - x)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(np.maximum(0.50 - y, 1.06 - z), z - (c.z_front(x, y) - 0.05))),
        (lambda x, y, z: z - (1.00 - 0.55 * (y - 0.30)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - (-0.60 + 0.30 * (y - 0.30)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z + 1.78 - 0.12 * x, lambda x, y, z: np.maximum(0.80 - y, x - 0.92)),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.62 - x, np.abs(z - 0.15) - 0.95))
    return dict(
        mid=[(side_black, 'gloss'), (splitter, 'gloss'), (diffuser, 'gloss'), (skirt, 'gloss')],
        dlo=dlo, dlo_frame=0.012, dlo_frame_mat='gloss',
        ws=ws, ws_frit=0.028, rw=rw, rw_frit=0.02,
        hl=dict(f=hl, drl=lambda x, y, z: (0.575 + 0.31 * (x - 0.52)) - y, proj=[], amber=lambda x, y, z: 0.86 - x),
        tl=dict(f=tl),
        grille=dict(f=nose, depth=0.03),
        intakes=[dict(f=corner, mat='grille', depth=0.05), dict(f=side_in, mat='grille', depth=0.06), dict(f=hood_vent, mat='grille', depth=0.02),
                 dict(f=rear_grille, mat='grille', depth=0.04)],
        seams=seams, cuts=[belt, (side_black, lambda x, y, z: 0.58 - x)] + band(lambda x, y, z: y - tlc(x), 0.018, lambda x, y, z: np.maximum(x - 0.93, c.back_dom(0.26)(x, y, z))),
        lod_cuts=[belt, (side_black, lambda x, y, z: 0.58 - x)],
    )
