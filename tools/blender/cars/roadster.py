# 海燕 RS：原创前置引擎双座敞篷跑车（长 4.2 m、宽 1.82 m、风挡顶约 1.15 m），长车头、座舱靠后、短车尾，
# 前翼子板高出引擎盖，车头一张圆角梯形大嘴，细长大灯沿翼子板往后挑，座椅后面两道头枕导流鼓包，棕色真皮座舱。
# 坐标：x 横向（右半边），y 向上，z 向前，单位米。
import numpy as np
import carkit as ck
from carkit import smax
from carbody import poly, band
from openkit import ell, Shield

LABEL = '敞篷跑车（海燕 RS）'
L, HW = 4.2, 0.91


def cockpit(x, y, z):
    """座舱开口：俯视是圆角矩形，竖直往下挖到地板"""
    return ck.box_sdf(x, y, z, (0.0, 1.0, -0.275), (0.70, 0.75, 0.575), 0.10)


def ducktail(x, y, z):
    """尾箱盖后沿一道小鸭尾（沿着车尾的圆角往前弯）"""
    zc = -2.035 + 0.27 * (np.minimum(x, 0.6) / 0.91) ** 2.4
    return smax(np.hypot(y - 0.868, z - zc) - 0.014, x - 0.56, 0.04)


def fairing(c, x, y, z):
    """座椅后面的头枕导流鼓包，往后顺到尾箱盖"""
    return ell(x, y, z, (0.36, 0.87, -0.86), (0.16, 0.19, 0.58))


P = dict(
    L=L, HW=HW, axles=(-0.31, 0.33), WR=0.32, TW=0.24, arch_r=0.36,
    seat=[0.36, 0.40, -0.36], open=True, ymax=1.18,      # 鼓包比车身轮廓高：建模范围要包住它
    # 下车身（轮廓两端都越过车头 / 车尾一点：到头被截平会留下薄鳍）
    top=[[-2.20, 0.66], [-2.14, 0.77], [-2.10, 0.83], [-2.05, 0.865], [-1.95, 0.885], [-1.7, 0.895], [-1.4, 0.90],
         [-1.1, 0.90], [-0.8, 0.895], [-0.4, 0.885], [0.0, 0.875], [0.3, 0.865], [0.5, 0.855], [0.8, 0.835],
         [1.1, 0.81], [1.4, 0.775], [1.65, 0.735], [1.85, 0.685], [1.97, 0.635], [2.05, 0.58], [2.10, 0.52],
         [2.15, 0.44], [2.20, 0.35]],
    crown=[[-2.1, 0.02], [-1.8, 0.0], [-1.5, -0.02], [-1.2, -0.03], [-0.9, -0.01], [-0.5, 0.0], [0.0, 0.0],
           [0.4, -0.005], [0.8, -0.02], [1.1, -0.045], [1.4, -0.06], [1.7, -0.06], [1.95, -0.04], [2.1, -0.02]],
    side=[[0.10, 0.80], [0.16, 0.845], [0.24, 0.87], [0.34, 0.88], [0.46, 0.885], [0.56, 0.88], [0.66, 0.868],
          [0.74, 0.85], [0.82, 0.825], [0.88, 0.80], [0.94, 0.765], [1.02, 0.71], [1.12, 0.62]],
    flare=(0.022, 0.032),
    scallop=(0.016, 0.47, 0.10, -0.95, 1.10),           # 车门上一道浅浅的内凹腰带
    front=[[0.10, 1.96], [0.15, 2.03], [0.22, 2.075], [0.30, 2.095], [0.37, 2.10], [0.44, 2.09], [0.50, 2.065],
           [0.55, 2.03], [0.60, 1.975], [0.66, 1.89], [0.73, 1.76], [0.81, 1.57], [0.90, 1.32], [1.00, 1.01]],
    front_round=(0.20, 0.10, 2.2, 0.3, 0.7),
    back=[[0.12, -1.88], [0.20, -1.975], [0.30, -2.05], [0.42, -2.09], [0.55, -2.10], [0.68, -2.10], [0.76, -2.09],
          [0.82, -2.07], [0.87, -2.04], [0.93, -1.97], [1.01, -1.82], [1.11, -1.58]],
    back_round=(0.20, 0.08, 2.4, 0.3, 0.9),
    bot=[[-2.1, 0.30], [-1.95, 0.21], [-1.7, 0.15], [-1.4, 0.13], [1.4, 0.13], [1.7, 0.145], [1.95, 0.18], [2.1, 0.24]],
    k_sh=(0.07, 0.04, -1.7, 1.5),
    k_ends=(0.07, 0.06, 0.05),
    add=[(fairing, 0.08), (lambda c, x, y, z: ducktail(x, y, z), 0.03)],
    sub=[(lambda c, x, y, z: cockpit(x, y, z), 0.025)],
    # 小部件
    mirror=dict(c=(0.93, 0.935, 0.25), r=(0.08, 0.042, 0.058), arm=((0.83, 0.885, 0.27), (0.07, 0.012, 0.025))),
    handles=[(-0.55, 0.76)], handle_x0=0.74,
    exhaust=dict(pts=[(0.40, 0.25)], r=0.036),
    plates=dict(front=0.315, rear=0.50, front_off=0.004),
    wipers=dict(z=0.445, items=[(0.20, 0.30), (-0.30, 0.28)], ang=30),
    # 内饰（双座，真皮）
    seats=[dict(x=0.36, z=-0.36, y=0.40, w=0.24, back=0.29, head='big', rake=0.30, depth=0.24)],
    seat_mat='leather',
    dash=dict(ytop=0.83, zr=0.10, zf=0.44, ybot=0.40),
    console=dict(low=(0.34, -0.22, 0.30), stack=(0.58, 0.16, 0.19)),
    steer=dict(c=(0.36, 0.68, -0.02), tilt=0.42, hood=[0.36, 0.82, 0.20]),
    imirror=[0, 1.07, 0.045],
    floor=(0.256, -0.74, 0.18, 0.58),
    cabin=None,
)

# 前风挡：后倾约 60°，横向往后包
YB = 0.845
WS = Shield(yb=YB, yt=1.160, z0=0.42, tn=1.55, zc=0.12, xb=0.73, xt=0.665, rc=0.07, xm=0.66)
ws_z = WS.z


P['extra_parts'] = [WS.part]


def features(c):
    TOP = c.TOP
    fd, bd = c.front_dom(0.25), c.back_dom(0.15)

    def hl(x, y, z):                      # 细长杏仁形大灯，外端沿翼子板往上挑
        return np.maximum(poly(x, y, [(0.44, 0.525), (0.80, 0.555), (0.875, 0.61), (0.84, 0.635), (0.50, 0.585)], 0.015),
                          fd(x, y, z))

    def mouth(x, y, z):                   # 车头圆角梯形大嘴
        return np.maximum(poly(x, y, [(-0.1, 0.20), (0.40, 0.20), (0.47, 0.30), (0.41, 0.43), (-0.1, 0.43)], 0.05),
                          c.front_dom(0.3)(x, y, z))

    def gill(x, y, z):                    # 前翼子板后面的小侧鳃
        return np.maximum(poly(z, y, [(1.00, 0.56), (0.82, 0.565), (0.82, 0.59), (0.99, 0.60)], 0.008), 0.84 - x)

    def gill_frame(x, y, z):
        return np.maximum(poly(z, y, [(1.02, 0.545), (0.80, 0.55), (0.80, 0.605), (1.01, 0.615)], 0.01), 0.84 - x)

    def tl(x, y, z):                      # 车尾两角横向尾灯
        return np.maximum(poly(x, y, [(0.47, 0.70), (0.84, 0.69), (0.89, 0.755), (0.86, 0.805), (0.51, 0.80)], 0.015),
                          bd(x, y, z))

    def lip(x, y, z):
        return np.maximum(y - 0.17, c.front_dom(0.3)(x, y, z))

    def diffuser(x, y, z):
        return np.maximum(y - 0.32, c.back_dom(0.3)(x, y, z))

    def cowl(x, y, z):                    # 风挡根部的黑色密封条
        return np.maximum(np.maximum(np.abs(z - (ws_z(x, YB) + 0.012)) - 0.022, 0.84 - y), x - 0.74)

    def leather(x, y, z):                 # 座舱四壁（包括鼓包前脸）
        return cockpit(x, y, z) - 0.004

    def r_hood(x, y, z):
        return smax(smax(x - 0.62, 0.50 - z, 0.06), z - 1.99, 0.06)

    def r_trunk(x, y, z):                 # 尾箱盖：前沿在鼓包后面，甲板上宽，到车尾立面收进两个尾灯中间，下沿在车牌上面
        xs = 0.45 + 0.17 * ck.sstep(0.78, 0.86, y)
        return smax(smax(x - xs, z + 1.46, 0.05), 0.60 - y, 0.03)

    def strip(x, y, z):                   # 箱盖下沿的镀铬饰条
        return np.maximum(np.maximum(np.abs(y - 0.632) - 0.007, x - 0.30), bd(x, y, z))

    def door_dom(x, y, z, top=0.03, bot=0.22):
        return np.maximum(np.maximum(y - (TOP(z) - 0.004 + top), bot - y), 0.705 - x)

    seams = [
        (r_hood, lambda x, y, z: np.maximum(np.maximum(0.53 - y, 0.44 - z), z - (c.z_front(x, y) - 0.05))),
        (r_trunk, lambda x, y, z: np.maximum(0.55 - y, z + 1.40)),
        (lambda x, y, z: z - (0.20 + 0.20 * (0.90 - y)), lambda x, y, z: door_dom(x, y, z)),
        (lambda x, y, z: z - (-0.72 + 0.05 * (0.90 - y)), lambda x, y, z: door_dom(x, y, z)),
    ]
    return dict(
        mid=[(lip, 'gloss'), (diffuser, 'gloss'), (gill_frame, 'chrome'), (cowl, 'gloss'), (strip, 'chrome')],
        hl=dict(f=hl, drl=lambda x, y, z: (0.585 + 0.15 * (x - 0.50) - 0.012) - y,
                proj=[(0.62, 0.564, 0.02), (0.73, 0.577, 0.02)], amber=lambda x, y, z: 0.83 - x),
        tl=dict(f=tl, rev=[lambda x, y, z: x - 0.565]),
        grille=dict(f=mouth, depth=0.04,
                    slats=dict(ys=[0.315], x1=0.43, depth=0.04, out=0.012, t=0.007, mat='chrome')),
        intakes=[dict(f=gill, mat='grille', depth=0.02)],
        post=[(leather, 'leather')],
        seams=seams,
        # 细长条（饰条、密封条）要两边各切一刀，不然整条落在一个三角形里切不出来
        cuts=band(lambda x, y, z: y - 0.632, 0.007, lambda x, y, z: np.maximum(x - 0.30, bd(x, y, z)))
        + band(lambda x, y, z: z - (ws_z(x, YB) + 0.012), 0.022, lambda x, y, z: np.maximum(0.80 - y, x - 0.74))
        + [(lambda x, y, z: x - 0.30, lambda x, y, z: np.maximum(np.abs(y - 0.632) - 0.02, bd(x, y, z)))],
    )
