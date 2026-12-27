# 岩羊：原创豪华硬派越野（长 4.90 m、宽 2.0 m、高约 1.95 m）：四四方方的车身、平直车顶、立得很直的风挡，
# 外凸的方轮眉、横条粗格栅配两条竖向灯带、车尾挂一只带盖的备胎、车顶一排行李杆、侧踏板。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax, smin
from carbody import poly, circ, band, sdf_part, MI

LABEL = '硬派越野（岩羊）'
L, HW = 4.90, 1.0


def flares(c, x, y, z):
    """外凸的方轮眉：绕轮拱一圈，上边是平的"""
    d = 9.0
    for za in (c.AXF, c.AXR):
        a = np.abs(z - za)
        outer = poly(a, y, [(-1, 0.49), (0.575, 0.49), (0.60, 0.76), (0.43, 1.000), (-1, 1.010)], 0.04)
        d = np.minimum(d, smax(smax(outer, x - 0.992, 0.018), 0.86 - x, 0.01))
    return d


P = dict(
    L=L, HW=HW, axles=(-0.295, 0.312), WR=0.42, TW=0.28, arch_r=0.485, arch_y=0.43,
    seat=[0.42, 0.86, -0.02], view_h=1.2,
    top=[[-2.50, 1.02], [-2.46, 1.16], [-2.42, 1.235], [-2.35, 1.262], [-2.2, 1.27], [-1.4, 1.27], [-0.4, 1.268], [0.4, 1.265], [0.95, 1.262],
         [1.3, 1.255], [1.7, 1.244], [2.05, 1.228], [2.25, 1.205], [2.35, 1.17], [2.42, 1.10], [2.48, 0.98]],
    crown=[[-2.4, 0.012], [-1.0, 0.01], [0.9, 0.01], [1.2, 0.002], [2.0, 0.0], [2.4, 0.01]],
    side=[[0.33, 0.865], [0.40, 0.900], [0.50, 0.916], [0.66, 0.922], [0.86, 0.924], [1.05, 0.922], [1.17, 0.915], [1.24, 0.902], [1.31, 0.878]],
    flare=(0.0, 0.0),
    front=[[0.46, 2.32], [0.52, 2.39], [0.60, 2.43], [0.74, 2.445], [0.95, 2.445], [1.08, 2.435], [1.16, 2.405], [1.21, 2.36], [1.28, 2.26]],
    front_round=(0.075, 0.03, 4.0, 0.5, 1.1),
    back=[[0.48, -2.34], [0.54, -2.40], [0.62, -2.435], [0.78, -2.45], [1.05, -2.45], [1.20, -2.448], [1.33, -2.44]],
    back_round=(0.055, 0.015, 4.5, 0.45, 1.2),
    bot=[[-2.45, 0.60], [-2.3, 0.53], [-2.1, 0.44], [-1.9, 0.37], [-1.6, 0.35], [1.6, 0.35], [1.9, 0.37], [2.1, 0.43], [2.3, 0.51], [2.45, 0.57]],
    k_sh=(0.045, 0.028, -2.3, 1.9),
    k_ends=(0.05, 0.035, 0.05),
    roof=[[-2.52, 1.05], [-2.47, 1.24], [-2.44, 1.45], [-2.42, 1.64], [-2.39, 1.79], [-2.34, 1.872], [-2.24, 1.908], [-1.6, 1.930],
          [-0.6, 1.942], [0.2, 1.940], [0.38, 1.926], [0.50, 1.878], [0.62, 1.760], [0.76, 1.590], [0.90, 1.415], [1.01, 1.275], [1.08, 1.18], [1.15, 1.08]],
    crown_gh=[[-2.3, 0.02], [-1.0, 0.03], [0.3, 0.03], [1.0, 0.02]],
    xbelt=[[-2.45, 0.842], [-2.3, 0.862], [-1.5, 0.872], [0.0, 0.874], [0.6, 0.870], [1.0, 0.850], [1.15, 0.81]],
    tumble=0.15, gh_w=0.80, gh_yref=1.27, gh_z=(-0.69, 1.87), gh_floor=1.08, gh_floor_rel=0.035, k_gh=0.045,
    gh_back_clip=(1.22, 0.002, 0.03),
    ws_shift=(0.03, 0.40, 0.90, 0.02, -2.1, -2.35, 0.9),
    k_arch=0.012,
    add=[(flares, 0.012)],
    mirror=dict(c=(1.080, 1.395, 0.80), r=(0.090, 0.098, 0.045), box=0.032, arm=((0.955, 1.335, 0.80), (0.085, 0.018, 0.026)), xtrim=0.985, mat='gloss'),
    handles=[(0.10, 1.150), (-1.03, 1.150)],
    exhaust=dict(pts=[(0.70, 0.545)], r=0.040),
    plates=dict(front=0.60, rear=None, front_off=0.010),
    wipers=dict(z=1.04, items=[(0.24, 0.34), (-0.42, 0.30)], ang=50),
    seats=[dict(x=0.42, z=-0.02, y=0.86, w=0.26, back=0.33, head='big'),
           dict(x=0.34, z=-0.97, y=0.88, w=0.28, back=0.30, head='small', hx=0.36)],
    seat_mat='leather',
    dash=dict(ytop=1.245, zr=0.56, zf=1.20, ybot=0.78),
    console=dict(low=(0.95, 0.16, 0.50), stack=(1.06, 0.72, 0.22)),
    steer=dict(c=(0.42, 1.20, 0.40), tilt=0.52, hood=[0.42, 1.265, 0.64]),
    imirror=[0, 1.78, 0.44],
    floor=(0.66, 1.10, -2.32, 0.86),
    quads=[([0, 0.92, -1.45], [0.84, 0.92, -1.45], [0.84, 0.92, -2.34], [0, 0.92, -2.34], [0, 1, 0], 'dash')],
    cabin=(-2.36, 1.12, 0.66),
    view_far=dict(front=1.05, rear=1.05),
)


def _box2(a, b, ha, hb, r):
    qa, qb = np.abs(a) - ha + r, np.abs(b) - hb + r
    return np.hypot(np.maximum(qa, 0), np.maximum(qb, 0)) + np.minimum(np.maximum(qa, qb), 0) - r


def rack(c, lod):
    """车顶行李架：两根纵梁加五根横杆"""
    xr, z0, z1 = 0.70, -2.05, 0.10
    zm, zh = (z0 + z1) / 2, (z1 - z0) / 2

    def fn(x, y, z):
        yr = 1.942 + 0.02 * (z - 0.0) * 0
        bar = np.maximum(_box2(x - xr, y - (yr + 0.055), 0.018, 0.016, 0.008), np.abs(z - zm) - zh)
        d = bar
        for zf in np.linspace(z0 + 0.12, z1 - 0.12, 5):
            d = np.minimum(d, np.maximum(_box2(y - (yr + 0.058), z - zf, 0.010, 0.022, 0.006), x - xr))
        for zf in (z0 + 0.12, zm, z1 - 0.12):
            d = np.minimum(d, ck.box_sdf(x, y, z, (xr, yr + 0.01, zf), (0.02, 0.05, 0.04), 0.008))
        return d
    lo, hi = (-0.01, 1.86, z0 - 0.04), (xr + 0.05, 2.05, z1 + 0.04)
    return [sdf_part(fn, lo, hi, 0.016 if lod else 0.007, 260 if lod else 2600, True, 'trim')], []


def spare(c, lod):
    """车尾的备胎：黑胎边、车身色的盖子、中间一圈镀铬"""
    n = 20 if lod else 48
    z0 = -2.45
    p = [-0.10, 1.02, z0]
    tyre = ck.lathe_mesh([[-0.02, 0.30], [-0.02, 0.372], [-0.05, 0.392], [-0.15, 0.392], [-0.185, 0.372], [-0.195, 0.345]], n, MI['trim'], p)
    cover = ck.lathe_mesh([[-0.195, 0.348], [-0.212, 0.338], [-0.222, 0.30], [-0.226, 0.20], [-0.228, 0.155]], n, MI['paint'], p)
    ring = ck.lathe_mesh([[-0.228, 0.156], [-0.236, 0.150], [-0.236, 0.128], [-0.229, 0.122]], n, MI['chrome'], p)
    cap = ck.lathe_mesh([[-0.229, 0.123], [-0.230, 0.0]], n, MI['gloss'], p)
    out = [tyre, cover, ring, cap]
    if not lod:
        out.append(ck.box_mesh([0.60, 0.72, -2.458], [0.20, 0.07, 0.006], MI['plate']))     # 备胎占了中间，车牌挪到右边
    for m in out:                                                                            # 朝车尾：法线翻到外面
        s = np.sign((m.fnorm() * (m.cent() - np.array([-0.10, 1.02, z0 - 0.02]))).sum(1).mean())
        if s < 0 and m is not out[-1]:
            m.F = m.F[:, ::-1].copy()
            m.N = -m.N
    return [], out


def steps(c, lod):
    """侧踏板"""
    def fn(x, y, z):
        return ck.box_sdf(x, y, z, (0.935, 0.375, 0.04), (0.07, 0.018, 0.86), 0.012)
    return [sdf_part(fn, (0.84, 0.33, -0.86), (1.03, 0.42, 0.94), 0.02 if lod else 0.01, 60 if lod else 500, False, 'trim')], []


P['extra_parts'] = [rack, spare, steps]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.10), c.back_dom(0.10)

    def dlo(x, y, z):
        a = (TOP(z) + 0.030) - y
        b = 0.060 - (c.y_roof(x, z) - y)
        r = -2.20 - z
        return smax(smax(smax(a, b, 0.03), r, 0.04), 0.55 - x, 0.01)

    z_bp = lambda y: -0.13 + 0.0 * y
    z_cp = lambda y: -1.22 + 0.0 * y

    def ws(x, y, z):
        d = smax(0.50 - z, 1.285 - y, 0.03)
        return smax(d, x - (c.x_gh(y, z) - 0.055), 0.04)

    def rw(x, y, z):
        d = smax(1.33 - y, y - 1.80, 0.03)
        d = smax(d, x - 0.68, 0.05)
        return smax(d, z + 2.2, 0.01)

    def hl(x, y, z):                      # 方形大灯
        return np.maximum(poly(x, y, [(0.60, 0.92), (0.85, 0.92), (0.85, 1.09), (0.60, 1.09)], 0.03), fd(x, y, z))

    def hl_f(x, y, z):                    # 大灯和格栅连成一整块黑色面板
        return np.maximum(poly(x, y, [(-0.1, 0.865), (0.875, 0.865), (0.89, 0.90), (0.89, 1.11), (0.875, 1.145), (-0.1, 1.145)], 0.02), fd(x, y, z))

    def grille(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.895), (0.55, 0.895), (0.56, 0.92), (0.56, 1.09), (0.55, 1.115), (-0.1, 1.115)], 0.012), c.front_dom(0.12)(x, y, z))

    def lower(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.69), (0.62, 0.69), (0.64, 0.775), (-0.1, 0.775)], 0.015), c.front_dom(0.2)(x, y, z))

    def fog(x, y, z):
        return np.maximum(circ(x, y, (0.78, 0.69), 0.038), c.front_dom(0.25)(x, y, z))

    def fogp(x, y, z):
        return np.maximum(poly(x, y, [(0.69, 0.635), (0.87, 0.635), (0.87, 0.745), (0.69, 0.745)], 0.015), c.front_dom(0.25)(x, y, z))

    def skid_f(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.47), (0.52, 0.47), (0.58, 0.60), (-0.1, 0.60)], 0.012), c.front_dom(0.25)(x, y, z))

    def skid_r(x, y, z):
        return np.maximum(poly(x, y, [(-0.1, 0.49), (0.50, 0.49), (0.56, 0.60), (-0.1, 0.60)], 0.012), c.back_dom(0.25)(x, y, z))

    def tl(x, y, z):                      # 竖直方尾灯
        return np.maximum(poly(x, y, [(0.775, 0.93), (0.885, 0.93), (0.885, 1.19), (0.775, 1.19)], 0.012), bd(x, y, z))

    def clad(x, y, z):                    # 轮眉、门槛、保险杠下半截黑色
        fl = np.maximum(flares(c, x, y, z) - 0.004, 0.928 - x)
        low = np.maximum(y - 0.47, 0.70 - x)
        bump = np.maximum(y - 0.63, 2.00 - np.abs(z))
        return np.minimum(np.minimum(fl, low), bump)

    def strip(x, y, z):                   # 腰线下面一条防擦条（镀铬）
        return np.maximum(np.maximum(np.abs(y - 0.79) - 0.012, 0.86 - x), np.maximum(c.AXR + 0.61 - z, z - (c.AXF - 0.61)))

    def door_dom(x, y, z, top=0.03, bot=0.48):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.80 - x)

    def r_hood(x, y, z):
        return smax(smax(x - 0.80, 1.17 - z, 0.05), 1.16 - y, 0.02)

    def r_gate(x, y, z):
        return smax(smax(x - 0.755, z + 2.2, 0.03), 0.66 - y, 0.03)

    def r_rdoor(x, y, z):
        return smax(-1.24 - z, c.ARCH_R + 0.13 - np.hypot(z - c.AXR, y - c.ARCH_Y), 0.02)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(1.10 - y, 1.08 - z)),
        (r_gate, lambda x, y, z: np.maximum(0.58 - y, z + 2.15)),
        (lambda x, y, z: z - 0.90, lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - z_bp(y), lambda x, y, z: door_dom(x, y, z)),
        (r_rdoor, lambda x, y, z: np.maximum(door_dom(x, y, z), np.abs(z + 1.15) - 0.45)),
    ]
    belt = (lambda x, y, z: y - (TOP(z) - 0.004), lambda x, y, z: np.maximum(0.78 - x, np.abs(z + 0.65) - 1.75))
    return dict(
        pre=[(clad, 'trim')], mid=[(skid_f, 'steel'), (skid_r, 'steel'), (strip, 'chrome'), (hl_f, 'gloss')],
        dlo=dlo, pillars=[(lambda x, y, z: z - z_bp(y), 0.045), (lambda x, y, z: z - z_cp(y), 0.04)],
        ws=ws, ws_frit=0.035, rw=rw, rw_frit=0.03,
        hl=dict(f=hl, drl=lambda x, y, z: x - 0.632,
                proj=[(0.735, 1.005, 0.055)], amber=lambda x, y, z: 0.828 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: y - 0.985]),
        grille=dict(f=grille, depth=0.05, slats=dict(ys=[0.945, 1.005, 1.065], x1=0.55, depth=0.05, out=0.035, t=0.0125, mat='chrome')),
        intakes=[dict(f=lower, mat='grille', depth=0.03)],
        fogpanel=[fogp], fog=[fog],
        seams=seams, cuts=[belt] + band(lambda x, y, z: y - 0.79, 0.012, lambda x, y, z: np.maximum(0.84 - x, np.abs(z - 0.04) - 0.95)),
        lod_cuts=[belt],
    )
