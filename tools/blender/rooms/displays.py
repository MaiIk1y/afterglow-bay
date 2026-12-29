# 橱窗陈列：贴着玻璃里面摆的一层东西（模特、花桶、书架、面包架……），背景透明，着色器把它当成离玻璃 0.45 米的一张画。
# 用法：python displays.py <输出文件夹> [采样] [缩小倍数] [名字…]；画面是 6.6 米宽 × 2.0625 米高，从地面量起
import sys, os, time, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from roomkit import *
import roomkit as rk
W, HD, DC, CY, ZD, PX, PY = 6.6, 2.0625, 7.0, 1.55, 0.45, 768, 240

def base(k, c=0xe2dccf, cls='m', h=0.1, y0=0.1, y1=0.8): k.box(0.02, W - 0.02, y0, y1, 0, h, c, cls)
def crate(k, x, y, z, w, d, h, c, P):          # 木箱 / 塑料筐，里面一堆东西
    for a in ((x, x + w, y, y + 0.02), (x, x + w, y + d - 0.02, y + d), (x, x + 0.02, y, y + d), (x + w - 0.02, x + w, y, y + d)): k.box(*a, z, z + h, c, 'w')
    k.box(x, x + w, y, y + d, z, z + 0.02, c, 'w')
    for _ in range(int(w * d * 420)): k.ball(x + 0.05 + k.R.uniform(0, w - 0.1), y + 0.05 + k.R.uniform(0, d - 0.1), z + h * k.R.uniform(0.7, 1.1), 0.042, 0.042, 0.04, mul(k.pal(P), k.R.uniform(0.85, 1.1)), 'm', 10, 6)

def store(k):
    base(k, 0xd9d7d0, 'm', 0.06)
    for i, x in enumerate((0.2, 0.75, 1.3, 4.6, 5.2, 5.8)):          # 成箱的饮料
        for j in range(k.R.randint(2, 4)): c = [0x8a1f1a, 0x2f6a2a, 0xe8a02a, 0x274a86, 0xd8d4ca, 0x57a8b8][i]; k.box(x, x + 0.5, 0.2, 0.62, 0.06 + j * 0.27, 0.32 + j * 0.27, mul(c, k.R.uniform(0.9, 1.05))); k.box(x + 0.1, x + 0.4, 0.195, 0.2, 0.12 + j * 0.27, 0.25 + j * 0.27, 0xf4f2ec); k.disc(x + 0.25, 0.19, 0.19 + j * 0.27, 0.05, c, 'm', 0.004)
    crate(k, 2.05, 0.2, 0.42, 0.6, 0.45, 0.2, 0xb08a5e, [0xe8762a, 0xf0902a]); crate(k, 2.75, 0.2, 0.42, 0.6, 0.45, 0.2, 0xb08a5e, [0xb8322a, 0xc84a2a]); crate(k, 3.45, 0.2, 0.42, 0.6, 0.45, 0.2, 0xb08a5e, [0x7aa83a, 0x8fb84a]); k.box(2.0, 4.1, 0.18, 0.7, 0.06, 0.42, 0x8a6a48, 'w')
    for x, c, d in ((1.0, 0xe04a2a, 0xf6f4ee), (3.2, 0xe8b02a, 0x3a2416), (5.4, 0x2a7a4a, 0xf6f4ee)): k.box(x - 0.42, x + 0.42, 0.14, 0.145, 1.35, 1.95, c); k.box(x - 0.34, x + 0.34, 0.135, 0.14, 1.62, 1.86, d); k.box(x - 0.34, x + 0.1, 0.135, 0.14, 1.45, 1.54, d)

def boutique(k):
    base(k, 0xe2dccf, 'm', 0.12)
    for a in ((0.7, 0.45, 'f_dress', {1: 0x8a2f36, 2: 0x8a2f36, 3: 0x2a2020, 4: 0x1a1a1a}, 172), (1.55, 0.5, 'f_jacket', {1: 0xc8b898, 2: 0x2c3646, 3: 0x3a2a20, 4: 0x1c1c1c, 5: 0xf0ece2}, 190), (2.4, 0.42, 'f_blouse', {1: 0xd8b45a, 2: 0x3a4a5a, 3: 0x2a2020, 4: 0x1a1a1a}, 180),
              (4.2, 0.48, 'm_suit', {1: 0x2a3446, 2: 0x2a3446, 3: 0x2c1c14, 4: 0x141414, 5: 0xf0eee8, 6: 0x7a2a30}, 174), (5.05, 0.5, 'm_jacket', {1: 0x5a4632, 2: 0x26303e, 3: 0xe8e6e0, 4: 0xd8d6d0, 5: 0xe8e4da}, 192), (5.9, 0.42, 'm_shirt', {1: 0xbfd0dc, 2: 0x6a5a48, 3: 0x3a2a20, 4: 0x1c1c1c}, 180)): k.mannequin(a[0], a[1], a[2], a[3], a[4], 0.12)
    k.box(3.05, 3.55, 0.25, 0.65, 0.12, 0.62, 0xf0ece2); k.box(3.15, 3.42, 0.36, 0.5, 0.62, 0.82, 0x7a4426, 'g'); k.rod((3.2, 0.43, 0.82), (3.28, 0.43, 0.96), 0.01, 0x7a4426); k.rod((3.37, 0.43, 0.82), (3.28, 0.43, 0.96), 0.01, 0x7a4426)

def cafe(k):
    k.box(0.05, W - 0.05, 0.22, 0.56, 1.0, 1.05, 0x9a6a40, 'w'); [k.rod((x, 0.4, 0), (x, 0.4, 1.0), 0.03, 0x1e1e20, 's') for x in (0.3, 2.3, 4.3, 6.3)]
    for i in range(7): x = 0.6 + i * 0.9; k.stool(x + k.R.uniform(-0.1, 0.1), 0.78, 0.72, 0x6a4024)
    for i in range(9):
        x = 0.4 + i * 0.7 + k.R.uniform(-0.12, 0.12); q = k.R.randint(0, 3)
        if q == 0: (k.cyl(x, 0.36, 1.05, 1.16, 0.06, 0xb8683a), [k.ball(x + k.R.uniform(-0.07, 0.07), 0.36 + k.R.uniform(-0.05, 0.05), 1.2 + k.R.uniform(0, 0.1), 0.05, 0.04, 0.04, mul(0x3f7a34, k.R.uniform(0.7, 1.3)), 'm', 8, 5) for _ in range(12)])
        elif q == 1: k.cyl(x, 0.36, 1.05, 1.15, 0.045, 0xf4f1ea, 'g', 16, 0.05); k.cyl(x, 0.36, 1.05, 1.055, 0.08, 0xf4f1ea, 'g')
        elif q == 2: k.box(x - 0.16, x + 0.16, 0.28, 0.5, 1.05, 1.065, 0x9aa0a4, 's'); k.add([(x - 0.16, 0.28, 1.06), (x + 0.16, 0.28, 1.06), (x + 0.16, 0.2, 1.28), (x - 0.16, 0.2, 1.28)], [(0, 1, 2, 3)], 0xb8bcc0, 's')
        else: k.goods(x - 0.12, x + 0.12, 0.3, 0.4, 1.05, 0.22, 'book', BOOK)

def noodle(k):
    for i in range(12):          # 半高的木格栅
        x = i * W / 12; k.box(x, x + 0.035, 0.2, 0.24, 0, 0.95, 0x4a2a1a, 'w'); [k.box(x + 0.035, x + W / 12, 0.205, 0.235, z, z + 0.025, 0x4a2a1a, 'w') for z in (0.1, 0.38, 0.66)]; [k.box(x + q, x + q + 0.015, 0.21, 0.23, 0.1, 0.92, 0x5a3422, 'w') for q in (0.15, 0.28, 0.41)]
    k.box(0, W, 0.18, 0.62, 0.92, 0.97, 0x5a3422, 'w')
    for x in (0.5, 2.9, 5.9):    # 盆栽竹子
        k.cyl(x, 0.42, 0.97, 1.16, 0.13, 0x2f4a5a, 'g', 18, 0.15)
        for _ in range(9): a = k.R.uniform(-0.22, 0.22); t = k.R.uniform(0.45, 0.85); k.rod((x + a * 0.4, 0.42, 1.15), (x + a, 0.42 + a * 0.3, 1.15 + t), 0.008, 0x5a8a3a); [k.add([(x + a * (0.4 + 0.6 * f), 0.42, 1.15 + t * f), (x + a * (0.4 + 0.6 * f) + s * 0.1, 0.4, 1.15 + t * f + 0.02), (x + a * (0.4 + 0.6 * f) + s * 0.2, 0.41, 1.15 + t * f - 0.05), (x + a * (0.4 + 0.6 * f) + s * 0.1, 0.42, 1.15 + t * f - 0.03)], [(0, 1, 2, 3)], mul(0x4a8a38, k.R.uniform(0.7, 1.3))) for f in (0.35, 0.6, 0.85, 1.0) for s in (-1, 1)]
    for x, c in ((1.35, 0x6a3018), (1.75, 0x5a2814), (2.1, 0x6a3018), (3.9, 0x5a2814), (4.35, 0x6a3018), (4.9, 0x2f4a5a)): k.cyl(x, 0.42, 0.97, 1.2, 0.13, c, 'g', 20, 0.1); k.cyl(x, 0.42, 1.2, 1.26, 0.09, 0xb8322a); k.box(x - 0.05, x + 0.05, 0.29, 0.3, 1.02, 1.14, 0xe8d8b0)
    k.box(0, W, 0.3, 0.34, 1.98, 2.06, 0x4a2a1a, 'w'); [k.box(0.15 + i * 0.8, 0.85 + i * 0.8, 0.31, 0.325, 1.62, 1.98, 0x8a2a22 if i % 2 else 0xefe6d2) for i in range(8)]

def books(k):
    k.box(0.02, W - 0.02, 0.15, 0.5, 0, 0.55, 0x5a3a20, 'w'); k.box(0.02, W - 0.02, 0.45, 0.8, 0, 0.95, 0x5a3a20, 'w'); k.box(0, W, 0.13, 0.5, 0.55, 0.58, 0x8a5a34, 'w'); k.box(0, W, 0.43, 0.8, 0.95, 0.98, 0x8a5a34, 'w')
    for z, y in ((0.58, 0.3), (0.98, 0.6)):
        x = 0.2 + z * 0.2
        while x < W - 0.35:
            c = k.pal(BOOK + PACK); q = k.R.random()
            if q < 0.7: w, h = k.R.uniform(0.17, 0.24), k.R.uniform(0.24, 0.34); k.add([(x, y, z), (x + w, y, z), (x + w, y + 0.1, z + h), (x, y + 0.1, z + h)], [(0, 1, 2, 3)], c, 'g'); k.add([(x + w * 0.2, y + 0.055, z + h * 0.6), (x + w * 0.8, y + 0.055, z + h * 0.6), (x + w * 0.8, y + 0.075, z + h * 0.8), (x + w * 0.2, y + 0.075, z + h * 0.8)], [(0, 1, 2, 3)], 0xf4f0e4); x += w + 0.06
            else: n = k.R.randint(3, 7); [k.cb(x + 0.13, y + 0.06, z + i * 0.035, 0.24, 0.18, 0.033, k.pal(BOOK + PACK), 'm', k.R.uniform(-6, 6)) for i in range(n)]; x += 0.34
    k.cyl(5.9, 0.62, 0.98, 1.05, 0.08, 0x3a2416); k.ball(5.9, 0.62, 1.24, 0.17, 0.17, 0.17, 0x3a7a9a, 'g', 24, 14); [k.rod((x, 0.35, 1.55), (x, 0.35, 2.06), 0.004, 0x222222) or k.ball(x, 0.35, 1.5, 0.06, 0.06, 0.08, 0xffd9a0, 'e5', 14, 8) for x in (1.1, 3.3, 5.0)]

def salon(k):
    base(k, 0x2a2a2e, 'g', 0.08); k.box(0.5, 2.6, 0.2, 0.55, 0.08, 0.7, 0xf2efe8); k.goods(0.55, 2.55, 0.25, 0.45, 0.7, 0.26, 'bottle', DRINK + [0x1a1a1c, 0xe8e6de]); k.box(0.5, 2.6, 0.2, 0.55, 1.08, 1.1, 0xb08a5e, 'w'); k.goods(0.6, 2.5, 0.27, 0.45, 1.1, 0.2, 'bottle', [0xe8d8b0, 0x2a2a2e, 0xc8a070]); [k.box(x, x + 0.03, 0.2, 0.55, 0.7, 1.08, 0xb08a5e, 'w') for x in (0.5, 2.57)]
    k.plant(3.2, 0.45, 1.25, 0xe8e4da); k.plant(6.1, 0.45, 1.5, 0x3a3a3c); k.cyl(3.9, 0.4, 0.9, 1.6, 0.075, 0xf4f4f2, 'g', 20)
    for i in range(14): a = i * 0.9; z = 0.92 + i * 0.048; c = (0xb8322a, 0x2a4a8a)[i % 2]; k.add([(3.9 - 0.078, 0.34, z), (3.9 + 0.078, 0.34, z + 0.09), (3.9 + 0.078, 0.34, z + 0.125), (3.9 - 0.078, 0.34, z + 0.035)], [(0, 1, 2, 3)], c, 'g')
    k.cyl(3.9, 0.4, 1.6, 1.7, 0.09, 0xb8bcc0, 's'); k.cyl(3.9, 0.4, 0.82, 0.9, 0.09, 0xb8bcc0, 's'); k.box(4.4, 5.6, 0.3, 0.33, 0.55, 1.75, 0x1c1c1e); k.box(4.46, 5.54, 0.29, 0.3, 0.61, 1.69, 0xe8d8cc); k.ball(5.0, 0.285, 1.25, 0.2, 0.004, 0.26, 0xb8846a); k.ball(5.0, 0.28, 1.42, 0.25, 0.004, 0.2, 0x3a2416); k.ball(4.8, 0.28, 1.2, 0.07, 0.004, 0.3, 0x3a2416); k.box(4.75, 5.25, 0.284, 0.29, 0.61, 0.95, 0x2a5a5a)

def laundry(k):
    base(k, 0xc8d0d2, 'm', 0.05); k.box(0.4, 2.6, 0.25, 0.7, 0.4, 0.46, 0xb08a5e, 'w'); [k.box(x, x + 0.05, 0.28, 0.66, 0.05, 0.4, 0x8a8e92, 's') for x in (0.6, 2.35)]
    for x, c in ((0.75, 0xe8eaec), (1.9, 0x9ac0d0)): k.cyl(x, 0.46, 0.46, 0.78, 0.2, c, 'm', 20, 0.26); [k.ball(x + k.R.uniform(-0.14, 0.14), 0.46 + k.R.uniform(-0.1, 0.1), 0.8 + k.R.uniform(0, 0.06), 0.11, 0.1, 0.07, k.pal(CLOTH), 'm', 10, 6) for _ in range(10)]
    k.goods(1.2, 1.6, 0.35, 0.55, 0.46, 0.3, 'bottle', [0x2f6ab0, 0xe87a2a, 0x3a9a6a]); k.box(4.4, 5.3, 0.25, 0.75, 0.05, 1.75, 0x2f7a9a, 'g'); k.box(4.5, 5.2, 0.24, 0.25, 0.75, 1.62, 0xf2f6f8, 'e0.9'); [k.goods(4.52, 5.18, 0.2, 0.235, 0.78 + j * 0.28, 0.2, 'box') for j in range(3)]; k.plant(3.4, 0.45, 1.3, 0xe8e6e0); k.plant(6.05, 0.45, 1.1, 0x3a7a96)

def pharmacy(k):
    base(k, 0xf2f5f4, 'g', 0.1)
    for cx, c, d in ((1.1, 0x3a9a6a, 0xf4f6f6), (5.4, 0x2f63a8, 0xf4f6f6)):
        for j in range(5): n = 6 - j; [k.box(cx - n * 0.14 + i * 0.28 + 0.005, cx - n * 0.14 + (i + 1) * 0.28 - 0.005, 0.3, 0.55, 0.1 + j * 0.17, 0.268 + j * 0.17, c if (i + j) % 3 else d) or k.box(cx - n * 0.14 + i * 0.28 + 0.05, cx - n * 0.14 + (i + 1) * 0.28 - 0.05, 0.296, 0.3, 0.15 + j * 0.17, 0.21 + j * 0.17, d if (i + j) % 3 else c) for i in range(n)]
    for z in (0.55, 0.95, 1.35): k.box(2.3, 4.2, 0.28, 0.6, z - 0.015, z, 0xdfe8ea, 'g'); k.goods(2.35, 4.15, 0.32, 0.5, z, 0.26, 'bottle', MED + [0xf4f6f6, 0xd8a0a8])
    [k.rod((x, 0.44, 0.1), (x, 0.44, 1.7), 0.012, 0xb8bcc0, 's') for x in (2.3, 4.2)]; k.box(3.17, 3.33, 0.3, 0.33, 1.6, 2.02, 0x2ab86a, 'e2.4'); k.box(3.04, 3.46, 0.3, 0.33, 1.73, 1.89, 0x2ab86a, 'e2.4')

def gadgets(k):
    base(k, 0x24262a, 'g', 0.06); k.box(0.05, W - 0.05, 0.16, 0.18, 0.06, 0.075, 0x9fd8ff, 'e5')
    for i, x in enumerate((0.55, 1.45, 2.35, 4.25, 5.15, 6.05)):
        h = (0.75, 1.0, 0.85)[i % 3]; k.box(x - 0.22, x + 0.22, 0.28, 0.68, 0.06, h, 0xf2f2f0, 'g')
        if i % 3 == 0: k.box(x - 0.14, x + 0.14, 0.36, 0.58, h, h + 0.46, 0x3a2416, 'w'); k.disc(x, 0.355, h + 0.14, 0.09, 0x101012, 'g', 0.012); k.disc(x, 0.355, h + 0.34, 0.055, 0x101012, 'g', 0.012); k.disc(x, 0.342, h + 0.14, 0.03, 0x888888, 's', 0.004)
        elif i % 3 == 1: [k.cb(x - 0.1 + q * 0.2, 0.42, h, 0.1, 0.012, 0.21, 0x0a0a0c, 'g') or k.cb(x - 0.1 + q * 0.2, 0.41, h + 0.01, 0.088, 0.004, 0.19, (0x7ab8f0, 0xf0a878)[q], 'e1.4') for q in (0, 1)]
        else:
            k.cyl(x, 0.46, h, h + 0.24, 0.012, 0xb8bcc0, 's')
            for q in range(13): a = q / 12 * math.pi; b = (q + 1) / 12 * math.pi; q < 12 and k.rod((x + 0.1 * math.cos(a), 0.46, h + 0.16 + 0.12 * math.sin(a)), (x + 0.1 * math.cos(b), 0.46, h + 0.16 + 0.12 * math.sin(b)), 0.013, 0xe8e6e0, 'g')
            [k.ball(x + s * 0.1, 0.46, h + 0.13, 0.028, 0.05, 0.055, 0xe8e6e0, 'g', 14, 8) for s in (-1, 1)]
    k.box(2.75, 3.85, 0.4, 0.45, 0.62, 1.28, 0x08080a, 'g'); k.box(2.78, 3.82, 0.395, 0.4, 0.65, 1.25, 0x6a5ac8, 'e1.3'); k.ball(3.5, 0.393, 0.9, 0.3, 0.003, 0.2, 0xf0a060, 'e1.5'); k.box(3.2, 3.4, 0.4, 0.5, 0.06, 0.62, 0x18181a, 'g')

def bakery(k):
    k.box(0.02, W - 0.02, 0.15, 0.8, 0, 0.55, 0x8a5a34, 'panelw'); k.box(0, W, 0.13, 0.82, 0.55, 0.59, 0xe8e2d4, 'marble')
    for x in (0.2, 1.25, 4.45, 5.5):
        crate(k, x, 0.2, 0.59, 0.85, 0.5, 0.14, 0xa87848, [0xc8843a]); k.goods(x + 0.05, x + 0.8, 0.24, 0.5, 0.66, 0.35, 'bread', BREAD)
    for i, (x, h, c) in enumerate(((2.45, 0.3, 0xf6e6e0), (3.0, 0.48, 0x5a3018), (3.55, 0.3, 0xf4efe2), (4.05, 0.42, 0xe8b0a8))):
        k.cyl(x, 0.45, 0.59, 0.59 + h, 0.02, 0xf4f1ea, 'g'); k.cyl(x, 0.45, 0.59 + h, 0.605 + h, 0.2, 0xf4f1ea, 'g', 28); k.cyl(x, 0.45, 0.605 + h, 0.74 + h, 0.155, c, 'm', 28); [k.ball(x + 0.11 * math.cos(q * 0.785), 0.45 + 0.11 * math.sin(q * 0.785), 0.755 + h, 0.022, 0.022, 0.022, 0xb8202a, 'g', 8, 6) for q in range(8)]
    for x in (0.65, 5.9): [k.rod((x + q * 0.055 - 0.16, 0.6, 0.95), (x + q * 0.07 - 0.2, 0.62, 1.62 + k.R.uniform(-0.08, 0.08)), 0.033, mul(k.pal(BREAD), k.R.uniform(0.85, 1.1)), 'm', 10) for q in range(6)]; k.cyl(x, 0.61, 0.59, 1.05, 0.17, 0xa87848, 'w', 20, 0.22)

def florist(k):
    R = k.R; FL = [0xd8405a, 0xf0a0b8, 0xf6f0ea, 0xf2c83a, 0xe8762a, 0x9a5ab8, 0xf4d8e0, 0xc02a3a, 0x6a7ad0]
    def bunch(x, y, z, h, r, c):
        k.cyl(x, y, z, z + 0.3, 0.1, k.pal([0xb8bcc0, 0x7a8a90, 0x3a4a44, 0xd8d4ca]), 's', 16, 0.135)
        for i in range(44):
            a, q = R.uniform(0, 6.28), R.uniform(0, 1) ** 0.6 * r; px, py, pz = x + q * math.cos(a), y + q * math.sin(a) * 0.7, z + h * R.uniform(0.75, 1.12) - q * 0.5; k.rod((x + q * 0.3 * math.cos(a), y, z + 0.25), (px, py, pz), 0.005, 0x3a6a30, 'm', 4)
            if i % 3 == 2: k.add([(px, py, pz - 0.16), (px + 0.07, py, pz - 0.08), (px + 0.1, py - 0.02, pz + 0.02), (px, py + 0.03, pz - 0.04)], [(0, 1, 2, 3)], mul(0x4a7a3a, R.uniform(0.7, 1.3)))
            else: k.ball(px, py, pz, 0.036, 0.036, 0.032, mul(c, R.uniform(0.8, 1.1)), 'm', 9, 6)
    k.box(0.05, W - 0.05, 0.5, 0.8, 0, 0.42, 0x9a7048, 'w'); [bunch(0.3 + i * 0.52, 0.3, 0.02, 0.55, 0.2, FL[(i * 5 + 1) % 9]) for i in range(12)]; [bunch(0.55 + i * 0.52, 0.64, 0.42, 0.62, 0.2, FL[(i * 7 + 3) % 9]) for i in range(11)]

def agency(k):
    base(k, 0xeeece6, 'm', 0.06)
    for cx in (1.0, 2.35, 4.25, 5.6):        # 拉丝上挂着一排排卡片
        [k.rod((cx + a, 0.3, 0.06), (cx + a, 0.3, 2.06), 0.004, 0x9a9ea2, 's') for a in (-0.5, 0.5)]
        for j in range(3):
            for i in range(3): x, z = cx - 0.45 + i * 0.31, 0.62 + j * 0.44; k.box(x, x + 0.28, 0.29, 0.3, z, z + 0.38, 0xfaf9f6, 'e0.5'); k.box(x + 0.02, x + 0.26, 0.286, 0.29, z + 0.15, z + 0.36, k.pal([0x7ab0d8, 0xe8c08a, 0x9ac8a0, 0xd89a7a, 0xb8c8d8])); k.box(x + 0.06, x + 0.2, 0.283, 0.286, z + 0.15, z + 0.26, k.pal([0xf2efe8, 0x8a5a44, 0xc8b8a0])); k.box(x + 0.02, x + 0.2, 0.286, 0.29, z + 0.09, z + 0.11, 0x3a4a5a); k.box(x + 0.02, x + 0.16, 0.286, 0.29, z + 0.05, z + 0.065, 0x9a9ea2)
    k.plant(3.3, 0.5, 1.4, 0xe8e6e0); k.box(3.05, 3.55, 0.25, 0.4, 0.06, 0.2, 0xb08a5e, 'w')

def gunshop(k):
    base(k, 0x4a3422, 'w', 0.12)
    k.mannequin(0.85, 0.46, 'm_jacket', {1: 0x55633a, 2: 0x6a5a42, 3: 0xc8b890, 4: 0x3a2a1c, 5: 0x8a7a5a}, 170); k.mannequin(5.75, 0.48, 'm_hoodie', {1: 0xc85a24, 2: 0x4a4a3c, 3: 0x3a2a1c, 4: 0x2a2a28, 5: 0xd8d0c0}, 192)
    for x, w, h in ((1.55, 0.8, 0.42), (2.45, 0.7, 0.3), (4.3, 0.85, 0.5)):          # 木板箱
      with k.group(x + w / 2, 0.45):
        k.box(x, x + w, 0.22, 0.7, 0.12, 0.12 + h, 0x9a7a4e, 'w'); [k.box(x - 0.01, x + w + 0.01, 0.205, 0.22, 0.12 + h * q, 0.12 + h * q + 0.035, 0x7a5c38, 'w') for q in (0.04, 0.46, 0.88)]; [k.box(q - 0.02, q + 0.02, 0.2, 0.21, 0.13, 0.11 + h, 0x6a4e30, 'w') for q in (x + 0.04, x + w - 0.04)]
    with k.group(1.95, 0.45):      # 露营灯、水壶
        k.cyl(1.75, 0.45, 0.54, 0.6, 0.075, 0x2f5a3a, 's', 16); k.cyl(1.75, 0.45, 0.6, 0.74, 0.055, 0xffe0a8, 'e2.5', 16); k.cyl(1.75, 0.45, 0.74, 0.8, 0.075, 0x2f5a3a, 's', 16, 0.03); k.cyl(2.12, 0.46, 0.54, 0.76, 0.065, 0x5a6a44, 'm', 16); k.cyl(2.12, 0.46, 0.76, 0.81, 0.03, 0x1c1c1e, 'm', 12)
    with k.group(2.8, 0.45):       # 背包
        k.ball(2.8, 0.46, 0.72, 0.24, 0.16, 0.32, 0x4f5c38, 'm', 18, 10); k.box(2.64, 2.96, 0.26, 0.34, 0.5, 0.74, 0x3e4a2c); k.box(2.66, 2.94, 0.25, 0.26, 0.68, 0.7, 0x2a2a22); k.cyl(2.8, 0.46, 1.02, 1.1, 0.05, 0x8a7a52, 'm', 12); k.rod((2.58, 0.46, 1.06), (3.02, 0.46, 1.06), 0.07, 0x8a7a52, 'm', 12)
    with k.group(3.55, 0.45):      # 立着的枪架
        k.box(3.2, 3.9, 0.3, 0.62, 0.12, 0.2, 0x3a281a, 'w'); k.box(3.2, 3.9, 0.52, 0.56, 0.92, 0.98, 0x3a281a, 'w'); [k.box(q, q + 0.04, 0.5, 0.58, 0.2, 1.0, 0x3a281a, 'w') for q in (3.2, 3.86)]; [k.gun(q, 0.47, 0.56, n, up=True) for q, n in ((3.36, 'shotgun'), (3.55, 'rifle'), (3.74, 'shotgun'))]
    with k.group(4.72, 0.45):      # 野鸭模型和弹药盒
        k.ball(4.6, 0.45, 0.7, 0.15, 0.09, 0.08, 0x6a5238, 'm', 16, 9); k.ball(4.47, 0.45, 0.81, 0.05, 0.045, 0.05, 0x1f5a3a, 'g', 12, 8); k.ball(4.41, 0.45, 0.8, 0.035, 0.02, 0.012, 0xd8a03a, 'm', 10, 5); k.goods(4.85, 5.1, 0.34, 0.5, 0.62, 0.14, 'box', [0x4a5a34, 0x8a2a1a, 0xc8a04a])

def bar(k):
    base(k, 0x2e1d14, 'w', 0.1); k.box(0.03, W - 0.03, 0.14, 0.66, 0.1, 0.64, 0x3a2216, 'w'); k.box(0.02, W - 0.02, 0.11, 0.7, 0.64, 0.68, 0x6a4024, 'w'); z = 0.68
    with k.group(1.95, 0.42):      # 横躺的橡木桶，前面接了一杯
        for a in (0.26, 0.5): k.box(1.78, 2.12, a, a + 0.04, z, z + 0.07, 0x3a2216, 'w')
        cask(k, 1.95, 0.22, z + 0.24, 0.19, 0.4); mug(k, 1.95, 0.135, z, 0.75, 0.6)
    mug(k, 2.28, 0.3, z, 1.0, -0.4)
    for x, y, h, q, c in ((2.62, 0.42, 0.32, 0, 0x1f3a24), (2.78, 0.3, 0.26, 1, 0x2a1610), (2.92, 0.44, 0.35, 2, 0x2f5a34)):      # 插着蜡烛的旧酒瓶，蜡油淌下来
        with k.group(x, y): liquor(k, x, y, z, h, q, c); k.cyl(x, y, z + h, z + h + 0.12, 0.012, 0xefe4c8, 'm', 8); k.cyl(x, y, z + h * 0.84, z + h + 0.012, 0.024, 0xefe4c8, 'm', 8, 0.013); k.ball(x, y, z + h + 0.142, 0.008, 0.008, 0.02, 0xffb860, 'e5', 6, 5)
    k.lamp(2.78, 0.36, z + 0.62, 0.3, 0.1, 3, 0xffb060)
    crate(k, 3.3, 0.24, z, 0.52, 0.36, 0.22, 0x8a6a40, [0x6a8a3a, 0x7f9a48, 0x587a34, 0x8aa655])      # 一箱啤酒花
    for i, x in enumerate((4.08, 4.2, 4.33, 4.45, 4.58, 4.7)): liquor(k, x, 0.42 - 0.1 * (i % 2), z, 0.3 + 0.03 * (i % 3), i % 4)
    with k.group(5.05, 0.4):      # 黄铜马灯
        x, y = 5.05, 0.4; k.cyl(x, y, z, z + 0.05, 0.085, BRASS, 's', 14); k.cyl(x, y, z + 0.05, z + 0.24, 0.058, 0xffcf90, 'e1.4', 14); k.cyl(x, y, z + 0.24, z + 0.31, 0.08, BRASS, 's', 14, 0.03); [k.rod((x + 0.072 * math.cos(a), y + 0.072 * math.sin(a), z + 0.05), (x + 0.072 * math.cos(a), y + 0.072 * math.sin(a), z + 0.25), 0.005, BRASS, 's') for a in (0.8, 2.37, 3.94, 5.5)]; k.lamp(x, y - 0.12, z + 0.2, 0.1, 0.1, 3, 0xffb870, (math.radians(-90), 0, 0))
    with k.group(5.8, 0.42):      # 立着的小黑板：画了一只杯子
        k.box(5.5, 6.1, 0.4, 0.43, z, z + 0.78, 0x6a4024, 'w'); k.box(5.54, 6.06, 0.395, 0.4, z + 0.04, z + 0.74, 0x1c211f); L = lambda P, c: [k.rod((5.8 + a[0], 0.392, z + 0.4 + a[1]), (5.8 + b[0], 0.392, z + 0.4 + b[1]), 0.006, c, 'm', 4) for a, b in zip(P, P[1:])]
        L([(-0.11, 0.13), (-0.11, -0.15), (0.06, -0.15), (0.06, 0.13)], 0xf0c060); L([(0.06, 0.07), (0.13, 0.04), (0.13, -0.06), (0.06, -0.09)], 0xf0c060); L([(-0.13, 0.13), (-0.13, 0.19), (-0.07, 0.22), (-0.02, 0.19), (0.03, 0.22), (0.08, 0.18), (0.08, 0.13), (-0.13, 0.13)], 0xe8e6dc); L([(-0.18, -0.23), (0.18, -0.23)], 0x7adcb8); L([(-0.12, 0.28), (0.0, 0.3), (0.12, 0.28)], 0x7adcb8)
    # 挂在玻璃后面的两只灯管招牌：一扎啤酒、一杯鸡尾酒
    def sign(x, z, L):
        with k.group(x, 0.24):
            for P, c, g in L: tube(k, [(x + a, z + b) for a, b in P], 0.24, 0.0115, c, g, sub=3)
            for a in (-0.12, 0.12): k.rod((x + a, 0.25, z + 0.2), (x + a, 0.25, 2.06), 0.003, 0x17130f)
    sign(2.5, 1.62, [([(-0.13, 0.12), (-0.135, 0.0), (-0.12, -0.19), (-0.02, -0.2), (0.08, -0.19), (0.095, 0.0), (0.09, 0.12)], AMBER, 1.0), ([(0.095, 0.07), (0.19, 0.06), (0.2, -0.04), (0.17, -0.12), (0.088, -0.12)], AMBER, 1.0), ([(-0.14, 0.12), (-0.19, 0.17), (-0.13, 0.23), (-0.06, 0.2), (0.0, 0.25), (0.07, 0.2), (0.14, 0.2), (0.14, 0.13), (0.09, 0.12), (-0.02, 0.1), (-0.14, 0.12)], MINT, 1.0), ([(-0.07, 0.03), (-0.065, -0.13)], AMBER, 1.0), ([(0.02, 0.03), (0.02, -0.13)], AMBER, 1.0)])
    sign(5.2, 1.62, [([(-0.17, 0.17), (0.17, 0.17)], PINK, 1.2), ([(-0.17, 0.17), (0.0, -0.03)], PINK, 1.2), ([(0.17, 0.17), (0.0, -0.03)], PINK, 1.2), ([(0.0, -0.03), (0.0, -0.21)], PINK, 1.2), ([(-0.1, -0.215), (0.1, -0.215)], PINK, 1.2), ([(-0.115, 0.1), (-0.05, 0.085), (0.0, 0.105), (0.05, 0.085), (0.115, 0.1)], MINT, 1.0), ([(0.03, 0.05), (0.13, 0.26)], AMBER, 1.0)])
    tube(k, [(5.29, 1.86), (5.33, 1.9), (5.37, 1.88), (5.36, 1.83), (5.31, 1.82), (5.29, 1.86)], 0.24, 0.0115, MINT, 1.0, sub=3)

KINDS = [store, boutique, cafe, noodle, books, salon, laundry, pharmacy, gadgets, bakery, florist, agency, gunshop, bar]
WARM = {'cafe', 'noodle', 'books', 'bakery', 'gunshop', 'bar'}

def shoot(fn, path, spp, q):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; k = Kit(KINDS.index(fn) * 11 + 5); fn(k)
    c = 0xffdcb0 if fn.__name__ in WARM else 0xfff6ea
    for x in (1.1, 3.3, 5.5): k.lamp(x, 0.05, 2.9, 1.6, 0.5, 55, c); k.lamp(x, -1.6, 2.2, 1.6, 0.8, 38, 0xeaf2ff, (math.radians(62), 0, 0)); k.lamp(x, 1.7, 2.6, 1.6, 0.6, 30, c, (math.radians(-50), 0, 0))
    build(k); w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.9, 0.93, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.45; s.world = w
    cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); s.collection.objects.link(o); s.camera = o
    o.location = (W / 2, -DC, CY); o.rotation_euler = (math.pi / 2, 0, 0); cam.sensor_fit = 'HORIZONTAL'; cam.angle = 2 * math.atan(W / 2 / (DC + ZD)); cam.shift_y = (HD / 2 - CY) / W; cam.clip_start = DC - 0.3
    r = s.render; r.engine = 'CYCLES'; r.threads_mode = 'FIXED'; r.threads = 3; r.resolution_x, r.resolution_y = int(PX / q), int(PY / q); r.film_transparent = True
    y = s.cycles; y.device = 'CPU'; y.samples = spp; y.use_adaptive_sampling = True; y.adaptive_threshold = 0.03; y.use_denoising = True; y.denoiser = 'OPENIMAGEDENOISE'; y.max_bounces = 4
    for o in s.objects:
        if o.type == 'LIGHT': o.visible_camera = False
    s.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGBA'; r.image_settings.color_depth = '16'; r.filepath = path; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(path); im.alpha_mode = 'PREMUL'; return np.array(im.pixels[:], np.float32).reshape(r.resolution_y, r.resolution_x, 4)[::-1]

if __name__ == '__main__':
    out = sys.argv[1]; spp = int(sys.argv[2]) if len(sys.argv) > 2 else 64; q = float(sys.argv[3]) if len(sys.argv) > 3 else 1; os.makedirs(out, exist_ok=True)
    for f in KINDS:
        if sys.argv[4:] and f.__name__ not in sys.argv[4:]: continue
        t = time.time(); a = shoot(f, os.path.join(out, 'd_' + f.__name__ + '.exr'), spp, q); np.save(os.path.join(out, 'd_' + f.__name__ + '.npy'), a.astype(np.float16)); print(f.__name__, a.shape, '亮度 %.3f 覆盖 %.2f' % (a[..., :3].mean(), a[..., 3].mean()), '%.1fs' % (time.time() - t), flush=True)
