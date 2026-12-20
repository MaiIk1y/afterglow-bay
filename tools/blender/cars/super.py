# 疾影 SR：原创中置引擎超跑（长 4.6 m、宽 2.02 m、高约 1.16 m），座舱前移、车头很低、前后翼子板高高鼓起，
# 车门上一道导流凹槽通向后轮前的大进气口，发动机盖上一排百叶，车尾整块黑色格栅、大扩散器、中间双排气、黑色大尾翼。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax
from carbody import poly, sdf_part

LABEL = '超跑（疾影 SR）'
L, HW = 4.6, 1.01

P = dict(
    L=L, HW=HW, axles=(-0.30, 0.31), WR=0.34, TW=0.30, arch_r=0.38,
    seat=[0.40, 0.33, -0.28],
    # 下车身（轮廓两端都越过车头 / 车尾一点：到头被截平会留下薄鳍）
    top=[[-2.36, 0.70], [-2.30, 0.81], [-2.25, 0.865], [-2.15, 0.89], [-1.9, 0.90], [-1.5, 0.905], [-1.0, 0.90],
         [-0.6, 0.89], [-0.2, 0.875], [0.2, 0.855], [0.6, 0.83], [0.9, 0.80], [1.2, 0.77], [1.5, 0.74], [1.8, 0.70],
         [2.05, 0.65], [2.2, 0.605], [2.27, 0.565], [2.33, 0.51], [2.38, 0.45]],
    crown=[[-2.3, 0.0], [-2.0, -0.02], [-1.6, -0.045], [-1.2, -0.05], [-0.8, -0.025], [-0.3, 0.0], [0.6, 0.0],
           [1.0, -0.04], [1.4, -0.08], [1.8, -0.07], [2.1, -0.04], [2.3, -0.02]],
    side=[[0.14, 0.890], [0.20, 0.915], [0.28, 0.930], [0.40, 0.940], [0.52, 0.945], [0.62, 0.940], [0.72, 0.925],
          [0.80, 0.900], [0.86, 0.875], [0.92, 0.840], [0.97, 0.800]],
    flare=(0.035, 0.065), flare_band=(0.28, 0.44, 0.80, 0.92),
    scallop=(0.035, 0.52, 0.09, -1.05, 0.65),           # 车门上的导流凹槽
    front=[[0.10, 2.10], [0.14, 2.22], [0.18, 2.28], [0.24, 2.30], [0.32, 2.30], [0.40, 2.29], [0.47, 2.27],
           [0.53, 2.24], [0.58, 2.19], [0.63, 2.11], [0.70, 1.98], [0.78, 1.82], [0.86, 1.64], [0.96, 1.40]],   # 上端要越过翼子板顶
    front_round=(0.22, 0.10, 2.4, 0.3, 0.6),
    back=[[0.14, -2.05], [0.22, -2.20], [0.30, -2.27], [0.40, -2.295], [0.55, -2.30], [0.75, -2.30], [0.85, -2.295],
          [0.90, -2.28], [0.94, -2.25], [0.98, -2.19], [1.04, -2.08]],
    back_round=(0.18, 0.06, 3.0, 0.4, 0.9),
    bot=[[-2.3, 0.30], [-2.15, 0.20], [-1.9, 0.15], [-1.6, 0.12], [1.6, 0.11], [1.9, 0.13], [2.15, 0.15], [2.3, 0.18]],
    k_sh=(0.05, 0.025, -2.0, 1.6),
    k_ends=(0.06, 0.05, 0.04),
    # 玻璃舱：前移的泪滴形座舱，后面顺下来盖住发动机
    roof=[[-1.8, 0.86], [-1.7, 0.90], [-1.55, 0.94], [-1.35, 0.975], [-1.1, 1.02], [-0.85, 1.07], [-0.6, 1.12],
          [-0.4, 1.15], [-0.2, 1.16], [0.0, 1.158], [0.20, 1.135], [0.40, 1.09], [0.60, 1.02], [0.80, 0.92],
          [0.95, 0.83], [1.05, 0.76], [1.12, 0.70]],
    crown_gh=[[-1.6, 0.03], [-1.0, 0.05], [-0.2, 0.06], [0.5, 0.05], [1.0, 0.03]],
    xbelt=[[-1.65, 0.50], [-1.3, 0.62], [-0.9, 0.70], [-0.4, 0.75], [0.1, 0.76], [0.5, 0.74], [0.9, 0.68], [1.05, 0.62]],
    tumble=0.50, gh_w=0.58, gh_yref=0.86, gh_z=(-0.325, 1.375), gh_floor=0.76, gh_floor_rel=0.03,
    ws_shift=(0.10, 0.10, 0.60, 0.10, -0.50, -1.20, 0.70),
    # 小部件
    mirror=dict(c=(1.06, 0.93, 0.70), r=(0.09, 0.045, 0.065), arm=((0.93, 0.90, 0.72), (0.09, 0.012, 0.025))),
    handles=[],
    exhaust=dict(pts=[(0.14, 0.30)], r=0.048),
    plates=dict(front=0.40, rear=0.47, front_off=0.012),
    wipers=dict(z=0.92, items=[(0.16, 0.34), (-0.36, 0.30)], ang=20),
    # 内饰（双座，坐得很低、靠背很斜）
    seats=[dict(x=0.40, z=-0.28, y=0.33, w=0.25, back=0.31, head='big', rake=0.42)],
    dash=dict(ytop=0.80, zr=0.40, zf=0.95, ybot=0.36),
    console=dict(low=(0.42, -0.05, 0.40), stack=(0.58, 0.55, 0.16)),
    steer=dict(c=(0.40, 0.66, 0.28), tilt=0.45, hood=[0.40, 0.76, 0.48]),
    imirror=[0, 1.04, 0.32],
    floor=(0.20, 1.0, -0.75, 0.82),
    quads=[([0, 0.24, -0.72], [0.60, 0.24, -0.72], [0.60, 0.95, -0.72], [0, 0.95, -0.72], [0, 0, 1], 'dash')],   # 座椅后面的隔板
    cabin=(-0.85, 1.05, 0.22),
    view_far=dict(front=1.6, rear=1.5),
)


def wing(c, lod):
    """黑色大尾翼：翼板 + 两根支柱 + 两头的端板"""
    zc, yc = -2.05, 1.13

    def blade(x, y, z):
        t = (y - yc) - 0.05 * (zc - z)                      # 后缘略高（攻角）
        d = (np.hypot((z - zc) / 0.12, t / 0.016) - 1.0) * 0.016
        return smax(d, x - 0.86, 0.008)

    def legs(x, y, z):
        st = ck.box_sdf(x, y, z, (0.42, 1.04, -2.06), (0.012, 0.09, 0.05), 0.008)
        ep = ck.box_sdf(x, y, z, (0.865, 1.125, -2.06), (0.006, 0.04, 0.10), 0.005)
        return np.minimum(st, ep)
    h, nb, nl = (0.012, 260, 90) if lod else (0.0045, 1500, 560)
    a = sdf_part(blade, (-0.02, yc - 0.06, zc - 0.16), (0.90, yc + 0.06, zc + 0.16), h, nb, True, 'gloss')
    b = sdf_part(legs, (0.38, 0.93, -2.22), (0.89, 1.19, -1.90), h, nl, False, 'gloss')
    return [a, b], []


def louvres(c, lod):
    """发动机盖上的车身色百叶，贴着盖子的曲面"""
    zs = [-1.00, -1.08, -1.16, -1.24, -1.32]

    def fn(x, y, z):
        s = y - (c.y_roof(x, z) - 0.004)
        d = 9.0
        for zk in zs:
            d = np.minimum(d, ck.box_sdf(x, s, z, (0.0, 0.0, zk), (0.38, 0.007, 0.022), 0.005))
        return d
    if lod:
        return [], []
    return [sdf_part(fn, (-0.02, 0.90, -1.38), (0.42, 1.10, -0.94), 0.005, 1400, True, 'paint')], []


P['extra_parts'] = [wing, louvres]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.25), c.back_dom(0.15)

    def dlo(x, y, z):                     # 侧窗：一整块泪滴形
        a = (TOP(z) + 0.02) - y
        b = 0.04 - (c.y_roof(x, z) - y)
        r = (-0.62 + 0.9 * (y - 0.88)) - z
        return smax(smax(smax(a, b, 0.03), r, 0.08), 0.50 - x, 0.01)

    def ws(x, y, z):
        d = smax((0.20 - 0.06 * (x / 0.58) ** 2) - z, 0.85 - y, 0.03)
        return smax(d, x - (c.x_gh(y, z) - 0.06), 0.04)

    def rw(x, y, z):                      # 座椅后面一小块后窗（只在座舱顶上：要有高度下限，不然车侧下面也算进来）
        d = smax(smax(-0.86 - z, z + 0.45, 0.03), 1.02 - y, 0.02)
        return smax(d, x - (c.x_gh(y, z) - 0.08), 0.04)

    def engine(x, y, z):                  # 发动机盖：黑色网格，上面压着百叶
        return smax(smax(smax(-1.40 - z, z + 0.94, 0.02), x - 0.42, 0.03), 0.85 - y, 0.01)

    def hl(x, y, z):                      # 斜挑的细长大灯
        return np.maximum(poly(x, y, [(0.48, 0.52), (0.90, 0.585), (0.94, 0.635), (0.56, 0.575)], 0.012), fd(x, y, z))

    def corner(x, y, z):                  # 车头两侧的大进气口
        return np.maximum(poly(x, y, [(0.30, 0.18), (0.88, 0.20), (0.90, 0.46), (0.62, 0.48), (0.34, 0.36)], 0.025),
                          c.front_dom(0.3)(x, y, z))

    def centre(x, y, z):                  # 中间一条小进气口
        return np.maximum(poly(x, y, [(-0.1, 0.20), (0.24, 0.20), (0.24, 0.30), (-0.1, 0.32)], 0.015), c.front_dom(0.3)(x, y, z))

    def side_in(x, y, z):                 # 后轮前面的大侧进气口
        return np.maximum(poly(z, y, [(-0.68, 0.70), (-1.04, 0.74), (-1.06, 0.42), (-0.74, 0.40)], 0.03), 0.84 - x)

    def rear_grille(x, y, z):             # 车尾上半部整块黑色格栅
        return np.maximum(poly(x, y, [(-0.1, 0.56), (0.84, 0.56), (0.86, 0.76), (-0.1, 0.78)], 0.03), c.back_dom(0.3)(x, y, z))

    def tl(x, y, z):                      # 车尾两角的细长尾灯
        return np.maximum(poly(x, y, [(0.55, 0.80), (0.95, 0.83), (0.96, 0.88), (0.60, 0.86)], 0.01), bd(x, y, z))

    def splitter(x, y, z):
        return np.maximum(y - 0.17, c.front_dom(0.3)(x, y, z))

    def diffuser(x, y, z):
        return np.maximum(y - 0.38, c.back_dom(0.3)(x, y, z))

    def skirt(x, y, z):
        return np.maximum(np.maximum(y - 0.22, 0.84 - x), np.maximum(c.AXR + 0.40 - z, z - (c.AXF - 0.40)))

    def r_hood(x, y, z):                  # 前备箱盖
        return smax(smax(x - 0.62, 0.98 - z, 0.06), z - 2.05, 0.06)

    def r_deck(x, y, z):                  # 尾部舱盖：下沿在车尾立面上（别和甲板表面平行，不然切出一条宽黑带）
        return smax(smax(x - 0.50, z + 1.50, 0.05), 0.82 - y, 0.02)

    def door_dom(x, y, z, top=0.03, bot=0.22):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.75 - x)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(np.maximum(0.56 - y, 0.90 - z), z - (c.z_front(x, y) - 0.05))),
        (r_deck, lambda x, y, z: np.maximum(0.76 - y, z + 1.42)),
        (lambda x, y, z: z - (0.96 - 0.50 * (y - 0.30)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - (-0.62 + 0.13 * (y - 0.30)), lambda x, y, z: door_dom(x, y, z)),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.70 - x, np.abs(z - 0.15) - 0.95))
    return dict(
        mid=[(splitter, 'gloss'), (diffuser, 'gloss'), (skirt, 'gloss')],
        dlo=dlo, dlo_frame=0.012,
        ws=ws, ws_frit=0.03, rw=rw, rw_frit=0.025,
        hl=dict(f=hl, drl=lambda x, y, z: (0.575 + 0.15 * (x - 0.56) - 0.012) - y,
                proj=[(0.70, 0.565, 0.02), (0.81, 0.582, 0.02)], amber=lambda x, y, z: 0.88 - x),
        tl=dict(f=tl),
        grille=dict(f=centre, depth=0.03),
        intakes=[dict(f=corner, mat='grille', depth=0.04), dict(f=side_in, mat='grille', depth=0.06),
                 dict(f=rear_grille, mat='grille', depth=0.035), dict(f=engine, mat='grille', depth=0.015)],
        seams=seams, cuts=[belt], lod_cuts=[belt],
    )
