"""院子里的小件：各种栅栏、矮墙、柱子、信箱、垃圾桶、花盆、花坛边。每件一个函数，级别 0 近处、1 中距离、2 远处。
一节栅栏沿 x 摆，正面 +z，左端带一根柱子；长度按锚点伸缩（木条、铁条只挪位置，不变宽）。
打包成 js/models/house-yard.js：python yard.py（blender 模块的 python）；python yard.py 预览.png 出一张小样。"""
import os
import sys
import time
from math import cos, pi, sin

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import *  # noqa: F401,F403

G = np.random.default_rng(7)


def cap(m, x, z, r, y, h, mat, over=0.015):
    """柱帽：一块薄板加四坡尖顶。"""
    q = r + over
    if m.lod == 0:
        m.box(WORLD, x - q, x + q, y, y + 0.022, z - q, z + q, mat)
        y += 0.022
    m.frustum(WORLD, (x, y, z), (q * 0.94, q * 0.94), (x, y + h, z), (0.004, 0.004), mat, 'D')


def picket(m):
    """白栅栏：尖头木条钉在两道横木上。"""
    W, n, h = m.W, 18, 0.9
    if m.lod == 2:
        m.quad(front(-W / 2, 0.03), [(0, 0.06, 0), (W, 0.06, 0), (W, h - 0.04, 0), (0, h - 0.04, 0)], PALE)
        return
    for y in (0.24, 0.63):
        if m.lod == 0:
            m.box(WORLD, -W / 2, W / 2, y, y + 0.085, -0.02, 0.018, TRIM, 'RL')
        else:
            m.quad(front(-W / 2, 0.0), [(0, y, 0), (W, y, 0), (W, y + 0.085, 0), (0, y + 0.085, 0)], TRIM)
    for i in range(n):
        x, w = -W / 2 + W * (i + 0.5) / n, 0.034
        with m.rigid(x=x):
            if m.lod == 0:
                m.prism(WORLD.move(x, 0), [(-w, 0.05), (w, 0.05), (w, h - 0.07), (0, h), (-w, h - 0.07)], 0.018, 0.037, TRIM, skip=(0,))
            else:
                m.quad(front(x, 0.03), [(-w - 0.003, 0.05, 0), (w + 0.003, 0.05, 0), (w * 0.6, h - 0.03, 0), (-w * 0.6, h - 0.03, 0)], TRIM)
    with m.rigid(x=-W / 2):
        m.box(WORLD, -W / 2 - 0.045, -W / 2 + 0.045, 0, 0.98, -0.045, 0.045, TRIM, 'D' + ('U' if m.lod == 0 else ''))
        if m.lod == 0:
            cap(m, -W / 2, 0, 0.045, 0.98, 0.05, TRIM)


def iron(m):
    """铁艺栏杆：方铁条，尖头，上面两道横杆之间隔一格嵌一个铁环。"""
    W, n = m.W, 17
    far = m.lod == 2
    for y, t in ((0.12, 0.03), (0.8, 0.026), (0.93, 0.03)):
        if m.lod == 0:
            m.box(WORLD, -W / 2, W / 2, y, y + t, -0.014, 0.014, METAL, 'RL')
        elif not (far and y == 0.8):
            m.quad(front(-W / 2, 0.0), [(0, y, 0), (W, y, 0), (W, y + (0.06 if far else 0.035), 0), (0, y + (0.06 if far else 0.035), 0)], METAL)
    if far:
        return
    for i in range(n):
        x = -W / 2 + W * (i + 1) / (n + 1)
        with m.rigid(x=x):
            if m.lod:
                m.quad(front(x, 0), [(-0.011, 0.04, 0), (0.011, 0.04, 0), (0.011, 1.05, 0), (-0.011, 1.05, 0)], METAL)
                continue
            m.box(WORLD, x - 0.0075, x + 0.0075, 0.04, 1.0, -0.0075, 0.0075, METAL, 'DU')
            m.frustum(WORLD, (x, 1.0, 0), (0.0075, 0.0075), (x, 1.022, 0), (0.017, 0.012), METAL, 'DU')
            m.frustum(WORLD, (x, 1.022, 0), (0.017, 0.012), (x, 1.085, 0), (0.001, 0.001), METAL, 'DU')
            if i < n - 1 and i % 2 == 0:
                xc, r = x + W / (n + 1) / 2, 0.05
                P = []
                for k in range(7):
                    a = (k + 0.5) * 2 * pi / 7
                    P += [(xc + r * cos(a), 0.878 + r * sin(a), 0), (xc + (r - 0.011) * cos(a), 0.878 + (r - 0.011) * sin(a), 0)]
                Q = [(2 * k, 2 * ((k + 1) % 7), 2 * ((k + 1) % 7) + 1, 2 * k + 1) for k in range(7)]
                m.add(P, Q, METAL)
                m.add(P, [q[::-1] for q in Q], METAL)
    with m.rigid(x=-W / 2):
        m.box(WORLD, -W / 2 - 0.024, -W / 2 + 0.024, 0, 1.1, -0.024, 0.024, METAL, 'DU')
        if m.lod == 0:
            m.lathe(WORLD.move(-W / 2, 1.1), [(0.034, 0), (0.034, 0.012), (0.014, 0.022), (0.03, 0.045), (0.034, 0.066), (0.024, 0.088), (0.002, 0.1)], 8, METAL)


def board(m):
    """后院的木板围栏：竖板一块挨一块，顶上压一道盖板，背面是横木和柱子。"""
    W, n, h = m.W, 17, 1.62
    if m.lod == 2:
        m.box(WORLD, -W / 2, W / 2, 0.03, h + 0.04, -0.03, 0.03, WOOD, 'RLD')
        return
    if m.lod:
        k = 6
        for i in range(k):
            a, b = -W / 2 + W * i / k, -W / 2 + W * (i + 1) / k
            m.quad(front(0, 0.02), [(a, 0.03, 0), (b, 0.03, 0), (b, h, 0), (a, h, 0)], WOOD)
            m.quad(back(0, -0.02), [(-b, 0.03, 0), (-a, 0.03, 0), (-a, h, 0), (-b, h, 0)], WOOD)
        m.box(WORLD, -W / 2, W / 2, h, h + 0.05, -0.06, 0.06, WOODH, 'RLD')
        return
    for i in range(n):
        a, b = -W / 2 + W * i / n, -W / 2 + W * (i + 1) / n
        c = 0.004 * G.random()
        with m.anc(x=lin(a, a, b, b)):
            m.quad(front(0, 0.018 + c), [(a + 0.0025, 0.03, 0), (b - 0.0025, 0.03, 0), (b - 0.0025, h, 0), (a + 0.0025, h, 0)], WOOD)
            m.quad(back(0, -0.002), [(-b + 0.0025, 0.03, 0), (-a - 0.0025, 0.03, 0), (-a - 0.0025, h, 0), (-b + 0.0025, h, 0)], WOOD)
    m.quad(front(-W / 2, 0.006), [(0, 0.05, 0), (W, 0.05, 0), (W, h, 0), (0, h, 0)], DARK)      # 板缝里是黑的
    for y in (0.22, 0.82, 1.4):
        m.box(WORLD, -W / 2, W / 2, y, y + 0.09, -0.042, -0.002, WOODH, 'RLF')
    m.box(WORLD, -W / 2, W / 2, h, h + 0.035, -0.07, 0.05, WOODH, 'RL')
    m.box(WORLD, -W / 2, W / 2, h - 0.09, h, 0.022, 0.04, WOODH, 'RLBU')
    with m.rigid(x=-W / 2):
        m.box(WORLD, -W / 2 - 0.05, -W / 2 + 0.05, 0, h + 0.09, -0.12, -0.02, WOOD, 'D')
        m.box(WORLD, -W / 2 - 0.06, -W / 2 + 0.06, h + 0.09, h + 0.115, -0.13, -0.01, WOODH)


def rail(m):
    """牧场式横木栅栏：劈开的粗木头，两头削细插进柱子。"""
    W = m.W
    for k, y in enumerate((0.3, 0.6, 0.9)):
        if m.lod:
            if m.lod == 1:
                m.box(WORLD, -W / 2, W / 2, y - 0.055, y + 0.055, -0.03, 0.03, WOODH, 'RLD')
            else:
                m.quad(front(-W / 2, 0), [(0, y - 0.06, 0), (W, y - 0.06, 0), (W, y + 0.06, 0), (0, y + 0.06, 0)], WOODH)
            continue
        # 截面是不规则的五边形，沿长度略微粗细不一、上下弯一点
        xs = [-W / 2 - 0.06, -W / 2 + 0.22, -W * 0.12, W * 0.2, W / 2 - 0.22, W / 2 + 0.06]
        sc = [0.55, 1.0, 1.06, 0.96, 1.0, 0.55]
        dy = [0] + list(0.012 * (G.random(4) - 0.5)) + [0]
        pr = [(0.0, 0.066), (-0.036, 0.03), (-0.03, -0.05), (0.03, -0.058), (0.038, 0.02)]
        pr = [(a * (0.9 + 0.2 * G.random()), b * (0.9 + 0.2 * G.random())) for a, b in pr]
        P = [(x, y + dy[i] + b * sc[i], (0.012 if k % 2 else -0.012) + a * sc[i]) for i, x in enumerate(xs) for a, b in pr]
        Q = [(5 * i + j, 5 * i + 5 + j, 5 * i + 5 + (j + 1) % 5, 5 * i + (j + 1) % 5) for i in range(5) for j in range(5)]
        m.add(P, Q, WOODH)
    if m.lod == 2:
        return
    with m.rigid(x=-W / 2):
        x = -W / 2
        if m.lod:
            m.box(WORLD, x - 0.06, x + 0.06, 0, 1.12, -0.06, 0.06, WOOD, 'D')
        else:
            m.frustum(WORLD, (x, 0, 0), (0.068, 0.062), (x, 1.06, 0), (0.062, 0.056), WOOD, 'DU')
            m.frustum(WORLD, (x, 1.06, 0), (0.062, 0.056), (x, 1.12, 0), (0.044, 0.038), WOOD, 'D')


def post(m):
    """收尾的柱子（白栅栏、铁栏杆、横木栅栏共用，颜色按实例给）。"""
    r = 0.046
    if m.lod:
        m.box(WORLD, -r, r, 0, 1.02, -r, r, WOOD, 'D')
        return
    m.box(WORLD, -r, r, 0, 0.98, -r, r, WOOD, 'DU')
    cap(m, 0, 0, r, 0.98, 0.05, WOOD)


def lowwall(m):
    """矮围墙：抹灰或砖石墙身，顶上两坡陶瓦压顶。"""
    W, t, h = m.W, 0.125, 0.68
    if m.lod == 2:
        m.box(WORLD, -W / 2, W / 2, 0, h, -t, t, WALL, 'DURL')
        m.quad(Frame((0, h + 0.05, 0), (1, 0, 0), (0, 0, -1)), [(-W / 2, -0.17, 0), (W / 2, -0.17, 0), (W / 2, 0.17, 0), (-W / 2, 0.17, 0)], TILE)
        return
    with m.anc(z=0):
        m.box(WORLD, -W / 2, W / 2, 0, h, -t, t, WALL, 'DURL')
        if m.lod == 0:
            m.box(WORLD, -W / 2, W / 2, 0, 0.16, -t - 0.02, t + 0.02, CONC, 'DRL')
            m.prism(Frame((-W / 2, h, 0), (0, 0, -1)), [(-0.17, 0), (0.17, 0), (0.17, 0.035), (0.03, 0.095), (-0.03, 0.095), (-0.17, 0.035)], 0, W, TILE, caps='')
        else:
            m.prism(Frame((-W / 2, h, 0), (0, 0, -1)), [(-0.17, 0), (0.17, 0), (0.17, 0.035), (0.0, 0.1), (-0.17, 0.035)], 0, W, TILE, caps='', skip=(0,))


def stonewall(m):
    """现代别墅门前的矮墙：石材或混凝土墙身，顶上一块挑出一点的平压顶。"""
    W, t, h = m.W, 0.15, 0.6
    if m.lod == 2:
        m.box(WORLD, -W / 2, W / 2, 0, h, -t, t, WALL, 'DURL')
        m.quad(Frame((0, h + 0.05, 0), (1, 0, 0), (0, 0, -1)), [(-W / 2, -t - 0.02, 0), (W / 2, -t - 0.02, 0), (W / 2, t + 0.02, 0), (-W / 2, t + 0.02, 0)], CONC)
        return
    with m.anc(z=0):
        m.box(WORLD, -W / 2, W / 2, 0, h, -t, t, WALL, 'DURL')
        m.box(WORLD, -W / 2, W / 2, h, h + 0.07, -t - 0.025, t + 0.025, CONC, 'RL')


def pier(m):
    """门柱、转角柱：砖石或抹灰柱身，水泥压顶。"""
    r, h = 0.19, 1.12
    if m.lod == 2:
        m.box(WORLD, -r - 0.02, r + 0.02, 0, h + 0.09, -r - 0.02, r + 0.02, WALL, 'D')
        return
    m.box(WORLD, -r, r, 0, h, -r, r, WALL, 'DU')
    if m.lod == 0:
        m.box(WORLD, -r - 0.03, r + 0.03, 0, 0.13, -r - 0.03, r + 0.03, CONC, 'D')
        m.box(WORLD, -r - 0.018, r + 0.018, h - 0.13, h - 0.085, -r - 0.018, r + 0.018, CONC)
        m.box(WORLD, -r - 0.045, r + 0.045, h, h + 0.05, -r - 0.045, r + 0.045, CONC)
        m.frustum(WORLD, (0, h + 0.05, 0), (r + 0.03, r + 0.03), (0, h + 0.13, 0), (0.03, 0.03), CONC, 'D')
    else:
        m.box(WORLD, -r - 0.045, r + 0.045, h, h + 0.09, -r - 0.045, r + 0.045, CONC, 'D')


def mailbox(m):
    """路边的信箱：木柱上托一只圆顶铁皮箱，侧面一面小旗。箱门朝街（+z）。"""
    r = 0.046
    m.box(WORLD, -r, r, 0, 1.0, -r - 0.05, r - 0.05, WOOD, 'D' + ('' if m.lod else 'U'))
    n = 7 if m.lod == 0 else 2
    w, b, t = 0.088, 1.05, 0.115
    if m.lod == 2:
        m.box(WORLD, -w, w, b, b + t + 0.07, -0.26, 0.22, DOOR, '')
        return
    pr = [(-w, b), (w, b), (w, b + t)] + [(w * cos(pi * k / n), b + t + w * sin(pi * k / n)) for k in range(1, n)] + [(-w, b + t)]
    m.prism(WORLD, pr, -0.27, 0.2, DOOR, caps='FB')
    m.box(WORLD, -0.07, 0.07, 1.0, b, -0.2, 0.14, WOOD, 'U' if m.lod == 0 else 'UD')
    if m.lod:
        return
    # 箱门：略大一圈的盖，一个小把手
    w2 = w + 0.008
    pr = [(-w2, b - 0.008), (w2, b - 0.008), (w2, b + t)] + [(w2 * cos(pi * k / n), b + t + w2 * sin(pi * k / n)) for k in range(1, n)] + [(-w2, b + t)]
    m.prism(WORLD, pr, 0.2, 0.222, DOOR, caps='FB')
    m.box(WORLD, -0.018, 0.018, b + t + 0.028, b + t + 0.048, 0.222, 0.248, METAL, 'B')
    m.box(WORLD, w, w + 0.008, b + 0.09, b + 0.27, 0.02, 0.045, SASH)
    m.box(WORLD, w, w + 0.009, b + 0.2, b + 0.27, -0.075, 0.02, SASH)
    # 斜撑
    m.bar((0, 0.78, -0.02), (0, 1.0, 0.12), 0.05, 0.05, WOOD)


def bin_(m):
    """带轮子的垃圾桶：上大下小，盖子前低后高，背后有把手。正面 +z。"""
    y0, y1 = 0.06, 0.93
    a0, b0, a1, b1 = 0.215, 0.235, 0.275, 0.325
    if m.lod == 2:
        m.frustum(WORLD, (0, 0, 0), (a0, b0), (0, 1.0, 0), (a1, b1), DOOR, 'D')
        return
    m.frustum(WORLD, (0, y0, 0.0), (a0, b0), (0, y1, 0.0), (a1, b1), DOOR, 'U' if m.lod == 0 else 'UD')
    # 盖：前沿低、后沿高，中间鼓一点
    lid = [(-b1 - 0.02, y1 + 0.0), (b1 + 0.035, y1 + 0.0), (b1 + 0.035, y1 + 0.03), (0.1, y1 + 0.1), (-b1 + 0.02, y1 + 0.115), (-b1 - 0.02, y1 + 0.06)]
    F = Frame((0, 0, 0), (0, 0, 1))      # a 沿 +z，c 沿 −x
    m.prism(F, [(a, b) for a, b in lid], -a1 - 0.02, a1 + 0.02, GARAGE, caps='FB')
    # 轮子
    for s in (-1, 1):
        c = np.array([s * 0.24, 0.1, -0.24])
        if m.lod == 0:
            m.tube(c - [0.032, 0, 0], c + [0.032, 0, 0], 0.1, 12, METAL, caps=True)
            m.tube(c + [s * 0.032 - 0.004, 0, 0], c + [s * 0.032 + 0.004, 0, 0], 0.05, 8, STEEL, caps=True)
        else:
            m.box(WORLD, c[0] - 0.032, c[0] + 0.032, 0.0, 0.19, -0.33, -0.15, METAL, 'D')
    if m.lod:
        return
    m.ring(Frame((0, y1 - 0.045, 0), (1, 0, 0), (0, 0, -1)), -a1 - 0.018, a1 + 0.018, -b1 - 0.018, b1 + 0.018, 0.03, 0, 0.045, DOOR, inner=False)       # 桶沿
    m.quad(Frame((0, y1 - 0.045, 0), (1, 0, 0), (0, 0, 1)), [(-a1 - 0.018, -b1 - 0.018, 0), (a1 + 0.018, -b1 - 0.018, 0), (a1 + 0.018, b1 + 0.018, 0), (-a1 - 0.018, b1 + 0.018, 0)], DOOR)
    m.tube((-0.2, y1 + 0.03, -b1 - 0.075), (0.2, y1 + 0.03, -b1 - 0.075), 0.014, 7, DOOR, caps=True)
    for s in (-1, 1):
        m.bar((s * 0.17, y1 + 0.03, -b1 - 0.075), (s * 0.17, y1 - 0.01, -b1 + 0.01), 0.03, 0.04, DOOR)
    # 正面两道加强筋
    for s in (-1, 1):
        m.hexa([(s * 0.13 - 0.02, 0.12, 0.236), (s * 0.13 + 0.02, 0.12, 0.236), (s * 0.15 + 0.02, 0.8, 0.306), (s * 0.15 - 0.02, 0.8, 0.306),
                (s * 0.13 - 0.013, 0.13, 0.256), (s * 0.13 + 0.013, 0.13, 0.256), (s * 0.15 + 0.013, 0.79, 0.324), (s * 0.15 - 0.013, 0.79, 0.324)], DOOR, 'B')


def pot(m):
    """花盆：圆口，粗边，盆里有土（植物在游戏里另外种）。"""
    n = 14 if m.lod == 0 else 7
    if m.lod == 2:
        m.frustum(WORLD, (0, 0, 0), (0.13, 0.13), (0, 0.38, 0), (0.18, 0.18), DOOR, 'DU')
        m.quad(Frame((0, 0.34, 0), (1, 0, 0), (0, 0, -1)), [(-0.18, -0.18, 0), (0.18, -0.18, 0), (0.18, 0.18, 0), (-0.18, 0.18, 0)], SOIL)
        return
    pr = [(0.13, 0.0), (0.155, 0.02), (0.19, 0.2), (0.198, 0.32), (0.222, 0.325), (0.228, 0.36), (0.222, 0.4), (0.196, 0.4), (0.19, 0.35)] if m.lod == 0 else \
         [(0.14, 0.0), (0.2, 0.32), (0.226, 0.33), (0.222, 0.4), (0.19, 0.36)]
    m.lathe(WORLD, pr, n, DOOR)
    P = [(0.192 * cos(2 * pi * k / n), 0.355, -0.192 * sin(2 * pi * k / n)) for k in range(n)]
    m.poly(P, SOIL)


def bed(m):
    """墙根的花坛：中间鼓起的覆土，三面矮边。背面（−z）靠墙，长宽都能伸缩。"""
    W, D = m.W, m.D
    x0, x1, z0, z1 = -W / 2, W / 2, -D / 2, D / 2
    if m.lod < 2:
        nx = 4 if m.lod == 0 else 2
        ys = [(z0, 0.03), (z0 + D * 0.45, 0.085), (z1 - 0.05, 0.03)]
        P, Q = [], []
        for i in range(nx + 1):
            x = x0 + W * i / nx
            for z, y in ys:
                P.append((x, y * (0.45 if i in (0, nx) else 1) + 0.012, z))
        for i in range(nx):
            for j in range(2):
                a = 3 * i + j
                Q.append((a, a + 1, a + 4, a + 3))
        m.add(P, Q, SOIL)
    else:
        m.quad(Frame((0, 0.05, 0), (1, 0, 0), (0, 0, -1)), [(x0, z0, 0), (x1, z0, 0), (x1, z1, 0), (x0, z1, 0)], SOIL)
        return
    t, h = 0.07, 0.085
    skip = 'D' if m.lod == 0 else 'DB'
    with m.rigid(z=z1):
        m.box(WORLD, x0, x1, 0, h, z1 - t, z1, WALL, skip)
    if m.lod:
        return
    with m.rigid(x=x0):
        m.box(WORLD, x0, x0 + t, 0, h, z0, z1 - t, WALL, 'DFB')
    with m.rigid(x=x1):
        m.box(WORLD, x1 - t, x1, 0, h, z0, z1 - t, WALL, 'DFB')


def ring(m):
    """树下的圆花坛：一圈石头，中间覆土。"""
    r, n = 0.62, (15 if m.lod == 0 else 9)
    P = [(0, 0.075, 0)] + [((r - 0.04) * cos(2 * pi * k / n), 0.03, -(r - 0.04) * sin(2 * pi * k / n)) for k in range(n)]
    m.add(P, [(0, 1 + k, 1 + (k + 1) % n, 1 + (k + 1) % n) for k in range(n)], SOIL)
    if m.lod == 2:
        return
    if m.lod:
        a = [2 * pi * k / n for k in range(n)]
        for q, y0, y1 in ((r + 0.05, 0, 0.09),):
            P = [(q * cos(v), y, -q * sin(v)) for v in a for y in (y0, y1)] + [((r - 0.05) * cos(v), y1, -(r - 0.05) * sin(v)) for v in a]
            m.add(P, [(2 * k, 2 * ((k + 1) % n), 2 * ((k + 1) % n) + 1, 2 * k + 1) for k in range(n)] + [(2 * k + 1, 2 * ((k + 1) % n) + 1, 2 * n + (k + 1) % n, 2 * n + k) for k in range(n)], CONC)
        return
    for k in range(n):
        a, g = 2 * pi * (k + 0.1 * (G.random() - 0.5)) / n, G.random(6)
        F = Frame((r * cos(a), 0, -r * sin(a)), (-sin(a), 0, -cos(a)))
        w, h, d = 0.118 + 0.014 * g[0], 0.09 + 0.045 * g[1], 0.055 + 0.02 * g[2]
        # 磨圆的石头：下大上小两层
        m.frustum(F, (0, 0, 0), (w, d), (0, h * 0.62, 0), (w * 0.98, d * 0.95), CONC, 'DU')
        m.frustum(F, (0, h * 0.62, 0), (w * 0.98, d * 0.95), (0, h, 0), (w * 0.72, d * 0.6), CONC, 'D')


# 名字：（函数，宽，深）
PROPS = {
    'picket': (picket, 2.0, 0.1), 'iron': (iron, 2.0, 0.1), 'board': (board, 2.4, 0.2), 'rail': (rail, 2.6, 0.15), 'post': (post, 0.1, 0.1),
    'lowwall': (lowwall, 2.0, 0.25), 'stonewall': (stonewall, 2.0, 0.3), 'pier': (pier, 0.4, 0.4), 'mailbox': (mailbox, 0.2, 0.5), 'bin': (bin_, 0.55, 0.7), 'pot': (pot, 0.45, 0.45),
    'bed': (bed, 1.6, 0.9), 'ring': (ring, 1.3, 1.3),
}


def make(name, lod):
    global G
    G = np.random.default_rng(sum(name.encode()))
    fn, W, D = PROPS[name]
    m = Mesh(W, D, lod)
    fn(m)
    return m


if __name__ == '__main__':
    if len(sys.argv) > 1:
        # 小样：所有小件排成几排，近、中、远三级
        import preview
        P, A, Q, M, N, K, T = [], [], [], [], [], [], []
        big = Mesh(1, 1, 0)
        for lod in (0, 1, 2):
            x = -7.0
            for name in PROPS:
                m = make(name, lod)
                w = PROPS[name][1]
                off = np.array([x + w / 2, 0, -lod * 2.2])
                x += w + 0.55
                p, a, q, mm, n, k = m.arrays()
                big.P.append(p + off); big.A.append(a); big.Q.append(q + big.count); big.M.append(mm); big.N.append(n); big.K.append(k); big.T.append(np.zeros(len(q), int))
                big.count += len(p)
        preview.COL.update({kit.WOOD: '#9a7650', kit.WOODH: '#8d6b48', kit.PALE: '#b9bda0'})
        preview.VIEWS['yard'] = ((0.5, 3.4, 9.5), (0.5, 0.3, -1.2))
        preview.VIEWS['yardl'] = ((-5.2, 1.3, 3.2), (-4.4, 0.5, 0))
        preview.VIEWS['yardm'] = ((-0.2, 1.3, 3.4), (0.4, 0.5, 0))
        preview.VIEWS['yardr'] = ((9.4, 1.5, 3.2), (9.0, 0.4, 0))
        preview.VIEWS['yards'] = ((13.2, 1.5, 3.2), (12.4, 0.3, 0))
        sc, cam = preview.scene(big, (1100, 520), 12)
        for v in (sys.argv[2] if len(sys.argv) > 2 else 'yard').split(','):
            preview.shoot(sc, cam, preview.VIEWS[v], sys.argv[1].replace('.png', f'_{v}.png'))
        sys.exit()
    d = {}
    for name, (fn, W, D) in PROPS.items():
        t = time.time()
        L = []
        for lod in (0, 1, 2):
            m = make(name, lod)
            ao, lb = kit.bake(m, (40, 28, 20)[lod])
            L.append(kit.pack(m, ao, lb))
            print(name, lod, m.tris(), end=' | ')
        print(f'{time.time() - t:.1f}s')
        d[name] = dict(W=W, D=D, lod=L)
    p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'js', 'models', 'house-yard.js')
    n = kit.js_module(p, '院子里的栅栏、信箱、垃圾桶……（tools/blender/houses/yard.py）', d)
    print(p, n // 1024, 'KB')
