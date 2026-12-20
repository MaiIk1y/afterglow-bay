# 原创中型轿车（流明 / 出租车 / 警车共用）的车身：形体全部用距离场描述，脚本生成，不用任何外部素材。
# 运行：python sedan.py [shape|full]   （需要 bpy、numpy、scipy、scikit-image）
import os
import sys
import numpy as np
import carkit as ck
from carkit import Prof, smin, smax, sstep

# 检查图存到哪里（可用环境变量 RENDER_OUT 改）
OUT = os.environ.get('RENDER_OUT', '/tmp/bl/out')

# ---------- 尺寸（和游戏里 VT.lumen、STYLES.sedan 对齐） ----------
L, HW = 4.7, 0.92
AXF, AXR = 0.31 * L, -0.30 * L          # 前后轴 z
WR, TW = 0.33, 0.22                     # 轮胎半径、宽
WX = HW - TW / 2 - 0.035                # 轮子中心 x
ARCH_Y, ARCH_R, WELL_X = 0.34, 0.378, 0.56

# ---------- 下车身（引擎盖、车门、行李箱） ----------
# 顶面中线高度（车尾 -> 车头）；车舱下面这段就是腰线处的门顶平台
TOP_C = Prof([[-2.40, 1.060], [-2.30, 1.083], [-2.24, 1.089], [-2.10, 1.081], [-1.80, 1.069], [-1.45, 1.053],
              [-1.20, 1.034], [-0.60, 1.004], [0.40, 0.996], [1.00, 0.990], [1.12, 0.985], [1.40, 0.956],
              [1.75, 0.908], [2.05, 0.860], [2.22, 0.826], [2.40, 0.800]])
CROWN = Prof([[-2.4, 0.03], [-1.5, 0.03], [-1.25, 0.016], [1.0, 0.016], [1.2, 0.026], [2.4, 0.026]])
# 侧面横截面：半宽随高度变化（门槛内收、腰部最宽、肩线 0.87 处折一下再内收到窗台）
SIDE = Prof([[0.15, 0.834], [0.20, 0.856], [0.28, 0.881], [0.40, 0.899], [0.55, 0.909], [0.66, 0.912],
             [0.76, 0.910], [0.84, 0.904], [0.875, 0.899], [0.90, 0.892], [0.95, 0.882], [1.02, 0.868], [1.10, 0.85]])
# 车头侧视轮廓（车头最前端的 z 随高度）
FRONT = Prof([[0.18, 2.230], [0.22, 2.275], [0.28, 2.315], [0.36, 2.340], [0.46, 2.352], [0.55, 2.350],
              [0.64, 2.342], [0.72, 2.326], [0.78, 2.300], [0.82, 2.270]])
BACK = Prof([[0.26, -2.240], [0.30, -2.282], [0.36, -2.316], [0.45, -2.336], [0.55, -2.346], [0.65, -2.350],
             [0.75, -2.350], [0.85, -2.345], [0.95, -2.331], [1.02, -2.312], [1.07, -2.287], [1.10, -2.258]])
BOT = Prof([[-2.40, 0.34], [-2.22, 0.30], [-2.00, 0.245], [-1.80, 0.19], [1.80, 0.19], [2.00, 0.205], [2.20, 0.225], [2.40, 0.25]])

# ---------- 玻璃舱（风挡、车顶、后窗、侧窗） ----------
ROOF_C = Prof([[-1.70, 0.92], [-1.42, 1.052], [-1.20, 1.170], [-0.98, 1.288], [-0.78, 1.378], [-0.55, 1.425],
               [-0.25, 1.445], [0.05, 1.437], [0.30, 1.405], [0.45, 1.360], [0.70, 1.215], [0.95, 1.075],
               [1.12, 0.985], [1.35, 0.860]])
XBELT = Prof([[-1.55, 0.76], [-1.30, 0.82], [-1.00, 0.848], [-0.50, 0.856], [0.30, 0.856], [0.80, 0.846], [1.00, 0.826], [1.15, 0.79], [1.30, 0.72]])
TUMBLE = 0.41     # 侧窗内倾（每升高 1 m 往里收 0.41 m）


def _n2(f, a, b, h=2e-3):
    """高度场 f(a, b) 的梯度模长（把高度差换成近似距离用）"""
    fa = (f(a + h, b) - f(a - h, b)) / (2 * h)
    fb = (f(a, b + h) - f(a, b - h)) / (2 * h)
    return np.sqrt(1 + fa * fa + fb * fb)


def y_top(x, z):
    return TOP_C(z) - CROWN(z) * (x / 0.9) ** 2


def x_side(y, z):
    flare = 0.011 * np.exp(-((z - AXF) / 0.5) ** 2) + 0.014 * np.exp(-((z - AXR) / 0.55) ** 2)
    band = sstep(0.36, 0.52, y) * (1 - sstep(0.80, 0.90, y))
    scal = 0.007 * np.exp(-((y - 0.43) / 0.07) ** 2) * sstep(-1.15, -0.85, z) * (1 - sstep(0.85, 1.10, z))
    return SIDE(y) + flare * band - scal


def z_front(x, y):
    return FRONT(y) - (0.17 + 0.10 * sstep(0.2, 0.8, y)) * (np.abs(x) / 0.92) ** 3.0


def z_back(x, y):
    return BACK(y) + (0.17 + 0.08 * sstep(0.3, 1.0, y)) * (np.abs(x) / 0.92) ** 2.8


CROWN_GH = Prof([[-1.6, 0.03], [-0.95, 0.03], [-0.6, 0.055], [0.2, 0.055], [0.5, 0.03], [1.4, 0.03]])


def ws_shift(x, z):
    return (x / 0.8) ** 2 * (0.06 * sstep(0.15, 0.55, z) - 0.05 * sstep(-0.45, -0.85, z))


def y_roof(x, z):
    return ROOF_C(z + ws_shift(x, z)) - CROWN_GH(z) * (x / 0.66) ** 2


def x_gh(y, z):
    return XBELT(z) - (y - 1.0) * TUMBLE


def lower_body(x, y, z):
    d_top = (y - y_top(x, z)) / _n2(y_top, x, z)
    d_side = (x - x_side(y, z)) / _n2(x_side, y, z)
    d_front = (z - z_front(x, y)) / _n2(z_front, x, y)
    d_back = (z_back(x, y) - z) / _n2(z_back, x, y)
    d_bot = (BOT(z) - y)
    k_sh = 0.05 - 0.03 * sstep(-1.55, -1.25, z) * (1 - sstep(0.95, 1.2, z))   # 窗台那段肩部更利落
    d = smax(d_top, d_side, k_sh)
    d = smax(d, d_front, 0.06)
    d = smax(d, d_back, 0.045)
    return smax(d, d_bot, 0.05)


def greenhouse(x, y, z):
    d_top = (y - y_roof(x, z)) / _n2(y_roof, x, z)
    d_side = (x - x_gh(y, z)) / np.sqrt(1 + TUMBLE ** 2)
    d = smax(d_top, d_side, 0.035)
    d = smax(d, 0.80 - y, 0.01)
    return smax(d, np.abs(z + 0.1) - 1.75, 0.02)


def wheel_arch(x, y, z):
    a = np.minimum(np.sqrt((y - ARCH_Y) ** 2 + (z - AXF) ** 2), np.sqrt((y - ARCH_Y) ** 2 + (z - AXR) ** 2)) - ARCH_R
    return smax(a, WELL_X - x, 0.01)


def body(x, y, z):
    x = np.abs(x)
    d = smin(lower_body(x, y, z), greenhouse(x, y, z), 0.012)
    fin = ck.ell_sdf(x, y, z, (0, 1.40, -0.66), (0.028, 0.055, 0.10))
    d = smin(d, fin, 0.01)
    return smax(d, -wheel_arch(x, y, z), 0.012)


WHEEL = dict(r=WR, w=TW, x=WX, zf=AXF, zr=AXR)

# ---------- 材质（名字和 carmodel.js 里的 MT 对应） ----------
MATS = ['paint', 'paintDoor', 'trim', 'gloss', 'under', 'well', 'seam', 'chrome', 'head', 'tail', 'amber', 'lens',
        'plate', 'grille', 'seat', 'dash', 'glass']
MI = {n: i for i, n in enumerate(MATS)}

# ---------- 车身上的特征区域（函数值 < 0 = 在区域里） ----------
def z_bp(y):      # B 柱中线
    return -0.40 + 0.08 * (y - 1.0)


def z_qd(y):      # 后门玻璃和三角窗之间的竖框
    return -1.085 + 0.20 * (y - 1.04)


def f_dlo(x, y, z):          # 侧窗整体开口（含黑框）
    a = (TOP_C(z) + 0.024) - y
    b = 0.045 - (y_roof(x, z) - y)
    c = (-1.30 + (y - 1.04) / 0.52) - z
    d = smax(smax(a, b, 0.03), c, 0.05)
    return smax(d, 0.5 - x, 0.01)


def f_bp(x, y, z):
    return np.maximum(np.abs(z - z_bp(y)) - 0.042, f_dlo(x, y, z))


def f_qd(x, y, z):
    return np.maximum(np.abs(z - z_qd(y)) - 0.011, f_dlo(x, y, z))


def f_ws(x, y, z):           # 前风挡（含黑边）
    d = smax((0.385 - 0.05 * (x / 0.6) ** 2) - z, 1.005 - y, 0.03)
    d = smax(d, x - (x_gh(y, z) - 0.065), 0.04)
    return smax(d, 0.2 - z, 0.01)


def f_rw(x, y, z):           # 后风挡
    d = smax(z - (-0.80 + 0.04 * (x / 0.6) ** 2), 1.075 - y, 0.03)
    d = smax(d, x - (x_gh(y, z) - 0.085), 0.05)
    return smax(d, z + 0.3, 0.01)


def f_hl(x, y, z):           # 大灯
    u = hl_u(x)
    d = smax(y - (0.792 - 0.035 * u), (0.700 + 0.012 * u) - y, 0.02)
    d = smax(d, 0.425 - x, 0.03)
    return smax(d, 1.975 - z, 0.03)


def f_tl(x, y, z):           # 尾灯
    d = smax(y - 0.985, 0.862 - y, 0.02)
    d = smax(d, 0.37 - x, 0.03)
    return smax(d, z + 2.06, 0.03)


def bar_dom(x, y, z):        # 尾灯之间、行李箱盖后脸
    return np.maximum(x - 0.372, z + 2.15)


def f_bar(x, y, z):          # 贯穿式灯条
    return np.maximum(np.abs(y - 0.9435) - 0.0085, bar_dom(x, y, z))


def hl_u(x):
    return np.clip((x - 0.42) / 0.45, 0, 1)


def f_drl(x, y, z):          # 大灯上沿的日行灯条
    return np.maximum((0.770 - 0.035 * hl_u(x)) - y, f_hl(x, y, z) + 0.007)


def f_proj(x, y, z):         # 两个透镜
    r = np.minimum(np.hypot(x - 0.53, y - 0.733), np.hypot(x - 0.665, y - 0.728))
    return np.maximum(r - 0.024, 2.0 - z)


def f_projring(x, y, z):
    r = np.minimum(np.hypot(x - 0.53, y - 0.733), np.hypot(x - 0.665, y - 0.728))
    return np.maximum(r - 0.032, 2.0 - z)


def f_gr(x, y, z):           # 上格栅
    d = smax(x - (0.37 + 0.13 * (0.722 - y) / 0.19), 0.535 - y, 0.05)
    d = smax(d, y - 0.722, 0.04)
    return smax(d, 2.05 - z, 0.01)


def f_li(x, y, z):           # 下进气口
    d = smax(smax(x - 0.56, 0.228 - y, 0.04), y - 0.345, 0.03)
    return smax(d, 2.0 - z, 0.01)


def f_fv(x, y, z):           # 两角的雾灯饰板
    d = smax(smax(0.625 - x, x - 0.80, 0.03), smax(0.255 - y, y - 0.372, 0.03), 0.03)
    return smax(d, 1.95 - z, 0.01)


def f_fog(x, y, z):          # 雾灯（饰板里的小圆灯）
    return smax(np.sqrt((x - 0.70) ** 2 + (y - 0.313) ** 2) - 0.032, 1.95 - z, 0.01)


# 缝线：区域边界两侧各 SW 宽的一条（压进去 3 mm、刷成黑色）
SW = 0.0022


def r_hood(x, y, z):
    return smax(smax(x - 0.775, 1.158 - z, 0.05), 0.803 - y, 0.03)


def r_trunk(x, y, z):
    return smax(smax(x - 0.74, z + 1.448, 0.05), 0.722 - y, 0.03)


def door_dom(x, y, z, top=0.0, bot=0.255):   # 车门范围：窗台以下（top 往上多留一点）、门槛以上、侧面
    return np.maximum(np.maximum(y - (TOP_C(z) - 0.004 + top), bot - y), 0.75 - x)


def l_fdoor(x, y, z):
    return z - (1.03 - 0.03 * (y - 0.26))


def l_bp(x, y, z):
    return z - z_bp(y)


def r_rdoor(x, y, z):        # 后门后沿：竖线，下面绕着后轮拱
    return smax(-1.13 - z, ARCH_R + 0.04 - np.sqrt((z - AXR) ** 2 + (y - ARCH_Y) ** 2), 0.02)


def l_rocker(x, y, z):
    return y - 0.262


def l_fbump(x, y, z):
    return z - (1.733 + 2.9 * (y - 0.616))


def r_rbump(x, y, z):
    return smax(z + 1.75, y - 0.62, 0.02)


# (缝线所在的区域边界函数, 缝线的范围)
SEAMS = [
    (r_hood, lambda x, y, z: np.maximum(0.74 - y, 1.1 - z)),
    (r_trunk, lambda x, y, z: np.maximum(0.60 - y, z + 1.40)),
    (l_fdoor, lambda x, y, z: door_dom(x, y, z, 0.03, 0.235)),
    (l_bp, lambda x, y, z: door_dom(x, y, z, 0.03, 0.235)),
    (r_rdoor, lambda x, y, z: np.maximum(door_dom(x, y, z, 0.03, 0.235), np.abs(z + 1.1) - 0.25)),
    (l_rocker, lambda x, y, z: np.maximum(0.8 - x, np.maximum(-1.05 - z, z - 1.08))),
    (l_fbump, lambda x, y, z: np.maximum(np.maximum(0.50 - y, y - 0.75), 0.65 - x)),
    (r_rbump, lambda x, y, z: np.maximum(0.40 - y, z + 1.6)),
]


def in_door(x, y, z):
    """警车涂装的车门区域（两扇门）"""
    return (l_fdoor(x, y, z) < 0) & (r_rdoor(x, y, z) < 0) & (door_dom(x, y, z) < 0)


def arch_dist(y, z):
    return np.minimum(np.sqrt((y - ARCH_Y) ** 2 + (z - AXF) ** 2), np.sqrt((y - ARCH_Y) ** 2 + (z - AXR) ** 2))


def f_lip(x, y, z):          # 轮拱里面（轮罩）
    return arch_dist(y, z) - ARCH_R - 0.006


TRIMS = [  # 黑色塑料：门槛最下沿、前唇、后扩散器
    (lambda x, y, z: y - 0.212, lambda x, y, z: np.maximum(0.78 - x, np.abs(z - 0.02) - 1.02)),
    (lambda x, y, z: y - 0.232, lambda x, y, z: 1.95 - z),
    (lambda x, y, z: y - 0.345, lambda x, y, z: z + 2.05),
]
DOOR_LINE = (lambda x, y, z: y - (TOP_C(z) - 0.004), lambda x, y, z: np.maximum(0.75 - x, np.abs(z + 0.05) - 1.1))


def bar_dom2(x, y, z):
    return np.maximum(x - 0.40, z + 2.15)


def band(f, w, dom=None):
    return [(lambda x, y, z: f(x, y, z) - w, dom), (lambda x, y, z: -f(x, y, z) - w, dom)]


# 切分列表：(函数, 范围)；范围为 None = 整个车身
CUTS = ([(f_dlo, None), (lambda x, y, z: f_dlo(x, y, z) + 0.014, None)]
        + band(lambda x, y, z: z - z_bp(y), 0.042, f_dlo) + band(lambda x, y, z: z - z_qd(y), 0.011, f_dlo)
        + [(f_ws, None), (lambda x, y, z: f_ws(x, y, z) + 0.03, None), (f_rw, None), (lambda x, y, z: f_rw(x, y, z) + 0.028, None),
           (f_hl, None), (lambda x, y, z: f_hl(x, y, z) + 0.007, None), (lambda x, y, z: z - 2.06, f_hl),
           (lambda x, y, z: (0.770 - 0.035 * hl_u(x)) - y, f_hl), (f_proj, None), (f_projring, None),
           (f_tl, None), (lambda x, y, z: f_tl(x, y, z) + 0.007, None), (lambda x, y, z: y - 0.888, f_tl), (lambda x, y, z: x - 0.60, f_tl)]
        + band(lambda x, y, z: y - 0.9435, 0.0085, bar_dom2)
        + [(f_gr, None), (lambda x, y, z: f_gr(x, y, z) + 0.012, None), (f_li, None), (f_fv, None), (f_fog, None), (f_lip, None)]
        + TRIMS + [DOOR_LINE]
        + [c for f, d in SEAMS for c in band(f, SW, d)])
# 需要切得更细的弯曲轮廓
CURVY = [f_dlo, f_ws, f_rw, f_hl, f_tl, f_gr, f_li, f_fv, f_fog, f_proj, f_projring]


def near_curvy(V):
    x, y, z = np.abs(V[:, 0]), V[:, 1], V[:, 2]
    return np.min([np.abs(f(x, y, z)) for f in CURVY], axis=0)


def assign(m, lod=0):
    c = m.cent()
    x, y, z = np.abs(c[:, 0]), c[:, 1], c[:, 2]
    n = m.fnorm()
    V, F = m.V, m.F
    Vx, Vy, Vz = np.abs(V[:, 0]), V[:, 1], V[:, 2]
    tmax = lambda v: v[F].max(1)       # 三个顶点里的最大值（整块都在条带里才算，免得切到一半的三角形长出“牙齿”）
    M = np.full(len(c), MI['paint'])
    M[in_door(x, y, z)] = MI['paintDoor']
    for f, d in TRIMS:
        M[(tmax(f(Vx, Vy, Vz)) < 2e-4) & (d(x, y, z) < 0)] = MI['trim']
    for f, d in SEAMS:
        M[(tmax(np.abs(f(Vx, Vy, Vz))) < SW + 3e-4) & (d(x, y, z) < 0)] = MI['seam']
    hl = f_hl(x, y, z)
    M[hl < 0] = MI['lens']
    M[f_drl(x, y, z) < 0] = MI['head']
    M[f_projring(x, y, z) < 0] = MI['gloss']
    M[f_proj(x, y, z) < 0] = MI['head']
    M[(hl < -0.007) & (z < 2.06)] = MI['amber']
    M[(hl < 0) & (hl > -0.007)] = MI['gloss']
    tl = f_tl(x, y, z)
    M[tl < 0] = MI['tail']
    M[(tl < -0.007) & (y < 0.888) & (x < 0.60)] = MI['lens']
    M[(tl < 0) & (tl > -0.007)] = MI['gloss']
    M[(tmax(np.abs(Vy - 0.9435)) < 0.0088) & (bar_dom2(x, y, z) < 0)] = MI['tail']
    gr = f_gr(x, y, z)
    M[gr < 0] = MI['chrome']
    M[gr < -0.012] = MI['grille']
    M[f_li(x, y, z) < 0] = MI['grille']
    M[f_fv(x, y, z) < 0] = MI['trim']
    M[f_fog(x, y, z) < 0] = MI['lens']
    # 车窗：黑框、B 柱、玻璃
    dl = f_dlo(x, y, z)
    M[dl < 0] = MI['gloss']
    side_glass = (dl < -0.014) & (f_bp(x, y, z) > 0) & (f_qd(x, y, z) > 0)
    ws, rw = f_ws(x, y, z), f_rw(x, y, z)
    M[(ws < 0) | (rw < 0)] = MI['gloss']
    M[side_glass | (ws < -0.03) | (rw < -0.028)] = MI['glass']
    # 轮拱内侧、车底
    M[f_lip(x, y, z) < 0] = MI['well']
    M[(y < 0.2) & (n[:, 1] < -0.6)] = MI['under']
    if lod:   # 远处：灯整块发光色，格栅整块深色，没有缝线
        M[np.isin(M, [MI['seam'], MI['paintDoor']])] = MI['paint']
        M[(hl < 0)] = MI['head']
        M[(tl < 0) | ((tmax(np.abs(Vy - 0.9435)) < 0.0088) & (bar_dom2(x, y, z) < 0))] = MI['tail']
        M[f_gr(x, y, z) < 0] = MI['grille']
        M[f_fv(x, y, z) < 0] = MI['trim']
        M[in_door(x, y, z) & (M == MI['paint'])] = MI['paintDoor']
    return M


def surf_z(x, y, front=True, lo=1.5, hi=2.6):
    """车身表面在 (x, y) 处最前（或最后）的 z：沿 z 二分"""
    x, y = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(y, float))
    a = np.full(x.shape, lo if front else -lo)
    b = np.full(x.shape, hi if front else -hi)
    for _ in range(40):
        mid = (a + b) / 2
        inside = body(x, y, mid) < 0
        a = np.where(inside, mid, a)
        b = np.where(inside, b, mid)
    return (a + b) / 2


def surf_x(y, z):
    y, z = np.atleast_1d(np.asarray(y, float)), np.atleast_1d(np.asarray(z, float))
    a, b = np.zeros(y.shape), np.full(y.shape, 1.2)
    for _ in range(40):
        mid = (a + b) / 2
        inside = body(mid, y, z) < 0
        a = np.where(inside, mid, a)
        b = np.where(inside, b, mid)
    return (a + b) / 2


def surf_y(x, z):
    x, z = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(z, float))
    a, b = np.full(x.shape, 0.3), np.full(x.shape, 1.8)
    for _ in range(40):
        mid = (a + b) / 2
        inside = body(x, mid, z) < 0
        a = np.where(inside, mid, a)
        b = np.where(inside, b, mid)
    return (a + b) / 2


def open_boundary_verts(F):
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1)
    u, c = np.unique(E, axis=0, return_counts=True)
    return np.unique(u[c == 1])


def sdf_part(fn, lo, hi, h, target, half, mat):
    """小部件：等值面 -> （只留 x>=0 半边）-> 减面 -> 投回表面 -> 法线"""
    m = ck.mesh_sdf(fn, lo, hi, h)
    if half:
        m = ck.cut(m, lambda x, y, z: -x)
        m = m.sub(m.cent()[:, 0] > 0)
    if len(m.F) > target:
        m = ck.decimate(m, target)
    m.V = ck.project(fn, m.V, 2)
    if half:
        b = open_boundary_verts(m.F)
        m.V[b, 0] = 0
    m.N = ck.unit(ck.grad(fn, m.V))
    if half:
        m.N[b, 0] = 0
        m.N = ck.unit(m.N)
    m.M = np.full(len(m.F), MI[mat]) if isinstance(mat, str) else mat(m)
    return m


# ---------- 外饰小部件 ----------
MIR_Z = 0.80


def mirror_sdf(x, y, z):
    house = smax(ck.ell_sdf(x, y, z, (1.0, 1.078, MIR_Z), (0.118, 0.066, 0.078)), (MIR_Z - 0.035) - z, 0.008)
    arm = ck.box_sdf(x, y, z, (0.885, 1.05, MIR_Z + 0.005), (0.06, 0.02, 0.03), 0.012)
    return smin(house, arm, 0.02)


def f_mglass(x, y, z):
    return np.maximum(np.maximum(np.abs(x - 1.0) - 0.098, np.abs(y - 1.078) - 0.05), z - (MIR_Z - 0.03))


def mirror_part():
    m = sdf_part(mirror_sdf, (0.8, 0.98, MIR_Z - 0.06), (1.14, 1.17, MIR_Z + 0.1), 0.004, 900, False, 'paint')
    m = ck.refine(m, lambda V: np.abs(f_mglass(V[:, 0], V[:, 1], V[:, 2])), 0.012, mirror_sdf, 2)
    m = ck.cut(m, f_mglass, mirror_sdf)
    m = ck.cut(m, lambda x, y, z: x - 0.93, mirror_sdf)
    m.N = ck.unit(ck.grad(mirror_sdf, m.V))
    c = m.cent()
    M = np.full(len(c), MI['paint'])
    M[c[:, 0] < 0.93] = MI['trim']
    g = f_mglass(c[:, 0], c[:, 1], c[:, 2]) < 0
    M[g] = MI['chrome']
    m.M = M
    m, _ = ck.inset(m, g, 0.004, MI['trim'])
    return m


def handle_part(zc, yc):
    xs = float(surf_x(yc, zc)[0])

    def fn(x, y, z):
        q = np.clip(z, zc - 0.062, zc + 0.062)
        return np.sqrt(((x - xs - 0.002) / 0.6) ** 2 + (y - yc) ** 2 + (z - q) ** 2) * 0.6 - 0.0085
    return sdf_part(fn, (xs - 0.03, yc - 0.03, zc - 0.1), (xs + 0.03, yc + 0.03, zc + 0.1), 0.0025, 260, False, 'chrome')


def exhaust_part():
    zs = float(surf_z(0.52, 0.335, front=False)[0])
    c = [0.52, 0.335, zs]
    outer = ck.lathe_mesh([[0.06, 0.036], [-0.035, 0.036], [-0.04, 0.032]], 24, MI['chrome'], c)
    inner = ck.lathe_mesh([[-0.04, 0.03], [0.02, 0.03], [0.021, 0.0]], 24, MI['seam'], c)
    inner = inner.flip()
    return ck.Mesh.join([outer, inner])


def slats_part():
    out = []
    xs = np.linspace(0.0, 0.372, 16)
    for yk in (0.567, 0.607, 0.647, 0.687):
        zs = surf_z(xs, np.full_like(xs, yk)) - 0.022 + 0.008
        V, N, F = [], [], []
        for i, (x, z) in enumerate(zip(xs, zs)):
            V += [[x, yk - 0.006, z], [x, yk + 0.006, z], [x, yk + 0.006, z - 0.016]]
            N += [[0, 0, 1], [0, 0.7, 0.7], [0, 1, 0]]
        V, N = np.array(V), np.array(N, float)
        for i in range(len(xs) - 1):
            a = 3 * i
            b = a + 3
            F += [[a, b, b + 1], [a, b + 1, a + 1], [a + 1, b + 1, b + 2], [a + 1, b + 2, a + 2]]
        out.append(ck.Mesh(V, F, np.full(len(F), MI['gloss']), ck.unit(N)))
    return ck.Mesh.join(out)


def plates_part():
    zf = float(surf_z(0.0, 0.425)[0])
    zr = float(surf_z(0.0, 0.815, front=False)[0])
    a = ck.box_mesh([0, 0.425, zf + 0.002], [0.22, 0.07, 0.004], MI['plate'])
    b = ck.box_mesh([0, 0.815, zr - 0.003], [0.22, 0.07, 0.004], MI['plate'])
    return ck.Mesh.join([a, b])


def wipers_part():
    out = []
    ang = np.radians(29)
    for xc, ln in ((0.22, 0.31), (-0.40, 0.26)):
        y = float(surf_y(abs(xc), 1.03)[0])
        out.append(ck.box_mesh([xc, y + 0.010, 1.03], [ln, 0.006, 0.011], MI['trim'], ck.rot('x', -ang)))
    return ck.Mesh.join(out)


# ---------- 内饰 ----------
def rx(y, z, yc, zc, a):
    """绕 x 轴旋转点（给 SDF 用：把点转进部件自己的坐标）"""
    c, s = np.cos(a), np.sin(a)
    dy, dz = y - yc, z - zc
    return yc + c * dy + s * dz, zc - s * dy + c * dz


def seats_sdf(x, y, z):
    x = np.abs(x)
    d = 1e9
    for xc, zc, yh, w, back, head in ((0.37, -0.12, 0.50, 0.245, 0.30, True), (0.36, -0.93, 0.52, 0.36, 0.235, False)):
        cush = ck.box_sdf(x, y, z, (xc, yh - 0.07, zc + 0.10), (w, 0.07, 0.25), 0.045)
        base = ck.box_sdf(x, y, z, (xc, 0.40, zc + 0.08), (w * 0.8, 0.06, 0.2), 0.02)
        yb, zb = rx(y, z, yh, zc - 0.17, -0.27)
        bk = ck.box_sdf(x, yb, zb, (xc, yh + back, zc - 0.20), (w, back, 0.065), 0.05)
        part = smin(smin(cush, bk, 0.03), base, 0.01)
        if head:
            hr = ck.box_sdf(x, yb, zb, (xc, yh + 2 * back + 0.09, zc - 0.21), (0.125, 0.075, 0.05), 0.04)
            part = np.minimum(part, hr)
        else:
            hr = ck.box_sdf(x, yb, zb, (0.40, yh + 2 * back + 0.045, zc - 0.21), (0.11, 0.05, 0.045), 0.035)
            part = np.minimum(part, hr)
        d = np.minimum(d, part)
    return d


def dash_sdf(x, y, z):
    xa = np.abs(x)
    ytop = 0.975 - 0.075 * sstep(1.0, 0.6, z)
    zr = 0.60 + 0.20 * sstep(0.85, 0.50, y)
    d = smax(y - ytop, zr - z, 0.05)
    d = smax(d, 0.42 - y, 0.03)
    d = smax(d, z - 1.25, 0.02)
    return smax(d, body(xa, y, z) + 0.045, 0.03)


def console_sdf(x, y, z):
    low = ck.box_sdf(x, y, z, (0, 0.45, 0.10), (0.10, 0.12, 0.60), 0.04)
    stack = ck.box_sdf(x, y, z, (0, 0.62, 0.70), (0.11, 0.28, 0.13), 0.04)
    return smin(low, stack, 0.06)


def steering_part():
    R = ck.rot('x', np.pi + 0.433)
    c = np.array([0.37, 0.87, 0.31])
    t = np.linspace(0, 2 * np.pi, 13)
    ring = ck.lathe_mesh(np.stack([0.016 * np.sin(t), 0.185 + 0.016 * np.cos(t)], 1)[::-1], 36, MI['dash'], c, R)
    hub = ck.lathe_mesh([[0.035, 0.0], [0.035, 0.05], [0.0, 0.065], [-0.02, 0.06]], 20, MI['dash'], c, R)
    col = ck.lathe_mesh([[-0.02, 0.03], [-0.32, 0.035]], 12, MI['dash'], c, R)
    sp = []
    ax = R @ np.array([0, 0, 1.0])
    for a in (np.pi / 2 + 0.0, np.pi + 0.35, -0.35):
        d = R @ np.array([np.cos(a), np.sin(a), 0])
        p = c + d * 0.12 - ax * 0.01
        Rs = np.stack([d, np.cross(ax, d), ax], 1)
        sp.append(ck.box_mesh(p, [0.065, 0.018, 0.008], MI['dash'], Rs))
    return ck.Mesh.join([ring, hub, col] + sp)


def quad(p0, p1, p2, p3, n, mat):
    return ck.Mesh(np.array([p0, p1, p2, p3], float), [[0, 1, 2], [0, 2, 3]], np.full(2, MI[mat]), np.tile(n, (4, 1)))


def build(h=0.011, target=6500):
    import time
    t0 = time.time()
    m = ck.mesh_sdf(body, (-0.03, 0.12, -2.45), (1.0, 1.52, 2.45), h)
    m = ck.cut(m, lambda x, y, z: -x)
    m = m.sub(m.cent()[:, 0] > 0)
    m = ck.decimate(m, target)
    b = open_boundary_verts(m.F)
    m.V[b, 0] = 0
    m.V = ck.project(body, m.V, 2)
    m.V[b, 0] = 0
    print('  shell', len(m.F), round(time.time() - t0, 1))
    m = ck.refine(m, near_curvy, 0.04, body, 2)
    print('  refine', len(m.F), round(time.time() - t0, 1))
    for f, d in CUTS:
        m = ck.cut(m, f, body, d)
    b = open_boundary_verts(m.F)
    m.V[b, 0] = 0
    print('  cuts', len(m.F), round(time.time() - t0, 1))
    m.N = ck.unit(ck.grad(body, m.V))
    m.N[b, 0] = 0
    m.N = ck.unit(m.N)
    m.M = assign(m)
    # 内陷：缝线、灯、格栅、进气口、雾灯饰板
    c = m.cent(); x, y, z = np.abs(c[:, 0]), c[:, 1], c[:, 2]
    m, _ = ck.inset(m, m.M == MI['seam'], 0.003, MI['seam'])
    for fn, dep, wall in ((f_hl, 0.005, 'gloss'), (f_tl, 0.004, 'gloss'),
                          (lambda x, y, z: f_gr(x, y, z) + 0.012, 0.022, 'grille'),
                          (f_li, 0.02, 'grille'), (f_fv, 0.01, 'trim'), (f_fog, 0.004, 'trim')):
        c = m.cent()
        sel = (fn(np.abs(c[:, 0]), c[:, 1], c[:, 2]) < 0) & (m.M != MI['seam'])
        m, _ = ck.inset(m, sel, dep, MI[wall])
    # 玻璃：从车身上拿掉，往里 5 mm 放一层玻璃；开口四周挤出 3.5 cm 的窗框侧壁
    g = m.M == MI['glass']
    glass = m.sub(g)
    glass.V = glass.V - 0.005 * glass.N
    walls = ck.extrude_walls(m, g, 0.035, MI['gloss'])
    shell = m.sub(~g)
    # 车舱内壁：车舱范围里的外壳往里偏 3.5 cm、翻面（门内饰板、顶棚、柱子内侧）
    c = shell.cent()
    cab = (c[:, 2] > -1.36) & (c[:, 2] < 1.06) & (c[:, 1] > 0.34) & np.isin(shell.M, [MI[k] for k in ('paint', 'paintDoor', 'gloss', 'trim', 'seam')])
    inner = shell.sub(cab)
    inner.V = inner.V - 0.035 * inner.N
    inner = ck.decimate(inner.flip(), max(600, len(inner.F) // 4))
    inner.N = -ck.unit(ck.grad(body, inner.V + 0.035 * ck.unit(ck.grad(body, inner.V))))
    inner.M = np.full(len(inner.F), MI['seat'])
    print('  shell done', len(shell.F), 'glass', len(glass.F), round(time.time() - t0, 1))
    # 半边的部件（导入游戏时和车身一起镜像）
    parts_half = [mirror_part(), handle_part(-0.27, 0.912), handle_part(-1.02, 0.922), exhaust_part(), slats_part()]
    seats = sdf_part(seats_sdf, (-0.02, 0.3, -1.5), (0.78, 1.35, 0.3), 0.014, 1800, True, 'seat')
    dash = sdf_part(dash_sdf, (-0.02, 0.38, 0.45), (0.92, 1.06, 1.3), 0.012, 1000, True, 'dash')
    floor = quad([0, 0.335, 1.0], [0.84, 0.335, 1.0], [0.84, 0.335, -1.4], [0, 0.335, -1.4], [0, 1, 0], 'dash')
    shelf = quad([0, 1.035, -1.22], [0.8, 1.035, -1.22], [0.8, 1.035, -1.46], [0, 1.035, -1.46], [0, 1, 0], 'dash')
    half = ck.Mesh.join([shell, walls, inner, seats, dash, floor, shelf] + parts_half)
    # 不对称的部件（方向盘、雨刮、车牌、中控台、仪表罩、车内后视镜）
    console = sdf_part(console_sdf, (-0.14, 0.3, -0.55), (0.14, 0.94, 0.88), 0.014, 700, False, 'dash')
    full = ck.Mesh.join([steering_part(), wipers_part(), plates_part(), console,
                         ck.box_mesh([0.37, 0.965, 0.66], [0.17, 0.035, 0.08], MI['dash']),
                         ck.box_mesh([0, 1.30, 0.40], [0.11, 0.032, 0.012], MI['dash'])])
    print('  parts', len(half.F), len(full.F), round(time.time() - t0, 1), {k: len(v.F) for k, v in
          dict(shell=shell, walls=walls, inner=inner, seats=seats, dash=dash, mirror=parts_half[0]).items()})
    return dict(half=half, full=full, glass=glass)


CUTS_LOD = ([(f_dlo, None), (lambda x, y, z: f_dlo(x, y, z) + 0.014, None)]
            + band(lambda x, y, z: z - z_bp(y), 0.042, f_dlo)
            + [(f_ws, None), (lambda x, y, z: f_ws(x, y, z) + 0.03, None), (f_rw, None), (lambda x, y, z: f_rw(x, y, z) + 0.028, None),
               (f_hl, None), (f_tl, None), (f_gr, None), (f_li, None), (f_fv, None), (f_lip, None)]
            + band(lambda x, y, z: y - 0.9435, 0.0085, bar_dom2) + TRIMS + [DOOR_LINE, (l_fdoor, door_dom), (r_rdoor, door_dom)])


def build_lod1(target=2300):
    """远处用的简化车身：不切分、按三角形中心上材质，玻璃不透明，没有内饰和小零件"""
    m = ck.mesh_sdf(body, (-0.03, 0.12, -2.45), (1.0, 1.52, 2.45), 0.016)
    m = ck.cut(m, lambda x, y, z: -x)
    m = m.sub(m.cent()[:, 0] > 0)
    m = ck.decimate(m, target)
    b = open_boundary_verts(m.F)
    m.V[b, 0] = 0
    m.V = ck.project(body, m.V, 2)
    m.V[b, 0] = 0
    for f, d in CUTS_LOD:
        m = ck.cut(m, f, body, d)
    b = open_boundary_verts(m.F)
    m.V[b, 0] = 0
    m.N = ck.unit(ck.grad(body, m.V))
    m.N[b, 0] = 0
    m.N = ck.unit(m.N)
    m.M = assign(m, lod=1)
    mir = ck.decimate(sdf_part(mirror_sdf, (0.8, 0.98, MIR_Z - 0.06), (1.14, 1.17, MIR_Z + 0.1), 0.008, 400, False, 'paint'), 90)
    mir.N = ck.unit(ck.grad(mirror_sdf, mir.V))
    mir.M = np.full(len(mir.F), MI['paint'])
    half = ck.Mesh.join([m, mir])
    full = plates_part()
    print('  lod1', len(half.F), len(full.F))
    return dict(half=half, full=full, glass=ck.Mesh(np.zeros((0, 3)), np.zeros((0, 3), np.int64), np.zeros(0, np.int64), np.zeros((0, 3))))


def mirrored(m):
    return ck.Mesh(m.V * [-1, 1, 1], m.F[:, ::-1].copy(), m.M.copy(), m.N * [-1, 1, 1])


def to_full(parts):
    body_ = ck.Mesh.join([parts['half'], mirrored(parts['half']), parts['full']])
    glass = ck.Mesh.join([parts['glass'], mirrored(parts['glass'])])
    return body_, glass


def render_all(parts, views, tag, paint=0x1d3f7a):
    import render as R
    sc = R.setup()
    mats = {k: R.make_mat(k, paint) for k in R.LOOK}
    b, g = to_full(parts)
    ck.to_blender(b, 'body', mats=[mats[k] for k in MATS])
    ck.to_blender(g, 'glass', mats=[mats['glass']] * len(MATS))
    R.wheels(WHEEL, mats)
    outs = []
    for v in views:
        p = os.path.join(OUT, f'{tag}-{v}.png')
        R.shoot(sc, v, p)
        outs.append(p)
    R.montage(outs, os.path.join(OUT, f'{tag}.png'))


def pack(m):
    """压缩成游戏用的数据：位置 int16（0.1 mm）、法线 int8、索引 uint16/uint32、每个三角形的材质 uint8"""
    import base64
    if len(m.F) == 0:
        return None
    assert np.abs(m.V).max() < 3.2
    b = lambda a: base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
    big = len(m.V) >= 65536
    return dict(v=b(np.round(m.V * 1e4).astype('<i2')), n=b(np.round(ck.unit(m.N) * 127).astype('i1')),
                i=b(m.F.astype('<u4' if big else '<u2')), m=b(m.M.astype('u1')), i32=big)


def export(root):
    import json
    import os
    P0 = build()
    P1 = build_lod1()
    roof = [[round(float(z), 2), round(float(surf_y(0.12, z)[0]), 4)] for z in np.arange(-1.2, 0.81, 0.1)]
    b0, g0 = to_full(P0)
    meta = dict(len=L, wid=2 * HW, roof=roof, front=round(float(surf_z(0.0, 0.45)[0]), 4),
                height=round(float(b0.V[:, 1].max()), 4), seat=[0.37, 0.5, -0.12])
    data = dict(mats=MATS, meta=meta,
                lod0={k: pack(v) for k, v in P0.items()}, lod1={k: pack(v) for k, v in P1.items()})
    tris = dict(lod0=len(b0.F) + len(g0.F), lod1=2 * len(P1['half'].F) + len(P1['full'].F))
    out = os.path.join(root, 'js/models/sedan.js')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w') as f:
        f.write('// 自动生成，不要手改：tools/blender/sedan.py 用距离场建模、Blender 减面后导出（原创车型，无外部素材）\n')
        f.write(f'// 轿车车身：近处 {tris["lod0"]} 个三角形，远处 {tris["lod1"]} 个；只存右半边，载入时镜像\n')
        f.write('export default ' + json.dumps(data, separators=(',', ':')) + ';\n')
    print('  wrote', out, os.path.getsize(out) // 1024, 'KB', tris)
    # GLB（方便在 Blender 等软件里看）：近处那一级，完整左右两边
    import bpy
    import render as R
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = {k: R.make_mat(k) for k in R.LOOK}
    ck.to_blender(b0, 'sedan_body', mats=[mats[k] for k in MATS])
    ck.to_blender(g0, 'sedan_glass', mats=[mats['glass']] * len(MATS))
    glb = os.path.join(root, 'models/sedan.glb')
    os.makedirs(os.path.dirname(glb), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB')
    print('  wrote', glb, os.path.getsize(glb) // 1024, 'KB')
    return P0, P1


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    if sys.argv[1:2] == ['shape']:
        shape_test()
    elif sys.argv[1:2] == ['full']:
        P = build()
        render_all(P, sys.argv[2].split(',') if len(sys.argv) > 2 else ('f34', 'r34', 'side', 'front'), 'full')
    elif sys.argv[1:2] == ['export']:
        P0, P1 = export(os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')))
        render_all(P0, ('f34', 'r34', 'side', 'front', 'detail_f', 'detail_r', 'cabin', 'top'), 'final')
    elif sys.argv[1:2] == ['lod1']:
        render_all(build_lod1(), ('f34', 'r34', 'side', 'front'), 'lod1')
