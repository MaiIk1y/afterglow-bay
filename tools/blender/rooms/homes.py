# 能买下来住的七个家：在 roomkit 的家具上再加床、厨房、衣柜、整面的窗，导出成 js/models/rooms/h_*.bin。
# 用法：python homes.py <输出文件夹> [每个光照点的采样] [名字…]；python homes.py --shot <图片文件夹> [名字…] 只渲一张预览
# 坐标和 roomkit 一样：x 向右、y 往屋里（0 是窗）、z 向上。SPOT 里是玩家站的地方：in 进门的位置和朝向、bed 床、ward 衣柜、arms 枪柜、sofa 沙发
import sys, os, math, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from roomkit import *
import roomkit as rk, mesh
from mesh import *

# ---------- 家具 ----------
def win(k, W, H, L, wall, frame=0x2a2b2e, cls='plaster', depth=0.16, sill=None, cur=None, seams=2, rod=True):
    # 正面这堵墙：L 是几个窗洞 [x0, x1, z0, z1, 竖档数, 横档高度或 None]，其余砌墙
    L = sorted(L); x = 0; k.wins = [[a, b, z0, z1] for a, b, z0, z1, _, _ in L]
    for a, b, z0, z1, nv, hz in L:
        if a > x: k.box(x, a, 0, depth, 0, H, wall, cls)
        if z0 > 0.03: k.box(a, b, 0, depth, 0, z0, wall, cls); k.box(a - 0.03, b + 0.03, 0.02, depth + 0.05, z0, z0 + 0.035, sill or 0xf2efe8)
        if z1 < H - 0.02: k.box(a, b, 0, depth, z1, H, wall, cls)
        f = 0.05
        k.box(a, b, 0.02, 0.09, z0 + (0.035 if z0 > 0.03 else 0), z0 + 0.085, frame); k.box(a, b, 0.02, 0.09, z1 - f, z1, frame); k.box(a, a + f, 0.02, 0.09, z0, z1, frame); k.box(b - f, b, 0.02, 0.09, z0, z1, frame)
        for i in range(1, nv): c = a + (b - a) * i / nv; k.box(c - 0.025, c + 0.025, 0.02, 0.09, z0 + 0.05, z1 - f, frame)
        if hz:
            for h in hz: k.box(a + f, b - f, 0.025, 0.085, h - 0.02, h + 0.02, frame)
        if cur is not None:      # 两边挂着的窗帘：一褶一褶的
            for q0, s in ((a - 0.12, 1), (b + 0.12, -1)):
                for i in range(7):
                    c0 = q0 + s * i * 0.075; k.box(min(c0, c0 + s * 0.05), max(c0, c0 + s * 0.05), depth + 0.02 + 0.03 * (i % 2), depth + 0.1 + 0.03 * (i % 2), 0.02, z1 + 0.08, mul(cur, 1 if i % 2 else 0.82))
            if rod: k.rod((a - 0.25, depth + 0.09, z1 + 0.1), (b + 0.25, depth + 0.09, z1 + 0.1), 0.014, 0x3a3a3c, 's')
        x = b
    if x < W: k.box(x, W, 0, depth, 0, H, wall, cls)
def door(k, x, y, rz=0, c=0x6a4a32, w=0.9, h=2.1, fr=0xf0ece4, cls='w'):      # 进户门：贴在墙上，正面朝 −y
    with k.at(x, y, 0, rz):
        k.box(-w / 2 - 0.09, -w / 2, -0.05, 0, 0, h, fr); k.box(w / 2, w / 2 + 0.09, -0.05, 0, 0, h, fr); k.box(-w / 2 - 0.09, w / 2 + 0.09, -0.05, 0, h, h + 0.09, fr)
        k.box(-w / 2, w / 2, -0.03, 0, 0.01, h, c, cls)
        for z0, z1 in ((0.2, 0.95), (1.1, h - 0.15)): k.box(-w / 2 + 0.13, w / 2 - 0.13, -0.038, -0.03, z0, z1, mul(c, 0.85), cls)
        k.box(-w / 2 + 0.06, -w / 2 + 0.1, -0.05, -0.03, 0.95, 1.12, 0xb8b4aa, 's'); k.rod((-w / 2 + 0.08, -0.075, 1.04), (-w / 2 + 0.21, -0.075, 1.04), 0.011, 0xb8b4aa, 's')
        k.box(-w / 2 - 0.3, -w / 2 - 0.2, -0.012, 0, 1.2, 1.32, 0xf4f2ec)
def bed(k, x, y, rz=0, w=1.6, c=0x8a9ca4, wood=0x6a4a34, sheet=0xf2efe8, head=1.05, tall=0.0):      # 床头朝 +y
    with k.at(x, y, 0, rz):
        k.box(-w / 2 - 0.06, w / 2 + 0.06, 1.0, 1.08, 0.1, head + tall, wood, 'w' if tall == 0 else 'm')
        if tall:
            n = 4
            for i in range(n): a = -w / 2 - 0.02 + (w + 0.04) * i / n; k.box(a + 0.01, a + (w + 0.04) / n - 0.01, 0.94, 1.0, 0.5, head + tall - 0.03, mul(wood, 1.12))
        k.box(-w / 2, w / 2, -1.04, 1.0, 0.1, 0.32, wood, 'w'); k.box(-w / 2 + 0.03, w / 2 - 0.03, -1.0, 0.98, 0.32, 0.54, sheet)
        k.box(-w / 2 - 0.02, w / 2 + 0.02, -1.06, 0.42, 0.36, 0.585, c); k.box(-w / 2 - 0.02, w / 2 + 0.02, 0.36, 0.56, 0.4, 0.605, mul(sheet, 0.98))
        for q in (-1, 1): k.ball(q * w * 0.25, 0.76, 0.58, w * 0.215, 0.2, 0.12, sheet, 'm', 18, 10); k.ball(q * w * 0.22, 0.6, 0.62, w * 0.16, 0.13, 0.11, mul(c, 1.15), 'm', 16, 9)
        k.box(-w / 2 - 0.03, w / 2 + 0.03, -1.07, -0.5, 0.37, 0.6, mul(c, 0.72))
def night(k, x, y, rz=0, c=0x6a4a34, on=16, light=0xffd8a0):
    with k.at(x, y, 0, rz):
        k.box(-0.24, 0.24, -0.2, 0.2, 0.08, 0.5, c, 'w'); k.box(-0.22, 0.22, -0.21, -0.2, 0.29, 0.31, 0x222222); k.cyl(0, 0.02, 0.5, 0.52, 0.08, 0xc8a060, 's'); k.cyl(0, 0.02, 0.52, 0.7, 0.012, 0xc8a060, 's'); k.cyl(0, 0.02, 0.7, 0.92, 0.14, light, 'e2.6', 20, 0.1)
        k.box(0.08, 0.2, -0.14, 0.04, 0.5, 0.53, 0x8a3a2a); k.lamp(0, 0.02, 0.98, 0.25, 0.25, on, light, (math.pi, 0, 0)); k.lamp(0, -0.02, 0.68, 0.2, 0.2, on * 0.6, light)
def ward(k, x0, x1, y, d=0.6, h=2.35, c=0xe8e2d6, n=None, rz=0, cls='m', mirror=True, handle=0x8a8a88):      # 衣柜：背靠 y，门朝 −y；其中一扇是镜子
    n = n or max(2, round((x1 - x0) / 0.55)); s = (x1 - x0) / n
    k.box(x0, x1, y - d, y, 0.02, h, c, cls)
    for i in range(n):
        a, b = x0 + i * s + 0.006, x0 + (i + 1) * s - 0.006; m = mirror and i == n // 2
        k.box(a, b, y - d - 0.02, y - d, 0.08, h - 0.03, mul(c, 1.06), cls)
        if m: k.box(a + 0.03, b - 0.03, y - d - 0.024, y - d - 0.02, 0.12, h - 0.07, 0xd8dcde, 'mirror')
        hx = b - 0.05 if i % 2 == 0 else a + 0.05; k.box(hx - 0.008, hx + 0.008, y - d - 0.05, y - d - 0.03, 0.95, 1.25, handle, 's')
def kit_(k, x0, x1, y, c=0x5a7468, top=0xd8d2c4, h=0.9, up=True, fridge=True, H=3.0, steel=0xb8bcc0, wood=None):      # 靠墙厨房：地柜、台面、水槽、灶、烟机、吊柜、冰箱（右头）
    cl = 'w' if wood else 'm'
    if fridge:
        k.box(x1 - 0.8, x1, y - 0.7, y, 0, 1.95, 0xd4d8da, 'g'); k.box(x1 - 0.8, x1, y - 0.71, y - 0.7, 0.72, 0.735, 0x5a5c5e); k.box(x1 - 0.74, x1 - 0.715, y - 0.76, y - 0.7, 0.9, 1.5, steel, 's'); k.box(x1 - 0.74, x1 - 0.715, y - 0.76, y - 0.7, 0.2, 0.62, steel, 's'); x1 -= 0.84
    n = max(2, round((x1 - x0) / 0.6)); s = (x1 - x0) / n
    k.box(x0, x1, y - 0.6, y, 0.08, h - 0.04, c, cl); k.box(x0 + 0.02, x1 - 0.02, y - 0.54, y, 0, 0.08, 0x1e1e20); k.box(x0 - 0.01, x1 + 0.01, y - 0.64, y, h - 0.04, h, top, 'marble')
    for i in range(n): a = x0 + i * s; k.box(a + 0.008, a + s - 0.008, y - 0.618, y - 0.6, 0.1, h - 0.06, mul(c, 1.12), cl); k.box(a + s * 0.3, a + s * 0.7, y - 0.64, y - 0.62, h - 0.13, h - 0.115, steel, 's')
    cx = x0 + s * (n - 1.5 if n > 2 else 0.5); sx = x0 + s * 0.9
    k.box(cx - 0.3, cx + 0.3, y - 0.56, y - 0.08, h, h + 0.012, 0x101012, 'g')
    for a in (-0.15, 0.15):
        for b in (-0.44, -0.2): k.cyl(cx + a, y + b, h + 0.012, h + 0.03, 0.07, 0x2a2a2c, 'm', 14)
    k.box(sx - 0.28, sx + 0.28, y - 0.52, y - 0.12, h, h + 0.006, 0x8a8e92, 's'); k.box(sx - 0.25, sx + 0.25, y - 0.49, y - 0.15, h + 0.004, h + 0.008, 0x3a3c40); k.rod((sx, y - 0.1, h), (sx, y - 0.1, h + 0.28), 0.013, steel, 's'); k.rod((sx, y - 0.1, h + 0.28), (sx, y - 0.32, h + 0.25), 0.011, steel, 's')
    k.cyl(cx - 0.15, y - 0.2, h + 0.03, h + 0.16, 0.1, 0xb03a2a, 'g')
    if up:
        k.box(cx - 0.32, cx + 0.32, y - 0.45, y, 1.62, 1.72, steel, 's'); k.box(cx - 0.12, cx + 0.12, y - 0.3, y, 1.72, min(H, 2.7), steel, 's')
        for a, b in ((x0, cx - 0.36), (cx + 0.36, x1)):
            if b - a < 0.25: continue
            m = max(1, round((b - a) / 0.5)); q = (b - a) / m; k.box(a, b, y - 0.35, y, 1.5, 2.25, c, cl)
            for i in range(m): k.box(a + i * q + 0.008, a + (i + 1) * q - 0.008, y - 0.365, y - 0.35, 1.52, 2.23, mul(c, 1.12), cl)
            k.box(a + 0.05, b - 0.05, y - 0.3, y - 0.26, 1.492, 1.5, 0xfff0d8, 'e4'); k.lamp((a + b) / 2, y - 0.28, 1.48, b - a, 0.08, 7 * (b - a), 0xfff0d8)
    k.goods(x0 + 0.02, sx - 0.32, y - 0.24, y - 0.08, h, 0.26, 'bottle')
def island(k, x0, x1, y0, y1, c=0x3a4a48, top=0xe8e4da, n=3, h=0.92, stool=0xc8a070, side=-1):
    k.box(x0 + 0.05, x1 - 0.05, y0 + (0.28 if side < 0 else 0.04), y1 - (0.28 if side > 0 else 0.04), 0, h - 0.05, c, 'w'); k.box(x0, x1, y0, y1, h - 0.05, h, top, 'marble')
    for i in range(n): x = x0 + (x1 - x0) * (i + 0.5) / n; k.stool(x, y0 - 0.12 if side < 0 else y1 + 0.12, 0.68, stool)
    k.ball(x0 + (x1 - x0) * 0.3, (y0 + y1) / 2, h + 0.02, 0.17, 0.17, 0.06, 0xf4f2ec, 'g'); [k.ball(x0 + (x1 - x0) * 0.3 + 0.07 * math.cos(i * 1.6), (y0 + y1) / 2 + 0.07 * math.sin(i * 1.6), h + 0.09, 0.045, 0.045, 0.043, (0xe8762a, 0xd23b2e, 0x9ab83a, 0xe8b02a)[i]) for i in range(4)]
def tv(k, x, y, rz=0, w=1.5, c=0x8a6a4a, z=0.72, box=True, pic=0x3a6a9a):      # 电视和电视柜，正面朝 −y
    with k.at(x, y, 0, rz):
        if box:
            k.box(-w * 0.72, w * 0.72, -0.42, 0, 0.12, 0.46, c, 'w'); [k.box(-w * 0.72 + 0.01 + i * w * 0.48, -w * 0.72 + (i + 1) * w * 0.48 - 0.01, -0.432, -0.42, 0.14, 0.44, mul(c, 1.12), 'w') for i in range(3)]
            k.goods(-w * 0.68, -w * 0.4, -0.3, -0.1, 0.46, 0.2, 'book', BOOK); k.box(w * 0.4, w * 0.62, -0.3, -0.1, 0.46, 0.52, 0x1a1a1c, 'g')
        hh = w * 0.56; k.box(-w / 2, w / 2, -0.06, -0.02, z, z + hh, 0x0a0a0c, 'g'); k.box(-w / 2 + 0.02, w / 2 - 0.02, -0.064, -0.06, z + 0.02, z + hh - 0.02, pic, 'e1.1')
        k.box(-w / 2 + 0.02, w / 2 - 0.02, -0.066, -0.064, z + 0.02, z + hh * 0.36, 0xd89a5a, 'e1.1'); k.disc(w * 0.16, -0.07, z + hh * 0.5, hh * 0.13, 0xffd890, 'e1.8', 0.003); k.lamp(0, -0.14, z + hh / 2, w, hh, 10, 0xa8c8e8, (-math.pi / 2, 0, 0))
def lampf(k, x, y, h=1.6, c=0xffd8a0, power=30, col=0x222222):
    k.cyl(x, y, 0, 0.025, 0.14, col); k.rod((x, y, 0), (x, y, h - 0.1), 0.012, col); k.cyl(x, y, h - 0.12, h + 0.16, 0.2, c, 'e2.2', 20, 0.15); k.lamp(x, y, h + 0.2, 0.3, 0.3, power * 0.6, c, (math.pi, 0, 0)); k.lamp(x, y, h - 0.15, 0.3, 0.3, power, c)
def rug(k, x0, x1, y0, y1, c, b=None): k.box(x0, x1, y0, y1, 0, 0.012, c, 'carpet'); k.box(x0 + 0.12, x1 - 0.12, y0 + 0.12, y1 - 0.12, 0.012, 0.014, b or mul(c, 0.8), 'carpet'); k.box(x0 + 0.2, x1 - 0.2, y0 + 0.2, y1 - 0.2, 0.014, 0.016, c, 'carpet')
def cush(k, x, y, z, c, rz=0, s=0.42):
    with k.at(x, y, z, rz): k.ball(0, 0, s / 2, s / 2, 0.075, s / 2, c, 'm', 14, 8)
def lsofa(k, x, y, w, l, c=0x6a6f76, side=1, rz=0):      # L 形沙发：长边背靠 +y，side 一侧往前伸 l
    with k.at(x, y, 0, rz):
        a, b = -w / 2, w / 2; k.box(a + 0.012, b - 0.012, -0.438, 0.438, 0.075, 0.27, mul(c, 0.8)); n = max(2, round(w / 0.85))
        for i in range(n): u, v = a + 0.18 + (w - 0.36) * i / n, a + 0.18 + (w - 0.36) * (i + 1) / n; k.box(u + 0.008, v - 0.008, -0.45, 0.2, 0.27, 0.43, c); k.box(u + 0.01, v - 0.01, 0.12, 0.34, 0.42, 0.78, mul(c, 1.05))
        k.box(a, b, 0.33, 0.45, 0.07, 0.72, mul(c, 0.9)); q0, q1 = (b - 1.0, b) if side > 0 else (a, a + 1.0)
        k.box(q0 + 0.012, q1 - 0.012, -l + 0.02, -0.438, 0.075, 0.27, mul(c, 0.8)); k.box(q0 + 0.01, q1 - 0.01, -l + 0.01, -0.46, 0.27, 0.43, c)
        e = a - 0.008 if side > 0 else b - 0.162; k.box(e, e + 0.17, -0.458, 0.458, 0.065, 0.58, mul(c, 0.95)); e = b - 0.162 if side > 0 else a - 0.008; k.box(e, e + 0.17, -0.4, 0.458, 0.065, 0.728, mul(c, 0.95))
        k.solid_ = True
def arms(k, x, y, rz=0, w=1.1, c=0x3a3d42):      # 枪柜：玻璃门，里面有灯
    with k.at(x, y, 0, rz):
        k.box(-w / 2, w / 2, -0.03, 0, 0.05, 1.95, 0x2a2a2c); k.box(-w / 2, -w / 2 + 0.04, -0.4, 0, 0.05, 1.95, c, 'g'); k.box(w / 2 - 0.04, w / 2, -0.4, 0, 0.05, 1.95, c, 'g'); k.box(-w / 2, w / 2, -0.4, 0, 0.05, 0.42, c, 'g'); k.box(-w / 2, w / 2, -0.4, 0, 1.9, 1.95, c, 'g')
        k.box(-w / 2 + 0.05, w / 2 - 0.05, -0.3, -0.27, 1.885, 1.9, 0xfff2dc, 'e6'); k.lamp(0, -0.28, 1.87, w * 0.8, 0.06, 9, 0xfff0d8)
        for i, n in enumerate(('rifle', 'shotgun', 'smg')): k.gun(-0.1, -0.09, 1.55 - i * 0.36, n, 0.0, sc=0.9)
        for i in range(4): k.box(-w / 2 + 0.1 + i * 0.22, -w / 2 + 0.28 + i * 0.22, -0.3, -0.1, 0.42, 0.52, (0x4a5a3a, 0x8a6a3a, 0x3a3a3e, 0x6a3a2a)[i])
        k.pane((-w / 2 + 0.04, -0.39, 0.42), (w / 2 - 0.04, -0.39, 0.42), (w / 2 - 0.04, -0.39, 1.9), (-w / 2 + 0.04, -0.39, 1.9)); k.box(-0.01, 0.01, -0.41, -0.385, 0.42, 1.9, 0xb8bcc0, 's')
def flame(k, x, y, z, h, r):      # 一条火舌：下面宽、往上收尖，左右扭着；从黄到橙到红一段一段的
    R = k.R; ph, tw = R.uniform(0, 6.28), R.uniform(0.018, 0.034); T = [0, 0.1, 0.24, 0.4, 0.56, 0.72, 0.87, 1.0]; ring = []
    for t in T:
        a = r * (0.72 + 1.5 * t - 2.6 * t * t + 0.4 * t ** 3) if t < 0.99 else 0.0015; cx = x + tw * math.sin(ph + t * 4.4) * (0.25 + 1.5 * t)
        ring.append([(cx + a * math.cos(j * math.pi / 3), y + a * 0.55 * math.sin(j * math.pi / 3), z + h * t) for j in range(6)])
    for i, (c, g) in enumerate(((0xffd888, 3), (0xffcc66, 2.6), (0xffb040, 2.2), (0xffa030, 1.9), (0xff8a22, 1.6), (0xff7018, 1.3), (0xe85010, 1))):
        k.add(ring[i] + ring[i + 1], [(j, (j + 1) % 6, 6 + (j + 1) % 6, 6 + j) for j in range(6)], c, 'e%g' % g)
def fire(k, x, y, w=1.6, c=0x3a3a3c, H=3.0, cls='marble', chim=True, rz=0):
    with k.at(x, y, 0, rz):
        k.box(-w / 2, w / 2, -0.32, 0, 0, 0.42, c, cls); k.box(-w / 2, -w / 2 + 0.28, -0.32, 0, 0.42, 1.12, c, cls); k.box(w / 2 - 0.28, w / 2, -0.32, 0, 0.42, 1.12, c, cls); k.box(-w / 2, w / 2, -0.32, 0, 1.12, H if chim else 1.24, c, cls)
        k.box(-w / 2 + 0.28, w / 2 - 0.28, -0.05, 0, 0.42, 1.12, 0x0e0e10); R = k.R
        k.box(-w / 2 + 0.34, w / 2 - 0.34, -0.25, -0.08, 0.42, 0.435, 0xff4a12, 'e0.9'); n = round((w - 0.6) / 0.36)      # 炭火、木柴
        for i in range(n): q = (i + 0.5) / n * (w - 0.8) - (w - 0.8) / 2; k.rod((q - 0.24, -0.11 - 0.05 * (i % 2), 0.47), (q + 0.24, -0.21 + 0.05 * (i % 2), 0.48), 0.036, 0x2a1a12); k.rod((q - 0.2, -0.2, 0.535), (q + 0.16, -0.12, 0.55), 0.03, 0x3a2416)
        for i in range(int((w - 0.56) / 0.105)): flame(k, (i + 0.5) / int((w - 0.56) / 0.105) * (w - 0.8) - (w - 0.8) / 2 + R.uniform(-0.025, 0.025), -0.13 - 0.05 * (i % 2), 0.46, R.uniform(0.2, 0.36) * (1.25 if i % 3 == 1 else 0.9), R.uniform(0.034, 0.05))
        k.lamp(0, -0.4, 0.75, w * 0.6, 0.4, 26, 0xff9a4a, (-math.pi / 2, 0, 0))
def down(k, W, H, D, nx, ny, power=30, c=0xfff0dd, m=0.8):
    for i in range(nx):
        for j in range(ny): k.spot(m + (W - 2 * m) * (i / max(1, nx - 1)), m + (D - 2 * m) * (j / max(1, ny - 1)), H, power, c)
def dine(k, x, y, w, d, n, c=0x6a4024, ch=0x3a3a3c, rz=0, cls='w'):
    with k.at(x, y, 0, rz):
        k.box(-w / 2, w / 2, -d / 2, d / 2, 0.71, 0.75, c, cls); [k.box(a * (w / 2 - 0.35) - 0.04, a * (w / 2 - 0.35) + 0.04, -d / 2 + 0.1, d / 2 - 0.1, 0, 0.71, mul(c, 0.7), cls) for a in (-1, 1)]
        for i in range(n):
            for q in (-1, 1):
                with k.at(-w / 2 + w * (i + 0.5) / n, q * (d / 2 + 0.16), 0, 0 if q > 0 else 180): k.box(-0.22, 0.22, -0.22, 0.2, 0.42, 0.48, ch); k.box(-0.22, 0.22, 0.17, 0.22, 0.48, 0.88, ch); [k.rod((a, b, 0), (a, b, 0.42), 0.014, 0x2a2a2c) for a in (-0.18, 0.18) for b in (-0.18, 0.18)]
        k.cyl(0, 0, 0.75, 0.95, 0.06, 0xe8e4da, 'g'); [k.ball(k.R.uniform(-0.1, 0.1), k.R.uniform(-0.1, 0.1), k.R.uniform(1.0, 1.18), 0.045, 0.045, 0.04, k.pal([0xf2c0c8, 0xf6e8e0, 0xe87a8a, 0xf2d27a])) for _ in range(9)]
def bath(k, x, y, rz=0, w=0.8, c=0xf0ece4): door(k, x, y, rz, c, w, 2.05, mul(c, 0.94), 'm')
def itree(k, x, y, z, h, c=0x3a6a2e, bark=0x6a523c):      # 室内的树：树干分叉，叶子一簇一簇长在枝头
    R = k.R; V = lambda *a: np.array(a, float); P = [V(x, y, z), V(x + 0.05, y - 0.03, z + h * 0.3), V(x - 0.03, y + 0.04, z + h * 0.52)]; T = []
    k.rod(P[0], P[1] + (P[1] - P[0]) * 0.01, 0.055, bark, 'm', 8); k.rod(P[1], P[2], 0.046, bark, 'm', 8)
    for i in range(8):
        a, e, L = i * 2.4 + R.uniform(-0.3, 0.3), R.uniform(0.3, 1.25), h * R.uniform(0.2, 0.32); p = P[2] if i > 2 else P[1] + (P[2] - P[1]) * R.uniform(0.5, 0.95)
        q = p + V(math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)) * L; m = (p + q) / 2 + V(0, 0, 0.05); k.rod(p, m, 0.024, bark, 'm', 6); k.rod(m, q, 0.014, bark, 'm', 5); T += [m + (q - m) * t for t in (0.15, 0.6, 1)]
    for p in T:
        for i in range(8):
            a, e, L = R.uniform(0, 6.28), R.uniform(-0.5, 1.2), R.uniform(0.17, 0.3); q = p + V(math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)) * L; u = V(-math.sin(a), math.cos(a), 0) * L * 0.24; m = (p + q) / 2 + V(0, 0, L * 0.13)
            k.add([p, m + u, q - V(0, 0, L * 0.18), m - u], [(0, 1, 2, 3)], mul(c, R.uniform(0.6, 1.5)))
def big_art(k, x, y, z, w, h, P, rz=0, fr=0x1a1a1c):      # 大幅抽象画：色块叠着
    with k.at(x, y, 0, rz):
        k.box(-w / 2, w / 2, -0.04, 0, z - h / 2, z + h / 2, fr); k.box(-w / 2 + 0.02, w / 2 - 0.02, -0.045, -0.04, z - h / 2 + 0.02, z + h / 2 - 0.02, P[0]); R = k.R
        for i in range(7):
            a, b = sorted((R.uniform(-w / 2 + 0.03, w / 2 - 0.03), R.uniform(-w / 2 + 0.03, w / 2 - 0.03))); e, f = sorted((R.uniform(z - h / 2 + 0.03, z + h / 2 - 0.03), R.uniform(z - h / 2 + 0.03, z + h / 2 - 0.03)))
            if b - a > 0.08 and f - e > 0.06: k.box(a, b, -0.047 - i * 0.0012, -0.045, e, f, P[1 + i % (len(P) - 1)])

# ---------- 七个家 ----------
def h_studio(k, W, H, D):      # 老城单间：小，但什么都有
    wall = 0xe2d8c4; k.shell(W, H, D, (wall, 'plaster'), (0x9a7048, 'plank'), (0xf2eee4, 'm'), None, (0xa85f48, 'brick')); k.skirt(W, D, 0xeee8dc)
    win(k, W, H, [[1.0, 3.2, 0.75, 2.4, 3, [1.75]], [4.2, 6.2, 0.75, 2.4, 3, [1.75]]], wall, 0xf0ece4, cur=0xb8a078)
    bed(k, 1.35, D - 1.12, 0, 1.45, 0x7a8f7a); night(k, 2.45, D - 0.28); k.frame(1.35, 1.85, 1.0, 0.7, D)
    with k.at(0, 2.6, 0, 90): ward(k, -0.85, 0.85, 0, 0.58, 2.2, 0x8a6a48, 3, cls='w')
    kit_(k, 3.15, 5.75, D, 0x5a7a80, 0xd8d0c0, H=H); door(k, 6.55, D, 0, 0x7a4a34)
    k.sofa(4.05, 2.35, 1.75, 90, 0xb0683a, 0.85); cush(k, 4.0, 1.75, 0.45, 0xe8d8a8, 100); tv(k, W, 2.35, -90, 1.2, 0x8a5a34); rug(k, 4.55, 6.3, 1.45, 3.3, 0xb8a084, 0x8a4a3a); k.table(5.35, 2.35, 0.55, 0.95, 0.4, 0x8a5a34)
    k.rtable(2.1, 1.0, 0.42, 0.74, 0xb88a58); k.chair(1.45, 1.0, 90, 0x8a5a34); k.chair(2.75, 1.0, -90, 0x8a5a34); k.cyl(2.1, 1.0, 0.74, 0.86, 0.04, 0xf4f2ec, 'g'); k.pendant(2.1, 1.0, 1.9, H, 0.2, 0xd8a03a, 34)
    k.plant(6.75, 0.55, 1.5); lampf(k, 3.45, 3.55, 1.55, power=22); k.cyl(5.0, 3.6, H - 0.1, H, 0.22, 0xfff0d8, 'e3.6', 24); k.lamp(5.0, 3.6, H - 0.13, 0.4, 0.4, 62, 0xffe8c8); k.lamp(1.9, 4.2, H - 0.05, 0.4, 0.4, 24, 0xffe8c8)
    with k.at(W, 4.4, 0, -90): k.shelf(-0.5, 0.5, -0.28, 0, 1.9, 5, 0x7a5432, 'book', BOOK)
def h_beach(k, W, H, D):      # 海滨公寓：白墙浅木，整面落地窗对着海
    wall = 0xeef0ee; k.shell(W, H, D, (wall, 'plaster'), (0xc8a880, 'plank'), (0xf8f8f4, 'm'), None, (0x8ab4c0, 'plaster')); k.skirt(W, D, 0xf8f6f0)
    win(k, W, H, [[0.7, 5.6, 0, 2.65, 4, None], [6.4, 9.2, 0, 2.65, 2, None]], wall, 0xf4f4f2, cur=0xe8e4d8)
    lsofa(k, 3.2, 3.6, 3.2, 1.75, 0xe4ddd0, -1); [cush(k, x, 3.72, 0.44, c, r) for x, c, r in ((2.1, 0x3a7a90, 8), (3.4, 0xe8a05a, -6), (4.3, 0x3a7a90, 5))]; rug(k, 1.9, 4.9, 1.1, 3.1, 0xd8ccb4, 0x5a94a4); k.table(3.4, 2.0, 1.2, 0.65, 0.38, 0xc8a070); k.goods(3.1, 3.5, 1.85, 2.1, 0.38, 0.05, 'fold', PACK)
    with k.at(0, 2.3, 0, 90): k.box(-1.0, 1.0, -0.36, 0, 0.1, 0.5, 0xc8a070, 'w'); k.box(-0.72, 0.72, -0.06, -0.02, 0.8, 1.62, 0x0a0a0c, 'g'); k.box(-0.7, 0.7, -0.064, -0.06, 0.82, 1.6, 0x4a9ab8, 'e1.1'); k.box(-0.7, 0.7, -0.066, -0.064, 0.82, 1.05, 0xe8d8a8, 'e1.1')
    island(k, 1.5, 4.0, 4.75, 5.55, 0x7aa4b0, 0xf2f0ea, 3, side=-1); kit_(k, 0.7, 4.9, D, 0xf0eee6, 0xd8d8d2, H=H); [k.pendant(x, 5.15, 1.95, H, 0.16, 0xf0ece0, 30) for x in (2.1, 3.4)]
    k.box(5.55, 5.67, 3.4, D, 0, H, wall, 'plaster'); k.box(5.5, 5.72, 3.36, 3.44, 0, H, 0xc8a070, 'w')      # 半截隔墙，后面是卧室
    bed(k, 7.75, D - 1.12, 0, 1.8, 0x6a9aac, 0xc8a070, 0xf6f4ee); night(k, 6.45, D - 0.28, 0, 0xc8a070); night(k, 9.05, D - 0.28, 0, 0xc8a070)
    big_art(k, 7.75, D, 1.85, 1.7, 0.8, [0xe8dcc4, 0x3a7a90, 0x8ac0cc, 0xe8a05a, 0xf4ece0]); big_art(k, 5.67, 4.9, 1.65, 1.0, 1.3, [0xf4ece0, 0xe8a05a, 0x3a7a90, 0xd8ccb4], 90, 0xc8a070)
    with k.at(W, 3.6, 0, -90): ward(k, -1.1, 1.1, 0, 0.6, 2.35, 0xf2f0ea, 4)
    # 冲浪板靠在墙上、藤椅、绿植
    with k.at(5.52, 4.6, 0, -90):
        V = [(0.29 * math.sin(math.pi * (i / 15) ** 0.8), z) for i, z in enumerate(np.linspace(0.05, 2.3, 16))]
        for i in range(15): (a, z0), (b, z1) = V[i], V[i + 1]; k.add([(-a, -0.06, z0), (a, -0.06, z0), (b, -0.06, z1), (-b, -0.06, z1)], [(0, 1, 2, 3)], 0xf2e8d0 if 5 < i < 8 else (0xe8704a if i % 5 else 0xf2e8d0), 'g')
    k.plant(5.15, 0.75, 1.9, 0xe8e4da, 0x3a6a34, 0.55); k.plant(9.0, 0.6, 1.3); k.chair(6.9, 1.5, 200, 0xc8a070); down(k, W, H, D, 4, 3, 26); lampf(k, 0.45, 4.0, 1.6, power=20); door(k, W, 1.55, -90, 0xf4f2ec, fr=0xc8a070)
def h_loft(k, W, H, D):      # 旧仓库改的 Loft：红砖、钢窗、水泥地、台球桌
    k.shell(W, H, D, (0xa05a44, 'brick'), (0x5e5b56, 'plaster'), (0x4a4642, 'panelw'), None, None, (0x565a5e, 'plaster')); br = 0xa05a44
    win(k, W, H, [[0.6, 3.6, 0.7, 3.9, 5, [1.5, 2.3, 3.1]], [4.5, 7.5, 0.7, 3.9, 5, [1.5, 2.3, 3.1]], [8.4, 11.4, 0.7, 3.9, 5, [1.5, 2.3, 3.1]]], br, 0x1e2022, 'brick', 0.3, 0x7a7670)
    for y in (2.1, 4.4, 6.7): k.box(0, W, y - 0.1, y + 0.1, H - 0.42, H - 0.12, 0x2e3032); k.box(0, W, y - 0.16, y + 0.16, H - 0.12, H - 0.09, 0x2e3032); k.box(0, W, y - 0.16, y + 0.16, H - 0.45, H - 0.42, 0x2e3032)
    for x in (4.05, 7.95): k.box(x - 0.12, x + 0.12, 4.3, 4.5, 0, H - 0.45, 0x2e3032)
    k.rod((0.0, 5.6, H - 0.72), (W, 5.6, H - 0.72), 0.2, 0xb0b4b6, 's', 14); [k.box(x - 0.18, x + 0.18, 5.5, 5.7, H - 0.98, H - 0.9, 0x6a6e70, 's') for x in (2.5, 6, 9.5)]
    lsofa(k, 2.7, 4.2, 3.6, 2.2, 0x6a3f28, -1); [cush(k, x, 4.3, 0.44, c, r) for x, c, r in ((1.7, 0xc8b48a, 8), (3.6, 0x3a3a3e, -6))]; rug(k, 1.2, 4.3, 1.3, 3.6, 0x7a3a32, 0xb89a6a); k.box(2.2, 3.5, 2.0, 2.8, 0.18, 0.3, 0x5a4230, 'w'); [k.box(a, a + 0.1, 2.1, 2.7, 0, 0.18, 0x1a1a1c) for a in (2.35, 3.25)]; k.goods(2.4, 2.9, 2.2, 2.5, 0.3, 0.05, 'fold', PACK)
    tv(k, 0, 2.5, 90, 1.9, 0x5a4230, 0.85)
    # 台球桌
    x, y = 6.0, 2.3; k.box(x - 1.3, x + 1.3, y - 0.72, y + 0.72, 0.62, 0.82, 0x4a2e1c, 'w'); k.box(x - 1.18, x + 1.18, y - 0.6, y + 0.6, 0.82, 0.825, 0x1f6a4a, 'carpet'); [k.box(a, b, c, d, 0.8, 0.87, 0x5a3822, 'w') for a, b, c, d in ((x - 1.32, x + 1.32, y - 0.74, y - 0.62), (x - 1.32, x + 1.32, y + 0.62, y + 0.74), (x - 1.32, x - 1.2, y - 0.74, y + 0.74), (x + 1.2, x + 1.32, y - 0.74, y + 0.74))]
    [k.box(x + a - 0.09, x + a + 0.09, y + b - 0.09, y + b + 0.09, 0, 0.62, 0x4a2e1c, 'w') for a in (-1.12, 1.12) for b in (-0.55, 0.55)]; [k.ball(x + 0.55 + i * 0.05 * 0.9, y + (j - i / 2) * 0.054, 0.853, 0.027, 0.027, 0.027, (0xe8b02a, 0x2a4aa8, 0xc8302a, 0x5a2a7a, 0xe8702a, 0x1f7a4a)[(i * 3 + j) % 6], 'g') for i in range(5) for j in range(i + 1)]; k.ball(x - 0.6, y + 0.1, 0.853, 0.027, 0.027, 0.027, 0xf8f6f0, 'g'); k.rod((x - 1.25, y + 0.32, 0.9), (x - 0.65, y + 0.12, 0.86), 0.009, 0xc8a070)
    for a in (-0.7, 0.7): k.rod((x + a, y, 2.0), (x + a, y, H - 0.42), 0.006, 0x1a1a1c); k.cyl(x + a, y, 1.85, 2.02, 0.26, 0x1f3a2e, 'm', 22, 0.06); k.ball(x + a, y, 1.9, 0.07, 0.07, 0.07, 0xffe0b0, 'e9'); k.lamp(x + a, y, 1.84, 0.35, 0.35, 48, 0xffdcac)
    island(k, 1.4, 4.2, 6.1, 6.95, 0x3a3a3c, 0x9a7048, 3, side=-1, stool=0x8a5a34); kit_(k, 0.4, 5.2, D, 0x2e3236, 0xb0aca4, H=3.2); [k.pendant(q, 6.5, 2.1, H - 0.42, 0.2, 0x1e1e20, 44) for q in (2.0, 3.6)]
    bed(k, 10.55, D - 1.12, 0, 1.8, 0x4a4e54, 0x3a2c22, 0xe8e4dc); night(k, 9.3, D - 0.28, 0, 0x3a2c22); k.box(7.9, 8.0, 5.6, D, 0, 2.7, 0x2e3032); [k.box(7.92, 7.98, 5.65 + i * 0.68, 6.25 + i * 0.68, 0.1, 2.6, 0x8a8e90, 'g') for i in range(4)]
    big_art(k, 10.4, D, 2.4, 2.2, 1.3, [0xe8e0d0, 0x1a1a1c, 0xc8402a, 0xe8b02a, 0x2a5a7a])
    with k.at(W, 5.6, 0, -90): ward(k, -1.3, 0.7, 0, 0.62, 2.5, 0x4a4e52, 3, cls='m')
    with k.at(W, 2.9, 0, -90): k.shelf(-0.9, 0.9, -0.34, 0, 2.4, 6, 0x2a2a2c, 'book', BOOK)
    # 沙袋、大绿植、霓虹
    k.rod((9.2, 3.0, 1.95), (9.2, 3.0, H - 0.42), 0.012, 0x8a8a8c, 's'); k.cyl(9.2, 3.0, 0.75, 1.9, 0.19, 0x7a2a22, 'g', 20); k.cyl(9.2, 3.0, 1.2, 1.35, 0.193, 0xe8e0d0, 'g', 20)
    with k.at(0, 6.1, 0, 90):
        for a, b in (((-0.6, 2.3), (0.0, 2.9)), ((0.0, 2.9), (0.6, 2.3)), ((-0.75, 2.2), (0.75, 2.2))): k.rod((a[0], -0.05, a[1]), (b[0], -0.05, b[1]), 0.016, 0xff5a7a, 'e8')
        k.lamp(0, -0.12, 2.5, 1.2, 0.5, 16, 0xff5a7a, (-math.pi / 2, 0, 0))
    k.plant(0.7, 0.75, 2.2, 0x3a3a3c, 0x2f5a2a, 0.65); k.plant(7.55, 0.8, 1.6, 0x9a5a3a); arms(k, 6.8, D, 0); door(k, 5.75, D, 0, 0x5a5e62, 0.95, 2.2, 0x2e3032, 'm')
    lampf(k, 4.75, 4.6, 1.7, power=26); [k.spot(q, 3.2, H, 60, 0xffe2b8) for q in (2.6, 9.8)]; [k.lamp(q, 7.0, H - 0.5, 0.4, 0.4, 40, 0xffe2b8) for q in (6.6, 10.2)]
def h_house(k, W, H, D):      # 住宅区的小楼：客厅连厨房，有壁炉
    wall = 0xd6dccf; k.shell(W, H, D, (wall, 'plaster'), (0xa87a4e, 'plank'), (0xf6f4ee, 'm'), None, (0x7f9488, 'plaster')); k.skirt(W, D, 0xf6f4ec, 0.14); k.box(0, W, D - 0.035, D, H - 0.1, H, 0xf6f4ec); k.box(0, 0.035, 0, D, H - 0.1, H, 0xf6f4ec); k.box(W - 0.035, W, 0, D, H - 0.1, H, 0xf6f4ec)
    win(k, W, H, [[0.9, 2.9, 0.65, 2.25, 2, [1.45]], [3.4, 5.4, 0.65, 2.25, 2, [1.45]], [7.0, 8.9, 0.65, 2.25, 2, [1.45]]], wall, 0xf8f6f0, cur=0xe8e0cc)
    fire(k, 0, 3.0, 1.7, 0xc8c0b0, H, 'brick', True, 90); big_art(k, 0.32, 3.0, 1.75, 1.0, 0.7, [0xf0e8d8, 0x7f9488, 0xc88a4a, 0x3a5a6a], 90, 0xb08a4a)
    k.sofa(2.85, 4.55, 2.3, 0, 0x5a7084); [cush(k, x, 4.62, 0.44, c, r) for x, c, r in ((2.1, 0xe8c87a, 8), (3.55, 0xd8d2c0, -8))]; k.sofa(4.35, 2.6, 1.3, 90 + 180, 0xb8a88a, 0.85); rug(k, 1.2, 3.8, 1.7, 3.9, 0xc8bca4, 0x5a7084); k.table(2.5, 2.8, 1.15, 0.65, 0.42, 0x9a6a40); k.goods(2.1, 2.6, 2.65, 2.9, 0.42, 0.05, 'fold', PACK); lampf(k, 4.25, 4.6, 1.6, power=26); k.plant(0.55, 0.65, 1.5)
    kit_(k, 5.2, 8.9, D, 0xf0ece0, 0x8a9490, H=H); island(k, 5.7, 7.9, 4.75, 5.5, 0x7f9488, 0xf0ece0, 3, side=-1); [k.pendant(x, 5.1, 1.85, H, 0.17, 0xc8a060, 30) for x in (6.2, 7.4)]
    dine(k, 7.4, 2.2, 1.7, 0.9, 2, 0x9a6a40, 0x7f9488); k.pendant(7.4, 2.2, 1.75, H, 0.26, 0xf0ece0, 45)
    bed(k, 2.6, D - 1.12, 0, 1.6, 0x7f94a4, 0x8a5a34); night(k, 1.45, D - 0.28, 0, 0x8a5a34); k.box(1.62, 4.6, 5.02, 5.12, 0, 1.25, wall, 'plaster'); k.box(1.59, 4.63, 4.99, 5.15, 1.25, 1.29, 0x9a6a40, 'w'); k.goods(1.8, 3.4, 5.02, 5.12, 1.29, 0.2, 'book', BOOK)
    with k.at(0, 6.2, 0, 90): ward(k, -0.85, 0.85, 0, 0.58, 2.2, 0xf4f0e6, 3)
    k.frame(3.9, 1.7, 0.5, 0.6, D); door(k, W, 3.9, -90, 0x8a3a2e, fr=0xf8f6f0); k.box(W - 0.36, W, 1.2, 2.4, 0.1, 0.85, 0x9a6a40, 'w')
    k.cyl(2.6, 3.0, H - 0.1, H, 0.24, 0xfff0d8, 'e3.6', 24); k.lamp(2.6, 3.0, H - 0.13, 0.4, 0.4, 60, 0xffe8c8); down(k, W, H, D, 4, 2, 18, m=1.3)
def h_sky(k, W, H, D):      # 市中心高层：灰和胡桃木，三面通透的感觉
    wall = 0xd8d6d0; k.shell(W, H, D, (wall, 'plaster'), (0x6a5440, 'plank'), (0xf4f3ef, 'm'), (0x5a4634, 'panelw'), (0x8a8a88, 'marble')); k.skirt(W, D, 0x4a4a4c, 0.06)
    win(k, W, H, [[0.25, W - 0.25, 0, H - 0.12, 6, None]], wall, 0x1c1d20, depth=0.12, cur=0xb0aca4)
    lsofa(k, 3.3, 4.0, 3.4, 2.0, 0x74777c, 1); [cush(k, x, 4.1, 0.44, c, r) for x, c, r in ((2.2, 0xc88a3a, 8), (3.5, 0x2a2c30, -5))]; rug(k, 1.6, 4.9, 1.2, 3.5, 0xa8a49c, 0x5a5c60); k.box(2.2, 3.6, 2.0, 2.75, 0.3, 0.36, 0x1a1a1c, 'g'); [k.box(a, a + 0.05, 2.05, 2.7, 0, 0.3, 0xb8a070, 's') for a in (2.35, 3.4)]; k.goods(2.4, 2.9, 2.2, 2.5, 0.36, 0.05, 'fold', PACK)
    tv(k, 0, 2.6, 90, 1.9, 0x4a3626, 0.8); big_art(k, 3.3, D, 1.75, 2.0, 1.2, [0xe8e4da, 0x2a2c30, 0xc88a3a, 0x8a94a0, 0xb8b0a0])
    k.box(0.4, 5.3, D - 0.45, D, 0.1, 0.72, 0x4a3626, 'w'); k.goods(0.5, 1.6, D - 0.35, D - 0.12, 0.72, 0.3, 'bottle'); k.goods(4.4, 5.2, D - 0.35, D - 0.12, 0.72, 0.25, 'book', BOOK); k.box(0.45, 5.25, D - 0.05, D - 0.03, 0.735, 0.75, 0xffe0b0, 'e4')
    k.box(6.35, 6.5, 2.6, D, 0, H, 0x5a4634, 'panelw'); bed(k, 8.5, D - 1.12, 0, 1.9, 0x5a5e66, 0x3a3a3e, 0xeeece6, 1.0, 0.35); night(k, 7.2, D - 0.28, 0, 0x4a3626); night(k, 9.8, D - 0.28, 0, 0x4a3626)
    with k.at(W, 3.6, 0, -90): ward(k, -1.3, 1.3, 0, 0.62, 2.7, 0x5a4634, 5, cls='w')
    with k.at(6.35, 5.35, 0, -90): kit_(k, -1.6, 1.5, 0, 0x34373c, 0xe8e6e0, H=H, fridge=True)
    island(k, 3.3, 5.0, 5.25, 5.95, 0x4a3626, 0xe8e6e0, 2, side=-1, stool=0x2a2c30); k.pendant(3.75, 5.6, 1.95, H, 0.13, 0x1a1a1c, 26); k.pendant(4.55, 5.6, 1.95, H, 0.13, 0x1a1a1c, 26)
    k.plant(0.6, 0.8, 2.0, 0x2a2a2c, 0x2f5a2a, 0.55); k.plant(6.1, 0.7, 1.5, 0xe8e4da); k.officechair(8.3, 1.75, 180); k.table(8.3, 1.0, 1.6, 0.7, 0.74, 0x5a4634); k.monitor(8.1, 0.9, 0.74, 0.6, 180, 0xffffff, False); lampf(k, 0.5, 4.3, 1.7, power=24)
    down(k, W, H, D, 5, 3, 26); door(k, 5.75, D, 0, 0x2e3032, fr=0x4a3626, cls='m')
def h_pent(k, W, H, D):      # 顶层豪宅：大理石地、吧台、三角钢琴、壁炉
    wall = 0xe8e4da; k.shell(W, H, D, (wall, 'plaster'), (0xd2cabc, 'bigtile'), (0xf8f6f0, 'm'), (0xcfc6b6, 'marble'), (0x4a3828, 'panelw'), (0x4a3828, 'panelw'))
    win(k, W, H, [[0.2, W - 0.2, 0, H - 0.25, 9, None]], wall, 0x16171a, depth=0.12, cur=0xcfc4ae)
    k.box(0.3, W - 0.3, 0.9, D - 0.9, H - 0.18, H - 0.16, 0xf8f6f0); [k.box(a, b, c, d, H - 0.17, H - 0.15, 0xffdca8, 'e2.6') for a, b, c, d in ((0.3, W - 0.3, 0.82, 0.9), (0.3, W - 0.3, D - 0.9, D - 0.82))]; k.lamp(W / 2, 0.86, H - 0.14, W - 1, 0.1, 60, 0xffdca8, (math.pi, 0, 0)); k.lamp(W / 2, D - 0.86, H - 0.14, W - 1, 0.1, 60, 0xffdca8, (math.pi, 0, 0))
    # 客厅：两张长沙发对着、壁炉
    lsofa(k, 4.6, 5.0, 4.6, 2.5, 0xe6dfd0, -1); [cush(k, x, 5.12, 0.44, c, r) for x, c, r in ((3.0, 0xb89a5a, 8), (4.4, 0x3a4a54, -6), (5.8, 0xb89a5a, 6))]; k.sofa(4.9, 1.65, 2.6, 180, 0x3a4a54, 0.95); rug(k, 2.6, 7.2, 1.3, 4.4, 0xded6c6, 0xb89a5a); k.box(4.0, 5.8, 2.75, 3.65, 0.28, 0.36, 0x1c1c1e, 'marble'); k.box(4.2, 5.6, 2.9, 3.5, 0, 0.28, 0xb89a5a, 's'); k.cyl(5.3, 3.2, 0.36, 0.56, 0.07, 0xe8e4da, 'g'); k.goods(4.2, 4.7, 3.0, 3.3, 0.36, 0.05, 'fold', PACK)
    fire(k, 0, 3.2, 2.4, 0x2a2a2c, H, 'marble', True, 90); big_art(k, 0.33, 3.2, 2.3, 1.8, 1.2, [0xf0e8d8, 0xb89a5a, 0x2a3a4a, 0xc85a3a, 0xe8dcc0], 90, 0xb89a5a)
    # 吧台和酒架
    k.box(1.0, 4.6, D - 0.35, D, 0, 2.7, 0x3a2a1e, 'w'); [k.box(1.1, 4.5, D - 0.36, D - 0.34, z - 0.02, z, 0xffcf90, 'e5') for z in (1.15, 1.65, 2.15)]; [k.goods(1.12, 4.48, D - 0.55, D - 0.38, z, 0.36, 'bottle', DRINK) for z in (1.15, 1.65, 2.15)]; [k.box(1.0, 4.6, D - 0.58, D - 0.34, z - 0.045, z - 0.02, 0x3a2a1e, 'w') for z in (1.15, 1.65, 2.15)]; [k.lamp(2.8, D - 0.62, z + 0.3, 3.2, 0.1, 14, 0xffcf90, (-math.pi / 2, 0, 0)) for z in (1.15, 1.65)]
    k.box(1.0, 4.6, D - 2.1, D - 1.5, 0, 1.02, 0x3a2a1e, 'panelw'); k.box(0.92, 4.68, D - 2.22, D - 1.42, 1.02, 1.08, 0x1c1c1e, 'marble'); k.box(1.05, 4.55, D - 2.115, D - 2.1, 0.06, 0.1, 0xffcf90, 'e4'); [k.stool(1.5 + i * 0.87, D - 2.55, 0.74, 0xb89a5a) for i in range(4)]; [k.pendant(1.6 + i * 1.2, D - 1.8, 2.05, H, 0.13, 0xb89a5a, 28) for i in range(3)]
    # 餐厅
    dine(k, 8.9, 6.9, 2.9, 1.15, 4, 0x2a2420, 0xe0d8c8, cls='w'); [k.ball(8.9 + a * 0.55, 6.9, 2.15 + (0.12 if a % 2 else 0), 0.14, 0.14, 0.14, 0xfff0d0, 'e5', 18, 12) for a in range(-2, 3)]; [k.rod((8.9 + a * 0.55, 6.9, 2.28), (8.9 + a * 0.55, 6.9, H), 0.004, 0xb89a5a) for a in range(-2, 3)]; k.lamp(8.9, 6.9, 1.98, 2.6, 0.3, 110, 0xffe6c0)
    kit_(k, 6.6, 11.0, D, 0x3a3c40, 0xe8e4da, H=H)
    # 钢琴
    x, y = 9.0, 2.1; P = [(-0.75, -0.75), (0.75, -0.75), (0.75, 0.05), (0.62, 0.4), (0.25, 0.62), (0.1, 1.05), (-0.25, 1.25), (-0.6, 1.15), (-0.75, 0.8)]; n = len(P)
    for z0, z1, c, g in ((0.68, 0.98, 0x0c0c0e, 1.0),): k.add([(x + a * g, y + b * g, z) for z in (z0, z1) for a, b in P], [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], c, 'g')
    k.add([(x + a * 1.0 - (0.0 if a < 0 else 0), y + b, 1.0 + (a + 0.75) * 0.62) for a, b in P] + [(x + a, y + b, 1.025 + (a + 0.75) * 0.62) for a, b in P], [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], 0x0c0c0e, 'g'); k.rod((x + 0.55, y + 0.3, 0.98), (x + 0.45, y + 0.3, 1.7), 0.01, 0xb89a5a, 's')
    k.box(x - 0.72, x + 0.72, y - 0.95, y - 0.72, 0.66, 0.74, 0x0c0c0e, 'g'); k.box(x - 0.66, x + 0.66, y - 0.93, y - 0.77, 0.74, 0.755, 0xf8f6f0, 'g'); [k.box(x - 0.64 + i * 0.053, x - 0.615 + i * 0.053, y - 0.86, y - 0.77, 0.755, 0.765, 0x0c0c0e) for i in range(25) if i % 7 not in (2, 6)]; [k.cyl(x + a, y + b, 0, 0.68, 0.045, 0x0c0c0e, 'g') for a, b in ((-0.6, -0.6), (0.6, -0.6), (-0.4, 0.9))]; k.box(x - 0.4, x + 0.4, y - 1.55, y - 1.2, 0.42, 0.5, 0x2a2a2c); [k.box(x + a - 0.02, x + a + 0.02, y - 1.4, y - 1.36, 0, 0.42, 0x0c0c0e) for a in (-0.35, 0.35)]
    # 卧室：胡桃木格栅后面
    [k.box(11.3, 11.42, 0.9 + i * 0.22, 0.98 + i * 0.22, 0, H - 0.2, 0x4a3828, 'w') for i in range(14)]; k.box(11.3, 11.42, 5.2, D, 0, H, 0x4a3828, 'panelw')
    bed(k, 13.75, D - 1.12, 0, 2.1, 0x3a4a54, 0xb8a888, 0xf6f4ee, 1.1, 0.5); night(k, 12.3, D - 0.28, 0, 0x4a3828, 20); night(k, 15.2, D - 0.28, 0, 0x4a3828, 20); rug(k, 12.2, 15.3, 6.3, 8.2, 0xded6c6, 0x9a8a6a)
    with k.at(W, 4.7, 0, -90): ward(k, -1.8, 1.8, 0, 0.62, 2.9, 0x4a3828, 7, cls='w', handle=0xb89a5a)
    arms(k, 11.42, D - 3.9, 90); k.sofa(13.9, 1.5, 1.6, 180, 0xb8a888); k.plant(15.3, 0.8, 2.3, 0x1c1c1e, 0x2f5a2a, 0.65); k.plant(0.8, 0.8, 2.5, 0x1c1c1e, 0x2f5a2a, 0.7); k.plant(10.8, 0.7, 1.9, 0xe8e4da, 0x3a6a34, 0.55)
    door(k, 5.55, D, 0, 0x3a2a1e, 1.05, 2.4, 0xb89a5a); down(k, W, H, D, 7, 3, 34, m=1.4)
def h_villa(k, W, H, D):      # 山上别墅：清水混凝土、暖木、壁炉，窗外是泳池
    wall = 0xb8b5ae; k.shell(W, H, D, (wall, 'plaster'), (0xb08a5e, 'plank'), (0xb08a5e, 'panelw'), (0xb8b5ae, 'plaster'), (0x8f8a80, 'marble')); 
    win(k, W, H, [[0.3, 9.6, 0, H - 0.35, 6, None], [10.6, W - 0.3, 0, H - 0.35, 3, None]], wall, 0x1c1d20, depth=0.16, cur=0xd8d2c4)
    lsofa(k, 3.9, 4.4, 4.0, 2.4, 0xcfc8ba, -1); [cush(k, x, 4.5, 0.44, c, r) for x, c, r in ((2.6, 0x7a4a34, 8), (4.0, 0x4a5a4a, -6), (5.1, 0x7a4a34, 6))]; k.sofa(6.4, 2.4, 1.1, 270, 0x7a4a34, 0.85); rug(k, 2.2, 5.9, 1.3, 3.7, 0xd8d0c0, 0x8a7a64); k.box(3.3, 4.9, 2.1, 2.95, 0.12, 0.34, 0x5a4030, 'w'); k.goods(3.5, 4.0, 2.3, 2.6, 0.34, 0.05, 'fold', PACK); k.ball(4.5, 2.5, 0.36, 0.16, 0.16, 0.07, 0x3a3a3c, 'g')
    fire(k, 0, 2.8, 2.2, 0x4a4a4c, H, 'plaster', True, 90); [k.rod((0.05, 4.25 + (i % 5) * 0.13, 0.1 + (i // 5) * 0.12), (0.42, 4.25 + (i % 5) * 0.13, 0.1 + (i // 5) * 0.12), 0.055, k.pal([0x8a6a48, 0x7a5a3a, 0x9a7a54])) for i in range(40)]
    island(k, 2.6, 5.8, 6.2, 7.15, 0x5a4030, 0x3a3a3c, 4, side=-1, stool=0xc8a070); kit_(k, 0.8, 6.4, D, 0x5a4030, 0x3a3a3c, H=H, wood=True); [k.pendant(x, 6.7, 2.05, H, 0.15, 0x1a1a1c, 34) for x in (3.2, 4.2, 5.2)]
    dine(k, 8.2, 5.6, 2.6, 1.05, 3, 0x7a5638, 0x3a3a3c, 90); k.rod((8.2, 4.7, 1.95), (8.2, 6.5, 1.95), 0.03, 0xffe6c0, 'e6'); [k.rod((8.2, y, 1.97), (8.2, y, H), 0.004, 0x1a1a1c) for y in (4.8, 6.4)]; k.lamp(8.2, 5.6, 1.9, 0.2, 1.9, 80, 0xffe6c0)
    # 室内的树
    k.box(8.4, 9.8, 1.2, 2.6, 0, 0.4, 0x8f8a80, 'plaster'); k.box(8.5, 9.7, 1.3, 2.5, 0.4, 0.42, 0x3a2a1e, 'carpet'); itree(k, 9.0, 1.9, 0.4, 2.7)
    k.box(10.05, 10.2, 2.6, D, 0, H, 0xb08a5e, 'panelw'); big_art(k, 10.05, 4.6, 1.75, 1.5, 1.1, [0xf0e8d8, 0x7a4a34, 0x4a5a4a, 0xc8a060, 0x2a3a4a], -90)
    bed(k, 12.6, D - 1.12, 0, 2.0, 0x8a8272, 0x7a5638, 0xf4f1ea, 1.1, 0.3); night(k, 11.25, D - 0.28, 0, 0x7a5638, 20); night(k, 13.95, D - 0.28, 0, 0x7a5638, 20); rug(k, 11.2, 14.0, 5.9, 7.7, 0xd8d0c0, 0x8a7a64)
    with k.at(W, 4.6, 0, -90): ward(k, -1.6, 1.6, 0, 0.62, 2.7, 0x9a7650, 6, cls='w')
    arms(k, 10.2, 6.2, 90); k.sofa(12.4, 1.6, 1.7, 180, 0x8a8272); k.plant(14.0, 0.8, 1.9, 0x3a3a3c, 0x2f5a2a, 0.6); k.plant(0.8, 0.8, 1.9, 0x3a3a3c, 0x2f5a2a, 0.6); door(k, 7.6, D, 0, 0x4a3424, 1.1, 2.4, 0x2e2e30); k.box(8.5, 9.9, D - 0.4, D, 0.1, 0.85, 0x7a5638, 'w'); k.goods(8.6, 9.8, D - 0.32, D - 0.1, 0.85, 0.3, 'bottle')
    down(k, W, H, D, 6, 3, 34, m=1.3)

HOMES = {      # 名字: (函数, 宽, 高, 深, 站的地方)
    'h_studio': (h_studio, 7.2, 2.9, 6.2, {'in': [6.55, 5.35, 180], 'bed': [2.45, 4.7], 'ward': [1.1, 2.6], 'sofa': [4.75, 2.35]}),
    'h_beach': (h_beach, 9.8, 3.0, 7.0, {'in': [8.9, 1.55, 90], 'bed': [6.5, 5.2], 'ward': [8.7, 3.6], 'sofa': [3.2, 2.7]}),
    'h_loft': (h_loft, 12.0, 4.6, 8.6, {'in': [5.75, 7.7, 180], 'bed': [9.4, 6.9], 'ward': [10.9, 5.9], 'arms': [6.8, 7.7], 'sofa': [3.0, 3.2]}),
    'h_house': (h_house, 9.6, 2.8, 7.4, {'in': [8.7, 3.9, 90], 'bed': [3.8, 6.2], 'ward': [1.1, 6.2], 'sofa': [2.7, 3.7]}),
    'h_sky': (h_sky, 10.8, 3.2, 7.2, {'in': [5.75, 6.4, 180], 'bed': [7.2, 5.6], 'ward': [9.7, 3.6], 'sofa': [2.6, 3.1]}),
    'h_pent': (h_pent, 16.0, 3.8, 10.0, {'in': [5.55, 9.2, 180], 'bed': [12.3, 8.0], 'ward': [14.9, 4.7], 'arms': [12.3, 6.1], 'sofa': [5.2, 4.1]}),
    'h_villa': (h_villa, 14.6, 3.7, 9.4, {'in': [7.6, 8.6, 180], 'bed': [11.2, 7.4], 'ward': [13.5, 4.6], 'arms': [11.0, 6.2], 'sofa': [4.4, 3.5]}),
}

def one(name, out, spp):
    t0 = time.time(); fn, W, H, D, spot = HOMES[name]; k = Kit(list(HOMES).index(name) * 7 + 3); k.W = W; fn(k, W, H, D)
    PR = [(W * a, D * b) for b in (0.18, 0.5, 0.82) for a in (1 / 6, 0.5, 5 / 6)]
    GR = groups(k); Q = collect(k); T = BVHTree.FromPolygons([tuple(p) for q in Q for p in q['P']], [tuple(range(i, i + n)) for i, n in zip(np.cumsum([0] + [len(q['P']) for q in Q[:-1]]).tolist(), [len(q['P']) for q in Q])])
    eyes = []
    for x in np.arange(0.4, W - 0.2, 0.8):
        for y in np.arange(0.4, D - 0.2, 0.8):
            for z in (0.5, 1.1, 1.7, 2.4, H - 0.3):      # 眼睛在家具里面的不算
                h = T.find_nearest(Vector((x, y, z)))
                if h[0] is not None and h[3] > 0.12: eyes.append((x, y, z))
    v = visible(Q, eyes)
    for q, a in zip(Q, v): q['vis'] = bool(a)
    pg = Grp(); pg.id = 10 ** 9; pg.anc = None; pg.furn = False; pg.lo = pg.hi = np.zeros(3); pr = []
    for x, y in PR:
        z = 1.25
        for z in (1.25, 1.6, 2.0, 2.4):      # 量光的小方块别放进柜子里
            h = T.find_nearest(Vector((x, y, z)))
            if h[3] > 0.1: break
        c = np.array((x, y, z)); r = 0.02
        for ax in range(3):
            for sg in (1, -1):
                n = np.zeros(3); n[ax] = sg; u = np.roll(np.abs(n), 1); w = np.cross(n, u); P = np.array([c + n * r + (-u - w) * r, c + n * r + (u - w) * r, c + n * r + (u + w) * r, c + n * r + (-u + w) * r])
                pr.append(dict(P=P, n=n, c=(0.5, 0.5, 0.5), cls=0, glow=0, uv=None, g=pg, vis=True, s=-1))
    mesh.NMAX = 220; mesh.CLAMP = 5; mesh.DENOISE = mesh.clean; mesh.WIDE = True; bake(Q + pr, k, spp, ((0.75, 0.87, 1), 0.5)); corners([q for q in Q if q['vis'] and q['cls'] != 16])
    # 曝光：大面的亮度（颜色 × 光）按面积取中间值，对到和店铺差不多的亮度
    BB = [q for q in Q if q['vis'] and q['cls'] != 16 and q['big']]; lum = np.concatenate([(q['tex'] * np.array(q['c'])).mean(2).ravel() for q in BB]); wt = np.concatenate([np.full(q['tex'].shape[0] * q['tex'].shape[1], q['wh'][0] * q['wh'][1] / (q['tex'].shape[0] * q['tex'].shape[1])) for q in BB])
    o = np.argsort(lum); cw = np.cumsum(wt[o]) / wt.sum(); med = float(lum[o][np.searchsorted(cw, 0.5)]); avg = float((lum * wt).sum() / wt.sum()); scale = 0.36 / (med * 0.6 + avg * 0.4)
    probe = [[round(float(v) * scale, 3) for v in q['tex'].mean((0, 1))] for q in pr]
    LW = 512; wall = dict(nm=(4, 4)); lh = pack(BB + [wall], LW); lm = np.zeros((lh, LW, 3), np.uint8); side = np.array([probe[i * 6 + j] for i in range(9) for j in (0, 1, 2, 3)]).mean(0); x, y = wall['at']; lm[y:y + 4, x:x + 4] = np.cbrt(np.clip(side * 0.8 / LMAX, 0, 1)) * 255
    for q in BB: x, y = q['at']; m, n = q['tex'].shape[:2]; lm[y:y + m, x:x + n] = (np.cbrt(np.clip(q['tex'] * scale / LMAX, 0, 1)) * 255 + 0.5).astype(np.uint8); q['lat'] = q['at']
    S = [s for s in solids(k) if not (s[1] - s[0] > W - 0.5 and s[4] > H - 1.2)]
    meta = dict(n=name, W=W, H=H, D=D, lm=[LW, lh], wall=[(wall['at'][0] + 2) * 32, (wall['at'][1] + 2) * 32], probe=probe, spot=spot, win=k.wins, solid=S, dsolid=[], glass=[[[round(float(v), 3) for v in p] for p in c['V'][:4]] + [None if c['g'].anc is None else round(c['g'].anc, 3)] for c in k.comps if c['cls'] == 'glass'])
    arrs = {}
    for tag, L in (('r', Q), ('d', [])):
        e = emit(L, scale, 0); meta[tag] = dict(nv=len(e['pos']), ni=len(e['idx']), grp=[]); nb = next((i for i, l in enumerate(e['lit']) if l[3] == 0), len(e['lit'])); meta[tag]['nb'] = nb
        arrs[tag + '_pos'] = np.array(e['pos'], np.int16).ravel(); arrs[tag + '_anc'] = np.full(len(e['pos']), -32768, np.int16); arrs[tag + '_col'] = np.array(e['col'], np.uint8).ravel(); arrs[tag + '_lit'] = np.array(e['lit'], np.uint8).ravel()
        arrs[tag + '_uv'] = np.array(e['uv'][:nb], np.int16).ravel(); arrs[tag + '_lm'] = np.array(e['lm'][:nb], np.uint16).ravel(); arrs[tag + '_idx'] = np.array(e['idx'], np.uint32 if len(e['pos']) > 65535 else np.uint16)
    arrs['lm'] = lm.ravel(); p = os.path.join(out, name + '.bin'); save(p, meta, arrs)
    print(name, '面 %d → %d，三角形 %d，光照图 %d×%d，碰撞 %d，%d KB，%.0f 秒' % (len(Q), sum(q['vis'] for q in Q), meta['r']['ni'] // 3, LW, lh, len(S), os.path.getsize(p) // 1024, time.time() - t0), flush=True)

def shot(name, out, spp=10, view=None):
    # 预览：从屋角的高处看一眼，检查摆放
    fn, W, H, D, spot = HOMES[name]; bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; k = Kit(list(HOMES).index(name) * 7 + 3); k.W = W; fn(k, W, H, D); k.g.pop('glass', None); build(k)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.87, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.5; s.world = w
    from mathutils import Vector as V3
    r = s.render; r.engine = 'CYCLES'; r.threads_mode = 'FIXED'; r.threads = int(os.environ.get('THREADS', 2)); r.resolution_x, r.resolution_y = 768, 432; c = s.cycles; c.device = 'CPU'; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; s.view_settings.view_transform = 'Standard'; r.image_settings.file_format = 'PNG'
    for i, (e, t) in enumerate((((0.35, 0.45, H - 0.45), (W * 0.62, D * 0.75, 0.6)), ((W - 0.35, 0.45, H - 0.45), (W * 0.35, D * 0.8, 0.6)), ((W * 0.72, D - 0.35, H - 0.5), (W * 0.35, 0, 0.7)))):
        if view is not None and i not in view: continue
        cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); s.collection.objects.link(o); s.camera = o; o.location = e; o.rotation_euler = (V3(t) - V3(e)).to_track_quat('-Z', 'Y').to_euler(); cam.lens_unit = 'FOV'; cam.angle = math.radians(88); r.filepath = os.path.join(out, f'{name}_{i}.png'); s.view_settings.exposure = float(os.environ.get('EXPO', -2.2)); bpy.ops.render.render(write_still=True)
    print(name, 'ok', flush=True)

if __name__ == '__main__':
    if sys.argv[1] == '--shot': [shot(n, sys.argv[2]) for n in sys.argv[3:] or HOMES]
    else:
        out = sys.argv[1]; spp = int(sys.argv[2]) if len(sys.argv) > 2 else 128; os.makedirs(out, exist_ok=True); slim()
        for n in sys.argv[3:] or HOMES: one(n, out, spp)
