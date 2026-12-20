# 红隼 GT：原创前置后驱双门跑车（长 4.45 m、宽 1.95 m、高约 1.27 m），长引擎盖、溜背、后翼子板鼓包、
# 后轮前的侧进气口、车尾黑色扩散器加中置双排气、两根支柱撑起的车身色尾翼。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax, smin
from carbody import poly, circ, sdf_part

LABEL = '跑车（红隼 GT）'
L, HW = 4.45, 0.975

P = dict(
    L=L, HW=HW, axles=(-0.30, 0.32), WR=0.34, TW=0.26, arch_r=0.38,
    seat=[0.38, 0.40, -0.42],
    # 下车身
    top=[[-2.225, 0.82], [-2.21, 0.92], [-2.18, 0.962], [-2.10, 0.975], [-1.9, 0.97], [-1.5, 0.955], [-1.0, 0.935],
         [-0.5, 0.915], [0.0, 0.90], [0.4, 0.885], [0.8, 0.86], [1.2, 0.82], [1.6, 0.775], [1.9, 0.73], [2.08, 0.69],
         [2.17, 0.65], [2.21, 0.61], [2.25, 0.565], [2.30, 0.50]],   # 端点越过车头：轮廓到头被截平会在车头留下一层薄鳍
    crown=[[-2.225, 0.02], [-2.0, 0.0], [-1.7, -0.035], [-1.2, -0.035], [-0.8, -0.01], [0.3, 0.0], [0.75, 0.0],
           [1.05, -0.04], [1.8, -0.05], [2.1, -0.03], [2.225, -0.01]],
    side=[[0.14, 0.880], [0.20, 0.905], [0.28, 0.920], [0.40, 0.928], [0.52, 0.931], [0.62, 0.929], [0.72, 0.922],
          [0.80, 0.908], [0.87, 0.888], [0.93, 0.862], [0.98, 0.83]],
    flare=(0.030, 0.045), flare_band=(0.30, 0.46, 0.84, 0.97),
    front=[[0.16, 2.08], [0.20, 2.17], [0.26, 2.21], [0.34, 2.225], [0.44, 2.225], [0.52, 2.218], [0.58, 2.20],
           [0.62, 2.165], [0.66, 2.11]],
    front_round=(0.26, 0.10, 2.2, 0.3, 0.7),
    back=[[0.24, -2.10], [0.30, -2.17], [0.38, -2.205], [0.50, -2.22], [0.62, -2.225], [0.76, -2.225], [0.86, -2.22],
          [0.92, -2.21], [0.96, -2.19], [0.98, -2.16]],
    back_round=(0.20, 0.08, 2.6, 0.4, 0.9),
    bot=[[-2.225, 0.30], [-2.1, 0.22], [-1.9, 0.17], [-1.6, 0.14], [1.5, 0.13], [1.85, 0.15], [2.05, 0.18], [2.225, 0.22]],
    k_sh=(0.06, 0.03, -2.0, 1.6),
    k_ends=(0.06, 0.05, 0.04),
    # 玻璃舱：溜背
    roof=[[-2.10, 0.92], [-1.98, 0.975], [-1.85, 1.02], [-1.65, 1.085], [-1.40, 1.155], [-1.15, 1.215], [-0.90, 1.255],
          [-0.65, 1.272], [-0.40, 1.275], [-0.20, 1.265], [-0.05, 1.245], [0.08, 1.21], [0.20, 1.155], [0.32, 1.085],
          [0.44, 1.005], [0.54, 0.935], [0.62, 0.87]],
    crown_gh=[[-2.0, 0.03], [-1.3, 0.05], [-0.4, 0.06], [0.2, 0.05], [0.6, 0.03]],
    xbelt=[[-2.0, 0.58], [-1.8, 0.68], [-1.5, 0.76], [-1.0, 0.805], [-0.4, 0.82], [0.1, 0.815], [0.4, 0.79], [0.6, 0.73]],
    tumble=0.42, gh_w=0.60, gh_yref=0.92, gh_z=(-0.75, 1.40), gh_floor=0.78, gh_floor_rel=0.03,
    ws_shift=(0.08, -0.10, 0.40, 0.12, -0.80, -1.50, 0.72),
    # 小部件
    mirror=dict(c=(0.98, 0.985, 0.30), r=(0.10, 0.05, 0.07), arm=((0.865, 0.955, 0.32), (0.07, 0.015, 0.03))),
    handles=[(-0.33, 0.845)],
    handle_mat='gloss',
    exhaust=dict(pts=[(0.13, 0.27)], r=0.045),
    plates=dict(front=0.41, rear=0.60, front_off=0.006),
    wipers=dict(z=0.52, items=[(0.18, 0.32), (-0.36, 0.28)], ang=24),
    # 内饰（双座）
    seats=[dict(x=0.38, z=-0.42, y=0.40, w=0.24, back=0.32, head='big', rake=0.38)],
    dash=dict(ytop=0.86, zr=0.10, zf=0.55, ybot=0.40),
    console=dict(low=(0.45, -0.20, 0.40), stack=(0.60, 0.25, 0.18)),
    steer=dict(c=(0.38, 0.74, 0.02), tilt=0.35, hood=[0.38, 0.84, 0.20]),
    imirror=[0, 1.16, 0.02],
    floor=(0.24, 0.55, -1.0, 0.82),
    quads=[([0, 0.88, -0.85], [0.75, 0.88, -0.85], [0.75, 0.88, -1.55], [0, 0.88, -1.55], [0, 1, 0], 'dash')],
    cabin=(-1.75, 0.60, 0.24),
)


def wing(c, lod):
    """尾翼：车身色翼板 + 两根黑色支柱 + 两头的端板"""
    zc, yc = -2.02, 1.095

    def blade(x, y, z):
        t = (y - yc) - 0.04 * (zc - z)                      # 后缘略高（攻角）
        d = (np.hypot((z - zc) / 0.11, t / 0.014) - 1.0) * 0.014
        return smax(d, x - 0.80, 0.008)

    def legs(x, y, z):
        st = ck.box_sdf(x, y, z, (0.46, 1.02, -2.03), (0.012, 0.07, 0.05), 0.008)
        ep = ck.box_sdf(x, y, z, (0.805, 1.09, -2.03), (0.006, 0.032, 0.09), 0.005)
        return np.minimum(st, ep)
    h, nb, nl = (0.012, 240, 80) if lod else (0.0045, 1400, 500)
    a = sdf_part(blade, (-0.02, yc - 0.05, zc - 0.15), (0.84, yc + 0.06, zc + 0.15), h, nb, True, 'paint')
    b = sdf_part(legs, (0.42, 0.93, -2.18), (0.83, 1.16, -1.87), h, nl, False, 'gloss')
    return [a, b], []


P['extra_parts'] = [wing]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.25), c.back_dom(0.15)

    def dlo(x, y, z):                     # 侧窗：门窗 + 小三角窗，尾部收成尖
        a = (TOP(z) + 0.02) - y
        b = 0.045 - (c.y_roof(x, z) - y)
        r = (-1.0 + 1.4 * (y - 0.95)) - z
        return smax(smax(smax(a, b, 0.03), r, 0.06), 0.55 - x, 0.01)

    z_q = lambda y: -0.49 + 0.10 * (y - 0.92)          # 门窗和三角窗的分隔

    def ws(x, y, z):
        d = smax((0.10 - 0.05 * (x / 0.6) ** 2) - z, 0.935 - y, 0.03)
        return smax(d, x - (c.x_gh(y, z) - 0.065), 0.04)

    def rw(x, y, z):
        d = smax(0.985 - y, y - (1.245 - 0.03 * (x / 0.6) ** 2), 0.03)
        d = smax(d, x - (c.x_gh(y, z) - 0.09), 0.05)
        return smax(d, z + 0.70, 0.01)

    def hl(x, y, z):                      # 细长后掠的大灯
        return np.maximum(poly(x, y, [(0.50, 0.68), (0.88, 0.62), (0.935, 0.665), (0.58, 0.728)], 0.014), fd(x, y, z))

    def grille(x, y, z):                  # 下面一整块梯形进气格栅
        return np.maximum(poly(x, y, [(-0.1, 0.30), (0.52, 0.30), (0.46, 0.52), (-0.1, 0.52)], 0.025), c.front_dom(0.2)(x, y, z))

    def side_in(x, y, z):                 # 车头两角的进气口
        return np.maximum(poly(x, y, [(0.62, 0.27), (0.86, 0.29), (0.84, 0.47), (0.66, 0.45)], 0.02), c.front_dom(0.3)(x, y, z))

    def vent(x, y, z):                    # 后轮前面的侧进气口
        return np.maximum(poly(z, y, [(-0.62, 0.42), (-0.90, 0.40), (-0.90, 0.58), (-0.66, 0.545)], 0.02), 0.85 - x)

    def tl(x, y, z):                      # 回旋镖形尾灯
        top = poly(x, y, [(0.42, 0.875), (0.93, 0.862), (0.955, 0.935), (0.50, 0.942)], 0.01)
        leg = poly(x, y, [(0.865, 0.79), (0.955, 0.79), (0.955, 0.93), (0.885, 0.93)], 0.01)
        return np.maximum(np.minimum(top, leg), bd(x, y, z))

    def splitter(x, y, z):
        return np.maximum(y - 0.20, c.front_dom(0.3)(x, y, z))

    def diffuser(x, y, z):
        return np.maximum(y - 0.36, c.back_dom(0.3)(x, y, z))

    def skirt(x, y, z):
        return np.maximum(np.maximum(y - 0.215, 0.82 - x), np.maximum(c.AXR + 0.40 - z, z - (c.AXF - 0.40)))

    def r_hood(x, y, z):
        return smax(smax(x - 0.74, 0.62 - z, 0.06), z - 1.92, 0.06)

    def r_trunk(x, y, z):
        return smax(smax(x - 0.74, z + 1.86, 0.05), 0.90 - y, 0.03)

    def door_dom(x, y, z, top=0.03, bot=0.22):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.75 - x)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(np.maximum(0.62 - y, 0.52 - z), z - (c.z_front(x, y) - 0.06))),
        (r_trunk, lambda x, y, z: np.maximum(0.84 - y, z + 1.78)),
        (lambda x, y, z: z - (0.78 - 0.55 * (y - 0.30)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - (-0.56 + 0.12 * (y - 0.30)), lambda x, y, z: door_dom(x, y, z)),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.70 - x, np.abs(z + 0.1) - 1.2))
    return dict(
        mid=[(splitter, 'gloss'), (diffuser, 'gloss'), (skirt, 'gloss')],
        dlo=dlo, pillars=[(lambda x, y, z: z - z_q(y), 0.016)], dlo_frame=0.012,
        ws=ws, ws_frit=0.03, rw=rw, rw_frit=0.028,
        hl=dict(f=hl, drl=lambda x, y, z: (0.728 - 0.17 * (x - 0.58) - 0.014) - y,
                proj=[(0.66, 0.676, 0.024), (0.78, 0.656, 0.024)], amber=lambda x, y, z: 0.875 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: x - 0.55]),
        grille=dict(f=grille, depth=0.035),
        intakes=[dict(f=side_in, mat='grille', depth=0.03), dict(f=vent, mat='grille', depth=0.03)],
        seams=seams, cuts=[belt], lod_cuts=[belt],
    )
