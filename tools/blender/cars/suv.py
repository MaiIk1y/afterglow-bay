# 山猫：原创中型 SUV（长 4.75 m、宽 1.95 m）。坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax, smin
from carbody import poly, circ, sdf_part

LABEL = 'SUV（山猫）'
L, HW = 4.75, 0.975

P = dict(
    L=L, HW=HW, axles=(-0.30, 0.31), WR=0.38, TW=0.25, arch_r=0.455,
    seat=[0.40, 0.72, -0.02], view_h=1.15,
    # 下车身：顶面中线（车尾 -> 车头）、横向拱起、侧面半宽（随高度）、车头 / 车尾轮廓、底面
    top=[[-2.375, 1.12], [-2.36, 1.20], [-2.33, 1.228], [-2.2, 1.235], [-1.6, 1.235], [-0.8, 1.215], [0.0, 1.195], [0.6, 1.180],
         [1.0, 1.172], [1.15, 1.165], [1.35, 1.155], [1.65, 1.135], [1.95, 1.105], [2.15, 1.075], [2.27, 1.045], [2.34, 1.01],
         [2.375, 0.96]],
    crown=[[-2.375, 0.025], [-2.0, 0.02], [1.0, 0.02], [1.25, 0.04], [2.375, 0.05]],
    side=[[0.27, 0.905], [0.33, 0.935], [0.42, 0.955], [0.55, 0.968], [0.70, 0.974], [0.85, 0.975], [0.98, 0.973],
          [1.08, 0.967], [1.15, 0.958], [1.21, 0.944], [1.27, 0.925]],
    flare=(0.016, 0.018), flare_band=(0.42, 0.58, 0.95, 1.05), scallop=(0.007, 0.90, 0.05, -2.1, 2.0),
    front=[[0.48, 2.27], [0.53, 2.33], [0.60, 2.36], [0.70, 2.373], [0.80, 2.375], [0.90, 2.370], [0.97, 2.355],
           [1.02, 2.33], [1.06, 2.29], [1.09, 2.24]],
    front_round=(0.16, 0.08, 2.6, 0.5, 1.0),
    back=[[0.50, -2.30], [0.56, -2.345], [0.64, -2.368], [0.75, -2.375], [0.90, -2.373], [1.02, -2.368], [1.12, -2.362],
          [1.20, -2.355], [1.26, -2.345]],
    back_round=(0.11, 0.05, 3.0, 0.45, 1.2),
    bot=[[-2.375, 0.52], [-2.25, 0.45], [-2.0, 0.36], [-1.75, 0.29], [-1.5, 0.27], [1.5, 0.27], [1.75, 0.29], [2.0, 0.35],
         [2.25, 0.43], [2.375, 0.48]],
    k_sh=(0.06, 0.03, -2.3, 1.15),
    k_ends=(0.07, 0.04, 0.06),
    # 玻璃舱：车顶中线（含风挡、尾门玻璃）、车顶拱起、窗台处半宽、侧窗内倾
    roof=[[-2.42, 1.00], [-2.38, 1.13], [-2.36, 1.215], [-2.32, 1.33], [-2.27, 1.46], [-2.22, 1.57], [-2.18, 1.645],
          [-2.13, 1.69], [-2.03, 1.712], [-1.6, 1.730], [-0.8, 1.742], [0.0, 1.745], [0.28, 1.738], [0.44, 1.715],
          [0.58, 1.655], [0.75, 1.535], [0.92, 1.39], [1.06, 1.255], [1.13, 1.18], [1.22, 1.09]],
    crown_gh=[[-2.3, 0.03], [-2.0, 0.04], [-1.0, 0.05], [0.3, 0.05], [0.7, 0.035], [1.2, 0.03]],
    xbelt=[[-2.36, 0.83], [-2.25, 0.865], [-2.0, 0.885], [-1.0, 0.893], [0.0, 0.893], [0.6, 0.885], [1.0, 0.865], [1.2, 0.82]],
    tumble=0.30, gh_w=0.74, gh_yref=1.20, gh_z=(-0.535, 1.835), gh_floor=1.0, gh_floor_rel=0.035,
    gh_back_clip=(1.16, 0.002, 0.03),
    ws_shift=(0.06, 0.40, 0.85, 0.07, -1.95, -2.25, 0.9),
    # 小部件
    mirror=dict(c=(1.075, 1.265, 0.90), r=(0.12, 0.075, 0.08), arm=((0.945, 1.245, 0.91), (0.075, 0.022, 0.03))),
    handles=[(0.08, 1.105), (-1.12, 1.115)],
    exhaust=dict(pts=[(0.62, 0.56)], r=0.038),
    plates=dict(front=0.62, rear=0.86, front_off=0.010),
    wipers=dict(z=1.10, items=[(0.24, 0.36), (-0.44, 0.30)], ang=36),
    # 内饰
    seats=[dict(x=0.40, z=-0.02, y=0.72, w=0.25, back=0.32, head='big'),
           dict(x=0.40, z=-1.05, y=0.75, w=0.36, back=0.29, head='small', hx=0.42)],
    dash=dict(ytop=1.20, zr=0.62, zf=1.32, ybot=0.68),
    console=dict(low=(0.86, 0.20, 0.50), stack=(0.98, 0.78, 0.25)),
    steer=dict(c=(0.40, 1.08, 0.42), tilt=0.50, hood=[0.40, 1.19, 0.68]),
    imirror=[0, 1.58, 0.52],
    floor=(0.58, 1.15, -2.28, 0.88),
    quads=[([0, 0.80, -1.45], [0.86, 0.80, -1.45], [0.86, 0.80, -2.28], [0, 0.80, -2.28], [0, 1, 0], 'dash')],
    cabin=(-2.30, 1.18, 0.58),
)


def spoiler(c, x, y, z):
    """车顶尾翼：顺着车顶往后伸出一截，跟着车顶横向拱起"""
    yy = y + c.CROWN_GH(z) * (x / c.P['gh_w']) ** 2
    d = poly(z, yy, [(-1.96, 1.722), (-2.255, 1.700), (-2.265, 1.672), (-2.08, 1.68)], 0.012)
    return smax(d, x - 0.68, 0.03)


def _rbox2(a, b, ha, hb, r):
    """二维圆角矩形距离"""
    qa, qb = np.abs(a) - ha + r, np.abs(b) - hb + r
    return np.hypot(np.maximum(qa, 0), np.maximum(qb, 0)) + np.minimum(np.maximum(qa, qb), 0) - r


def rails(c, lod):
    """车顶行李架：两根铝合金纵梁，两头各一个支脚"""
    xr, z0, z1 = 0.62, -1.90, 0.22

    def fn(x, y, z):
        yr = c.y_roof(np.full_like(z, xr), z)
        zm, zh = (z0 + z1) / 2, (z1 - z0) / 2
        bar = np.maximum(_rbox2(x - xr, y - (yr + 0.036), 0.017, 0.012, 0.006), np.abs(z - zm) - zh)
        feet = 1e9
        for zf in (z0 + 0.05, z1 - 0.05):
            ft = np.maximum(_rbox2(x - xr, y - (yr + 0.015), 0.019, 0.032, 0.006), np.abs(z - zf) - 0.05)
            feet = np.minimum(feet, ft)
        return smin(bar, feet, 0.012)
    lo, hi = (xr - 0.04, 1.60, z0 - 0.05), (xr + 0.04, 1.86, z1 + 0.05)
    if lod:
        m = sdf_part(fn, lo, hi, 0.012, 160, False, 'steel')
    else:
        m = sdf_part(fn, lo, hi, 0.005, 1400, False, 'steel')
    return [m], []


P['add'] = [(spoiler, 0.025)]
P['extra_parts'] = [rails]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.14), c.back_dom(0.15)

    def dlo(x, y, z):                     # 侧窗整体开口（含黑框）
        a = (TOP(z) + 0.026) - y
        b = 0.05 - (c.y_roof(x, z) - y)
        r = (-2.06 + 0.18 * (y - 1.22)) - z
        return smax(smax(smax(a, b, 0.03), r, 0.05), 0.55 - x, 0.01)

    z_bp = lambda y: -0.10 + 0.06 * (y - 1.2)        # B 柱
    z_cp = lambda y: -1.30 + 0.10 * (y - 1.2)        # C 柱（后门窗和后三角窗之间）

    def ws(x, y, z):
        d = smax((0.50 - 0.05 * (x / 0.7) ** 2) - z, 1.185 - y, 0.03)
        return smax(d, x - (c.x_gh(y, z) - 0.07), 0.04)

    def rw(x, y, z):
        d = smax(1.27 - y, y - (1.625 - 0.04 * (x / 0.7) ** 2), 0.03)
        d = smax(d, x - (c.x_gh(y, z) - 0.09), 0.05)
        return smax(d, z + 2.0, 0.01)

    def hl(x, y, z):
        return np.maximum(poly(x, y, [(0.43, 0.915), (0.90, 0.935), (0.935, 0.995), (0.47, 0.99)], 0.015), fd(x, y, z))

    def tl(x, y, z):
        back = np.maximum(poly(x, y, [(0.44, 1.045), (0.955, 1.03), (0.95, 1.18), (0.46, 1.17)], 0.015), bd(x, y, z))
        side = np.maximum(poly(z, y, [(-2.42, 1.02), (-2.24, 1.04), (-2.22, 1.17), (-2.42, 1.19)], 0.012), 0.85 - x)
        return np.minimum(back, side)

    def grille(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.70), (0.44, 0.71), (0.46, 0.895), (-0.1, 0.90)], 0.03), c.front_dom(0.15)(x, y, z))

    def lower(x, y, z):                   # 保险杠下面的进气口
        return np.maximum(poly(x, y, [(-0.1, 0.585), (0.40, 0.59), (0.43, 0.655), (-0.1, 0.66)], 0.012), c.front_dom(0.2)(x, y, z))

    def fogp(x, y, z):
        return np.maximum(poly(x, y, [(0.62, 0.55), (0.90, 0.56), (0.92, 0.68), (0.64, 0.68)], 0.02), c.front_dom(0.25)(x, y, z))

    def fog(x, y, z):
        return np.maximum(circ(x, y, (0.78, 0.615), 0.032), c.front_dom(0.25)(x, y, z))

    def skid_f(x, y, z):                  # 前后银色护板
        return np.maximum(poly(x, y, [(-0.1, 0.475), (0.50, 0.48), (0.53, 0.56), (-0.1, 0.565)], 0.012), c.front_dom(0.2)(x, y, z))

    def skid_r(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.525), (0.52, 0.53), (0.55, 0.60), (-0.1, 0.605)], 0.012), c.back_dom(0.2)(x, y, z))

    def clad(x, y, z):                    # 轮拱、侧裙和保险杠下沿的黑色塑料护板
        side = np.minimum(c.arch_dist(y, z) - (c.ARCH_R + 0.075), y - 0.43)
        side = np.maximum(side, 0.80 - x)
        bump = np.maximum(y - 0.56, 2.02 - np.abs(z))
        return np.minimum(side, bump)

    def door_dom(x, y, z, top=0.03, bot=0.44):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.80 - x)

    def r_hood(x, y, z):
        return smax(smax(x - 0.80, 1.22 - z, 0.06), 1.02 - y, 0.03)

    def r_gate(x, y, z):                  # 尾门（上沿在车顶、尾翼前面；两边沿着 D 柱的后表面走）
        xs = np.minimum(0.78, c.x_gh(y, z) - 0.06)
        return smax(smax(x - xs, z + 2.06, 0.04), 0.64 - y, 0.03)

    def r_rdoor(x, y, z):
        return smax(-1.30 - z, c.ARCH_R + 0.04 - np.hypot(z - c.AXR, y - c.ARCH_Y), 0.02)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(0.94 - y, 1.10 - z)),
        (r_gate, lambda x, y, z: np.maximum(0.56 - y, z + 1.95)),
        (lambda x, y, z: z - (0.96 - 0.04 * (y - 0.3)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - z_bp(y), lambda x, y, z: door_dom(x, y, z)),
        (r_rdoor, lambda x, y, z: np.maximum(door_dom(x, y, z), np.abs(z + 1.20) - 0.45)),
        (lambda x, y, z: z - (2.06 + 0.6 * (y - 0.75)), lambda x, y, z: np.maximum(np.maximum(0.66 - y, y - 0.92), 0.72 - x)),
        (lambda x, y, z: z + 2.18, lambda x, y, z: np.maximum(np.maximum(0.50 - y, y - 0.64), 0.70 - x)),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.80 - x, np.abs(z + 0.55) - 1.6))
    return dict(
        pre=[(clad, 'trim')], mid=[(skid_f, 'steel'), (skid_r, 'steel')],
        dlo=dlo, pillars=[(lambda x, y, z: z - z_bp(y), 0.045), (lambda x, y, z: z - z_cp(y), 0.035)],
        ws=ws, ws_frit=0.035, rw=rw, rw_frit=0.03,
        hl=dict(f=hl, drl=lambda x, y, z: (0.99 + 0.04 * (x - 0.47) - 0.018) - y,
                proj=[(0.58, 0.948, 0.024), (0.72, 0.953, 0.024)], amber=lambda x, y, z: 0.86 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: y - 1.075, lambda x, y, z: x - 0.80, lambda x, y, z: 0.62 - x],
                bar=(1.105, 0.006, lambda x, y, z: np.maximum(x - 0.45, bd(x, y, z)))),
        grille=dict(f=grille, depth=0.03, surround=0.022, smat='chrome',
                    slats=dict(ys=[0.755, 0.80, 0.845], x1=lambda y: 0.43 + (y - 0.71) * 0.1 - 0.02)),
        intakes=[dict(f=lower, mat='grille', depth=0.02)],
        fogpanel=[fogp], fog=[fog],
        seams=seams, cuts=[belt], lod_cuts=[belt],
    )
