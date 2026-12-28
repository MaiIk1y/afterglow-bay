# 霞光名车馆：海滨大道上的玻璃大展厅。30×20 米，正面和两边前半截是落地玻璃，后面是前台、休息区、选配区。
# 导出 js/models/rooms/dealer.bin，由 js/dealer.js 画。
# 用法：python dealer.py <输出文件夹> [每个光照点的采样]；python dealer.py --shot <图片文件夹> 渲三张预览
# 坐标和 roomkit 一样：x 沿正面玻璃（屋里朝里看的左边是 0）、y 往屋里、z 向上。
# 光分两遍烘：灯一遍、天光一遍（白天玻璃边亮、晚上只剩灯，游戏里按时间混合）。太阳直射不烘，游戏里用真的阴影。
# 展车的位置要和 js/dealersite.js 里的一致：车的影子和映在地上的颜色是照着真车模型烘的。
import sys, os, math, time, json, struct
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy
from roomkit import *
import roomkit as rk, mesh
from mesh import *
from homes import lsofa, rug, cush, lampf
W, H, D, GY = 30.0, 6.0, 20.0, 12.6      # GY：两边的玻璃到哪里为止
LINES = [1.3 + 1.9 * i for i in range(7)]; LX0, LX1, LZ = 1.2, 28.8, 5.72      # 天花板上的灯带（js/hall.js 里车漆的倒影按这几个数算）
HUB, RAD = (15.0, 8.6), 2.95
C, S_ = math.cos(math.radians(25)), math.sin(math.radians(25))
CARS = [('limo', 4.0, 4.3, 1, 0x0e0f12), ('cabrio', 9.0, 4.2, 1, 0x9b1c22), ('super', 21.0, 4.2, -1, 0xf2c014), ('boxy', 26.0, 4.3, -1, 0x4a5340), ('gt', 4.0, 10.7, 1, 0xa4a9ae), ('roadster', 26.0, 10.7, -1, 0x1d5fd0)]      # 车型、中心、朝左还是朝右斜 25 度、颜色
WAL, BRASS, INK = 0x5a3c28, 0xb99a63, 0x1b1c1f

def ring(k, x, y, z, r0, r1, n, c, cls, up=True):      # 平放的圆环
    A = [(math.cos(6.2832 * i / n), math.sin(6.2832 * i / n)) for i in range(n)]
    V = [(x + a * r0, y + b * r0, z) for a, b in A] + [(x + a * r1, y + b * r1, z) for a, b in A]
    k.add(V, [(i, n + i, n + (i + 1) % n, (i + 1) % n) if up else (i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], c, cls)
def wheel(k, x, y, z, r, n, c, twin=False):      # 挂在墙上的轮毂，朝 −y
    m = 32; A = [(math.cos(6.2832 * i / m), math.sin(6.2832 * i / m)) for i in range(m)]
    def an(r0, r1, y0, y1, c_, cls): k.add([(x + a * r0, y0, z + b * r0) for a, b in A] + [(x + a * r1, y1, z + b * r1) for a, b in A], [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], c_, cls)
    an(r, r, y, y - 0.22, 0x1a1a1b, 'm'); an(r, r * 0.93, y - 0.22, y - 0.24, 0x1a1a1b, 'm'); an(r * 0.93, r * 0.7, y - 0.24, y - 0.235, 0x202022, 'm'); an(r * 0.7, r * 0.66, y - 0.235, y - 0.21, c, 's'); an(r * 0.66, r * 0.62, y - 0.21, y - 0.08, 0x2a2c2f, 's')
    k.disc(x, y - 0.09, z, r * 0.63, 0x0d0d0e, 'm', 0.02); k.disc(x, y - 0.235, z, r * 0.13, c, 's', 0.05, 16)
    for i in range(n * (2 if twin else 1)):
        a = 6.2832 * ((i // 2 if twin else i) / n) + ((i % 2 - 0.5) * 0.24 if twin else 0); u = np.array((math.cos(a), 0, math.sin(a))); v = np.array((-math.sin(a), 0, math.cos(a))); w0, w1 = (0.05, 0.035) if twin else (0.06, 0.05)
        P = [np.array((x, y - 0.225, z)) + u * r * 0.1 - v * w0 * r * 2, np.array((x, y - 0.225, z)) + u * r * 0.1 + v * w0 * r * 2, np.array((x, y - 0.205, z)) + u * r * 0.67 + v * w1 * r * 2, np.array((x, y - 0.205, z)) + u * r * 0.67 - v * w1 * r * 2]
        k.add(P + [p + np.array((0, 0.05, 0)) for p in P], [(0, 1, 2, 3)[::-1], (0, 3, 7, 4)[::-1], (1, 5, 6, 2)[::-1]], c, 's')

def hall(k):
    k.W = W
    # 地板：抛光的浅灰大石板；转盘：深色圆盘，外圈一道灯
    k.quad([(0, 0, 0), (W, 0, 0), (W, D, 0), (0, D, 0)], [(0, 0), (W, 0), (W, D), (0, D)], 0xc3c1bb, 'bigtile')
    for a, b in ((0, 0.9), (0.9, 1.9), (1.9, 2.78)): ring(k, *HUB, 0.012, a if a else 0.001, b, 40, 0x232427, 'g')
    ring(k, *HUB, 0.014, 2.78, 2.86, 64, 0xfff4e2, 'e7'); ring(k, *HUB, 0.013, 2.86, RAD, 64, 0x8c8f93, 's')
    k.quad([(0, D, H), (W, D, H), (W, 0, H), (0, 0, H)], [(0, D), (W, D), (W, 0), (0, 0)], 0x212226, 'plaster')
    k.quad([(0, D, 0), (W, D, 0), (W, D, H), (0, D, H)], [(0, 0), (W, 0), (W, H), (0, H)], 0xe6e2da, 'plaster')
    k.quad([(0, GY, 0), (0, D, 0), (0, D, H), (0, GY, H)], [(0, 0), (D - GY, 0), (D - GY, H), (0, H)], 0xe6e2da, 'plaster')
    k.quad([(W, D, 0), (W, GY, 0), (W, GY, H), (W, D, H)], [(0, 0), (D - GY, 0), (D - GY, H), (0, H)], 0xe6e2da, 'plaster')
    # 灯带：黑色的长条吊在天花板下面，底面发光
    for y in LINES:
        k.box(LX0, LX1, y - 0.055, y + 0.055, LZ, LZ + 0.09, 0x0e0e10); k.box(LX0 + 0.02, LX1 - 0.02, y - 0.045, y + 0.045, LZ - 0.006, LZ, 0xfffaf0, 'e11')
        k.lamp((LX0 + LX1) / 2, y, LZ - 0.03, LX1 - LX0 - 0.1, 0.09, 330, 0xfff6e8)
        for x in np.linspace(LX0 + 1.2, LX1 - 1.2, 7): k.rod((x, y, LZ + 0.09), (x, y, H), 0.006, 0x0e0e10)
    # 玻璃的框：细的深色竖梃，上下两道横梁
    fr = 0x26272a
    for x in [0, 3, 6, 9, 11.1, 18.9, 21, 24, 27, W]: k.box(max(-0.05, x - 0.035), min(W + 0.05, x + 0.035), -0.09, 0.09, 0, H, fr)
    for x in (0, W):
        s = 1 if x == 0 else -1
        for y in (3.15, 6.3, 9.45, GY): k.box(x - 0.09, x + 0.09, y - 0.035, y + 0.035, 0, H, fr)
        k.box(x - 0.07, x + 0.07, 0, GY, 0, 0.07, fr); k.box(x - 0.07, x + 0.07, 0, GY, H - 0.16, H, fr)
    k.box(0, 13.2, -0.07, 0.07, 0, 0.07, fr); k.box(16.8, W, -0.07, 0.07, 0, 0.07, fr); k.box(0, W, -0.07, 0.07, H - 0.16, H, fr); k.box(11.1, 13.2, -0.05, 0.05, 2.98, 3.04, fr); k.box(16.8, 18.9, -0.05, 0.05, 2.98, 3.04, fr)
    # 大门：香槟色的门框，玻璃门在 js 里（会开）
    for a, b in ((13.2, 13.38), (16.62, 16.8)): k.box(a, b, -0.45, 0.45, 0, 3.04, BRASS, 's')
    k.box(13.2, 16.8, -0.45, 0.45, 2.84, 3.04, BRASS, 's'); k.box(13.5, 16.5, -0.3, 0.3, 2.832, 2.84, 0xfff0d8, 'e5'); k.lamp(15, 0, 2.8, 3.0, 0.5, 60, 0xfff0d8)
    k.box(13.5, 16.5, 0.35, 2.3, 0, 0.014, 0x2c2d31, 'carpet')
    # 背景墙：胡桃木竖格栅，字在 js 里挂，字后面和墙顶有灯
    k.box(9.0, 21.0, D - 0.14, D, 0, H - 0.5, WAL, 'panelw'); k.box(9.0, 21.0, D - 0.36, D - 0.32, H - 0.44, H - 0.3, 0x1a1a1c); k.box(9.1, 20.9, D - 0.34, D - 0.33, H - 0.46, H - 0.44, 0xffe2b8, 'e7'); k.lamp(15, D - 0.3, H - 0.48, 11.8, 0.1, 150, 0xffdcae)
    for i in range(41): k.box(9.0 + i * 0.3 - 0.022, 9.0 + i * 0.3 + 0.022, D - 0.2, D - 0.14, 0, H - 0.5, mul(WAL, 1.15), 'w')
    k.lamp(15, D - 0.34, 3.6, 6.6, 0.9, 95, 0xffd9a4, (math.pi / 2, 0, 0))
    # 前台上方的木顶：四根黄铜细柱
    k.box(10.2, 19.8, 14.2, D - 0.6, 4.62, 4.74, WAL, 'panelw'); k.box(10.15, 19.85, 14.14, 14.2, 4.6, 4.76, BRASS, 's'); k.box(10.14, 10.2, 14.14, D - 0.6, 4.6, 4.76, BRASS, 's'); k.box(19.8, 19.86, 14.14, D - 0.6, 4.6, 4.76, BRASS, 's')
    for x in (10.5, 19.5): k.cyl(x, 14.5, 0, H, 0.06, BRASS, 's', 14)
    for x in (11.4, 13.2, 15, 16.8, 18.6):
        for y in (15.2, 17.4): k.spot(x, y, 4.62, 34, 0xffe9cc)
    # 前台
    k.box(12.2, 17.8, 15.62, 16.3, 0.1, 1.04, WAL, 'panelw'); k.box(12.25, 17.75, 15.68, 16.25, 0, 0.1, 0x121214); k.box(12.1, 17.9, 15.52, 16.36, 1.04, 1.1, 0xf0ece4, 'marble'); k.box(12.1, 12.2, 15.52, 16.36, 0, 1.04, 0xf0ece4, 'marble'); k.box(17.8, 17.9, 15.52, 16.36, 0, 1.04, 0xf0ece4, 'marble')
    k.box(12.3, 17.7, 15.6, 15.62, 0.08, 0.1, 0xffdca8, 'e7'); k.lamp(15, 15.5, 0.12, 5.4, 0.06, 22, 0xffd49a)
    k.box(12.3, 17.7, 16.36, 16.95, 0.7, 0.74, WAL, 'w'); k.box(12.3, 12.7, 16.4, 16.9, 0, 0.7, 0x2a2a2c); k.box(17.3, 17.7, 16.4, 16.9, 0, 0.7, 0x2a2a2c); k.monitor(13.7, 16.62, 0.74, 0.55, 180); k.monitor(16.3, 16.62, 0.74, 0.55, 180); k.officechair(13.7, 17.4, 0); k.officechair(16.3, 17.4, 0)
    k.cyl(12.8, 15.95, 1.1, 1.4, 0.075, 0xe8e4da, 'g', 16, 0.1)
    for i in range(16): a, e = k.R.uniform(0, 6.28), k.R.uniform(0.1, 0.42); q = (12.8 + e * math.cos(a), 15.95 + e * math.sin(a), 1.4 + k.R.uniform(0.3, 0.62)); k.rod((12.8, 15.95, 1.38), q, 0.005, 0x4a6a3a); k.ball(*q, 0.045, 0.045, 0.05, k.pal([0xf4f0ea, 0xf0d8d8, 0xe8b8bc]), 'm', 8, 5)
    for i, c in enumerate((0x1b1c1f, 0x8a2a24, 0xe9e4da)): k.box(16.9 + i * 0.02, 17.2 + i * 0.02, 15.7 + i * 0.01, 15.92 + i * 0.01, 1.1 + i * 0.012, 1.112 + i * 0.012, c)
    # 休息区：L 形皮沙发、石头茶几、单人椅、咖啡吧
    rug(k, 1.1, 8.2, 14.5, 19.4, 0xcfc8ba, 0x8f8474); lsofa(k, 4.6, D - 0.62, 5.0, 2.4, 0x7d4a2e, -1); [cush(k, x, 19.0, 0.43, c, r) for x, c, r in ((3.4, 0x2f3a40, 8), (5.9, 0xd8cdb8, -6))]
    for x, y, w, d, h in ((4.6, 16.9, 1.5, 0.8, 0.34), (5.7, 16.4, 0.8, 0.8, 0.44)): k.box(x - w / 2, x + w / 2, y - d / 2, y + d / 2, h - 0.05, h, 0xe9e5dc, 'marble'); k.box(x - w * 0.3, x + w * 0.3, y - d * 0.3, y + d * 0.3, 0, h - 0.05, INK)
    k.box(4.2, 4.55, 16.75, 17.0, 0.34, 0.36, 0x8a2a24); k.box(4.24, 4.57, 16.77, 17.02, 0.36, 0.375, 0xe9e4da); k.cyl(5.0, 16.9, 0.34, 0.42, 0.04, 0xf4f2ec, 'g', 12); k.sofa(7.5, 16.9, 0.95, -90, 0x2f3a40, 0.82); k.sofa(4.9, 14.95, 1.7, 180, 0x7d4a2e, 0.82); lampf(k, 7.9, 19.2, 1.65, power=40, col=BRASS)
    for x, z in ((3.2, 3.25), (4.9, 2.95), (6.3, 3.4)): k.pendant(x, 17.0, z, H, 0.26, BRASS, 46, 0xffdcaa, 0.24)
    with k.at(0, 14.6, 0, 90):
        k.box(-1.35, 1.35, -0.62, -0.02, 0.08, 0.9, INK, 'g'); k.box(-1.4, 1.4, -0.66, 0, 0.9, 0.95, 0xe9e5dc, 'marble'); k.box(-1.3, 1.3, -0.56, -0.05, 0, 0.08, 0x0c0c0e); k.box(-0.95, -0.3, -0.5, -0.12, 0.95, 1.36, 0xb8bcc0, 's'); k.box(-0.9, -0.35, -0.54, -0.5, 1.12, 1.32, 0x1a1a1c, 'g')
        for i in range(8): k.cyl(0.1 + (i % 4) * 0.13, -0.3 - (i // 4) * 0.13, 0.95, 1.03, 0.045, 0xf4f2ec, 'g', 12)
        for z in (1.62, 2.05): k.box(-1.35, 1.35, -0.26, 0, z, z + 0.035, WAL, 'w'); k.goods(-1.25, 1.25, -0.22, -0.04, z + 0.035, 0.3, 'bottle', [0x3a5a3a, 0x5a3a2a, 0xe8e2d4, 0x8a2a24, 0xc8a060]); k.box(-1.3, 1.3, -0.24, -0.22, z - 0.012, z, 0xffe2b8, 'e5'); k.lamp(0, -0.23, z - 0.03, 2.6, 0.05, 14, 0xffdca8)
    # 选配区：两张谈单的桌子，墙上是轮毂和色板
    for x in (23.4, 26.9):
        k.table(x, 16.5, 1.7, 0.78, 0.74, WAL, INK); k.monitor(x + 0.45, 16.6, 0.74, 0.55, 200); k.officechair(x, 17.35, 0); k.chair(x - 0.42, 15.6, 180, 0x2f3a40, BRASS, cls='m'); k.chair(x + 0.42, 15.6, 180, 0x2f3a40, BRASS, cls='m'); k.box(x - 0.55, x - 0.25, 16.4, 16.62, 0.74, 0.748, 0xf4f2ec); k.pendant(x, 16.5, 2.35, H, 0.2, INK, 40, 0xffe2b8, 0.2)
    k.box(22.0, 28.6, D - 0.06, D, 1.0, 3.2, INK, 'm')
    for i, (n, c, tw) in enumerate(((5, 0xc4c8cc, True), (10, 0x3a3d42, False), (7, 0xb99a63, False), (5, 0x1d1f22, True), (12, 0xc4c8cc, False), (6, 0x8c8f93, True), (9, 0x1d1f22, False), (5, 0xc4c8cc, False))): wheel(k, 22.85 + (i % 4) * 1.63, D - 0.06, 1.55 + (i // 4) * 1.05, 0.44, n, c, tw)
    k.box(22.0, 28.6, D - 0.3, D - 0.26, 3.36, 3.4, 0xffe9cc, 'e6'); k.lamp(25.3, D - 0.3, 3.34, 6.4, 0.08, 80, 0xffe6c4)
    PAL = [0xf4f4f2, 0xd8d9da, 0xa4a9ae, 0x6e737a, 0x3a3d42, 0x16171a, 0x9e1b1b, 0xc8161d, 0xe85f0c, 0xf06a10, 0xf2c014, 0xd8c08a, 0x2f4f3f, 0x3aa856, 0x1f9aa0, 0x274a63, 0x1d5fd0, 0x0f56b8, 0x15233f, 0x3a2a5a, 0x5a1420, 0x9b1c22, 0x7a4a2c, 0xa58a5c, 0xb08a4e, 0x4a5340, 0x1f3a30, 0x8c9095, 0xe9e7df, 0x5a4030]
    with k.at(W, 16.5, 0, -90):
        k.box(-1.95, 1.95, -0.04, 0, 0.85, 2.75, 0xf4f2ec)
        for i, c in enumerate(PAL): a, z = -1.8 + (i % 10) * 0.365, 0.98 + (i // 10) * 0.6; k.box(a, a + 0.3, -0.075, -0.04, z, z + 0.5, c, 'g')
        k.box(-1.9, 1.9, -0.26, -0.22, 2.9, 2.94, 0xffe9cc, 'e6'); k.lamp(0, -0.26, 2.88, 3.7, 0.06, 46, 0xffe6c4)
    # 车旁边的介绍牌
    for _, x, y, s, _ in CARS:
        a, b = x + s * (S_ * 1.95 + C * 1.75), y - C * 1.95 + S_ * 1.75
        with k.at(a, b, 0, s * 25):
            k.box(-0.17, 0.17, -0.13, 0.13, 0, 0.018, INK, 's'); k.box(-0.02, 0.02, -0.012, 0.012, 0.018, 1.0, INK, 's'); k.add([(-0.19, -0.13, 0.96), (0.19, -0.13, 0.96), (0.19, 0.1, 1.12), (-0.19, 0.1, 1.12), (-0.19, -0.13, 0.94), (0.19, -0.13, 0.94), (0.19, 0.1, 1.1), (-0.19, 0.1, 1.1)], [(0, 1, 2, 3), (7, 6, 5, 4), (4, 5, 1, 0), (1, 5, 6, 2), (2, 6, 7, 3), (0, 3, 7, 4)], INK, 'g')
            k.add([(-0.17, -0.112, 0.974), (0.17, -0.112, 0.974), (0.17, 0.082, 1.109), (-0.17, 0.082, 1.109)], [(0, 1, 2, 3)], 0xe8eef2, 'e0.8')
    # 盆栽
    for x, y, h in ((0.95, 12.2, 2.7), (29.05, 12.2, 2.7), (12.0, 1.0, 2.3), (18.0, 1.0, 2.3), (9.6, 18.9, 2.1), (20.4, 18.9, 2.1)): k.plant(x, y, h, 0xe8e4da if h > 2.2 else INK, 0x2f5a2a, 0.62); k.cyl(x, y, 0, 0.42, 0.25, 0xe8e4da if h > 2.2 else INK, 'g', 20, 0.3)

# 只挡光、不导出的东西：外面的地、屋檐、六台展车（真模型）、转盘上的车（圆的，转起来哪边都一样）
def glb(name):
    b = open(os.path.join(HERE, '../../../models', name + '.glb'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 28 + n; V, F, M, q = [], [], [], 0
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a['componentType']]; m = {'VEC3': 3, 'SCALAR': 1}[a['type']]
        return np.frombuffer(b, t, a['count'] * m, o + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, m)
    for p in j['meshes'][0]['primitives'] + j['meshes'][1]['primitives']:
        v = acc(p['attributes']['POSITION']); f = acc(p['indices']).reshape(-1, 3).astype(int); V.append(v); F.append(f + q); q += len(v); M += [j['materials'][p['material']]['name']] * len(f)
    return np.concatenate(V), np.concatenate(F), M
def extra(s):
    def obj(V, F, cols, idx=None):
        me = bpy.data.meshes.new('x'); me.from_pydata(np.asarray(V, float).tolist(), [], np.asarray(F).tolist()); me.update(); o = bpy.data.objects.new('x', me); s.collection.objects.link(o)
        for c in cols: m = bpy.data.materials.new('x'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*lin(c), 1); b.inputs['Roughness'].default_value = 0.5; me.materials.append(m)
        if idx is not None: me.polygons.foreach_set('material_index', np.array(idx, np.int32))
        o.select_set(False)
    def box(x0, x1, y0, y1, z0, z1, c): obj([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], rk.BOXF, [c])
    obj([(-300, -300, -0.03), (330, -300, -0.03), (330, 320, -0.03), (-300, 320, -0.03)], [(0, 1, 2, 3)], [0x8c8a84]); box(-1.9, W + 1.9, -2.6, D + 12, H + 0.02, H + 0.9, 0xf0efec); box(0, W, D + 0.02, D + 11, 0, 9, 0x3a3b3e)
    for x in (-0.27, W + 0.02): box(x, x + 0.25, GY + 0.04, D, 0, H, 0xe6e2da)
    for name, x, y, sg, c in CARS:
        V, F, M = glb(name); d = np.array((sg * S_, -C)); l = np.array((-d[1], d[0])); P = np.c_[x + V[:, 2] * d[0] + V[:, 0] * l[0], y + V[:, 2] * d[1] + V[:, 0] * l[1], V[:, 1]]
        obj(P, F, [c, 0x101012, 0x9a9ca0], [0 if m == 'paint' else 2 if m in ('chrome', 'steel', 'head', 'lens') else 1 for m in M])
        for q in (-1, 1):
            for e in (-1, 1): a = np.array((x, y)) + d * e * (1.55 if name == 'limo' else 1.38) + l * q * 0.86; box(a[0] - 0.13, a[0] + 0.13, a[1] - 0.3, a[1] + 0.3, 0.0, 0.62, 0x141416)
    n = 40; A = [(math.cos(6.2832 * i / n), math.sin(6.2832 * i / n)) for i in range(n)]
    for r, z0, z1 in ((1.45, 0.16, 0.75), (0.9, 0.7, 1.08)): obj([(HUB[0] + a * r, HUB[1] + b * r, z) for z in (z0, z1) for a, b in A], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] , [0xd8d8d6]); obj([(HUB[0] + a * r, HUB[1] + b * r, z) for z in (z0, z1) for a, b in A], [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))], [0xd8d8d6])

SPOT = {'in': [15, 1.4], 'serve': [15, 14.7], 'desk': [15, 17.05, 0, -1], 'rep': [18.9, 13.1, -0.6, -1], 'stand': [[7.0, 7.0, -0.4, -1], [22.6, 8.0, 0.8, 0.6], [6.0, 15.9, 0, 1], [24.2, 2.0, -0.5, 1]]}      # 玩家、店员、客人站的地方

def one(out, spp):
    t0 = time.time(); k = Kit(77); hall(k); GR = groups(k); Q = collect(k); ends = np.cumsum([0] + [len(q['P']) for q in Q]); T = BVHTree.FromPolygons([tuple(p) for q in Q for p in q['P']], [tuple(range(a, b)) for a, b in zip(ends[:-1], ends[1:])])
    for q in Q:      # 天花板、墙不用那么细
        w = np.ptp(q['P'], 0).max()
        if q['P'][:, 2].min() > H - 0.01: q['res'] = 0.25
        elif w > 5 and q['P'][:, 2].max() > 0.05: q['res'] = 0.1
    eyes = [(x, y, z) for x in np.arange(0.5, W, 1.3) for y in np.arange(0.5, D, 1.3) for z in (0.6, 1.2, 1.7, 2.8)]
    eyes = [e for e in eyes if (lambda h: h[0] is None or h[3] > 0.12)(T.find_nearest(Vector(e)))]
    eyes += [(x, y, z) for x in np.arange(-6, W + 7, 3) for y in (-9, -4, -1) for z in (0.8, 1.7, 4)] + [(x, y, z) for x in (-7, -3, -1, W + 1, W + 3, W + 7) for y in np.arange(1, 13, 3) for z in (0.8, 1.7, 4)]
    for q, a in zip(Q, visible(Q, eyes, 200)): q['vis'] = bool(a)
    pg = Grp(); pg.id = 10 ** 9; pg.anc = None; pg.furn = False; pg.lo = pg.hi = np.zeros(3); pr = []
    for y in (2.4, 8.6, 14.0):      # 量光：3×3 个点，每点六个面
        for x in (6.6, 11.9, 23.5):
            c = np.array((x, y, 1.1)); r = 0.02
            for ax in range(3):
                for sg in (1, -1): n = np.zeros(3); n[ax] = sg; u = np.roll(np.abs(n), 1); w = np.cross(n, u); P = np.array([c + n * r + (-u - w) * r, c + n * r + (u - w) * r, c + n * r + (u + w) * r, c + n * r + (-u + w) * r]); pr.append(dict(P=P, n=n, c=(0.5, 0.5, 0.5), cls=0, glow=0, uv=None, g=pg, vis=True, s=-1))
    mesh.NMAX = 500; mesh.CLAMP = 6; mesh.DENOISE = mesh.clean; B = [q for q in Q if q['vis'] and q['cls'] != 16]
    bake(Q + pr, k, spp, ((1, 1, 1), 1.0), 1, extra, True); corners(B); print('天光 %.0f 秒' % (time.time() - t0), flush=True)
    for q in B + pr: q['sky'] = q['tex']; q['S'] = q.get('L')
    bake(Q + pr, k, spp, ((0, 0, 0), 0.0), 2, extra); corners(B); print('灯 %.0f 秒' % (time.time() - t0), flush=True)
    big = [q for q in B if q['big']]; lum = np.concatenate([(q['tex'] * np.array(q['c'])).mean(2).ravel() for q in big]); wt = np.concatenate([np.full(q['tex'].shape[0] * q['tex'].shape[1], q['wh'][0] * q['wh'][1] / (q['tex'].shape[0] * q['tex'].shape[1])) for q in big])
    scale = 0.30 / float((lum * wt).sum() / wt.sum()); cb = lambda a, m: (np.cbrt(np.clip(a / m, 0, 1)) * 255 + 0.5).astype(np.uint8)
    LW = 512; lh = pack(big, LW); lm = np.zeros((lh, LW, 3), np.uint8); sk = np.zeros((lh, LW), np.uint8)
    for q in big: x, y = q['at']; m, n = q['tex'].shape[:2]; lm[y:y + m, x:x + n] = cb(q['tex'] * scale, LMAX); sk[y:y + m, x:x + n] = cb(q['sky'].mean(2), 1.0); q['lat'] = q['at']
    pk = lambda a: [[round(float(v), 4) for v in q[a].mean((0, 1)) * (scale if a == 'tex' else 1)] for q in pr]
    S = [s for s in solids(k) if not (s[4] > 2.3 or s[1] - s[0] > 8 or (s[2] < 0.6 and s[3] < 0.6) or ((s[0] < 0.2 or s[1] > W - 0.2) and s[1] - s[0] < 0.25))]
    e = emit(Q, scale, 0); nb = next((i for i, l in enumerate(e['lit']) if l[3] != 255), len(e['lit']))
    meta = dict(n='dealer', W=W, H=H, D=D, GY=GY, lm=[LW, lh], probe=pk('tex'), probeS=pk('sky'), spot=SPOT, solid=S, hub=[*HUB, RAD], r=dict(nv=len(e['pos']), ni=len(e['idx']), nb=nb))
    arrs = dict(pos=np.array(e['pos'], np.int16).ravel(), col=np.array(e['col'], np.uint8).ravel(), lit=np.array(e['lit'], np.uint8).ravel(), lmc=np.array(e['lm'][:nb], np.uint16).ravel(), idx=np.array(e['idx'], np.uint32 if len(e['pos']) > 65535 else np.uint16), lm=lm.ravel(), sky=sk.ravel())
    p = os.path.join(out, 'dealer.bin'); save(p, meta, arrs); print('面 %d → %d，三角形 %d，顶点 %d，光照图 %d×%d，碰撞 %d，%d KB，%.0f 秒' % (len(Q), sum(q['vis'] for q in Q), len(e['idx']) // 3, len(e['pos']), LW, lh, len(S), os.path.getsize(p) // 1024, time.time() - t0), flush=True)

def shot(out, spp=12):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; k = Kit(77); hall(k); build(k); extra(s)
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.87, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.6; s.world = w
    r = s.render; r.engine = 'CYCLES'; r.threads_mode = 'FIXED'; r.threads = int(os.environ.get('THREADS', 4)); r.resolution_x, r.resolution_y = 960, 540; c = s.cycles; c.device = 'CPU'; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = 5; s.view_settings.view_transform = 'AgX'; r.image_settings.file_format = 'PNG'; s.view_settings.exposure = -1.2
    for i, (e, t) in enumerate((((15, -11, 2.6), (15, 10, 2.4)), ((14.2, 0.8, 1.75), (15.6, 18, 1.8)), ((28.6, 19.0, 3.2), (8, 6, 0.6)), ((1.2, 13.0, 2.4), (20, 17.5, 1.2)))):
        cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); s.collection.objects.link(o); s.camera = o; o.location = e; o.rotation_euler = (Vector(t) - Vector(e)).to_track_quat('-Z', 'Y').to_euler(); cam.lens_unit = 'FOV'; cam.angle = math.radians(78); r.filepath = os.path.join(out, 'dealer%d.png' % i); bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    if sys.argv[1] == '--shot': shot(sys.argv[2])
    else: os.makedirs(sys.argv[1], exist_ok=True); slim(); one(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 128)
