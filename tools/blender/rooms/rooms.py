# 28 个房间的布置。用法（在本文件夹里）：python rooms.py <输出文件夹> [每像素采样] [缩小倍数] [名字…]
# 每间渲成一张线性颜色的 .npy；再用 atlas.py 拼成图集写进 js/models/rooms.js
import sys, os, time, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roomkit import *

WH, CR = 0xf0eee8, 0xe9e2d2
def grid_lights(k, xs, ys, z, w=1.15, d=0.55, power=55, c=0xffffff):
    for x in xs:
        for y in ys: k.panel(x - w / 2, x + w / 2, y - d / 2, y + d / 2, z, power, c)

# ———————————— 店铺：6.6 × 3.4，进深 5.5 ————————————
def store(k, W, H, D):          # 便利店：冷柜、货架、收银台
    k.shell(W, H, D, (0xeceae4, 'm'), (0xd9d7d0, 'tile'), (0xf2f1ee, 'ceil'))
    grid_lights(k, (1.7, 4.9), (0.9, 2.7, 4.4), H, 1.2, 0.5, 50)
    for i in range(6):          # 后墙一排饮料冷柜
        x = 0.25 + i * 1.02; k.box(x, x + 1.0, D - 0.12, D, 0, 2.15, 0xdfe6ea); k.box(x, x + 1.0, D - 0.7, D, 0, 0.18, 0x2a2c30); k.box(x, x + 1.0, D - 0.7, D, 2.1, 2.45, 0x24603c if i % 2 else 0x2a6a44)
        for a in (x, x + 0.95): k.box(a, a + 0.05, D - 0.7, D, 0.18, 2.1, 0x33363a)
        for j in range(5): z = 0.24 + j * 0.37; k.box(x + 0.05, x + 0.95, D - 0.62, D - 0.1, z - 0.015, z, 0xc8ccd0); k.goods(x + 0.07, x + 0.93, D - 0.6, D - 0.3, z, 0.32, 'bottle', DRINK)
        k.box(x + 0.07, x + 0.09, D - 0.66, D - 0.64, 0.2, 2.08, 0xffffff, 'e4'); k.lamp(x + 0.5, D - 0.72, 2.05, 0.8, 0.1, 10, 0xf2f8ff); k.box(x + 0.9, x + 0.93, D - 0.75, D - 0.7, 0.8, 1.5, 0xc0c4c8, 's'); k.pane((x + 0.05, D - 0.7, 0.18), (x + 0.95, D - 0.7, 0.18), (x + 0.95, D - 0.7, 2.1), (x + 0.05, D - 0.7, 2.1))
    k.box(0.2, W - 0.2, D - 0.72, D - 0.7, 2.18, 2.38, 0xf4f8f2, 'e1.6')
    for x in (2.05, 3.75):      # 两排中岛货架，端头朝外
        with k.group(x, 3.0):
          k.box(x - 0.42, x + 0.42, 2.0, 4.1, 0, 0.14, 0x9a9a96); k.box(x - 0.02, x + 0.02, 2.0, 4.1, 0, 1.5, 0xe2e0da)
          for sgn in (90, -90):
            with k.at(x, 3.05, 0, sgn):
                for j in range(4): z = 0.16 + j * 0.34; k.box(-1.05, 1.05, -0.42, -0.02, z - 0.02, z, 0xe8e6e0); k.goods(-1.03, 1.03, -0.4, -0.06, z, 0.27)
          with k.at(x, 2.0): k.shelf(-0.42, 0.42, -0.34, 0, 1.45, 4)
    with k.at(0, 2.6, 0, 90): k.shelf(-1.9, 1.9, -0.4, 0, 2.0, 5)
    with k.at(W, 1.95, 0, -90):      # 收银台：靠右墙，店员站在台子和墙之间
        k.box(-0.7, 0.7, -1.5, -0.95, 0, 0.95, 0xe8e6e0); k.box(-0.73, 0.73, -1.53, -0.92, 0.95, 1.0, 0x5a4a3a, 'w'); k.box(-0.7, 0.7, -1.515, -1.5, 0.3, 0.6, 0xd8622a)
        k.cb(0.25, -1.2, 1.0, 0.34, 0.3, 0.12, 0x2a2a2e); k.cb(0.25, -1.13, 1.12, 0.3, 0.04, 0.24, 0x1a1c20, 'g'); k.goods(-0.6, -0.2, -1.4, -1.2, 1.0, 0.2); k.goods(-0.1, 0.02, -1.45, -1.3, 1.0, 0.16)
        k.shelf(-0.95, 0.65, -0.3, 0, 2.3, 7, 0xdedbd4, 'box', None, 1.0)
    with k.at(W, 3.95, 0, -90): k.shelf(-0.75, 0.75, -0.4, 0, 2.0, 5)
    for x, c in ((1.0, 0xe04a2a), (2.9, 0x2a7a4a), (4.7, 0xe8b02a)): k.box(x - 0.35, x + 0.35, 2.0, 2.01, 2.45, 2.85, c); k.box(x - 0.26, x + 0.26, 1.995, 2.0, 2.53, 2.77, 0xf6f4ee)

def boutique(k, W, H, D):       # 服装店：两侧挂衣杆、中间叠衣台、橱窗模特
    k.shell(W, H, D, (0xe8e2d6, 'plaster'), (0xb08a5e, 'plank'), (0xf2f0ea, 'm'), (0x4a5a54, 'plaster'))
    for x in (0.9, 2.5, 4.1, 5.7):
        for y in (0.8, 2.4, 4.0): k.spot(x, y, H, 30, 0xffe8cc)
    k.skirt(W, D, 0xf4f0e8)
    def rail(L, n):
        k.rod((-L, 0, 1.75), (L, 0, 1.75), 0.015, 0x1c1c1e, 's')
        for q in (-L, L): k.rod((q, 0, 1.75), (q, 0.28, 1.75), 0.015, 0x1c1c1e)
        x = -L + 0.08
        while x < L - 0.06:
            c = mul(k.pal(CLOTH), k.R.uniform(0.8, 1.15)); h = k.R.uniform(0.72, 1.15)
            for _ in range(k.R.randint(2, 5)):
                t = k.R.uniform(0.02, 0.035); k.add([(x, -0.2, 1.62), (x + t, -0.2, 1.62), (x + t, 0.2, 1.62), (x, 0.2, 1.62), (x, -0.05, 1.72), (x + t, -0.05, 1.72), (x + t, 0.05, 1.72), (x, 0.05, 1.72), (x - 0.005, -0.23, 1.7 - h), (x + t + 0.01, -0.23, 1.7 - h), (x + t + 0.01, 0.23, 1.7 - h), (x - 0.005, 0.23, 1.7 - h)], [(4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7), (8, 9, 1, 0), (9, 10, 2, 1), (10, 11, 3, 2), (11, 8, 0, 3)], mul(c, k.R.uniform(0.92, 1.06)))
                x += t + 0.02
                if x > L - 0.06: break
            x += k.R.uniform(0.02, 0.12)
    for y in (1.5, 3.9):
        with k.at(0.32, y, 0, 90): rail(1.0, 20)
        with k.at(W - 0.32, y, 0, -90): rail(1.0, 20)
    for i in range(3):          # 后墙格架
        x = 0.7 + i * 1.8
        for z in (0.5, 0.95, 1.4, 1.85): k.box(x, x + 1.55, D - 0.36, D, z - 0.03, z, 0xc8a070, 'w'); k.goods(x + 0.02, x + 1.53, D - 0.33, D - 0.05, z, 0.24, 'fold' if z < 1.6 else 'shoe', CLOTH)
        for q in (x - 0.03, x + 1.55): k.box(q, q + 0.03, D - 0.36, D, 0, 1.85, 0xc8a070, 'w')
        k.lamp(x + 0.78, D - 0.6, 2.7, 1.3, 0.1, 22, 0xffe2c0)
    k.table(3.3, 2.7, 1.7, 0.85, 0.8, 0xc8a070); k.goods(2.55, 4.05, 2.4, 2.65, 0.8, 0.2, 'fold', CLOTH); k.goods(2.55, 4.05, 2.75, 3.0, 0.8, 0.14, 'fold', CLOTH)
    k.sofa(1.5, 1.7, 1.3, 180, 0xc8b8a0); k.plant(6.1, 1.3, 1.6, 0xe8e6e0)
    with k.group(5.15, 4.0): k.box(4.5, 5.8, 3.75, 4.25, 0, 1.0, 0x4a3828, 'w'); k.box(4.46, 5.84, 3.71, 4.29, 1.0, 1.04, 0xe8e0d0, 'marble'); k.monitor(5.45, 4.0, 1.04, 0.36, 180, 0xffffff, False); k.cb(4.8, 4.0, 1.04, 0.3, 0.22, 0.26, 0xe9dcc4); k.cb(4.86, 3.96, 1.3, 0.02, 0.02, 0.06, 0x2a2a2c)      # 模特在 displays.py 的橱窗陈列里
    for x in (1.2, 5.4): k.lamp(x, 0.3, 3.2, 1.2, 0.2, 30, 0xfff0e0)

def cafe(k, W, H, D):           # 咖啡馆：木墙、吧台、黑板菜单、小圆桌
    k.shell(W, H, D, (0xd9cdb8, 'plaster'), (0x8a6a48, 'plank'), (0x3a3632, 'm'), (0x9a5a44, 'brick'), (0x6a4a30, 'panelw'))
    k.box(1.9, 6.3, 3.6, 4.25, 0, 1.05, 0x5a3c26, 'panelw'); k.box(1.86, 6.34, 3.55, 4.3, 1.05, 1.1, 0xe6e0d4, 'marble')
    for i in range(11): k.box(1.95 + i * 0.4, 2.3 + i * 0.4, 3.585, 3.6, 0.12, 0.98, 0x6e4a2e, 'w')
    k.box(2.1, 3.7, 3.65, 4.15, 1.1, 1.52, 0xd8e2e6, 'g'); k.goods(2.15, 3.65, 3.62, 3.65, 1.14, 0.2, 'bread', BREAD); k.goods(2.15, 3.65, 3.62, 3.65, 1.32, 0.18, 'bread', BREAD); k.box(2.08, 3.72, 3.6, 4.2, 1.52, 1.55, 0x222222); k.pane((2.08, 3.6, 1.1), (3.72, 3.6, 1.1), (3.72, 3.6, 1.52), (2.08, 3.6, 1.52))
    k.cb(4.9, 3.95, 1.1, 0.85, 0.5, 0.42, 0xb8bcc0, 's'); k.cb(4.9, 3.72, 1.2, 0.7, 0.06, 0.1, 0x202022); k.cb(4.9, 3.95, 1.52, 0.8, 0.45, 0.03, 0x2a2a2c)
    for i in range(6): k.cyl(4.6 + i * 0.12, 3.85, 1.55, 1.63, 0.035, 0xf2efe8, 'g', 10)
    k.cb(5.8, 3.9, 1.1, 0.3, 0.28, 0.3, 0x2a2a2e)
    for i in range(3): x = 2.2 + i * 1.4; k.box(x, x + 1.25, D - 0.05, D - 0.02, 1.95, 2.85, 0x1c201e); k.box(x - 0.03, x + 1.28, D - 0.03, D, 1.92, 2.88, 0x8a6240, 'w'); [k.box(x + 0.1, x + 0.1 + k.R.uniform(0.3, 0.95), D - 0.056, D - 0.05, 2.7 - j * 0.12, 2.73 - j * 0.12, 0xe8e6de) for j in range(6)]
    for z in (1.35, 1.65): k.box(2.0, 6.2, D - 0.28, D, z - 0.03, z, 0x8a6240, 'w'); k.goods(2.1, 6.1, D - 0.25, D - 0.05, z, 0.24, 'bottle', DRINK + [0xf2efe8] * 4)
    for x in (2.5, 3.5, 4.5, 5.5): k.pendant(x, 3.75, 2.1, H, 0.16, 0x1e1e20, 30)
    for x, y in ((1.0, 1.0), (1.2, 2.75), (3.4, 1.6), (5.5, 1.3)):
      with k.group(x, y):
        k.rtable(x, y, 0.34); k.chair(x - 0.55, y, 90); k.chair(x + 0.55, y, -90); k.pendant(x, y, 2.05, H, 0.15, 0xc8a878, 22); k.cyl(x + 0.1, y, 0.74, 0.82, 0.04, 0xf4f2ec, 'g', 10)
    with k.at(0, 2.6, 0, 90): k.box(-1.8, 1.8, -0.45, 0, 0, 0.46, 0x5a3c26, 'w'); k.box(-1.8, 1.8, -0.1, 0, 0.46, 0.95, 0x7a3a2a); [k.frame(-1.2 + i * 1.2, 1.8, 0.6, 0.75, 0) for i in range(3)]
    k.plant(0.45, 4.9, 1.9, 0x9a5a3a); k.plant(6.2, 0.5, 1.3); k.lamp(3.3, 1.8, H - 0.1, 5, 2.5, 60, 0xffe0b8)

def noodle(k, W, H, D):         # 面馆：方桌、条凳、灯笼、明档厨房
    k.shell(W, H, D, (0xe2d4b8, 'plaster'), (0x6a5a4c, 'tile'), (0x4a3626, 'panelw'), (0xe2d4b8, 'plaster'), (0x7a2a20, 'panelw'), (0x7a2a20, 'panelw'))
    k.box(0, W, D - 1.45, D - 1.35, 0, 1.05, 0x5a3422, 'panelw'); k.box(0, W, D - 1.55, D - 1.25, 1.05, 1.1, 0x9a6a40, 'w'); k.box(0, W, D - 1.5, D - 1.4, 2.25, H, 0x5a3422, 'panelw')
    k.box(0.05, W - 0.05, D - 0.55, D - 0.05, 0, 1.06, 0xb8bcc0, 's'); k.box(0.05, W - 0.05, D - 0.57, D - 0.05, 1.06, 1.1, 0xd0d4d6, 's')
    k.box(0.05, W - 0.05, D - 0.05, D, 1.1, 2.15, 0xd8dcdc, 'subway'); k.lamp(W / 2, D - 0.5, 2.1, 5, 0.3, 60, 0xfff4e4)
    for i in range(8): k.box(0.35 + i * 0.76, 1.0 + i * 0.76, D - 1.52, D - 1.505, 1.95, 2.25, 0x8a2a22 if i % 2 else 0xefe6d2)      # 门帘
    for x in (1.2, 2.2, 4.4): k.cyl(x, D - 0.32, 1.1, 1.42, 0.2, 0xb8bcc0, 's'); k.cyl(x, D - 0.32, 1.42, 1.44, 0.21, 0x8a8e92, 's')
    k.goods(3.0, 4.0, D - 0.3, D - 0.1, 1.1, 0.3, 'bottle'); k.goods(5.0, 6.4, D - 0.3, D - 0.1, 1.1, 0.12, 'bread', [0xf4f2ec, 0xe8e4da, 0x6a8ab0])
    for i in range(9): k.box(0.5 + i * 0.66, 0.72 + i * 0.66, D - 1.515, D - 1.5, 2.35, 3.05, 0xf0e2bc); [k.box(0.57 + i * 0.66, 0.65 + i * 0.66, D - 1.52, D - 1.515, 2.95 - j * 0.13, 3.02 - j * 0.13, 0x5a1a14) for j in range(4)]
    for x in (1.25, 3.3, 5.35):
        for y in (1.15, 2.75):
          if y > 2 and x == 3.3: continue      # 柜台前面留出点菜的地方
          with k.group(x, y):
            k.table(x, y, 1.15, 0.7, 0.75, 0x8a5a34); [k.stool(x + a, y + b) for a in (-0.32, 0.32) for b in (-0.62, 0.62)]
            k.cyl(x - 0.35, y, 0.75, 0.88, 0.04, 0x8a5a34); k.cyl(x - 0.2, y, 0.75, 0.87, 0.028, 0x8a1f1a, 'g'); k.cyl(x + 0.2, y - 0.1, 0.75, 0.82, 0.09, 0xf2eee4, 'g')
            k.rod((x, y, 2.5), (x, y, H), 0.006, 0x222222); k.ball(x, y, 2.3, 0.2, 0.2, 0.2, 0xe04a28, 'e2.2', 18, 10); k.cyl(x, y, 2.08, 2.12, 0.08, 0x2a1a10); k.cyl(x, y, 2.48, 2.52, 0.08, 0x2a1a10); k.lamp(x, y, 2.05, 0.3, 0.3, 32, 0xffc890)
    with k.at(0, 2.6, 0, 90): [k.frame(-1.3 + i * 1.3, 1.75, 0.7, 0.9, 0, 0x2a1a10) for i in range(3)]
    k.lamp(W / 2, 1.8, H - 0.05, 5, 3, 45, 0xffdcb0); k.plant(6.2, 0.45, 1.2, 0x4a6a8a)

def books(k, W, H, D):          # 书店：顶天立地的书架、中间书台
    k.shell(W, H, D, (0xd8c8a8, 'plaster'), (0x8a5f3c, 'plank'), (0xefe9dc, 'm')); wd = 0x6a4426
    for i in range(4): k.shelf(0.1 + i * 1.6, 1.68 + i * 1.6, D - 0.34, D, 2.75, 8, wd, 'book', BOOK, 0.15)
    for sgn, x in ((90, 0), (-90, W)):
        with k.at(x, 2.9, 0, sgn): [k.shelf(-2.2 + i * 1.5, -0.72 + i * 1.5, -0.32, 0, 2.75, 8, wd, 'book', BOOK, 0.15) for i in range(3)]
    for x, y in ((2.0, 1.75), (4.6, 1.75), (2.9, 3.55)):
      with k.group(x, y):
        k.box(x - 0.8, x + 0.8, y - 0.45, y + 0.45, 0, 0.62, 0x5a3a20, 'w'); k.box(x - 0.86, x + 0.86, y - 0.5, y + 0.5, 0.62, 0.67, 0x8a5a34, 'w')
        for i in range(5):
            for j in range(3): c = k.pal(BOOK + PACK); n = k.R.randint(1, 5); k.cb(x - 0.66 + i * 0.33, y - 0.3 + j * 0.3, 0.67, 0.2, 0.25, 0.028 * n, mul(c, 0.9), 'm', k.R.uniform(-4, 4)); k.cb(x - 0.66 + i * 0.33, y - 0.3 + j * 0.3, 0.67 + 0.028 * n, 0.12, 0.05, 0.002, 0xf4f0e4)
        k.goods(x - 0.5, x + 0.5, y + 0.1, y + 0.28, 0.67, 0.3, 'book', BOOK)
    for x in (1.3, 3.3, 5.3):
        for y in (1.1, 3.0): k.pendant(x, y, 2.45, H, 0.24, 0x2a5a44, 45, 0xffdca8, 0.14)
    k.lamp(W / 2, 2.6, H - 0.05, 5, 4, 60, 0xffe8c8)
    with k.group(5.4, 4.2): k.box(4.75, 6.05, 3.95, 4.45, 0, 0.98, 0x5a3a20, 'w'); k.box(4.7, 6.1, 3.9, 4.5, 0.98, 1.03, 0x8a5a34, 'w'); k.monitor(5.75, 4.2, 1.03, 0.36, 180, 0xffffff, False); k.cb(5.0, 4.15, 1.03, 0.24, 0.18, 0.16, 0x7a2a24); k.cb(5.3, 4.1, 1.03, 0.2, 0.15, 0.05, 0xe8e0cc)

def salon(k, W, H, D):          # 理发店：镜子、理发椅、黑白格地板
    k.shell(W, H, D, (0xf0eeea, 'plaster'), (0xece9e2, 'check'), (0xf4f3f0, 'm'), (0x2f4a52, 'plaster'))
    for i in range(4):
        x = 0.95 + i * 1.57; k.box(x - 0.5, x + 0.5, D - 0.06, D - 0.03, 1.0, 2.35, 0xf4f4f2, 'mirror'); k.box(x - 0.55, x + 0.55, D - 0.04, D, 0.95, 2.4, 0x1c1c1e); k.box(x - 0.54, x - 0.5, D - 0.09, D - 0.03, 1.0, 2.35, 0xfff2dc, 'e5'); k.box(x + 0.5, x + 0.54, D - 0.09, D - 0.03, 1.0, 2.35, 0xfff2dc, 'e5')
        k.box(x - 0.55, x + 0.55, D - 0.36, D, 0.82, 0.88, 0x9a6a40, 'w'); k.goods(x - 0.5, x + 0.5, D - 0.3, D - 0.1, 0.88, 0.22, 'bottle', DRINK); k.lamp(x, D - 0.5, 2.3, 1, 0.1, 25, 0xfff0dc)
    def bchair(x, y, rz):
        with k.at(x, y, 0, rz):
            k.cyl(0, 0, 0, 0.05, 0.32, 0xc0c4c8, 's', 24); k.cyl(0, 0, 0.05, 0.42, 0.06, 0xc0c4c8, 's'); k.box(-0.28, 0.28, -0.3, 0.26, 0.42, 0.56, 0x16161a, 'g'); k.box(-0.26, 0.26, 0.2, 0.32, 0.56, 1.15, 0x16161a, 'g'); k.box(-0.14, 0.14, 0.24, 0.32, 1.18, 1.36, 0x16161a, 'g')
            for q in (-0.31, 0.31): k.box(q - 0.04, q + 0.04, -0.28, 0.2, 0.7, 0.76, 0x16161a, 'g'); k.rod((q, 0, 0.5), (q, 0, 0.7), 0.02, 0xc0c4c8, 's')
            k.box(-0.2, 0.2, -0.62, -0.5, 0.18, 0.22, 0xc0c4c8, 's')
    for i in range(4): bchair(0.95 + i * 1.57, D - 1.25, 170 + i * 8)
    with k.group(0, 1.8): k.box(0.15, 0.6, 0.6, 3.0, 0, 0.45, 0x2a2a2e); k.box(0.05, 0.2, 0.6, 3.0, 0.45, 0.95, 0x2a2a2e)      # 等位沙发
    with k.at(W, 1.9, 0, -90): k.box(-0.75, 0.75, -1.55, -1.1, 0, 1.05, 0xf0eee8, 'g'); k.box(-0.8, 0.8, -1.6, -1.05, 1.05, 1.1, 0x9a6a40, 'w'); k.monitor(0.3, -1.3, 1.1, 0.42, 180, 0xffffff, False)
    k.plant(6.25, 0.95, 1.5)
    with k.at(W, 3.6, 0, -90): k.shelf(-0.6, 0.6, -0.26, 0, 2.0, 5, 0xe8e4da, 'bottle', DRINK, 0.4)
    with k.at(0, 1.8, 0, 90): [k.frame(-0.8 + i * 0.85, 1.85, 0.6, 0.8, 0) for i in range(3)]
    for x in (1.2, 3.3, 5.4):
        for y in (1.0, 2.8): k.panel(x - 0.5, x + 0.5, y - 0.12, y + 0.12, H, 45, 0xfff8f0)

def laundry(k, W, H, D):        # 自助洗衣房：两排不锈钢滚筒机
    k.shell(W, H, D, (0xe6eef0, 'plaster'), (0xc8d0d2, 'tile'), (0xf2f2f0, 'ceil'), (0x3a7a96, 'plaster'))
    def washer(x, z, r=0.2, w=0.68, h=0.86, c=0xc4c8cc):
      with k.group(x):
        k.box(x - w / 2 + 0.01, x + w / 2 - 0.01, -0.7, 0, z, z + h - 0.02, c, 's'); k.box(x - w / 2 + 0.03, x + w / 2 - 0.03, -0.712, -0.7, z + h - 0.17, z + h - 0.05, 0x20242a); k.box(x + 0.02, x + 0.2, -0.716, -0.712, z + h - 0.14, z + h - 0.09, 0x7ac8f0, 'e1.5')
        k.disc(x, -0.74, z + h * 0.42, r + 0.05, 0xe8eaec, 's', 0.04); k.disc(x, -0.75, z + h * 0.42, r, 0x14181c, 'g', 0.02); k.disc(x + 0.03, -0.752, z + h * 0.38, r * 0.6, k.pal([0x6a7a8a, 0x8a4a4a, 0xd8d8d2, 0x3a4a6a]), 'm', 0.005)
        k.box(x + r + 0.02, x + r + 0.05, -0.78, -0.74, z + h * 0.42 - 0.07, z + h * 0.42 + 0.07, 0x2a2c30)
    with k.at(0, D): [washer(0.55 + i * 0.69, z) for i in range(9) for z in (0.12, 1.0)]; k.box(0.2, 6.4, -0.72, 0, 0, 0.12, 0x5a6268); k.box(0.2, 6.4, -0.6, 0, 1.86, 1.98, 0x2f6a84)
    with k.at(W, 2.5, 0, -90): [washer(-1.6 + i * 0.8, 0.12, 0.27, 0.78, 1.25, 0xb8bcc0) for i in range(5)]; k.box(-2, 2, -0.72, 0, 0, 0.12, 0x5a6268)
    k.table(2.6, 2.5, 2.4, 0.8, 0.88, 0xf2f2ee, 0x8a8e92, 'g'); k.cyl(1.9, 2.5, 0.88, 1.12, 0.22, 0xe8eaec, 'm', 20, 0.28); k.goods(2.4, 3.6, 2.35, 2.6, 0.88, 0.16, 'fold', CLOTH)
    with k.at(0, 2.2, 0, 90):
        for i in range(5): k.box(-1.5 + i * 0.58, -1.04 + i * 0.58, -0.5, -0.06, 0.42, 0.46, 0xe07a2a if i % 2 else 0xf0eee8, 'g'); k.box(-1.5 + i * 0.58, -1.04 + i * 0.58, -0.1, -0.06, 0.46, 0.85, 0xe07a2a if i % 2 else 0xf0eee8, 'g'); k.rod((-1.27 + i * 0.58, -0.28, 0), (-1.27 + i * 0.58, -0.28, 0.42), 0.02, 0x8a8e92, 's')
        k.box(-1.6, 1.4, -0.03, 0, 1.4, 2.2, 0xf6f6f2); [k.box(-1.45 + i * 0.95, -0.7 + i * 0.95, -0.035, -0.03, 1.5, 2.1, c) for i, c in enumerate((0x2f7a9a, 0xe8a02a, 0x3a8a5a))]
    with k.at(4.6, 1.2, 0, 20): k.box(-0.35, 0.35, -0.25, 0.25, 0.3, 0.7, 0xb8c0c4, 's'); k.rod((0.33, 0, 0.7), (0.33, 0, 1.6), 0.015, 0xb8bcc0, 's'); k.rod((-0.33, 0, 1.6), (0.33, 0, 1.6), 0.015, 0xb8bcc0, 's')
    grid_lights(k, (1.2, 3.3, 5.4), (0.9, 2.6, 4.2), H, 1.15, 0.3, 45, 0xf0f8ff)

def pharmacy(k, W, H, D):       # 药房：浅色货架、发光柜台
    k.shell(W, H, D, (0xf2f5f4, 'm'), (0xe2e6e6, 'bigtile'), (0xf6f6f4, 'ceil'))
    k.box(1.0, 5.6, 3.7, 4.2, 0, 1.0, 0xf6f8f8, 'g'); k.box(0.95, 5.65, 3.65, 4.25, 1.0, 1.05, 0x3a9a6a, 'g'); k.box(1.2, 5.4, 3.69, 3.7, 0.25, 0.75, 0xdff4e8, 'e1.4')
    for i in range(4): k.shelf(0.3 + i * 1.52, 1.78 + i * 1.52, D - 0.34, D, 2.35, 7, 0xf4f6f6, 'box', MED, 0.2)
    k.box(0.2, 6.4, D - 0.4, D, 2.4, 2.85, 0x2f8f62, 'g'); k.box(3.2, 3.4, D - 0.42, D - 0.4, 2.47, 2.78, 0xffffff, 'e3'); k.box(3.145, 3.455, D - 0.42, D - 0.4, 2.57, 2.68, 0xffffff, 'e3')
    for sgn, x in ((90, 0), (-90, W)):
        with k.at(x, 1.9, 0, sgn): k.shelf(-1.5, 0, -0.35, 0, 2.1, 6, 0xf4f6f6, 'box', MED); k.shelf(0.02, 1.5, -0.35, 0, 2.1, 6, 0xf4f6f6, 'bottle', MED); k.box(-1.5, 1.5, -0.36, 0, 2.1, 2.35, 0x2f8f62, 'g')
    with k.group(3.3, 2.0): k.box(2.4, 4.2, 1.7, 2.3, 0, 0.3, 0xdfe5e5); [k.box(2.4, 4.2, 1.7, 2.3, z - 0.02, z, 0xf4f6f6) for z in (0.32, 0.62, 0.92)]; [k.goods(2.42, 4.18, 1.72, 1.95, z, 0.26, 'box', MED) for z in (0.32, 0.62, 0.92)]; [k.goods(2.42, 4.18, 2.05, 2.28, z, 0.26, 'box', MED) for z in (0.32, 0.62, 0.92)]; k.box(2.4, 4.2, 1.98, 2.02, 0.3, 1.3, 0xf4f6f6)
    k.monitor(2.0, 3.95, 1.05, 0.42, 180, 0xffffff, False); k.monitor(4.6, 3.95, 1.05, 0.42, 180, 0xffffff, False); k.plant(6.2, 4.4, 1.3, 0xf0f0ee)
    grid_lights(k, (1.2, 3.3, 5.4), (0.9, 2.7, 4.5), H, 1.15, 0.55, 42, 0xf6fbff)

def gadgets(k, W, H, D):        # 电器店：一墙电视、展示台、线条灯
    k.shell(W, H, D, (0x3a3e44, 'plaster'), (0x8a8c8e, 'bigtile'), (0x1c1e20, 'm'), (0x24272c, 'plaster'))
    def tv(x, z, w, kind):       # 电视在放什么：日落、雪山、夜城、海底、赛道
      with k.group(x):
        h = w * 0.56; k.box(x - w / 2, x + w / 2, D - 0.08, D - 0.02, z, z + h, 0x08080a, 'g'); y = D - 0.085; x0, z0, W1, H1 = x - w / 2 + 0.02, z + 0.02, w - 0.04, h - 0.04; asp = H1 / W1
        def strips(v0, v1, C, e):
            n = len(C)
            for i, c in enumerate(C): k.box(x0, x0 + W1, y, y + 0.004, z0 + H1 * (v0 + (v1 - v0) * i / n), z0 + H1 * (v0 + (v1 - v0) * (i + 1) / n), c, e)
        def poly(P, c, e='e1.2', l=1): k.add([(x0 + W1 * min(max(u, 0), 1), y - 0.004 * l, z0 + H1 * v) for u, v in P], [tuple(range(len(P)))], c, e)
        def round_(u, v, r, c, e='e1.4', l=1, sy=1.0, a0=0.0, a1=6.2832, n=32): poly([(u + r * asp * math.cos(a0 + (a1 - a0) * i / n), v + r * sy * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + (a1 - a0 < 6))], c, e, l)
        def quad(u0, u1, v0, v1, c, e='e1.2', l=1): poly([(u0, v0), (u1, v0), (u1, v1), (u0, v1)], c, e, l)
        if kind == 0:
            strips(0, 0.40, [0x1c2348, 0x2c2c58, 0x4a3560, 0x7a4460, 0xb05a58], 'e1.1'); strips(0.40, 1, [0xffd08a, 0xffb878, 0xff9a6c, 0xf07c6a, 0xcf6474, 0xa0527c, 0x6e477e, 0x453c74], 'e1.5')
            round_(0.36, 0.40, 0.17, 0xfff0b8, 'e2.2', 1, 1, 0, 3.1416); [quad(0.36 - q, 0.36 + q, 0.355 - i * 0.055, 0.37 - i * 0.055, 0xffc880, 'e1.6', 1) for i, q in enumerate((0.075, 0.06, 0.075, 0.045, 0.055, 0.03))]
            poly([(0.58, 0.40), (1, 0.40), (1, 0.52), (0.92, 0.60), (0.84, 0.53), (0.76, 0.56), (0.68, 0.47)], 0x3a2a4a, 'e0.7', 2)
        elif kind == 1:
            strips(0.3, 1, [0xe6f1fa, 0xc8e0f4, 0xa4cbec, 0x7fb4e2, 0x5f9ed6, 0x4a8acb], 'e1.4'); quad(0, 1, 0, 0.3, 0x5c8f45)
            for u, v, q, c in ((0.24, 0.80, 0.26, 0x7d8fa6), (0.56, 0.92, 0.32, 0x6c7f98), (0.86, 0.72, 0.24, 0x8596ab)): poly([(u - q, 0.28), (u + q, 0.28), (u, v)], c, 'e1.0', 1); t = 0.30; poly([(u - q * t, v - (v - 0.28) * t), (u - q * t * 0.3, v - (v - 0.28) * t * 0.72), (u + q * t * 0.25, v - (v - 0.28) * t * 1.05), (u + q * t, v - (v - 0.28) * t), (u, v)], 0xf6fafc, 'e1.4', 2)
            poly([(0, 0), (1, 0), (1, 0.22), (0.7, 0.33), (0.4, 0.24), (0.15, 0.34), (0, 0.3)], 0x4a7d38, 'e1.0', 3); poly([(0.30, 0), (0.62, 0), (0.50, 0.25), (0.47, 0.25)], 0x9cc9e4, 'e1.2', 4)
        elif kind == 2:
            strips(0, 1, [0x2a2350, 0x231f4c, 0x1b1b44, 0x14173a, 0x0e1230, 0x0a0d26], 'e1.0'); round_(0.78, 0.78, 0.09, 0xf4eed8, 'e1.8'); r = random.Random(int(x * 100)); u = 0.0
            while u < 1:
                q, v = r.uniform(0.07, 0.13), r.uniform(0.3, 0.72); q = min(q, 1 - u); quad(u, u + q, 0, v, r.choice((0x2a3260, 0x343c6c, 0x222a54)), 'e0.9', 1 + int(u * 40) % 2)
                for a in range(int(q / 0.024)):
                    for b_ in range(int(v / 0.06)):
                        if r.random() < 0.28: quad(u + 0.008 + a * 0.024, u + 0.020 + a * 0.024, 0.02 + b_ * 0.06, 0.05 + b_ * 0.06, r.choice((0xffd890, 0xffe8b8, 0x9ad0ff)), 'e1.6', 3)
                u += q
        elif kind == 3:
            strips(0, 1, [0x0a3a58, 0x0d4a6c, 0x115f80, 0x177a96, 0x2296ac, 0x3fb6c2, 0x74d2d4], 'e1.2'); poly([(0, 0), (1, 0), (1, 0.10), (0.75, 0.16), (0.45, 0.08), (0.2, 0.15), (0, 0.10)], 0xd8c08a, 'e1.0', 1)
            for u, v, r_, c, d in ((0.30, 0.62, 0.10, 0xff8a3c, 1), (0.62, 0.44, 0.13, 0xffd23c, -1), (0.80, 0.74, 0.07, 0xff6a7a, 1), (0.16, 0.36, 0.06, 0xf4f4f0, 1)): poly([(u - d * r_ * asp * 0.8, v), (u - d * r_ * asp * 1.6, v + r_ * 0.6 * d), (u - d * r_ * asp * 1.6, v - r_ * 0.6 * d)], c, 'e1.4', 2); round_(u, v, r_, c, 'e1.5', 3, 0.58); round_(u + d * r_ * asp * 0.55, v + r_ * 0.12, r_ * 0.13, 0x101418, 'e0.5', 4, 1, n=12)
            for u, c in ((0.08, 0xe0506a), (0.52, 0xb060c0), (0.92, 0xf08040)): [poly([(u + q * 0.016 - 0.007, 0.08), (u + q * 0.016 + 0.007, 0.08), (u + q * 0.03 + 0.004, 0.30 - abs(q) * 0.05), (u + q * 0.03 - 0.004, 0.30 - abs(q) * 0.05)], c, 'e1.1', 2) for q in (-2, -1, 0, 1, 2)]
        else:
            strips(0.55, 1, [0xf2e2c4, 0xd8dce4, 0xa8c4e4, 0x7fa8da], 'e1.4'); quad(0, 1, 0, 0.55, 0x5f8a44, 'e1.0'); poly([(0.02, 0), (0.98, 0), (0.54, 0.55), (0.46, 0.55)], 0x4a4c52, 'e0.9', 1)
            for i in range(6): f0, f1 = 1 - 0.8 ** i, 1 - 0.8 ** (i + 0.5); c = (0xe04a3a, 0xf4f4f0)[i % 2]; f2 = 1 - 0.8 ** (i + 1); [poly([(0.5 + d * (0.48 - 0.44 * f0), 0.55 * f0), (0.5 + d * (0.53 - 0.485 * f0), 0.55 * f0), (0.5 + d * (0.53 - 0.485 * f2), 0.55 * f2), (0.5 + d * (0.48 - 0.44 * f2), 0.55 * f2)][::d], c, 'e1.2', 2) for d in (1, -1)]
            poly([(0.34, 0.16), (0.58, 0.16), (0.58, 0.25), (0.545, 0.36), (0.375, 0.36), (0.34, 0.25)], 0xff7a2c, 'e1.4', 3); poly([(0.385, 0.26), (0.535, 0.26), (0.52, 0.34), (0.40, 0.34)], 0x16202c, 'e0.6', 4); [quad(u, u + 0.045, 0.09, 0.16, 0x101114, 'e0.4', 3) for u in (0.345, 0.53)]; [quad(u, u + 0.04, 0.19, 0.225, 0xff2a2a, 'e2', 4) for u in (0.35, 0.53)]
    for i in range(4): tv(1.05 + i * 1.5, 1.75, 1.32, (0, 3, 2, 1)[i]); tv(1.05 + i * 1.5, 0.85, 1.32, (4, 1, 0, 3)[i])
    for x in (1.7, 4.9):
        for y in (1.35, 3.0):
          with k.group(x, y):
            k.box(x - 0.95, x + 0.95, y - 0.4, y + 0.4, 0.78, 0.86, 0xf2f2f0, 'g'); k.box(x - 0.8, x + 0.8, y - 0.3, y + 0.3, 0, 0.78, 0xe2e2e0); k.box(x - 0.95, x + 0.95, y - 0.405, y - 0.4, 0.765, 0.78, 0xbfe2ff, 'e4')
            for i in range(5): k.cb(x - 0.75 + i * 0.37, y - 0.12, 0.86, 0.09, 0.02, 0.16, 0x101014, 'g'); k.cb(x - 0.75 + i * 0.37, y - 0.135, 0.875, 0.075, 0.006, 0.13, k.pal([0x7ab8f0, 0xf0a878, 0xa8e0b8, 0xd0a8f0]), 'e1.6'); k.cb(x - 0.75 + i * 0.37, y + 0.2, 0.86, 0.26, 0.18, 0.015, 0x2a2c30)
    for sgn, x in ((90, 0), (-90, W)):
        with k.at(x, 2.8, 0, sgn): k.shelf(-1.9, 1.9, -0.32, 0, 2.2, 5, 0x55595f, 'box', [0xf4f4f4, 0x18181a, 0x2a5a9a, 0xe8e8ea, 0xd84a2a]); k.box(-1.9, 1.9, -0.33, -0.31, 2.2, 2.23, 0xbfe2ff, 'e5')
    with k.group(3.3, 4.3): k.box(2.65, 3.95, 4.1, 4.5, 0, 1.0, 0x2a2d32, 'g'); k.box(2.6, 4.0, 4.05, 4.55, 1.0, 1.04, 0xf2f2f0, 'g'); k.box(2.65, 3.95, 4.09, 4.1, 0.12, 0.16, 0xbfe2ff, 'e4'); k.monitor(3.6, 4.3, 1.04, 0.36, 180, 0xffffff, False)
    for x in (1.0, 2.6, 4.2, 5.8): k.box(x - 0.03, x + 0.03, 0.4, 5.0, H - 0.03, H, 0xffffff, 'e7'); k.lamp(x, 2.7, H - 0.05, 0.1, 4.4, 65, 0xf4f8ff)

def bakery(k, W, H, D):         # 面包房：玻璃柜、后墙面包架
    k.shell(W, H, D, (0xf2ece0, 'subway'), (0xc8a884, 'tile'), (0xf0e8d8, 'm'), (0xf2ece0, 'subway'))
    k.box(0.9, 5.7, 2.9, 3.6, 0, 0.5, 0x8a5a34, 'panelw'); k.box(0.9, 5.7, 3.0, 3.6, 0.5, 1.2, 0xe8eef0, 'g'); k.box(0.86, 5.74, 2.86, 3.64, 1.2, 1.25, 0xe8e2d4, 'marble'); k.pane((0.9, 2.865, 0.5), (5.7, 2.865, 0.5), (5.7, 2.865, 1.2), (0.9, 2.865, 1.2))
    for z in (0.52, 0.86): k.box(0.95, 5.65, 2.9, 3.0, z - 0.02, z, 0xf4f2ec); k.goods(0.98, 5.62, 2.88, 3.0, z, 0.3, 'bread', BREAD + [0xf4e8d8, 0x6a3a1e, 0xd86a7a]); k.box(0.95, 5.65, 2.9, 2.92, z + 0.29, z + 0.31, 0xffe2b0, 'e5')
    k.lamp(3.3, 2.85, 1.15, 4.4, 0.1, 25, 0xffdca8)
    for i in range(4):
        x = 0.4 + i * 1.5; k.box(x, x + 0.04, D - 0.45, D, 0, 2.5, 0x6a4426, 'w'); k.box(x + 1.36, x + 1.4, D - 0.45, D, 0, 2.5, 0x6a4426, 'w')
        for j in range(5):
            z = 0.45 + j * 0.42; k.add([(x, D - 0.45, z - 0.06), (x + 1.4, D - 0.45, z - 0.06), (x + 1.4, D, z + 0.06), (x, D, z + 0.06)], [(0, 1, 2, 3)], 0x9a6a40, 'w'); k.box(x + 0.04, x + 1.36, D - 0.46, D - 0.44, z - 0.08, z - 0.01, 0x8a5a34, 'w')
            if j % 2: k.goods(x + 0.06, x + 1.34, D - 0.42, D - 0.1, z - 0.02, 0.4, 'bread', BREAD)
            else: [k.rod((x + 0.12 + q * 0.09, D - 0.4, z), (x + 0.12 + q * 0.09, D - 0.02, z + 0.3), 0.035, mul(k.pal(BREAD), k.R.uniform(0.8, 1.1)), 'm', 10) for q in range(14)]
        k.lamp(x + 0.7, D - 0.8, 2.8, 1.2, 0.1, 35, 0xffdcac)
    for x in (1.5, 2.7, 3.9, 5.1): k.pendant(x, 3.1, 2.15, H, 0.2, 0xb8683a, 35)
    for x in (0.7, 5.9):
      with k.group(x, 1.55): k.table(x, 1.55, 0.8, 1.2, 0.7, 0xb8885a); k.goods(x - 0.35, x + 0.35, 1.15, 1.4, 0.7, 0.28, 'bread', BREAD); k.goods(x - 0.35, x + 0.35, 1.6, 1.9, 0.7, 0.28, 'bread', BREAD)
    k.cb(4.9, 3.3, 1.25, 0.32, 0.3, 0.3, 0x2a2a2e); k.plant(0.35, 2.5, 1.2, 0xf0ece2); k.lamp(3.3, 1.6, H - 0.05, 5, 2.4, 70, 0xffe8cc)

def florist(k, W, H, D):        # 花店：阶梯花架、桶装鲜花、吊兰
    k.shell(W, H, D, (0xdfe2d4, 'plaster'), (0x9a9488, 'tile'), (0xeceade, 'm'), (0x5a7060, 'plaster')); R = k.R
    FL = [0xd8405a, 0xf0a0b8, 0xf6f0ea, 0xf2c83a, 0xe8762a, 0x9a5ab8, 0xf4d8e0, 0xc02a3a, 0x6a7ad0]
    def bunch(x, y, z, h=0.5, r=0.15, c=None):
      with k.group(x, y, item=True):
        c = c or k.pal(FL); k.cyl(x, y, z, z + 0.26, 0.085, k.pal([0xb8bcc0, 0x7a8a90, 0x3a4a44, 0xd8d4ca]), 's', 14, 0.115)
        for i in range(20):
            a, q = R.uniform(0, 6.28), R.uniform(0, 1) ** 0.6 * r; px, py, pz = x + q * math.cos(a), y + q * math.sin(a), z + h * R.uniform(0.8, 1.12) - q * 0.5
            k.rod((x + q * 0.3 * math.cos(a), y + q * 0.3 * math.sin(a), z + 0.2), (px, py, pz), 0.005, 0x3a6a30, 'm', 4)
            if i % 4 == 3: k.add([(px, py, pz - 0.12), (px + 0.06, py, pz - 0.06), (px + 0.09, py - 0.02, pz + 0.02), (px, py + 0.03, pz - 0.03)], [(0, 1, 2, 3)], mul(0x4a7a3a, R.uniform(0.7, 1.3)))
            else: k.ball(px, py, pz, 0.034, 0.034, 0.03, mul(c, R.uniform(0.8, 1.1)), 'm', 8, 5)
    for j, (y, z) in enumerate(((D - 0.3, 1.15), (D - 0.75, 0.75), (D - 1.2, 0.35))):
        k.box(0.3, 6.3, y - 0.22, y + 0.22, z - 0.04, z, 0x9a7048, 'w'); [k.box(x, x + 0.05, y - 0.2, y + 0.2, 0, z - 0.04, 0x7a5432, 'w') for x in (0.35, 3.27, 6.2)]; [bunch(0.6 + i * 0.45, y, z) for i in range(13)]
    for sgn, x in ((90, 0), (-90, W)):
        with k.at(x, 1.9, 0, sgn): [k.box(-1.3, 1.3, -0.35, 0, z - 0.03, z, 0x9a7048, 'w') for z in (0.5, 1.2, 1.85)]; [bunch(-1.1 + i * 0.37, -0.18, z, 0.42, 0.12) for i in range(7) for z in (0.5, 1.2)]; [k.plant(-1.0 + i * 0.66, -0.18, 0.5) for i in range(0)]
    k.table(3.3, 2.0, 2.0, 0.8, 0.85, 0xb08a5e); [bunch(2.6 + i * 0.35, 2.0, 0.85, 0.4, 0.12) for i in range(3)]; k.cyl(3.9, 1.95, 0.87, 1.5, 0.05, 0xc8a878); k.goods(3.7, 4.2, 2.1, 2.3, 0.85, 0.15, 'fold', FL)
    for x, y in ((1.0, 1.0), (5.6, 0.9), (4.9, 3.2)): k.plant(x, y, R.uniform(1.2, 1.9), 0xc07a52, 0x35652e, 0.5)
    for x in (1.2, 2.6, 4.0, 5.4):
      with k.group(x, 3.0):
        k.rod((x, 3.0, 2.7), (x, 3.0, H), 0.005, 0x333333); k.ball(x, 3.0, 2.62, 0.14, 0.14, 0.1, 0x8a6a4a)
        for i in range(26): a = R.uniform(0, 6.28); L = R.uniform(0.25, 0.8); p = (x + 0.13 * math.cos(a), 3 + 0.13 * math.sin(a)); k.add([(p[0], p[1], 2.7), (p[0] + 0.05, p[1], 2.6), (p[0] + 0.1 * math.cos(a), p[1] + 0.1 * math.sin(a), 2.7 - L), (p[0] - 0.03, p[1], 2.6)], [(0, 1, 2, 3)], mul(0x4a7a38, R.uniform(0.6, 1.4)))
    for x in (1.2, 3.3, 5.4):
        for y in (1.0, 3.6): k.pendant(x, y, 2.5, H, 0.2, 0xe8e2d2, 50, 0xfff0d8)
    k.lamp(3.3, 2.5, H - 0.05, 5, 4, 70, 0xfff6e8)

def agency(k, W, H, D):         # 中介 / 旅行社：办公桌、海报墙
    k.shell(W, H, D, (0xeeece6, 'plaster'), (0x8a9298, 'carpet'), (0xf4f3f0, 'ceil'), (0x2f5a7a, 'plaster'))
    for i in range(3):
      with k.group(1.2 + i * 2.1, 3.1):
        x = 1.2 + i * 2.1; y = 3.1; k.box(x - 0.8, x + 0.8, y - 0.38, y + 0.38, 0.72, 0.76, 0xc8a070, 'w'); k.box(x - 0.76, x + 0.76, y - 0.3, y - 0.28, 0.1, 0.72, 0xf0eee8); k.monitor(x + 0.25, y, 0.76, 0.5, 200 - i * 10, 0xffffff, False); k.officechair(x, y + 0.75, 0); k.chair(x - 0.35, y - 0.85, 180, 0x3a6a8a, 0x8a8e92, cls='m'); k.chair(x + 0.4, y - 0.8, 172, 0x3a6a8a, 0x8a8e92, cls='m'); k.goods(x - 0.7, x - 0.3, y - 0.1, y + 0.15, 0.76, 0.06, 'fold', [0xffffff, 0xf0eee8]); k.cyl(x - 0.15, y - 0.2, 0.76, 0.86, 0.04, 0xd8622a, 'g')
    for i in range(4): k.frame(0.95 + i * 1.57, 1.8, 1.15, 0.85, D, 0xf4f2ee)
    k.box(2.2, 4.4, D - 0.03, D, 2.5, 2.9, 0xf4f8fa, 'e1.6')
    with k.at(0, 2.4, 0, 90): k.shelf(-1.0, 1.0, -0.36, 0, 1.6, 4, 0xf0eee8, 'book', BOOK + PACK); k.plant(1.5, -0.35, 1.6)
    with k.at(W, 2.4, 0, -90): [k.box(-1.4 + i * 0.62, -0.88 + i * 0.62, -0.03, 0, 1.1 + j * 0.52, 1.52 + j * 0.52, k.pal([0xe8a02a, 0x3a8ab0, 0xf2efe8, 0x5a9a6a, 0xd85a3a])) for i in range(5) for j in range(3)]
    k.plant(0.6, 0.6, 1.5, 0xe8e6e0); k.table(5.4, 1.0, 0.9, 0.5, 0.45, 0xf0eee8); k.goods(5.05, 5.75, 0.9, 1.1, 0.45, 0.05, 'fold', PACK)
    grid_lights(k, (1.2, 3.3, 5.4), (1.0, 2.9, 4.6), H, 1.15, 0.55, 42)

def gunshop(k, W, H, D):        # 枪店：深色木墙、整墙长枪、玻璃柜台里摆手枪、弹药架
    k.shell(W, H, D, (0x6a5440, 'panelw'), (0x5e4c3a, 'plank'), (0x4a4c4e, 'm'), (0x4a5250, 'plaster')); wd = 0x4a3422
    k.box(0.5, 6.1, D - 0.05, D - 0.02, 1.1, 2.75, 0x5c4a38, 'panelw'); [k.box(0.5, 6.1, D - 0.056, D - 0.05, z, z + 0.02, 0x2a2018) for z in (1.3, 1.5, 1.7, 1.9, 2.1, 2.3, 2.5)]      # 挂板
    for x0, x1 in ((0.47, 0.5), (6.1, 6.13)): k.box(x0, x1, D - 0.07, D, 1.05, 2.8, wd, 'w')
    k.box(0.45, 6.15, D - 0.09, D, 2.75, 2.82, wd, 'w'); k.box(0.45, 6.15, D - 0.4, D, 0, 1.0, wd, 'w'); k.box(0.42, 6.18, D - 0.43, D, 1.0, 1.05, 0x6a4a30, 'w')
    for i in range(6): k.box(0.52 + i * 0.94, 1.38 + i * 0.94, D - 0.42, D - 0.4, 0.08, 0.92, 0x4c3624, 'w'); k.box(0.9 + i * 0.94, 1.0 + i * 0.94, D - 0.43, D - 0.42, 0.78, 0.8, 0xb09050, 's')
    k.goods(0.6, 6.0, D - 0.3, D - 0.12, 1.05, 0.16, 'box', [0x4a5a34, 0x8a2a1a, 0xc8a04a, 0x2a3a4a, 0x6a6a5a, 0xd8d0b8])
    R = ['rifle', 'shotgun', 'sniper', 'smg', 'rifle', 'shotgun']
    for i, (x, z, n) in enumerate(((1.35, 2.52, 'sniper'), (2.75, 2.52, 'rifle'), (3.95, 2.52, 'shotgun'), (5.15, 2.52, 'rifle'), (1.35, 2.2, 'rifle'), (2.7, 2.2, 'shotgun'), (3.95, 2.2, 'sniper'), (5.2, 2.2, 'smg'), (1.25, 1.88, 'shotgun'), (2.55, 1.88, 'smg'), (3.75, 1.88, 'rifle'), (5.1, 1.88, 'shotgun'), (1.3, 1.56, 'smg'), (2.35, 1.56, 'smg'), (3.7, 1.56, 'shotgun'), (5.1, 1.56, 'rifle'))):
        k.gun(x, D - 0.11, z, n); [k.rod((x + q, D - 0.06, z - 0.035), (x + q, D - 0.13, z - 0.035), 0.006, 0x8a8e92, 's', 6) for q in (-0.06, 0.3)]
    # 玻璃柜台：木头底座、玻璃面，里面一层灯和手枪
    a, b, y0, y1 = 1.35, 6.15, 3.45, 4.0
    k.box(a, b, y0, y1, 0, 0.5, wd, 'w'); k.pane((a, y0, 1.0), (b, y0, 1.0), (b, y1, 1.0), (a, y1, 1.0)); k.pane((a, y0, 0.52), (b, y0, 0.52), (b, y0, 0.98), (a, y0, 0.98)); k.pane((a, y1, 0.52), (a, y0, 0.52), (a, y0, 0.98), (a, y1, 0.98)); [k.box(p, q, r, t, 0.965, 1.0, 0x9a9ea2, 's') for p, q, r, t in ((a - 0.015, b + 0.015, y0 - 0.015, y0 + 0.02), (a - 0.015, b + 0.015, y1 - 0.02, y1 + 0.015), (a - 0.015, a + 0.02, y0, y1), (b - 0.02, b + 0.015, y0, y1))]; k.box(a, b, y1 - 0.02, y1, 0.5, 0.96, 0x2a2018); k.box(a, b, y0, y1, 0.5, 0.53, 0x8a2a24, 'carpet')
    for x in (a, a + 1.6, a + 3.2, b - 0.03): k.box(x, x + 0.03, y0, y0 + 0.03, 0.5, 0.96, 0x9a9ea2, 's')
    k.box(a, b, y0, y0 + 0.03, 0.5, 0.52, 0x9a9ea2, 's'); k.box(a, b, y0 - 0.005, y0 + 0.025, 0.93, 0.96, 0xfff0d8, 'e3.5'); k.lamp((a + b) / 2, y0 + 0.1, 0.92, b - a - 0.2, 0.08, 14, 0xfff0d8)
    for i, n in enumerate(('pistol', 'revolver', 'pistol', 'pistol', 'revolver', 'pistol', 'revolver', 'pistol', 'pistol', 'knife', 'revolver')):
        x = a + 0.3 + i * 0.42; k.cb(x + 0.03, y0 + 0.13, 0.53, 0.34, 0.2, 0.03, 0x1c1c20); k.gun(x, y0 + 0.2, 0.575, n, 0.35, flat=True); k.box(x - 0.05, x + 0.1, y0 + 0.035, y0 + 0.04, 0.53, 0.57, 0xf0ead8)
    k.cb(5.5, 3.78, 1.0, 0.36, 0.3, 0.1, 0x2a2a2e); k.cb(5.5, 3.85, 1.1, 0.32, 0.03, 0.22, 0x1a1c20, 'g'); k.cb(2.0, 3.72, 1.0, 0.6, 0.34, 0.012, 0x2a4a3a, 'carpet'); k.gun(1.95, 3.74, 1.035, 'revolver', 0.2, flat=True)
    k.goods(3.0, 3.6, 3.6, 3.8, 1.0, 0.14, 'box', [0x4a5a34, 0xc8a04a, 0x8a2a1a])
    # 左墙：弹药架；右墙：箱子、耳罩、靶纸
    with k.at(0, 2.6, 0, 90): k.shelf(-1.6, 1.6, -0.36, 0, 2.1, 6, wd, 'box', [0x4a5a34, 0x5a6a44, 0x8a2a1a, 0xc8a04a, 0x2a3a4a, 0x7a7a6a, 0xd8d0b8], 0.14)
    with k.at(W, 2.0, 0, -90):
        k.box(-1.1, 1.1, -0.42, 0, 0, 0.5, 0x4a5a34); k.box(-1.0, 0.0, -0.4, -0.02, 0.5, 0.78, 0x3e4c2c); k.box(-0.98, -0.02, -0.41, -0.4, 0.6, 0.64, 0xb8a04a); k.box(0.1, 1.0, -0.38, -0.02, 0.5, 0.7, 0x20242a, 'g'); k.box(-1.1, 1.1, -0.28, 0, 1.2, 1.23, wd, 'w'); k.box(-1.1, 1.1, -0.28, 0, 1.65, 1.68, wd, 'w')
        for i in range(6): x = -0.92 + i * 0.36; k.cyl(x - 0.07, -0.15, 1.23, 1.33, 0.045, (0xd8622a, 0x2a2c30, 0x4a5a34)[i % 3], 'g', 12); k.cyl(x + 0.07, -0.15, 1.23, 1.33, 0.045, (0xd8622a, 0x2a2c30, 0x4a5a34)[i % 3], 'g', 12); k.box(x - 0.08, x + 0.08, -0.16, -0.14, 1.33, 1.36, 0x1a1a1c)
        k.goods(-1.05, 1.05, -0.26, -0.06, 1.68, 0.22, 'box', [0x4a5a34, 0x2a3a4a, 0xc8a04a, 0x1c1c20])
        for x in (-0.55, 0.55):      # 靶纸
            k.box(x - 0.3, x + 0.3, -0.02, 0, 2.05, 2.85, 0xe8e0cc)
            for q, (r, c) in enumerate(((0.24, 0x1c1c1e), (0.17, 0xe8e0cc), (0.1, 0x1c1c1e), (0.04, 0xb8322a))): k.disc(x, -0.022 - 0.004 * q, 2.45, r, c, 'm', 0.002)
    with k.group(4.9, 1.6):          # 中间一只展示箱
        k.box(4.35, 5.45, 1.25, 1.95, 0, 0.75, wd, 'w'); k.box(4.3, 5.5, 1.2, 2.0, 0.75, 0.8, 0x6a4a30, 'w'); k.gun(4.65, 1.6, 0.83, 'rocket', 0.1, flat=True); k.goods(4.4, 5.0, 1.7, 1.9, 0.8, 0.14, 'box', [0x4a5a34, 0x8a2a1a]); [k.gun(5.1 + i * 0.12, 1.42, 0.86, 'grenade', 0.4 * i) for i in range(3)]
    for x in (0.9, 2.4, 3.9, 5.4):
        for y in (1.0, 2.5): k.spot(x, y, H, 11, 0xffe6c4)
    for x in (1.2, 2.5, 3.8, 5.1): k.lamp(x, D - 0.75, 3.1, 1.2, 0.1, 30, 0xffe6c4, (0.45, 0, 0)); k.box(x - 0.55, x + 0.55, D - 0.8, D - 0.74, 3.1, 3.14, 0x1c1c1e); k.box(x - 0.5, x + 0.5, D - 0.79, D - 0.75, 3.09, 3.1, 0xfff0d8, 'e5')
    k.lamp(W / 2, 2.4, H - 0.05, 5.6, 4.2, 95, 0xffeacc)

# 夜莺酒馆：长吧台、镜面酒架、夜莺霓虹灯、L 形皮卡座、橡木桶桌、点唱机、飞镖盘
def bstool(k, x, y, h=0.76, c=0x431418):      # 吧椅：皮面、黄铜箍、独脚、踏脚圈
    with k.group(x, y):
        k.cyl(x, y, h - 0.07, h - 0.015, 0.185, c, 'g', 18, 0.19); k.cyl(x, y, h - 0.015, h, 0.19, c, 'g', 18, 0.165); k.cyl(x, y, h - 0.085, h - 0.065, 0.195, BRASS, 's', 18)
        k.cyl(x, y, 0.03, h - 0.08, 0.028, 0x1c1a1a, 's', 10); k.cyl(x, y, 0, 0.03, 0.2, 0x1c1a1a, 's', 18, 0.17)
        for i in range(10): a, b = 0.6283 * i, 0.6283 * (i + 1); k.rod((x + 0.15 * math.cos(a), y + 0.15 * math.sin(a), 0.26), (x + 0.15 * math.cos(b), y + 0.15 * math.sin(b), 0.26), 0.009, BRASS, 's')
        for i in range(2): a = 1.5708 * i; k.rod((x - 0.15 * math.cos(a), y - 0.15 * math.sin(a), 0.26), (x + 0.15 * math.cos(a), y + 0.15 * math.sin(a), 0.26), 0.007, BRASS, 's')
def nightingale(k, x, z, y, sc=1.0):      # 枝头唱歌的夜莺，嘴边两个音符，背后一弯月亮
    T = lambda P: [(x + a * sc, z + b * sc) for a, b in P]; r = 0.0105
    with k.group(x, y):
        tube(k, T([(-0.325, 0.205), (-0.285, 0.258), (-0.215, 0.272), (-0.145, 0.232), (-0.03, 0.15), (0.1, 0.075), (0.23, 0.045), (0.38, 0.09), (0.53, 0.15)]), y, r, MINT)
        tube(k, T([(0.53, 0.15), (0.545, 0.1), (0.4, 0.015), (0.25, -0.065), (0.1, -0.15), (-0.05, -0.19), (-0.2, -0.155), (-0.3, -0.05), (-0.335, 0.06), (-0.325, 0.15)]), y, r, MINT)
        tube(k, T([(-0.325, 0.205), (-0.375, 0.232), (-0.435, 0.262)]), y, r, AMBER, sub=2); tube(k, T([(-0.435, 0.262), (-0.36, 0.183)]), y, r, AMBER, sub=1); tube(k, T([(-0.36, 0.183), (-0.43, 0.15)]), y, r, AMBER, sub=1); tube(k, T([(-0.43, 0.15), (-0.325, 0.15)]), y, r, AMBER, sub=1)
        tube(k, T([(-0.135, 0.085), (-0.1, -0.02), (0.0, -0.085), (0.14, -0.09), (0.3, -0.02)]), y, r, MINT); tube(k, T([(-0.02, -0.02), (0.08, -0.035), (0.19, -0.02)]), y, r, MINT, sub=3); tube(k, T([(0.02, 0.035), (0.11, 0.015), (0.2, 0.015)]), y, r, MINT, sub=3)
        k.ball(x - 0.252 * sc, y, z + 0.198 * sc, 0.016, 0.012, 0.016, MINT, 'e0.18', 8, 5)
        for a in (-0.03, 0.05): tube(k, T([(a, -0.19), (a + 0.012, -0.262)]), y, r * 0.8, AMBER, sub=1)
        tube(k, T([(-0.47, -0.235), (-0.25, -0.262), (0.02, -0.27), (0.28, -0.25), (0.5, -0.195)]), y, r, AMBER); tube(k, T([(0.28, -0.25), (0.36, -0.3), (0.47, -0.3), (0.38, -0.25), (0.28, -0.25)]), y, r, MINT, sub=3); tube(k, T([(-0.25, -0.262), (-0.32, -0.315), (-0.43, -0.32), (-0.35, -0.262), (-0.25, -0.262)]), y, r, MINT, sub=3)
        for a, b, s in ((-0.56, 0.2, 1), (-0.73, 0.06, 0.8)): k.ball(x + a * sc, y, z + b * sc, 0.027 * s, 0.012, 0.021 * s, PINK, 'e0.2', 10, 5); tube(k, T([(a + 0.024 * s, b), (a + 0.026 * s, b + 0.14 * s), (a + 0.085 * s, b + 0.1 * s)]), y, r * 0.9, PINK, 0.2, sub=1)
        A = [(0.36 + 0.17 * math.cos(t), 0.27 + 0.17 * math.sin(t)) for t in np.linspace(-1.9, 1.5, 8)]; B = [(0.30 + 0.155 * math.cos(t), 0.262 + 0.155 * math.sin(t)) for t in np.linspace(1.1, -1.42, 7)]
        tube(k, T(A + B + [A[0]]), y, r, AMBER, sub=2)
def jukebox(k, w=0.74, d=0.46):      # 点唱机（正面朝 −y，背靠 y=0）：拱顶，两圈灯管，里面立着一张唱片
    h, r = 0.98, w / 2; k.box(-r, r, -d, -0.02, 0.06, h, 0x5a3018, 'w'); k.box(-r + 0.03, r - 0.03, -d + 0.03, -0.03, 0, 0.06, 0x14100e)
    n = 14; A = [(r * math.cos(math.pi * i / n), h + r * math.sin(math.pi * i / n)) for i in range(n + 1)]
    k.add([(a, -d, b) for a, b in A] + [(a, -0.02, b) for a, b in A], [tuple(range(n + 1)), tuple(range(2 * n + 1, n, -1))] + [(i, n + 1 + i, n + 2 + i, i + 1) for i in range(n)], 0x5a3018, 'g')
    arc = lambda q: [(-q, 0.2), (-q, h)] + [(-q * math.cos(math.pi * i / 8), h + q * math.sin(math.pi * i / 8)) for i in range(1, 8)] + [(q, h), (q, 0.2)]
    for q, c in ((r - 0.035, AMBER), (r - 0.085, PINK)):
        L = arc(q)
        for a, b in zip(L, L[1:]): k.rod((a[0], -d - 0.012, a[1]), (b[0], -d - 0.012, b[1]), 0.014, c, 'e0.2', 6)
    B = [((r - 0.12) * math.cos(math.pi * i / n), h + 0.02 + (r - 0.12) * math.sin(math.pi * i / n)) for i in range(n + 1)]
    k.add([(a, -d - 0.004, b) for a, b in B], [tuple(range(n + 1))], 0xffd9a0, 'e0.09'); k.disc(0, -d - 0.02, h + 0.1, 0.105, 0x101012, 'g', 0.014, 24); k.disc(0, -d - 0.024, h + 0.1, 0.036, MINT, 'e0.14', 0.004, 14)
    k.box(-r + 0.12, r - 0.12, -d - 0.035, -d, h - 0.13, h - 0.02, 0x1c1a1c, 'g'); [k.box(-r + 0.15 + i * 0.066, -r + 0.2 + i * 0.066, -d - 0.045, -d - 0.035, h - 0.1, h - 0.055, 0xf2e6c8, 'e0.12') for i in range(7)]
    k.box(-r + 0.13, r - 0.13, -d - 0.008, -d, 0.2, h - 0.17, 0x2a1410); [k.box(-r + 0.15 + i * 0.066, -r + 0.172 + i * 0.066, -d - 0.02, -d - 0.008, 0.22, h - 0.19, BRASS, 's') for i in range(8)]
def dartboard(k, x, z, r=0.225):      # 飞镖盘（朝 −y，背靠 y=0）：二十格、两圈窄环、靶心
    k.disc(x, -0.035, z, r + 0.035, 0x17130f, 'm', 0.03, 24); y = -0.037; ring = [(0.03, 0.55, 0), (0.55, 0.6, 1), (0.6, 0.92, 0), (0.92, 1.0, 1)]
    for i in range(20):
        a, b = 0.157 + 0.31416 * i, 0.157 + 0.31416 * (i + 1)
        for p, q, thin in ring: c = ((0x8a1f1c, 0x1f6a3a) if thin else (0x17130f, 0xe0d2aa))[i % 2]; k.add([(x + r * u * math.cos(t), y, z + r * u * math.sin(t)) for u, t in ((p, a), (p, b), (q, b), (q, a))], [(0, 3, 2, 1)], c)
    k.disc(x, y - 0.003, z, r * 0.075, 0x1f6a3a, 'm', 0.002, 10); k.disc(x, y - 0.005, z, r * 0.035, 0x8a1f1c, 'm', 0.002, 8)
    for a, b, c in ((0.06, 0.05, MINT), (-0.03, 0.08, 0xd8d8d4), (0.02, -0.06, MINT)): k.rod((x + a, y, z + b), (x + a * 1.1, y - 0.13, z + b + 0.02), 0.005, BRASS, 's', 5); k.box(x + a * 1.1 - 0.018, x + a * 1.1 + 0.018, y - 0.15, y - 0.12, z + b + 0.018, z + b + 0.023, c)
def rim(k, x, z, w, h, t, y, c, cls='w'):      # 挂在墙上的框（朝 −y）：四根边条，加一块背板
    for a, b, e, f in ((-w / 2, w / 2, h / 2 - t, h / 2), (-w / 2, w / 2, -h / 2, t - h / 2), (-w / 2, t - w / 2, t - h / 2, h / 2 - t), (w / 2 - t, w / 2, t - h / 2, h / 2 - t)): k.box(x + a, x + b, y, 0, z + e, z + f, c, cls)
def leather(k, p, q, n, z0, z1, m, d=0.075, c=OXBLOOD):      # 软包靠背：从 p 到 q 分 m 道竖着鼓起来的皮，朝 n 那边鼓；上沿一道圆边
    p, q, n = np.array(p, float), np.array(q, float), np.array(n, float); u = (q - p) / m; f = u[1] * n[0] - u[0] * n[1] > 0; e = 6
    for i in range(m):
        A = [p + u * (i + 0.5 - 0.5 * math.cos(math.pi * j / e)) + n * d * (0.25 + 0.75 * math.sin(math.pi * j / e)) for j in range(e + 1)]
        k.add([(*a, z0) for a in A] + [(*a, z1) for a in A], [(j, j + 1, e + 2 + j, e + 1 + j) if f else (j, e + 1 + j, e + 2 + j, j + 1) for j in range(e)], c, 'g')
    a, b = p + n * d * 0.5, q + n * d * 0.5; k.rod((*a, z1), (*b, z1), d * 0.56, c, 'g', 10)
def chalk(k, x, z, w=0.62, h=0.9):      # 黑板酒单：画的是杯子，不写字
    rim(k, x, z, w, h, 0.035, -0.045, 0x5c3824); k.box(x - w / 2 + 0.035, x + w / 2 - 0.035, -0.03, 0, z - h / 2 + 0.035, z + h / 2 - 0.035, 0x1c211f); y = -0.032
    line = lambda P, c=0xd8d8d0, r=0.0035: [k.rod((x + a[0], y, z + a[1]), (x + b[0], y, z + b[1]), r, c, 'm', 4) for a, b in zip(P, P[1:])]
    line([(-0.2, 0.33), (-0.1, 0.36), (0.0, 0.33), (0.1, 0.36), (0.2, 0.33)], 0x7adcb8)
    for i, c in enumerate((0xf0c060, 0xf08a9a, 0x9adcc8)):
        v = 0.19 - i * 0.2
        if i == 0: line([(-0.2, v + 0.06), (-0.2, v - 0.06), (-0.12, v - 0.06), (-0.12, v + 0.06), (-0.2, v + 0.06)], c); line([(-0.12, v + 0.035), (-0.085, v + 0.02), (-0.085, v - 0.02), (-0.12, v - 0.035)], c)
        elif i == 1: line([(-0.21, v + 0.06), (-0.155, v), (-0.1, v + 0.06), (-0.21, v + 0.06)], c); line([(-0.155, v), (-0.155, v - 0.06)], c); line([(-0.19, v - 0.06), (-0.12, v - 0.06)], c)
        else: line([(-0.195, v + 0.065), (-0.185, v - 0.06), (-0.125, v - 0.06), (-0.115, v + 0.065)], c); line([(-0.14, v - 0.02), (-0.1, v + 0.1)], c)
        line([(-0.03, v + 0.025), (0.12, v + 0.03)]); line([(-0.03, v - 0.02), (0.06, v - 0.018)], 0x9a9a94); line([(0.17, v + 0.025), (0.21, v + 0.025)], c)
def poster(k, x, z, w, h, kind, fr):      # 墙上的旧海报（朝 −y）：麦克风、月亮和夜莺、黑胶唱片，都只有图案
    rim(k, x, z, w, h, 0.03, -0.045, fr, 's' if fr == BRASS else 'w'); k.box(x - w / 2 + 0.03, x + w / 2 - 0.03, -0.03, 0, z - h / 2 + 0.03, z + h / 2 - 0.03, 0x17130f); q = [0.0305]
    def flat(P, c): q[0] += 0.0012; k.add([(x + a * w, -q[0], z + b * w) for a, b in P], [tuple(range(len(P)))], c)      # P 逆时针，单位是画宽
    oval = lambda a, b, rx, rz, t=0, n=20: [(a + rx * math.cos(u) * math.cos(t) - rz * math.sin(u) * math.sin(t), b + rx * math.cos(u) * math.sin(t) + rz * math.sin(u) * math.cos(t)) for u in np.linspace(0, 6.2832, n, endpoint=False)]
    rect = lambda a0, a1, b0, b1: [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]; e = 0.03 / w; t = h / w / 2 - e; v = 0.5 - e
    flat(rect(-v, v, -t, t), {'mic': 0x7a2620, 'night': 0x14263c, 'vinyl': 0xb8842c}[kind]); CR = 0xe8dcbc
    if kind == 'mic':      # 斜着的麦克风，后面放射状的光
        for i in range(7): u = 0.26 + i * 0.4488; flat([(0.1, 0.14), (0.1 + 0.36 * math.cos(u - 0.09), min(t, 0.14 + 0.44 * math.sin(u - 0.09))), (0.1 + 0.36 * math.cos(u + 0.09), min(t, 0.14 + 0.44 * math.sin(u + 0.09)))], 0xc87a34); q[0] -= 0.0012
        q[0] += 0.0012; flat([(-0.32, -0.44), (-0.25, -0.5), (0.09, 0.02), (-0.03, 0.1)], 0x17130f); flat([(-0.085, 0.09), (0.06, -0.02), (0.1, 0.03), (-0.045, 0.14)], 0xb0a898); flat(oval(0.1, 0.17, 0.16, 0.145, 0.95), 0x2a2624); [flat([(0.1 + 0.13 * math.cos(u) - 0.006, 0.17 + 0.13 * math.sin(u)), (0.1 - 0.13 * math.cos(1.9 - u) - 0.006, 0.17 - 0.13 * math.sin(1.9 - u)), (0.1 - 0.13 * math.cos(1.9 - u) + 0.006, 0.17 - 0.13 * math.sin(1.9 - u)), (0.1 + 0.13 * math.cos(u) + 0.006, 0.17 + 0.13 * math.sin(u))], 0x8a8478) for u in (0.55, 0.95, 1.35)]; flat(rect(0.0, v - 0.05, -t + 0.06, -t + 0.1), CR); flat(rect(0.12, v - 0.05, -t + 0.13, -t + 0.15), CR)
    elif kind == 'night':
        A = [(0.02 + 0.3 * math.cos(u), 0.16 + 0.3 * math.sin(u)) for u in np.linspace(-1.9, 2.2, 15)]; B = [(-0.06 + 0.27 * math.cos(u), 0.2 + 0.27 * math.sin(u)) for u in np.linspace(-1.55, 1.85, 15)]
        for i in range(14): flat([B[i], A[i], A[i + 1], B[i + 1]], 0xf0dca0); q[0] -= 0.0012
        q[0] += 0.0012; flat([(-v, -0.3), (v, -0.24), (v, -0.215), (-v, -0.265)], 0x5a3a24); flat([(0.08, -0.17), (0.34, -0.13), (0.33, -0.08), (0.1, -0.08)], 0x3f8a72); flat(oval(-0.02, -0.12, 0.19, 0.1, -0.35), 0x4aa88a); flat(oval(-0.17, 0.0, 0.085, 0.08), 0x4aa88a); flat([(-0.33, 0.045), (-0.24, -0.01), (-0.23, 0.03)], 0xe0a040); flat(oval(0.03, -0.12, 0.12, 0.05, -0.2), 0x2f6a58); flat(oval(-0.19, 0.02, 0.012, 0.012, 0, 8), 0x0c0c0c)
        for a, b in ((-0.3, 0.42), (-0.12, 0.5), (0.3, 0.48), (-0.36, 0.2), (0.36, 0.0)): flat(oval(a, b, 0.011, 0.011, 0, 6), CR)
    else:
        flat(oval(0, 0.06, 0.38, 0.38, 0, 28), 0x141214); [flat(oval(0, 0.06, r, r, 0, 28), c) for r, c in ((0.33, 0x2a262a), (0.32, 0x141214), (0.25, 0x2a262a), (0.24, 0x141214), (0.13, 0xa8332a), (0.018, CR))]; flat(rect(-0.32, 0.32, -t + 0.06, -t + 0.1), 0x4a1c18); flat(rect(-0.2, 0.2, -t + 0.13, -t + 0.15), 0x4a1c18)
def bar(k, W, H, D):
    GRN = 0x1f4238; MORTAR[0] = 0x65615a
    k.shell(W, H, D, (GRN, 'plaster'), (0x55371f, 'plank'), (0x2c2320, 'm'), (0x4a2c1e, 'panelw'), (0x6a3628, 'brick'), (GRN, 'plaster'))
    for y in (0.7, 2.1, 3.5): k.box(0.01, W - 0.01, y - 0.07, y + 0.07, H - 0.17, H, 0x3a2418, 'w')      # 顶上的木梁
    k.box(W - 0.035, W, 0, D, 0, 1.16, 0x4a2c1e, 'panelw'); k.box(W - 0.06, W, 0, D, 1.16, 1.2, 0x5a3622, 'w'); k.box(0, 0.02, 0, D, 0, 0.14, 0x2a1a12, 'w')
    # 后墙的酒架：矮柜、烟色镜子、三层搁板，搁板后沿藏着灯带
    y0, a0, a1, top = D - 0.45, 1.55, W - 0.03, 2.13
    k.box(a0, a1, y0, D - 0.02, 0.1, 0.93, 0x3a2216, 'w'); k.box(a0 + 0.02, a1, y0 + 0.05, D - 0.02, 0, 0.1, 0x100c0a); k.box(a0 - 0.04, a1 + 0.01, y0 - 0.03, D - 0.02, 0.93, 0.975, 0x2a2628, 'marble')
    for i in range(6): x = a0 + 0.05 + i * 0.82; k.box(x, x + 0.75, y0 - 0.014, y0, 0.15, 0.88, 0x55321f, 'w'); k.box(x + 0.07, x + 0.68, y0 - 0.017, y0 - 0.014, 0.22, 0.81, 0x442818, 'w'); k.cyl(x + 0.37, y0 - 0.03, 0.66, 0.74, 0.008, BRASS, 's', 6)
    k.box(a0 + 0.1, a1 - 0.1, D - 0.036, D - 0.02, 0.98, top - 0.02, 0x4c5652, 'mirror')
    for x in (a0, a0 + 1.6, a0 + 3.2, a1 - 0.14):
        with k.group(x + 0.07, D - 0.17): k.box(x, x + 0.14, D - 0.3, D - 0.02, 0.975, top, 0x4a2c1c, 'w'); k.box(x + 0.02, x + 0.12, D - 0.306, D - 0.3, 1.06, top - 0.08, 0x5c3824, 'w'); k.box(x - 0.012, x + 0.152, D - 0.315, D - 0.02, 0.975, 1.04, BRASS, 's')
    k.box(a0 - 0.05, a1 + 0.015, D - 0.36, D - 0.02, top, top + 0.11, 0x4a2c1c, 'w'); k.box(a0 - 0.07, a1 + 0.015, D - 0.39, D - 0.02, top + 0.11, top + 0.15, 0x5c3824, 'w')
    for z in (0.975, 1.36, 1.745):
        if z > 1: k.box(a0 + 0.02, a1 - 0.02, D - 0.27, D - 0.04, z - 0.028, z, 0x4a2c1c, 'w'); k.box(a0 + 0.02, a1 - 0.02, D - 0.274, D - 0.27, z - 0.028, z, BRASS, 's')
        for p, q in ((a0 + 0.2, a0 + 1.54), (a0 + 1.8, a0 + 3.14), (a0 + 3.4, a1 - 0.2)):
            k.box(p - 0.02, q + 0.02, D - 0.058, D - 0.046, z + 0.002, z + 0.014, AMBER, 'e0.5'); k.lamp((p + q) / 2, D - 0.065, z + 0.03, q - p, 0.03, 3.5, 0xffb060, (math.radians(180), 0, 0)); x = p + 0.02
            while x < q - 0.02:
                w = k.R.uniform(0.098, 0.135); liquor(k, x + w / 2, D - 0.17 + k.R.uniform(-0.03, 0.03), z, k.R.uniform(0.25, 0.33))
                x += w + (k.R.uniform(0.05, 0.12) if k.R.random() < 0.12 else 0)
    for x in (2.4, 4.0, 5.6): k.lamp(x, D - 0.62, 2.45, 1.3, 0.08, 8, 0xffc080, (math.radians(38), 0, 0))
    nightingale(k, 4.28, 2.7, D - 0.075, 1.15)
    k.lamp(4.2, D - 0.27, 2.76, 0.9, 0.35, 8, 0x40ffa8, (math.radians(90), 0, 0)); k.lamp(4.2, D - 0.3, 2.75, 1.2, 0.5, 14, 0x40ffa8, (math.radians(-68), 0, 0))
    # 吧台：镶板、台面、黄铜踏脚杆
    k.box(1.55, W - 0.02, 3.6, 4.1, 0, 1.04, 0x3a2216, 'w'); k.box(1.42, W - 0.01, 3.47, 4.16, 1.04, 1.105, 0x4c2b18, 'w'); k.box(1.415, W - 0.01, 3.464, 3.47, 1.052, 1.07, BRASS, 's'); k.box(1.415, 1.42, 3.47, 4.16, 1.052, 1.07, BRASS, 's')
    for i in range(7): x = 1.62 + i * 0.7; k.box(x, x + 0.6, 3.585, 3.6, 0.3, 0.96, 0x55321f, 'w'); k.box(x + 0.07, x + 0.53, 3.58, 3.585, 0.37, 0.89, 0x442818, 'w')
    k.rod((1.5, 3.4, 0.19), (W - 0.03, 3.4, 0.19), 0.023, BRASS, 's', 8); [(k.rod((x, 3.4, 0.19), (x, 3.6, 0.19), 0.013, BRASS, 's'), k.cyl(x, 3.4, 0.03, 0.17, 0.012, BRASS, 's', 6)) for x in (1.75, 3.1, 4.45, 5.8)]
    with k.group(4.85, 3.8):      # 酒头：一根横管，四个出酒口，把手颜色各不一样
        k.box(4.5, 5.2, 3.6, 3.95, 1.106, 1.122, 0xa8acae, 's'); [k.box(4.52 + i * 0.048, 4.54 + i * 0.048, 3.62, 3.93, 1.122, 1.125, 0x2a2a2c) for i in range(14)]
        [k.cyl(x, 3.86, 1.12, 1.42, 0.028, BRASS, 's', 12) for x in (4.6, 5.1)]; k.rod((4.5, 3.86, 1.44), (5.2, 3.86, 1.44), 0.042, BRASS, 's', 12); [k.ball(x, 3.86, 1.44, 0.05, 0.05, 0.05, BRASS, 's', 12, 7) for x in (4.49, 5.21)]
        for x, c in ((4.6, 0x7a1a1c), (4.77, MINT), (4.94, 0xefe6d2), (5.11, 0x17130f)): k.rod((x, 3.84, 1.44), (x, 3.74, 1.42), 0.013, BRASS, 's'); k.rod((x, 3.74, 1.43), (x, 3.74, 1.34), 0.01, BRASS, 's'); k.cyl(x, 3.8, 1.47, 1.63, 0.012, c, 'g', 8, 0.021); k.ball(x, 3.8, 1.635, 0.021, 0.021, 0.014, c, 'g', 8, 5)
    with k.group(2.45, 3.9): k.box(2.28, 2.62, 3.78, 4.06, 1.106, 1.24, 0x2a2422, 'g'); k.box(2.3, 2.6, 3.95, 3.975, 1.24, 1.42, 0x1a1a1c, 'g'); k.box(2.32, 2.58, 3.975, 3.978, 1.26, 1.4, 0x9ad8c0, 'e0.15'); k.box(2.29, 2.61, 3.775, 3.78, 1.13, 1.2, BRASS, 's')      # 收银机，屏幕朝店员
    k.box(3.0, 3.85, 3.52, 3.68, 1.106, 1.113, 0x17211d); mug(k, 5.75, 3.68, 1.106, 0.7, -0.6); mug(k, 4.2, 3.64, 1.106, 1.0, 2.4); mug(k, 1.95, 3.66, 1.106, 0.35, 0.4)
    for x, y in ((3.98, 3.95), (5.5, 3.98)): k.cyl(x, y, 1.106, 1.15, 0.05, 0x8a5a34, 'w', 14, 0.085); [k.ball(x + k.R.uniform(-0.05, 0.05), y + k.R.uniform(-0.05, 0.05), 1.155, 0.014, 0.01, 0.01, 0xb8823f, 'm', 6, 4) for _ in range(14)]      # 花生
    for x in (2.05, 2.72, 4.3, 4.97, 5.64): bstool(k, x, 3.12)
    for x in (2.0, 3.35, 4.7, 6.0):
        with k.group(x, 3.76): k.rod((x, 3.76, 2.2), (x, 3.76, H - 0.02), 0.007, BRASS, 's'); k.cyl(x, 3.76, 2.02, 2.16, 0.15, 0x1f4a3c, 'g', 20, 0.055); k.cyl(x, 3.76, 2.16, 2.2, 0.055, BRASS, 's', 12, 0.03); k.cyl(x, 3.76, 2.014, 2.022, 0.153, BRASS, 's', 20); k.ball(x, 3.76, 2.045, 0.05, 0.05, 0.05, 0xffd9a0, 'e3', 12, 7); k.lamp(x, 3.76, 1.99, 0.2, 0.2, 10, 0xffc486)
    # 卡座：一长一短两条皮椅拐个弯靠着右墙，开口朝街。三件各算一组，中间能走进去
    with k.group(W, 1.4, wall=True):
        x = W - 0.04; k.box(x - 0.5, x, 0.36, 2.72, 0, 0.32, 0x3a2216, 'w'); k.box(x - 0.52, x - 0.05, 0.36, 2.6, 0.32, 0.46, OXBLOOD, 'g'); k.rod((x - 0.52, 0.36, 0.39), (x - 0.52, 2.14, 0.39), 0.068, OXBLOOD, 'g', 10)
        k.box(x - 0.06, x, 0.36, 2.72, 0.32, 1.08, 0x3a2216, 'w'); leather(k, (x - 0.062, 0.38), (x - 0.062, 2.6), (-1, 0), 0.47, 1.04, 15); k.box(x - 0.6, x, 0.3, 0.355, 0, 0.66, 0x4a2c1c, 'w'); k.box(x - 0.61, x + 0.005, 0.29, 0.365, 0.66, 0.69, 0x7a4826, 'w'); k.box(x - 0.5, x - 0.1, 0.292, 0.3, 0.12, 0.56, 0x5c3824, 'w')
    with k.group(W, 2.45, wall=True):
        x = W - 0.58; k.box(x - 0.95, x, 2.2, 2.7, 0, 0.32, 0x3a2216, 'w'); k.box(x - 0.95, x, 2.16, 2.62, 0.32, 0.46, OXBLOOD, 'g'); k.rod((x - 0.95, 2.16, 0.39), (x - 0.02, 2.16, 0.39), 0.068, OXBLOOD, 'g', 10)
        k.box(x - 0.95, W - 0.11, 2.68, 2.74, 0, 1.14, 0x4a2c1c, 'w'); leather(k, (x - 0.94, 2.678), (W - 0.12, 2.678), (0, -1), 0.47, 1.08, 10); k.box(x - 1.01, W - 0.11, 2.63, 2.77, 1.14, 1.18, 0x7a4826, 'w')
        k.box(x - 1.0, x - 0.952, 2.1, 2.74, 0, 0.66, 0x4a2c1c, 'w'); k.box(x - 1.0, x - 0.952, 2.6, 2.74, 0.66, 1.14, 0x4a2c1c, 'w'); k.box(x - 1.01, x - 0.94, 2.08, 2.6, 0.66, 0.69, 0x7a4826, 'w'); [k.box(x - 0.9 + i * 0.46, x - 0.5 + i * 0.46, 2.741, 2.75, 0.14, 1.0, 0x5c3824, 'w') for i in range(3)]
    with k.group(W, 1.38, wall=True):
        x, y = W - 1.0, 1.36; k.box(x - 0.31, x + 0.31, y - 0.48, y + 0.48, 0.71, 0.75, 0x5a331c, 'w'); k.box(x - 0.316, x + 0.316, y - 0.486, y + 0.486, 0.716, 0.744, BRASS, 's'); k.cyl(x, y, 0.03, 0.71, 0.035, 0x1c1a1a, 's', 10); k.cyl(x, y, 0, 0.03, 0.22, 0x1c1a1a, 's', 16)
        k.cyl(x + 0.04, y + 0.02, 0.75, 0.83, 0.035, 0x7a2a20, 'g', 12, 0.045); k.ball(x + 0.04, y + 0.02, 0.845, 0.012, 0.012, 0.028, 0xffc070, 'e4', 6, 5); k.lamp(x + 0.04, y + 0.02, 0.95, 0.08, 0.08, 3, 0xffb060); mug(k, x + 0.16, y - 0.24, 0.75, 0.8, 2.6); mug(k, x - 0.1, y + 0.3, 0.75, 0.5, 0.3); k.cyl(x - 0.14, y - 0.1, 0.75, 0.756, 0.05, 0xd8c8a0, 'm', 12)
        k.rod((x, y, 1.95), (x, y, H - 0.02), 0.007, BRASS, 's'); k.cyl(x, y, 1.77, 1.91, 0.17, 0x1f4a3c, 'g', 20, 0.06); k.cyl(x, y, 1.91, 1.95, 0.06, BRASS, 's', 12, 0.03); k.cyl(x, y, 1.764, 1.772, 0.173, BRASS, 's', 20); k.ball(x, y, 1.795, 0.055, 0.055, 0.055, 0xffd9a0, 'e3', 12, 7); k.lamp(x, y, 1.74, 0.22, 0.22, 9, 0xffc486)
    with k.at(W - 0.005, 0, 0, -90): poster(k, -0.82, 1.74, 0.5, 0.68, 'vinyl', 0x17130f); poster(k, -1.62, 1.8, 0.66, 0.9, 'night', BRASS); poster(k, -2.42, 1.74, 0.5, 0.68, 'mic', 0x17130f)
    # 橡木桶桌
    for x, y in ((3.1, 1.45),):
        with k.group(x, y):
            for a, b, p, q in ((0, 0.26, 0.255, 0.3), (0.26, 0.52, 0.3, 0.315), (0.52, 0.78, 0.315, 0.3), (0.78, 1.03, 0.3, 0.255)): k.cyl(x, y, a, b, p, 0x8a5a32, 'w', 20, q)
            for z, r in ((0.05, 0.268), (0.24, 0.302), (0.76, 0.306), (0.95, 0.274)): k.cyl(x, y, z, z + 0.045, r, 0x3a3634, 's', 20)
            k.cyl(x, y, 1.03, 1.07, 0.4, 0x643a20, 'w', 24); k.cyl(x, y, 1.036, 1.064, 0.404, BRASS, 's', 24); mug(k, x - 0.14, y - 0.08, 1.07, 1.0, 2.0); mug(k, x + 0.17, y + 0.12, 1.07, 0.6, 0.2); k.cyl(x + 0.03, y - 0.2, 1.07, 1.078, 0.08, 0x17130f, 'm', 14)
    bstool(k, 2.55, 1.25); bstool(k, 3.62, 1.78)
    k.lamp(3.1, 1.45, H - 0.2, 0.3, 0.3, 20, 0xffc890); k.cyl(3.1, 1.45, H - 0.16, H, 0.06, 0x17130f, 'm', 12); k.cyl(3.1, 1.45, H - 0.165, H - 0.16, 0.045, 0xffe0b0, 'e8', 12)
    # 左墙：飞镖盘、点唱机、黑板酒单，上面一串小灯；后面角落是啤酒桶和通后厨的门
    with k.at(0, 2.92, 0, 90): jukebox(k); k.lamp(0, -0.62, 1.05, 0.5, 0.5, 9, 0xff9a70, (math.radians(-80), 0, 0))
    with k.at(0, 1.85, 0, 90): dartboard(k, 0, 1.72); k.box(-0.23, 0.23, -0.2, -0.16, 2.3, 2.34, 0x17130f); k.box(-0.21, 0.21, -0.195, -0.165, 2.292, 2.3, 0xffe0b0, 'e4'); k.rod((0, 0, 2.36), (0, -0.18, 2.33), 0.01, 0x17130f); k.lamp(0, -0.2, 2.27, 0.4, 0.05, 9, 0xffd8a8, (math.radians(24), 0, 0))
    with k.at(0, 3.8, 0, 90): chalk(k, 0, 1.72)
    P = []
    for i in range(5):      # 小灯串：钉在砖墙上，中间垂下来
        for j in range(6): t = j / 6; P.append((0.35 + (i + t) * 0.95, 2.86 - 0.62 * t * (1 - t)))
    P.append((5.1, 2.86))
    with k.group(0.03, 2.7, wall=True):
        for a, b in zip(P, P[1:]): k.rod((0.03, a[0], a[1]), (0.03, b[0], b[1]), 0.004, 0x17130f, 'm', 4)
        for i, a in enumerate(P[1::2]): k.ball(0.04, a[0], a[1] - 0.03, 0.02, 0.02, 0.028, 0xffa040, 'e0.35', 8, 5)
    for i in range(5): k.lamp(0.09, 0.82 + i * 0.95, 2.68, 0.05, 0.6, 2.2, 0xffb868, (0, math.radians(-60), 0))
    for z in (0, 0.42):
        with k.group(0.36, 4.42): k.cyl(0.36, 4.42, z + 0.02, z + 0.4, 0.2, 0xa8acae, 's', 20); [k.cyl(0.36, 4.42, z + q, z + q + 0.03, 0.21, 0x8a8e90, 's', 20) for q in (0.02, 0.13, 0.27, 0.37)]
    with k.group(0.8, D):
        k.box(0.28, 1.32, D - 0.06, D + 0.01, 0, 2.16, 0x3a2216, 'w'); k.box(0.36, 1.24, D - 0.075, D - 0.06, 0.02, 2.08, 0x5a3622, 'w'); k.box(0.46, 1.14, D - 0.082, D - 0.075, 0.2, 0.95, 0x4a2c1c, 'w')
        k.disc(0.8, D - 0.095, 1.52, 0.2, BRASS, 's', 0.02, 24); k.disc(0.8, D - 0.1, 1.52, 0.165, 0xffd9a0, 'e0.09', 0.005, 24); k.rod((1.12, D - 0.12, 0.98), (1.12, D - 0.12, 1.24), 0.012, BRASS, 's'); [k.rod((1.12, D - 0.12, z), (1.12, D - 0.075, z), 0.008, BRASS, 's') for z in (1.0, 1.22)]
    k.lamp(0.8, 4.6, H - 0.2, 0.5, 0.5, 14, 0xffc890); k.lamp(3.3, 2.3, H - 0.2, 5.2, 2.6, 34, 0xffc690)      # 最后这盏很弱，只是让暗处不至于全黑
    k.lights = [(*l[:3], l[3] * 1.9, *l[4:]) for l in k.lights]      # 屋里的灯整体调亮一档，压住街上照进来的冷光

# 店员站在哪、面朝哪；顾客到柜台前的哪一点能买东西；别的顾客站的地方（x, y, 朝向 x, 朝向 y）
SPOT = {
    'store': ((5.98, 1.95, -1, 0), (4.72, 1.95), [(1.0, 3.2, -1, 0), (2.9, 3.1, 1, 0)]),
    'boutique': ((5.15, 4.68, 0, -1), (5.15, 3.3), [(1.0, 3.7, -1, 0), (3.3, 3.5, 0, -1)]),
    'cafe': ((4.12, 4.7, 0, -1), (4.0, 3.15), [(2.6, 3.1, 0, 1), (5.9, 2.9, 0, 1)]),
    'noodle': ((3.3, 4.6, 0, -1), (3.3, 3.55), [(4.4, 3.6, 0, 1)]),
    'books': ((5.4, 4.86, 0, -1), (5.4, 3.45), [(0.75, 3.4, -1, 0), (3.5, 4.75, 0, 1)]),
    'salon': ((6.0, 1.9, -1, 0), (4.6, 1.9), [(2.4, 2.4, -1, 0)]),
    'laundry': ((2.6, 3.2, 0, -1), (2.6, 1.75), [(4.7, 3.9, 0, 1)]),
    'pharmacy': ((3.3, 4.7, 0, -1), (3.3, 3.2), [(0.85, 2.0, -1, 0), (5.7, 1.6, 1, 0)]),
    'gadgets': ((3.3, 4.92, 0, -1), (3.3, 3.6), [(1.7, 2.2, 0, 1), (4.9, 2.2, 0, -1)]),
    'bakery': ((3.3, 4.2, 0, -1), (3.3, 2.4), [(4.6, 2.4, 0, 1)]),
    'florist': ((3.3, 2.95, 0, -1), (3.3, 1.2), [(1.3, 3.5, 0, 1), (5.2, 2.5, 1, 0)]),
    'agency': ((3.3, 3.85, 0, -1), (3.3, 1.8), [(5.4, 1.75, 0, 1)]),
    'gunshop': ((3.75, 4.55, 0, -1), (3.75, 3.0), [(0.95, 2.6, -1, 0), (5.3, 2.6, 0, 1)]),
    'bar': ((3.45, 4.6, 0, -1), (3.45, 3.02), [(2.72, 2.1, 0.45, -0.9), (1.1, 2.92, -1, 0), (3.72, 0.98, -0.75, 0.6)]),
}

# ———————————— 住家：3.4 × 3.0，进深 4.0；从楼下往上看，所以相机放得低 ————————————
def living(k, W, H, D):
    k.shell(W, H, D, (0xd8cbb2, 'plaster'), (0x9a7048, 'plank'), (0xf0ece2, 'm')); k.skirt(W, D, 0xf0ece4)
    k.sofa(1.6, D - 0.55, 2.0, 0, 0x5a6a72); k.cb(0.95, D - 0.7, 0.46, 0.42, 0.14, 0.36, 0xd8a03a, 'm', 12); k.cb(2.25, D - 0.7, 0.46, 0.42, 0.14, 0.36, 0xb8503a, 'm', -10)
    k.frame(1.05, 1.75, 0.7, 0.9, D); k.frame(1.95, 1.85, 0.55, 0.7, D); k.table(1.6, D - 1.7, 1.1, 0.55, 0.42, 0x8a5a34); k.box(0.7, 2.6, D - 2.4, D - 1.0, 0, 0.012, 0xb8a48a, 'carpet')
    k.rod((2.95, D - 0.45, 0), (2.95, D - 0.45, 1.5), 0.015, 0x222222); k.cyl(2.95, D - 0.45, 1.45, 1.75, 0.22, 0xffd8a0, 'e2.6', 20, 0.16); k.lamp(2.95, D - 0.6, 1.6, 0.3, 0.3, 28, 0xffcf90, (1.2, 0, 0))
    with k.at(0, 2.2, 0, 90): k.shelf(-0.9, 0.9, -0.3, 0, 2.1, 6, 0x7a5432, 'book', BOOK)
    k.cyl(W / 2, D * 0.45, H - 0.1, H, 0.2, 0xfff0d8, 'e4', 24); k.lamp(W / 2, D * 0.45, H - 0.13, 0.4, 0.4, 55, 0xffe2b8); k.plant(3.0, 1.2, 1.5)
def bedroom(k, W, H, D):
    k.shell(W, H, D, (0xb8c4c8, 'plaster'), (0xb09468, 'plank'), (0xf2f0ea, 'm'), (0x8a9ca4, 'plaster')); k.skirt(W, D, 0xf2f0ea)
    k.box(0.75, 2.45, D - 0.1, D, 0.2, 1.25, 0x6a4a34, 'w'); k.box(0.8, 2.4, D - 2.1, D - 0.1, 0.12, 0.34, 0x6a4a34, 'w'); k.box(0.82, 2.38, D - 2.08, D - 0.1, 0.34, 0.56, 0xf2efe8); k.box(0.78, 2.42, D - 2.12, D - 0.75, 0.4, 0.62, 0xc8b8a0)
    for x in (1.2, 2.0): k.ball(x, D - 0.36, 0.6, 0.34, 0.2, 0.13, 0xf6f4ee)
    for x in (0.45, 2.75): k.box(x - 0.22, x + 0.22, D - 0.42, D, 0, 0.5, 0x7a5638, 'w'); k.cyl(x, D - 0.22, 0.5, 0.7, 0.03, 0xc8a060, 's'); k.cyl(x, D - 0.22, 0.7, 0.92, 0.14, 0xffd8a0, 'e3', 20, 0.1); k.lamp(x, D - 0.35, 0.95, 0.25, 0.25, 16, 0xffcf90, (2.2, 0, 0))
    k.frame(1.6, 1.85, 1.2, 0.7, D); k.box(0, 0.6, 1.2, 2.9, 0, 2.3, 0xe8e2d6); [k.box(0.6, 0.615, 1.22 + i * 0.56, 1.75 + i * 0.56, 0.05, 2.25, 0xf0ebe0) for i in range(3)]
    k.cyl(W / 2, D * 0.4, H - 0.12, H, 0.24, 0xfff0d8, 'e3.5', 24, 0.2); k.lamp(W / 2, D * 0.4, H - 0.15, 0.4, 0.4, 42, 0xffe6c4)
def kitchen(k, W, H, D):
    k.shell(W, H, D, (0xe6e0d0, 'plaster'), (0xc8c0b0, 'tile'), (0xf4f2ec, 'm'), (0xeeece4, 'subway')); c = 0x5a7468
    k.box(0, 2.55, D - 0.6, D, 0, 0.86, c); k.box(0, 2.6, D - 0.64, D, 0.86, 0.9, 0xd8d2c4, 'marble'); [k.box(0.03 + i * 0.63, 0.61 + i * 0.63, D - 0.615, D - 0.6, 0.08, 0.82, mul(c, 1.12)) for i in range(4)]; [k.box(0.25 + i * 0.63, 0.4 + i * 0.63, D - 0.635, D - 0.615, 0.74, 0.76, 0xd0b070, 's') for i in range(4)]
    k.box(0, 0.95, D - 0.35, D, 1.5, 2.3, c); k.box(1.62, 2.55, D - 0.35, D, 1.5, 2.3, c); [k.box(a + 0.02, a + 0.44, D - 0.365, D - 0.35, 1.53, 2.27, mul(c, 1.12)) for a in (0, 0.47, 1.62, 2.09)]
    k.box(1.0, 1.58, D - 0.45, D, 1.75, 1.85, 0xb8bcc0, 's'); k.box(1.18, 1.4, D - 0.3, D, 1.85, 2.6, 0xb8bcc0, 's'); k.box(1.0, 1.58, D - 0.58, D - 0.06, 0.9, 0.915, 0x141416, 'g'); k.cyl(1.2, D - 0.3, 0.915, 1.05, 0.1, 0xb03a2a, 'g')
    k.box(2.62, 3.32, D - 0.68, D, 0, 1.95, 0xe4e6e6, 'g'); k.box(2.62, 3.32, D - 0.69, D - 0.68, 0.7, 0.715, 0x8a8c8e); k.box(2.68, 2.7, D - 0.73, D - 0.68, 0.85, 1.4, 0xb8bcc0, 's'); k.goods(0.1, 0.9, D - 0.25, D - 0.08, 0.9, 0.28, 'bottle'); k.goods(1.7, 2.5, D - 0.25, D - 0.08, 0.9, 0.22, 'box')
    k.rtable(1.5, 1.6, 0.5, 0.74, 0xc8a070); k.chair(0.85, 1.6, 90, 0xe8e4da, cls='m'); k.chair(2.15, 1.6, -90, 0xe8e4da, cls='m'); k.pendant(1.5, 1.6, 1.85, H, 0.22, 0xd8a03a, 45); k.ball(1.5, 1.6, 0.76, 0.16, 0.16, 0.08, 0xe8762a)
    k.panel(1.2, 2.2, 2.4, 2.6, H, 45, 0xfff4e4); k.lamp(1.3, D - 0.35, 1.48, 2.2, 0.1, 10, 0xfff0d8)
def dining(k, W, H, D):
    k.shell(W, H, D, (0xcfc0a6, 'plaster'), (0x7a5236, 'plank'), (0xefe9dc, 'm'), (0x7f8f7a, 'plaster')); k.skirt(W, D, 0xf0e8d8, 0.12); k.box(0, W, D - 0.03, D, 0.9, 0.96, 0xf0e8d8)
    k.table(1.7, 1.9, 1.7, 0.9, 0.75, 0x6a4024); [k.chair(1.7 + a, 1.9 + b, 180 if b < 0 else 0, 0x5a3820) for a in (-0.45, 0.45) for b in (-0.65, 0.65)]; k.cyl(1.7, 1.9, 0.75, 1.0, 0.06, 0xe8e4da, 'g'); [k.ball(1.7 + k.R.uniform(-0.12, 0.12), 1.9 + k.R.uniform(-0.1, 0.1), k.R.uniform(1.05, 1.25), 0.05, 0.05, 0.045, k.pal([0xf2c83a, 0xf6f0ea, 0xe8762a])) for _ in range(12)]
    k.pendant(1.35, 1.9, 1.75, H, 0.18, 0x2a2a2c, 35); k.pendant(2.05, 1.9, 1.75, H, 0.18, 0x2a2a2c, 35)
    k.box(0.4, 2.0, D - 0.45, D, 0.1, 0.85, 0x5a3820, 'w'); k.goods(0.5, 1.9, D - 0.35, D - 0.12, 0.85, 0.35, 'bottle'); k.frame(1.2, 1.95, 1.3, 0.85, D, 0xc8a060); k.plant(2.9, D - 0.5, 1.7); k.lamp(W / 2, 2.2, H - 0.05, 2, 2, 25, 0xffe2b8)
def study(k, W, H, D):
    k.shell(W, H, D, (0x5f7468, 'plaster'), (0x8a5f3c, 'plank'), (0xeeeae0, 'm')); k.skirt(W, D, 0xeae6da)
    k.shelf(0.15, 1.65, D - 0.32, D, 2.4, 7, 0xe8e2d4, 'book', BOOK); k.shelf(1.67, 3.2, D - 0.32, D, 2.4, 7, 0xe8e2d4, 'book', BOOK)
    k.table(1.7, 2.3, 1.5, 0.7, 0.74, 0x8a5a34); k.monitor(1.55, 2.35, 0.74, 0.55, 180, 0xffffff, False); k.officechair(1.7, 2.95, 0); k.rod((2.3, 2.3, 0.74), (2.2, 2.2, 1.15), 0.01, 0xc8a060); k.cyl(2.16, 2.16, 1.08, 1.2, 0.09, 0xffd8a0, 'e4', 16, 0.05); k.lamp(2.15, 2.15, 1.07, 0.15, 0.15, 14, 0xffd8a0)
    k.cyl(W / 2, 2.0, H - 0.1, H, 0.2, 0xfff4e0, 'e4', 24); k.lamp(W / 2, 2.0, H - 0.13, 0.4, 0.4, 60, 0xffeed0); k.plant(0.45, 1.0, 1.6)
def tvroom(k, W, H, D):
    k.shell(W, H, D, (0x3f5f6a, 'plaster'), (0xa88a68, 'carpet'), (0xf0ede6, 'm'), (0xd8d2c4, 'plaster')); k.skirt(W, D, 0xf0ece4)
    k.box(0.6, 2.8, D - 0.42, D, 0.12, 0.5, 0xb08a5e, 'w'); k.box(0.95, 2.45, D - 0.1, D - 0.04, 0.75, 1.6, 0x0a0a0c, 'g'); k.box(0.98, 2.42, D - 0.105, D - 0.1, 0.78, 1.57, 0x4a7ab0, 'e1.2'); k.ball(1.5, D - 0.105, 0.95, 0.5, 0.003, 0.3, 0xd8a060, 'e1.3')
    for z, a, b in ((1.95, 0.4, 1.6), (2.25, 1.8, 3.0)): k.box(a, b, D - 0.24, D, z - 0.03, z, 0xb08a5e, 'w'); k.goods(a + 0.05, b - 0.2, D - 0.2, D - 0.04, z, 0.25, 'book', BOOK)
    k.sofa(1.7, 1.1, 1.8, 180, 0xb8603a); k.plant(3.05, D - 0.5, 1.8); k.plant(0.35, D - 0.4, 1.1); k.box(0, 0.03, 1.4, 2.9, 1.2, 2.1, 0x222222); k.box(0.03, 0.035, 1.45, 2.85, 1.25, 2.05, 0xe8d8b8)
    k.cyl(W / 2, 2.1, H - 0.14, H, 0.26, 0xffeacc, 'e3', 24, 0.22); k.lamp(W / 2, 2.1, H - 0.17, 0.4, 0.4, 48, 0xffe0b4)

def kid(k, W, H, D):
    k.shell(W, H, D, (0xe8c8b0, 'plaster'), (0xc8a478, 'plank'), (0xf6f3ec, 'm'), (0x7ab0b8, 'plaster')); k.skirt(W, D, 0xf6f2ea)
    k.box(0.1, 1.15, D - 2.1, D - 0.05, 0.15, 0.36, 0xf2efe6); k.box(0.12, 1.13, D - 2.08, D - 0.1, 0.36, 0.52, 0xe86a4a); k.ball(0.62, D - 0.35, 0.56, 0.32, 0.18, 0.1, 0xf6f4ee); k.box(0.08, 1.17, D - 0.08, D, 0.15, 0.95, 0xf2efe6)
    for i in range(3):
        for j in range(3): k.box(1.45 + i * 0.44, 1.87 + i * 0.44, D - 0.36, D, 0.02 + j * 0.42, 0.04 + j * 0.42, 0xf6f4ee); k.box(1.49 + i * 0.44, 1.83 + i * 0.44, D - 0.33, D - 0.05, 0.05 + j * 0.42, 0.3 + j * 0.42, k.pal([0xe8a02a, 0x3a8ab0, 0xf2d24a, 0x5a9a6a, 0xd85a3a, 0xf6f4ee]))
    [k.box(1.43 + i * 0.44, 1.46 + i * 0.44, D - 0.36, D, 0, 1.3, 0xf6f4ee) for i in range(4)]; k.box(1.43, 2.78, D - 0.36, D, 1.28, 1.31, 0xf6f4ee); k.goods(1.5, 2.2, D - 0.3, D - 0.1, 1.31, 0.25, 'book', PACK); k.ball(2.5, D - 0.2, 1.45, 0.14, 0.12, 0.15, 0x9a6a44); k.ball(2.5, D - 0.22, 1.66, 0.1, 0.1, 0.1, 0x9a6a44)
    k.frame(0.65, 1.7, 0.75, 0.6, D, 0xf6f4ee); k.frame(2.15, 2.05, 0.6, 0.6, D, 0xf6f4ee); k.rtable(1.9, 1.7, 0.42, 0.5, 0xf2d24a); k.stool(1.35, 1.6, 0.32, 0x5a9a6a); k.stool(2.45, 1.8, 0.32, 0xd85a3a); k.box(0.8, 2.9, 1.0, 2.5, 0, 0.012, 0x6a9ab0, 'carpet')
    k.rod((W / 2, 1.9, 2.4), (W / 2, 1.9, H), 0.006, 0x333333); k.ball(W / 2, 1.9, 2.25, 0.2, 0.2, 0.2, 0xfff0d0, 'e2.6', 20, 12); k.lamp(W / 2, 1.9, 2.02, 0.3, 0.3, 55, 0xffecd0); k.lamp(W / 2, 1.9, 2.5, 0.5, 0.5, 12, 0xffecd0, (3.14159, 0, 0))
def loft(k, W, H, D):
    k.shell(W, H, D, (0xb06a50, 'brick'), (0x5a4230, 'plank'), (0xd8d4cc, 'm'), None, (0xe2ddd2, 'plaster'), (0x4a4e52, 'plaster')); k.sofa(1.55, D - 0.6, 2.0, 0, 0x7a4426); k.cb(0.95, D - 0.75, 0.46, 0.4, 0.13, 0.34, 0xe2dccf, 'm', 8)
    k.box(0.6, 2.6, D - 2.5, D - 1.1, 0, 0.012, 0x8a3a34, 'carpet'); k.table(1.6, D - 1.8, 1.0, 0.55, 0.4, 0x6a4a30); k.goods(1.3, 1.8, D - 1.9, D - 1.7, 0.4, 0.05, 'fold', PACK); k.frame(1.55, 1.95, 1.5, 0.95, D, 0x1a1a1c)
    k.rod((2.95, D - 0.4, 0), (2.95, D - 0.4, 1.75), 0.018, 0x1a1a1c); k.rod((2.95, D - 0.4, 1.75), (2.55, D - 0.7, 1.85), 0.012, 0x1a1a1c); k.cyl(2.5, D - 0.74, 1.68, 1.86, 0.15, 0x1a1a1c, 'm', 20, 0.05); k.ball(2.5, D - 0.74, 1.7, 0.07, 0.07, 0.07, 0xffd090, 'e9'); k.lamp(2.5, D - 0.74, 1.64, 0.2, 0.2, 38, 0xffcf90)
    for x in (0.9, 1.7, 2.5): k.rod((x, 2.0, 2.25), (x, 2.0, H), 0.005, 0x1a1a1c); k.ball(x, 2.0, 2.18, 0.07, 0.07, 0.1, 0xffc070, 'e6', 14, 10); k.lamp(x, 2.0, 2.05, 0.12, 0.12, 24, 0xffcc88)
    k.box(0, W, 1.2, 1.35, H - 0.2, H, 0x5a4230, 'w'); k.box(0, W, 3.0, 3.15, H - 0.2, H, 0x5a4230, 'w'); k.plant(0.4, 1.4, 1.7, 0x9a5a3a, 0x2f5a2a, 0.5)
    with k.at(W, 2.0, 0, -90): k.shelf(-0.8, 0.8, -0.3, 0, 1.9, 5, 0x2a2a2c, 'book', BOOK)

# ———————————— 写字楼：7 × 3.0，进深 7；大堂：12 × 5，进深 9 ————————————
def openplan(k, W, H, D):
    k.shell(W, H, D, (0xe8e6e0, 'plaster'), (0x5a6168, 'carpet'), (0xe4e4e0, 'ceil'), (0x3a5a72, 'plaster')); grid_lights(k, (1.2, 3.5, 5.8), (1.0, 2.8, 4.6, 6.3), H, 1.2, 0.58, 42, 0xf6faff)
    for y in (1.6, 3.6, 5.5):
        for x in (1.1, 2.7, 4.3, 5.9):
            k.box(x - 0.75, x + 0.75, y - 0.35, y + 0.35, 0.7, 0.74, 0xe8e4da); k.box(x - 0.75, x + 0.75, y + 0.33, y + 0.36, 0.74, 1.15, 0x8a98a2); k.box(x - 0.72, x - 0.68, y - 0.33, y + 0.33, 0, 0.7, 0xa8acb0); k.box(x + 0.68, x + 0.72, y - 0.33, y + 0.33, 0, 0.7, 0xa8acb0)
            k.monitor(x - 0.28, y + 0.12, 0.74, 0.5, 5, k.pal([0x9ab8d8, 0xd8e4ee, 0xb8d0c0])); k.monitor(x + 0.28, y + 0.12, 0.74, 0.5, -5, k.pal([0x9ab8d8, 0xd8e4ee, 0xc8c0d8])); k.officechair(x + k.R.uniform(-0.2, 0.2), y - 0.75, 180 + k.R.uniform(-30, 30)); k.goods(x - 0.7, x - 0.55, y, y + 0.2, 0.74, 0.2, 'book')
    k.plant(0.4, 6.4, 1.8); k.plant(6.6, 0.8, 1.6); [k.box(a, a + 0.95, D - 0.05, D, 0, 2.15, 0xc8a070, 'w') for a in (1.0, 5.0)]; k.box(2.6, 4.4, D - 0.03, D, 1.0, 2.0, 0xf4f4f2, 'g')
def meeting(k, W, H, D):
    k.shell(W, H, D, (0xe4e0d6, 'plaster'), (0x4a5058, 'carpet'), (0xeeede8, 'm'), (0x8a6240, 'panelw')); k.box(1.0, 6.0, 2.6, 3.9, 0.7, 0.75, 0x6a4830, 'w'); k.box(2.0, 2.5, 3.0, 3.5, 0, 0.7, 0x2a2a2c); k.box(4.5, 5.0, 3.0, 3.5, 0, 0.7, 0x2a2a2c)
    for i in range(5): k.officechair(1.45 + i * 1.02, 2.2, 180); k.officechair(1.45 + i * 1.02, 4.3, 0); k.cb(1.45 + i * 1.02, 2.85, 0.75, 0.3, 0.22, 0.012, 0xf4f4f2)
    k.box(2.2, 4.8, D - 0.08, D - 0.03, 0.95, 2.35, 0x0a0a0c, 'g'); k.box(2.24, 4.76, D - 0.085, D - 0.08, 0.99, 2.31, 0xe8f0f6, 'e1.3'); [k.box(2.6 + i * 0.4, 2.85 + i * 0.4, D - 0.09, D - 0.085, 1.15, 1.15 + h, 0x2f6a9a, 'e1') for i, h in enumerate((0.35, 0.55, 0.45, 0.8, 0.95))]
    for x in (1.6, 3.5, 5.4): k.panel(x - 0.75, x + 0.75, 3.15, 3.35, H, 70, 0xfff6ea); k.spot(x, 5.6, H, 35)
    k.plant(0.5, 6.3, 1.8); k.box(6.2, 6.9, 4.8, 6.4, 0, 0.85, 0x6a4830, 'w'); k.goods(6.25, 6.85, 5.0, 5.2, 0.85, 0.2, 'bottle'); k.lamp(3.5, 1.2, H - 0.05, 5, 1, 40)
def cubicle(k, W, H, D):
    k.shell(W, H, D, (0xdedacb, 'plaster'), (0x6a665c, 'carpet'), (0xe0dfd8, 'ceil')); grid_lights(k, (1.75, 5.25), (0.9, 2.7, 4.5, 6.2), H, 1.2, 0.58, 55, 0xfffaf0)
    for y in (1.2, 3.1, 5.0):
        for x in (0.2, 2.45, 4.7):
            k.box(x, x + 2.1, y + 0.9, y + 0.95, 0, 1.4, 0x9a9484, 'carpet'); k.box(x, x + 0.05, y - 0.5, y + 0.9, 0, 1.4, 0x9a9484, 'carpet'); k.box(x + 0.05, x + 1.9, y + 0.3, y + 0.9, 0.7, 0.74, 0xd8d0be); k.monitor(x + 0.8, y + 0.65, 0.74, 0.5, 0, k.pal([0x9ab8d8, 0xe8e4d0, 0xb8d0c0])); k.officechair(x + 0.8 + k.R.uniform(-0.2, 0.2), y - 0.05, 170, 0x3a4a5a); k.goods(x + 1.3, x + 1.85, y + 0.6, y + 0.85, 0.74, 0.28, 'book'); k.box(x + 1.4, x + 1.85, y + 0.35, y + 0.85, 0, 0.68, 0xb0aca0)
            [k.box(x + 0.2 + i * 0.25, x + 0.38 + i * 0.25, y + 0.885, y + 0.9, 1.05, 1.28, k.pal([0xffffff, 0xf2e27a, 0xa8d0e8, 0xf0b8b8])) for i in range(6)]
    [k.box(0.3 + i * 0.5, 0.78 + i * 0.5, D - 0.5, D, 0, 1.35, 0xa8a898, 's') for i in range(6)]; k.plant(6.5, 6.3, 1.9); k.box(4.4, 5.3, D - 0.04, D, 0, 2.1, 0x7a5638, 'w')
def lounge(k, W, H, D):
    k.shell(W, H, D, (0xe2dccf, 'plaster'), (0x9a7a56, 'plank'), (0xf0eee8, 'm'), (0x2f3f3a, 'panelw')); k.sofa(2.0, 5.2, 2.2, 0, 0x4a5a6a); k.sofa(5.0, 4.6, 2.0, -20, 0xb87a4a); k.rtable(3.4, 3.9, 0.5, 0.4, 0xc8a070); k.box(1.0, 5.6, 2.8, 5.8, 0, 0.012, 0xb8ab98, 'carpet')
    k.shelf(4.4, 6.6, D - 0.34, D, 2.3, 5, 0x6a4a30, 'book', BOOK, 0.15, True, 0.03, 0.8); k.frame(2.0, 1.9, 1.8, 1.0, D, 0xc8a060); k.plant(0.6, 6.2, 2.1, 0xe8e6e0, 0x2f5a2a, 0.55); k.plant(6.4, 2.2, 1.7); k.table(1.6, 1.8, 1.5, 0.7, 1.05, 0x8a5a34); [k.stool(1.1 + i * 0.5, 1.2, 0.72, 0x2a2a2c) for i in range(3)]
    for x, y in ((1.6, 1.8), (3.4, 3.9), (5.4, 3.0)): k.pendant(x, y, 2.0, H, 0.26, 0x1e1e20, 50)
    for x in (1.2, 3.5, 5.8):
        for y in (1.0, 3.0, 5.5): k.spot(x, y, H, 35)
def lobby(k, W, H, D):
    k.shell(W, H, D, (0xd8d2c6, 'marble'), (0xb8b0a4, 'bigtile'), (0xf2f0ea, 'm'), (0x5a4030, 'panelw')); k.box(3.8, 8.2, 6.2, 7.0, 0, 1.1, 0x3a3a3e, 'marble'); k.box(3.7, 8.3, 6.1, 7.1, 1.1, 1.16, 0xe8e2d4, 'marble'); k.box(4.0, 8.0, 6.19, 6.2, 0.12, 0.2, 0xffe2b0, 'e4'); [k.monitor(x, 6.7, 1.16, 0.5, 180, 0xffffff, False) for x in (5.0, 7.0)]
    k.box(4.2, 7.8, D - 0.1, D - 0.05, 2.1, 3.5, 0xe8dcc4, 'marble'); k.box(4.1, 7.9, D - 0.06, D - 0.02, 2.0, 3.6, 0xffdca8, 'e3')
    for x in (0.7, 2.0, 9.4, 10.7): k.box(x - 0.55, x + 0.55, D - 0.06, D, 0, 2.5, 0xb8bcc0, 's'); k.box(x - 0.005, x + 0.005, D - 0.07, D - 0.06, 0, 2.5, 0x3a3a3c); k.box(x - 0.65, x + 0.65, D - 0.04, D, 0, 2.62, 0x4a3426); k.box(x - 0.1, x + 0.1, D - 0.05, D - 0.04, 2.7, 2.8, 0xffb060, 'e3')
    for x in (1.6, 10.4): k.sofa(x, 3.4, 2.2, 90 if x < 5 else -90, 0x6a625a); k.plant(x, 1.4, 2.2, 0x2a2a2c, 0x2f5a2a, 0.6)
    for x in (3.0, 9.0): k.box(x - 0.35, x + 0.35, 4.6, 5.3, 0, H, 0xe2dccf, 'marble')
    for x in (1.5, 4.5, 7.5, 10.5):
        for y in (1.5, 4.0, 6.5): k.panel(x - 0.8, x + 0.8, y - 0.1, y + 0.1, H, 130, 0xfff2e0, 6)
def lobby2(k, W, H, D):
    k.shell(W, H, D, (0x8a9298, 'bigtile'), (0x4a4e54, 'bigtile'), (0xe8e8e6, 'm'), (0xe6e2da, 'marble')); k.box(1.2, 5.0, 6.0, 6.7, 0, 1.1, 0xe8e6e0, 'g'); k.box(1.1, 5.1, 5.9, 6.8, 1.1, 1.15, 0x3a2a20, 'w'); k.box(1.4, 4.8, 5.99, 6.0, 0.4, 0.7, 0x9ad0f0, 'e2'); k.monitor(3.0, 6.4, 1.15, 0.5, 180, 0xffffff, False)
    for i in range(5): x = 6.6 + i * 1.0; k.box(x - 0.09, x + 0.09, 5.4, 6.8, 0, 1.0, 0xc0c4c8, 's'); k.box(x - 0.06, x + 0.06, 5.45, 5.6, 1.0, 1.01, 0x4ad080, 'e4')
    k.box(6.4, 11.4, D - 0.03, D, 0, 3.0, 0x1c2024, 'g'); [k.box(6.7 + i * 1.6, 7.9 + i * 1.6, D - 0.06, D - 0.03, 0, 2.4, 0xc0c4c8, 's') for i in range(3)]; k.box(1.0, 5.2, D - 0.06, D, 1.8, 3.6, 0x2f4a5a, 'g'); [k.box(1.5 + i * 0.8, 2.0 + i * 0.8, D - 0.09, D - 0.06, 2.3, 3.0, 0xf4f8fa, 'e2') for i in range(4)]
    for x, rz in ((2.2, 180), (5.0, 180)): k.sofa(x, 2.4, 2.0, rz, 0x2f5a6a)
    k.rtable(3.6, 3.2, 0.5, 0.4, 0xe8e6e0); k.plant(0.7, 1.2, 2.3, 0xe8e6e0, 0x2f5a2a, 0.6); k.plant(11.2, 1.6, 2.3, 0xe8e6e0, 0x2f5a2a, 0.6)
    for y in (1.2, 3.2, 5.2, 7.4): k.box(0.6, 11.4, y - 0.05, y + 0.05, H - 0.03, H, 0xffffff, 'e6'); k.lamp(6, y, H - 0.06, 10, 0.12, 330, 0xf6faff)

SHOP = dict(W=6.6, H=3.4, D=5.5, cy=1.55, dc=7.0, px=1024, py=512)
FLAT = dict(W=3.4, H=3.0, D=4.0, cy=0.9, dc=5.0, px=384, py=256)
OFFICE = dict(W=7.0, H=3.0, D=7.0, cy=0.7, dc=8.0, px=512, py=256)
LOBBY = dict(W=12.0, H=5.0, D=9.0, cy=1.7, dc=10.0, px=512, py=256)
ROOMS = {}
for f in (store, boutique, cafe, noodle, books, salon, laundry, pharmacy, gadgets, bakery, florist, agency): ROOMS[f.__name__] = (f, SHOP)      # 枪店排在最后，前面各间的随机数种子不变
for f in (living, bedroom, kitchen, dining, study, tvroom, kid, loft): ROOMS[f.__name__] = (f, FLAT)
for f in (openplan, meeting, cubicle, lounge): ROOMS[f.__name__] = (f, OFFICE)
for f in (lobby, lobby2): ROOMS[f.__name__] = (f, LOBBY)
ROOMS['gunshop'] = (gunshop, SHOP)
ROOMS['bar'] = (bar, SHOP)

if __name__ == '__main__':
    out = sys.argv[1]; spp = int(sys.argv[2]) if len(sys.argv) > 2 else 48; q = float(sys.argv[3]) if len(sys.argv) > 3 else 1; names = sys.argv[4:] or list(ROOMS)
    os.makedirs(out, exist_ok=True)
    for n in names:
        fn, o = ROOMS[n]; t = time.time(); o = dict(o); px, py = int(o.pop('px') / q), int(o.pop('py') / q)
        a = shoot(fn, list(ROOMS).index(n) * 7 + 3, px=px, py=py, spp=spp, path=os.path.join(out, n + '.exr'), **o)
        np.save(os.path.join(out, n + '.npy'), a.astype(np.float16)); print(n, a.shape, '亮度 %.3f' % a.mean(), '%.1fs' % (time.time() - t), flush=True)
