"""小船：水上摩托、橡皮艇、快艇、远洋快艇、中控艇（巡逻艇）、木质老爷艇。每个函数建一级细节。
meta：len wid 尺寸；seat [x, y, z] 驾驶员坐垫；stand 1 = 站着开；pads 能走的甲板 [x0, x1, z0, z1, y]；solid 挡人的 [x0, x1, z0, z1, y0, y1]"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boatkit import *

HERE = os.path.dirname(os.path.abspath(__file__))


# ---------- 水上摩托「飞鱼」 ----------
def jetski(m):
    H = Hull(3.3, 1.16, sh=(0.30, 0.42), dr=0.24, tr=0.86, t0=0.42, p=2.4, q=1.5, cr=0.80, chh=(-0.02, 0.22), flare=1.1, kt=0.5, kp=2.6); H.build(m, n=26)
    H.rub(m, -1.64, 1.60, BLACK, RUB, 0.03, 0.0, 26)
    m.deck(-1.65, -0.35, lambda z: H.b(z) - 0.02, lambda z: -H.b(z) + 0.02, lambda z: H.sh(z) + 0.005, BLACK, RUB, 0.2)
    # 上半身：从坐垫后面到车头，一圈圈截面
    def ring(z, w, y0, y1, p=2.6, n=15): return [(w * np.sign(math.cos(a)) * abs(math.cos(a)) ** (2 / p), y0 + (y1 - y0) * abs(math.sin(a)) ** (2 / p), z) for a in np.linspace(math.pi, 0, n)]
    m.loft([ring(z, w, 0.28, y) for z, w, y in ((-1.35, 0.16, 0.46), (-1.30, 0.24, 0.56), (-0.9, 0.27, 0.60), (-0.3, 0.25, 0.58), (0.2, 0.26, 0.60), (0.42, 0.30, 0.66))], WHITE, PA, 45, cap0=True, flip=False)
    m.loft([ring(z, w, y0, y, 3.0) for z, w, y0, y in ((-1.28, 0.10, 0.52, 0.62), (-1.24, 0.17, 0.52, 0.72), (-0.95, 0.20, 0.54, 0.76), (-0.55, 0.19, 0.54, 0.72), (-0.45, 0.16, 0.54, 0.70), (-0.38, 0.155, 0.54, 0.72), (0.0, 0.15, 0.54, 0.74), (0.22, 0.14, 0.54, 0.78), (0.28, 0.08, 0.56, 0.72))], BLACK, FAB, 45, cap0=True, cap1=True)
    m.loft([ring(z, w, 0.34 + 0.05 * (z > 1), y, 2.4) for z, w, y in ((0.18, 0.28, 0.66), (0.34, 0.36, 0.82), (0.62, 0.41, 0.90), (0.95, 0.40, 0.78), (1.25, 0.31, 0.62), (1.48, 0.17, 0.50), (1.62, 0.04, 0.43))], WHITE, PA, 45, cap0=True)
    m.loft([ring(z, w, 0.5, y, 2.4) for z, w, y in ((0.60, 0.26, 0.915), (0.95, 0.24, 0.80), (1.22, 0.17, 0.655), (1.42, 0.07, 0.55))], BLACK, CARB, 45, cap0=True)
    with m.sym(): m.loft([[(0.30 + 0.09 * q, 0.62 + 0.04 * q - 0.10 * abs(k), 0.55 + k * 0.55) for q in (0, 1)] for k in np.linspace(-0.7, 1.0, 8)], BLACK, CARB, 50, flip=True)
    m.hexa([(-0.30, 0.86, 0.60), (0.30, 0.86, 0.60), (0.24, 0.84, 0.66), (-0.24, 0.84, 0.66), (-0.24, 1.02, 0.50), (0.24, 1.02, 0.50), (0.20, 1.02, 0.53), (-0.20, 1.02, 0.53)], 0x10151a, GLASS, 0.01)
    m.lathe(0, 0.80, 0.40, [(0.07, 0), (0.06, 0.12), (0.08, 0.16)], BLACK, MATT, 12); m.box(-0.10, 0.10, 0.94, 1.0, 0.33, 0.46, BLACK, MATT, 0.02); m.box(-0.07, 0.07, 1.001, 1.004, 0.345, 0.43, 0x6fc8e8, SCREEN)
    with m.sym():
        m.tube([(0.04, 0.95, 0.40), (0.20, 0.98, 0.38), (0.30, 0.97, 0.30)], 0.014, DARK, CHROME); m.tube([(0.30, 0.97, 0.30), (0.42, 0.955, 0.22)], 0.019, BLACK, RUB)
        m.hexa([(0.34, 0.80, 0.62), (0.50, 0.80, 0.60), (0.49, 0.80, 0.68), (0.36, 0.80, 0.70), (0.36, 0.89, 0.60), (0.51, 0.89, 0.58), (0.50, 0.88, 0.66), (0.37, 0.88, 0.68)], BLACK, CARB, 0.015); m.hexa([(0.365, 0.815, 0.598), (0.49, 0.815, 0.578), (0.49, 0.815, 0.59), (0.365, 0.815, 0.61), (0.37, 0.875, 0.592), (0.495, 0.875, 0.572), (0.495, 0.875, 0.59), (0.37, 0.875, 0.61)], 0x8fb4c8, CHROME)
        m.deck(-1.1, 0.30, lambda z: H.b(z) - 0.03, lambda z: 0.27, lambda z: 0.315, 0x24262a, RUB, 0.2, 2)
    m.lathe(0, -0.03, -1.74, [(0.075, 0), (0.09, 0.05), (0.09, 0.16)], DARK, MATT, 14, axis='z'); m.tube([(-0.17, 0.60, -1.36), (-0.15, 0.68, -1.45), (0.15, 0.68, -1.45), (0.17, 0.60, -1.36)], 0.016, DARK, CHROME)
    m.meta = dict(seat=[0, 0.74, -0.12], ride=1, eye=1.2)


# ---------- 橡皮艇「小螃蟹」 ----------
def dinghy(m):
    H = Hull(4.0, 1.35, sh=(0.34, 0.62), dr=0.30, tr=0.95, t0=0.5, p=2.4, q=1.6, cr=0.86, chh=(0.02, 0.34)); H.build(m, 0xd8dadc, GEL, n=20)
    r = 0.225; P = [(0.72, 0.42, -2.25), (0.74, 0.42, -1.4), (0.75, 0.42, 0.2), (0.70, 0.44, 0.9), (0.56, 0.49, 1.5), (0.32, 0.56, 1.95), (0.0, 0.60, 2.12)]
    P = np.array(P); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; q = np.linspace(0, t[-1], 26 if m.lod == 0 else 8); P = np.c_[[np.interp(q, t, P[:, i]) for i in range(3)]].T
    R = np.where(q < 0.5, 0.05 + (r - 0.05) * np.sqrt(np.clip(q / 0.5, 0, 1)), r)
    with m.sym(): m.tube(P, R, 0x3a4048, CLOTH, 16, caps=True); m.tube(P[3:] + [0.0, 0.0, 0] + np.c_[P[3:, 0] / np.maximum(P[3:, 0], 0.3) * r * 1.0, 0 * P[3:, 1], (P[3:, 2] > 1.4) * r * 0.8], 0.03, BLACK, RUB, 6)
    if m.lod == 0:
        with m.sym(): [m.cushion(0.70, 0.80, 0.615, 0.665, z - 0.12, z + 0.12, BLACK, RUB, 0.02) for z in (-1.2, -0.2, 0.6)]; m.tube([(0.86, 0.60 - 0.05 * abs(math.sin(i * 1.5708)), -1.5 + i * 0.22) for i in range(10)], 0.009, 0xe8e6da, FAB, 4)
    m.deck(-1.9, 1.55, lambda z: min(0.58, H.b(z)), lambda z: -min(0.58, H.b(z)), 0.27, 0x8b9196, RUB, 0.3); m.box(-0.62, 0.62, 0.05, 0.66, -2.02, -1.92, 0xd8dadc, GEL, 0.02)
    m.hexa([(-0.30, 0.27, -0.15), (0.30, 0.27, -0.15), (0.24, 0.27, 0.35), (-0.24, 0.27, 0.35), (-0.27, 0.95, -0.02), (0.27, 0.95, -0.02), (0.20, 0.90, 0.24), (-0.20, 0.90, 0.24)], WHITE, GEL, 0.04); m.hexa([(-0.24, 0.90, 0.18), (0.24, 0.90, 0.18), (0.20, 0.88, 0.25), (-0.20, 0.88, 0.25), (-0.20, 1.20, 0.05), (0.20, 1.20, 0.05), (0.18, 1.20, 0.07), (-0.18, 1.20, 0.07)], 0x1a2228, GLASS)
    helm(m, 0.06, 0.88, -0.14, 0.15, 0.5); m.box(-0.36, 0.36, 0.27, 0.62, -1.0, -0.55, WHITE, GEL, 0.03); m.cushion(-0.36, 0.36, 0.62, 0.72, -1.0, -0.55, 0x3a4048); m.cushion(-0.36, 0.36, 0.74, 1.02, -1.08, -0.98, 0x3a4048)
    outboard(m, 0, 0.62, -2.02, 0.92, 0x1c1e22); cleat(m, 0, 0.84, 1.85); light(m, 0.05, 0.93, 0.30, 0x30ff60, 0.02); light(m, -0.05, 0.93, 0.30, 0xff3020, 0.02)
    m.meta = dict(seat=[0.05, 0.72, -0.72], pads=[[-0.6, 0.6, -1.9, 1.5, 0.27]], eye=1.5)


# ---------- 快艇「浪花 21」 ----------
def runabout(m):
    H = Hull(6.7, 2.44, sh=(0.80, 1.06), dr=0.46, tr=0.90, t0=0.46, p=2.5, q=1.5, cr=0.84, chh=(0.0, 0.5), flare=1.3, kt=0.55, kp=2.8); H.build(m, n=34); H.rub(m, -3.33, 3.30, 0xe6e6e2, RUB, 0.03)
    side = lambda z: max(0.02, H.b(z) - 0.26); y = lambda z: H.sh(z); fl = 0.28; cz0, cz1 = -2.35, 1.0
    # 船边的走道、前甲板、尾台
    with m.sym(): m.deck(cz0, cz1, H.b, side, y, WHITE, GEL, 0.35, 2); m.deck(cz1, 2.9, H.b, lambda z: side(z) * 0.86, y, WHITE, GEL, 0.35, 2)
    m.deck(2.9, 3.345, H.b, lambda z: -H.b(z), lambda x, z: y(z) + 0.02 * (1 - (x / 0.6) ** 2), WHITE, GEL, 0.15, 6); m.deck(-3.35, cz0, H.b, lambda z: -H.b(z), y, WHITE, GEL, 0.35, 6)
    # 舱里：地板、四壁（贴着船壳往下收）
    top = lambda z: side(z) * (0.86 if z > cz1 else 1); f1 = lambda z: fl if z < cz1 else fl + 0.12
    fw = lambda z: min(top(z), H.hw(f1(z), z)); m.deck(cz0, 2.9, fw, lambda z: -fw(z), f1, 0xb0946a, TEAK, 0.35)
    H.liner(m, list(np.linspace(cz0, cz1, 12)), side, fl); H.liner(m, list(np.linspace(cz1, 2.9, 9)), top, fl + 0.12)
    for z, k in ((2.9, 1), (cz0, 0)):
        R = [[(x * min(top(z), H.hw(v, z)), v, z) for x in (-1, -0.5, 0, 0.5, 1)] for v in np.linspace(y(z), f1(z), 5)]; m.loft(R, OFF, GEL, 40, flip=not k)
    # 前座舱两边的沙发，挡风玻璃，两个仪表台
    for sgn in (1, -1):
        for a, c in ((1.45, 2.0), (2.0, 2.55)):
            w0, w1 = min(top(a), H.hw(0.38, a)), min(top(c), H.hw(0.38, c)); P = [(sgn * (w0 - 0.52), 0.40, a), (sgn * w0, 0.40, a), (sgn * w1, 0.40, c), (sgn * max(0.04, w1 - 0.52), 0.40, c)]; P = P if sgn > 0 else P[::-1]; m.hexa(P + [(x, y_ + 0.32, z) for x, y_, z in P], WHITE, FAB, 0.04, 3)
        m.hexa([(sgn * 0.32 if sgn > 0 else -0.86, fl, 0.62), (0.86 if sgn > 0 else -0.32, fl, 0.62), (0.78 if sgn > 0 else -0.32, fl, 1.10), (0.32 if sgn > 0 else -0.78, fl, 1.10), (0.32 if sgn > 0 else -1.0, 1.02, 0.70), (1.0 if sgn > 0 else -0.32, 1.02, 0.70), (0.98 if sgn > 0 else -0.32, 1.10, 1.10), (0.32 if sgn > 0 else -0.98, 1.10, 1.10)], WHITE, GEL, 0.04)
        m.hexa([(sgn * 0.66 - 0.28, 0.86, 0.66), (sgn * 0.66 + 0.28, 0.86, 0.66), (sgn * 0.66 + 0.28, 0.86, 0.70), (sgn * 0.66 - 0.28, 0.86, 0.70), (sgn * 0.66 - 0.26, 1.06, 0.76), (sgn * 0.66 + 0.26, 1.06, 0.76), (sgn * 0.66 + 0.26, 1.06, 0.80), (sgn * 0.66 - 0.26, 1.06, 0.80)], BLACK, CARB, 0.012)
    m.hexa([(0.44, 0.93, 0.68), (0.88, 0.93, 0.68), (0.88, 0.93, 0.70), (0.44, 0.93, 0.70), (0.46, 1.04, 0.735), (0.86, 1.04, 0.735), (0.86, 1.04, 0.75), (0.46, 1.04, 0.75)], 0x7fd0f0, SCREEN)
    ws = [(1.06, 0.55), (1.05, 0.95), (0.92, 1.25), (0.62, 1.42), (0.30, 1.48)]; A = [(x, max(1.03, y(z) + 0.01), z) for x, z in ws]; B = [(x * 0.93, 1.46, z - 0.30) for x, z in ws]
    with m.sym(): m.strip(A, B, 0x16222a, GLASS, 70); m.tube(B, 0.018, 0xd8dcdf, CHROME); m.tube(A, 0.014, 0xd8dcdf, CHROME); m.rod(A[-1], B[-1], 0.014); m.rod(A[0], B[0], 0.014)
    helm(m, 0.66, 0.92, 0.56, 0.17, 0.5); chair(m, 0.66, fl, -0.05, 0.54, WHITE, 0xb0523a); chair(m, -0.66, fl, -0.05, 0.54, WHITE, 0xb0523a)
    sofa(m, -0.92, 0.92, fl, -2.33, -1.70, 'z-', WHITE, 0.42, 0.13); m.cushion(-0.85, 0.85, y(-2.8), y(-2.8) + 0.10, -3.05, -2.40, WHITE)
    m.box(-0.95, 0.95, 0.24, 0.30, -3.80, -3.33, 0xb0946a, TEAK, 0.015); outboard(m, 0, 0.92, -3.36, 1.12, 0xf0f0ec, GEL)
    with m.sym():
        m.tube([(H.b(z) - 0.10, y(z) + 0.02 + 0.16 * math.sin(math.pi * i / 10) ** 0.5, z) for i, z in enumerate(np.linspace(1.5, 3.05, 11))], 0.014, 0xd8dcdf, CHROME); cleat(m, H.b(-2.9) - 0.12, y(-2.9), -2.9); cleat(m, H.b(2.7) - 0.1, y(2.7), 2.7)
    light(m, 0.05, y(3.2) + 0.05, 3.18, 0xff3020, 0.022); light(m, -0.05, y(3.2) + 0.05, 3.18, 0x30ff60, 0.022); m.rod((0.7, 0.8, -3.1), (0.7, 1.75, -3.1), 0.012); light(m, 0.7, 1.78, -3.1, 0xfff4d8, 0.03)
    if m.lod == 0: [m.lathe(x, 0.71, z, [(0.045, 0), (0.05, 0.012)], BLACK, RUB, 12) for x in (0.25, 0.4) for z in (0.9,)]
    m.meta = dict(seat=[0.66, fl + 0.52, -0.02], pads=[[-0.95, 0.95, -2.3, 2.6, fl], [-1.1, 1.1, -3.35, -2.35, 0.82]], eye=1.9)


# ---------- 远洋快艇「箭鱼 40」：长长的前甲板，后面一排排包着人的座椅 ----------
def gofast(m):
    H = Hull(12.2, 2.75, sh=(0.92, 1.12), dr=0.58, tr=0.92, t0=0.42, p=2.25, q=1.35, cr=0.80, chh=(0.0, 0.55), flare=1.25, kt=0.5, kp=2.6); H.build(m, n=40); H.rub(m, -6.05, 6.02, BLACK, RUB, 0.028); y = H.sh
    cr = lambda x, z, h=0.24: y(z) + h * (1 - (x / max(0.12, H.b(z))) ** 2) * ss(6.0, 2.5, z); side = lambda z: H.b(z) - 0.30; fl = 0.32; c0, c1 = -3.3, 0.35
    m.deck(c1, 6.07, H.b, lambda z: -H.b(z), cr, WHITE, PA, 0.35, 12); m.deck(-6.1, c0, H.b, lambda z: -H.b(z), lambda x, z: y(z) + 0.10 * (1 - (x / H.b(z)) ** 2), WHITE, PA, 0.4, 10); H.cap(m, -6.1, lambda x, z: y(z) + 0.10 * (1 - (x / H.b(z)) ** 2), WHITE, PA)
    with m.sym():
        m.deck(c0, c1, H.b, side, y, WHITE, PA, 0.35, 2)
        for w0, w1, c, mt in ((0.10, 0.34, WHITE, PB), (0.38, 0.44, BLACK, CARB)):
            zs = np.linspace(0.75, 5.6, 16 if m.lod == 0 else 5); k = lambda z: 1 - 0.75 * ss(1.0, 6.2, z); m.loft([[(q * k(z), cr(q * k(z), z) + 0.006, z) for q in (w0, (w0 + w1) / 2, w1)] for z in zs], c, mt, 40, flip=True)
    m.deck(c0, c1, side, lambda z: -side(z), fl, 0x2a2d32, RUB, 0.5); H.liner(m, list(np.linspace(c0, c1, 10)), side, fl, 0x2a2d32, FAB)
    for z, k in ((c0, 0), (c1, 1)): m.loft([[(x * side(z), v, z) for x in (-1, 0, 1)] for v in (y(z) + (0.2 if k else 0.08), fl)], 0x2a2d32, FAB, flip=not k)
    # 仪表台、挡风玻璃
    m.hexa([(-1.0, fl, -0.10), (1.0, fl, -0.10), (1.0, fl, 0.36), (-1.0, fl, 0.36), (-1.0, 1.12, 0.02), (1.0, 1.12, 0.02), (1.0, 1.24, 0.36), (-1.0, 1.24, 0.36)], BLACK, CARB, 0.03)
    for x, w in ((0.42, 0.24), (0.0, 0.14), (-0.42, 0.24)): m.hexa([(x - w, 0.86, -0.055), (x + w, 0.86, -0.055), (x + w, 0.86, -0.04), (x - w, 0.86, -0.04), (x - w, 1.08, -0.005), (x + w, 1.08, -0.005), (x + w, 1.08, 0.01), (x - w, 1.08, 0.01)], 0x66c4f0, SCREEN)
    ws = [(1.14, -0.9), (1.12, -0.1), (1.0, 0.55), (0.66, 0.98), (0.30, 1.14), (0.0, 1.18)]; A = [(x, cr(x, z) + 0.004, z) for x, z in ws]; B = [(x * 0.95, cr(x, z) + (0.12 if i == 0 else 0.30), z - 0.32) for i, (x, z) in enumerate(ws)]
    with m.sym(): m.strip(A, B, 0x12181e, GLASS, 70); m.tube(B, 0.014, BLACK, CARB, 6)
    helm(m, 0.42, 1.0, -0.20, 0.17, 0.35); m.rod((0.02, 0.9, -0.08), (0.02, 1.06, -0.14), 0.012); m.rod((-0.05, 0.9, -0.08), (-0.05, 1.06, -0.14), 0.012); m.ball(0.02, 1.07, -0.14, 0.022, 0.022, 0.022, 0xb01818, RUB, 8, 6); m.ball(-0.05, 1.07, -0.14, 0.022, 0.022, 0.022, 0xb01818, RUB, 8, 6)
    # 两排包着人的座椅
    for z in (-0.95, -2.05):
        for x in (0.45, -0.45):
            m.box(x - 0.30, x + 0.30, fl, 0.82, z - 0.24, z + 0.12, 0x2a2d32, GEL, 0.03); m.cushion(x - 0.31, x + 0.31, 0.80, 0.93, z - 0.28, z + 0.20, WHITE); m.hexa([(x - 0.33, 0.9, z - 0.42), (x + 0.33, 0.9, z - 0.42), (x + 0.33, 0.9, z - 0.26), (x - 0.33, 0.9, z - 0.26), (x - 0.28, 1.5, z - 0.52), (x + 0.28, 1.5, z - 0.52), (x + 0.28, 1.5, z - 0.42), (x - 0.28, 1.5, z - 0.42)], WHITE, FAB, 0.05, 3)
            for q in (-1, 1): a, b = sorted((x + q * 0.29, x + q * 0.38)); m.hexa([(a, 0.92, z - 0.38), (b, 0.92, z - 0.38), (b, 0.92, z + 0.04), (a, 0.92, z + 0.04), (a, 1.36, z - 0.46), (b, 1.36, z - 0.46), (b, 1.18, z - 0.10), (a, 1.18, z - 0.10)], 0xb01818, FAB, 0.035, 3)
    sofa(m, -1.0, 1.0, fl, -3.28, -2.75, 'z-', WHITE, 0.44, 0.12, 0x2a2d32, 0.45); m.cushion(-0.95, 0.95, y(-4.5) + 0.08, y(-4.5) + 0.19, -5.3, -3.5, 0x2a2d32, FAB)
    m.box(-1.1, 1.1, 0.22, 0.28, -6.75, -6.08, 0x2a2d32, RUB, 0.015)
    with m.sym():
        m.lathe(0.5, 0.10, -6.55, [(0.05, 0), (0.12, 0.08), (0.12, 0.45)], DARK, MATT, 12, axis='z'); m.box(0.42, 0.58, -0.75, 0.10, -6.5, -6.2, DARK, MATT, 0.03); m.lathe(0.5, -0.62, -6.85, [(0.02, 0), (0.07, 0.12), (0.07, 0.45), (0.02, 0.62)], DARK, MATT, 12, axis='z')
        for x in (0.22, 0.40): m.lathe(x, 0.55, -6.24, [(0.075, 0), (0.075, 0.16), (0.06, 0.16)], 0xd8dcdf, CHROME, 14, axis='z')
        cleat(m, H.b(-5.6) - 0.14, y(-5.6) + 0.02, -5.6); cleat(m, H.b(4.6) - 0.12, y(4.6) + 0.03, 4.6)
    light(m, 0.06, y(5.8) + 0.05, 5.8, 0xff3020, 0.022); light(m, -0.06, y(5.8) + 0.05, 5.8, 0x30ff60, 0.022)
    m.meta = dict(seat=[0.45, 0.93, -0.90], pads=[[-1.05, 1.05, -2.7, -0.15, fl], [-1.2, 1.2, -6.05, -3.3, 1.0]], eye=1.9)


# ---------- 中控艇「黑旗 36」；巡逻艇用同一条船，多一条警灯 ----------
def console(m, police=False):
    H = Hull(10.8, 3.15, sh=(0.92, 1.42), dr=0.58, tr=0.93, t0=0.45, p=2.5, q=1.5, cr=0.85, chh=(0.0, 0.62), flare=1.45, kt=0.55, kp=2.8); H.build(m, n=38); H.rub(m, -5.38, 5.32, 0xe6e6e2 if not police else BLACK, RUB, 0.035); y = H.sh
    side = lambda z: max(0.03, H.b(z) - 0.27); fl = 0.36; c0, c1 = -4.4, 4.6; f = lambda z: fl + 0.28 * ss(1.6, 2.0, z); fw = lambda z: min(side(z), H.hw(f(z), z)); grey = 0xc9ccce
    with m.sym(): m.deck(c0, c1, H.b, side, y, WHITE, GEL, 0.35, 2)
    m.deck(c1, 5.38, H.b, lambda z: -H.b(z), lambda x, z: y(z) + 0.03 * (1 - (x / 0.8) ** 2), WHITE, GEL, 0.2, 6); m.deck(-5.4, c0, H.b, lambda z: -H.b(z), y, WHITE, GEL, 0.35, 6)
    m.deck(c0, c1, fw, lambda z: -fw(z), f, grey, RUB, 0.2); H.liner(m, list(np.linspace(c0, 1.8, 14)), side, fl, WHITE); H.liner(m, list(np.linspace(1.8, c1, 10)), side, fl + 0.28, WHITE)
    for z, k in ((c1, 1), (c0, 0)): m.loft([[(x * min(side(z), H.hw(v, z)), v, z) for x in (-1, 0, 1)] for v in np.linspace(y(z), f(z), 4)], WHITE, GEL, flip=not k)
    # 中控台、挡风玻璃、硬顶
    m.hexa([(-0.52, fl, -0.35), (0.52, fl, -0.35), (0.46, fl, 1.15), (-0.46, fl, 1.15), (-0.52, 1.42, -0.20), (0.52, 1.42, -0.20), (0.40, 1.28, 0.75), (-0.40, 1.28, 0.75)], WHITE, GEL, 0.05, 3); m.cushion(-0.42, 0.42, 0.82, 0.95, 1.10, 1.50, 0x3a4048); m.box(-0.42, 0.42, f(1.3), 0.84, 1.08, 1.50, WHITE, GEL, 0.03)
    m.hexa([(-0.46, 1.03, -0.29), (0.46, 1.03, -0.29), (0.46, 1.03, -0.26), (-0.46, 1.03, -0.26), (-0.46, 1.37, -0.235), (0.46, 1.37, -0.235), (0.46, 1.37, -0.20), (-0.46, 1.37, -0.20)], BLACK, CARB)
    with m.sym(): m.hexa([(0.04, 1.08, -0.295), (0.40, 1.08, -0.295), (0.40, 1.08, -0.28), (0.04, 1.08, -0.28), (0.04, 1.33, -0.25), (0.40, 1.33, -0.25), (0.40, 1.33, -0.24), (0.04, 1.33, -0.24)], 0x5fb8e8, SCREEN)
    ws = [(0.62, 0.05), (0.60, 0.45), (0.45, 0.80), (0.0, 0.92)]; A = [(x * 0.92, 1.30, z) for x, z in ws]; B = [(x, 2.28, z - 0.40) for x, z in ws]
    with m.sym(): m.strip(A, B, 0x1a262e, GLASS, 70); m.tube([(0.60, fl, -0.45), (0.66, 1.3, -0.35), (0.78, 2.36, -0.62)], 0.03, 0xd8dcdf if not police else BLACK); m.tube([(0.50, fl, 0.95), (0.62, 1.4, 0.55), (0.74, 2.36, 0.20)], 0.03, 0xd8dcdf if not police else BLACK); m.tube([(0.62, fl, -1.75), (0.70, 1.5, -1.70), (0.78, 2.36, -1.55)], 0.03, 0xd8dcdf if not police else BLACK)
    slab(m, plan(-2.15, 0.95, 1.12, 0.6, 2.2, 1.8, 0.2, 22 if m.lod == 0 else 9), 2.36, 2.45, WHITE, PB if not police else GEL, 0.035, 0.05); dome(m, 0, 2.48, -0.2, 0.26, 0.2)
    helm(m, 0.20, 1.12, -0.42, 0.17, 0.25)
    for z in (-1.05, -2.0):
        m.box(-0.62, 0.62, fl, 0.92, z - 0.30, z + 0.10, WHITE, GEL, 0.04)
        for x in (0.32, -0.32): m.cushion(x - 0.29, x + 0.29, 0.92, 1.04, z - 0.34, z + 0.18, 0x3a4048); m.hexa([(x - 0.29, 1.02, z - 0.44), (x + 0.29, 1.02, z - 0.44), (x + 0.29, 1.02, z - 0.31), (x - 0.29, 1.02, z - 0.31), (x - 0.26, 1.58, z - 0.52), (x + 0.26, 1.58, z - 0.52), (x + 0.26, 1.58, z - 0.43), (x - 0.26, 1.58, z - 0.43)], 0x3a4048, FAB, 0.04, 3)
    # 船头的一圈坐垫、尾排座
    for sg in (1, -1):
        for a, c in ((2.15, 2.9), (2.92, 3.6), (3.62, 4.2)):
            w0, w1 = min(side(a), H.hw(0.64, a)), min(side(c), H.hw(0.64, c)); P = [(sg * max(0.05, w0 - 0.55), 0.66, a), (sg * w0, 0.66, a), (sg * w1, 0.66, c), (sg * max(0.05, w1 - 0.55), 0.66, c)]; P = P if sg > 0 else P[::-1]; m.hexa(P + [(x, 1.0, z) for x, _, z in P], 0x3a4048, FAB, 0.04, 3)
    sofa(m, -1.05, 1.05, fl, -4.36, -3.80, 'z-', 0x3a4048, 0.42, 0.12, WHITE, 0.4); m.box(-1.0, 1.0, 0.30, 0.95, -5.38, -5.30, WHITE)
    for x in (-0.72, 0, 0.72): outboard(m, x, 1.02, -5.40, 1.22, 0x1c1e22 if not police else WHITE, CARB if not police else GEL)
    with m.sym():
        m.tube([(H.b(z) - 0.12, y(z) + 0.02 + 0.24 * math.sin(math.pi * i / 12) ** 0.4, z) for i, z in enumerate(np.linspace(2.0, 4.9, 13))], 0.016, 0xd8dcdf); cleat(m, H.b(-4.9) - 0.14, y(-4.9), -4.9); cleat(m, H.b(4.3) - 0.12, y(4.3), 4.3)
        if m.lod == 0: [m.lathe(0.95, 2.44, z, [(0.03, 0), (0.035, 0.18)], 0xd8dcdf, CHROME, 8) for z in (-1.9, -1.6)] if not police else None
    light(m, 0.05, y(5.2) + 0.06, 5.2, 0xff3020, 0.024); light(m, -0.05, y(5.2) + 0.06, 5.2, 0x30ff60, 0.024); m.rod((0, 2.45, -1.4), (0, 3.2, -1.5), 0.012); light(m, 0, 3.22, -1.5, 0xfff4d8, 0.03)
    if police:
        m.box(-0.62, 0.62, 2.50, 2.54, -1.02, -0.82, BLACK, MATT)
        m.meta = dict(bar=[0.36, 2.60, -0.92])
        with m.sym(): H.band(m, -3.6, 1.6, 0.30, 0.78, 0x1a3f8f, GEL, 0.006, 14)
        for sg in (1, -1): m.lathe(sg * 0.85, 2.5, 0.5, [(0.02, 0), (0.09, 0.05), (0.09, 0.14)], DARK, MATT, 10)
    m.meta = dict(m.meta, seat=[0.32, 1.04, -1.00], pads=[[-1.2, 1.2, -4.4, 1.8, fl], [-1.0, 1.0, 1.8, 4.0, fl + 0.28], [-1.4, 1.4, -5.4, -4.4, 0.93]], eye=2.1)


# ---------- 木质老爷艇「红桃木 28」 ----------
def classic(m):
    H = Hull(8.6, 2.5, sh=(0.72, 1.10), dr=0.48, tr=0.80, t0=0.5, p=2.2, q=1.35, cr=0.86, chh=(0.02, 0.5), flare=1.35, kt=0.5, kp=2.6, sag=0.02); H.build(m, 0x7c3a1a, WOOD, n=36); y = H.sh; red = 0x7c3a1a; dk = 0x6a2f14; tan = 0xd9c4a0
    H.rub(m, -4.28, 4.24, 0xd8dcdf, CHROME, 0.022, -0.05); cr = lambda x, z, h=0.10: y(z) + h * ss(4.28, 3.5, z) * (1 - (x / max(0.1, H.b(z))) ** 2); side = lambda z: H.b(z) - 0.22; fl = 0.26; c0, c1 = -1.7, 0.95
    m.deck(c1, 4.28, H.b, lambda z: -H.b(z), cr, red, WOOD, 0.3, 12); m.deck(-4.3, c0, H.b, lambda z: -H.b(z), cr, red, WOOD, 0.35, 12)
    with m.sym():
        m.deck(c0, c1, H.b, side, y, red, WOOD, 0.35, 3); m.deck(-4.29, 4.2, lambda z: H.b(z) - 0.004, lambda z: max(0, H.b(z) - 0.16), lambda x, z: cr(x, z) + 0.004, dk, WOOD, 0.3, 2)
        if m.lod == 0:
            for q in range(7):      # 甲板上一条条白缝
                for a, b in ((c1 + 0.55, 4.1), (-4.28, c0)):
                    zs = [z for z in np.linspace(a, b, 14) if 0.09 + q * 0.13 < H.b(z) - 0.18]
                    if len(zs) > 1: m.loft([[(0.09 + q * 0.13 + e, cr(0.09 + q * 0.13, z) + 0.005, z) for e in (-0.004, 0.004)] for z in zs], 0xeee6d0, MATT, 40, flip=True)
    H.cap(m, -4.3, cr, red, WOOD)
    m.deck(c0, c1, lambda z: min(side(z), H.hw(fl, z)), lambda z: -min(side(z), H.hw(fl, z)), fl, 0x9a7048, TEAK, 0.5); H.liner(m, list(np.linspace(c0, c1, 9)), side, fl, tan, FAB)
    for z, k in ((c0, 0), (c1, 1)): m.loft([[(x * min(side(z), H.hw(v, z)), v, z) for x in (-1, -0.5, 0, 0.5, 1)] for v in (cr(0, z), 0.6, fl)], red, WOOD, flip=not k)
    ws = [(1.04, 0.35), (1.04, 0.85), (0.92, 1.22), (0.55, 1.46), (0.0, 1.55)]; A = [(x, cr(x, z) + 0.004, z) for x, z in ws]; B = [(x * 0.96, cr(x, z) + (0.18 if i == 0 else 0.40), z - 0.26) for i, (x, z) in enumerate(ws)]
    with m.sym(): m.strip(A, B, 0x1c2a30, GLASS, 70); m.tube(B, 0.014, 0xd8dcdf); m.tube(A, 0.012, 0xd8dcdf)
    if m.lod == 0:
        for i, x in enumerate((0.72, 0.54, 0.38, -0.05, -0.25)): m.lathe(x, 0.86, 0.93, [(0.055, 0), (0.055, 0.012), (0.045, 0.012)], WHITE, SCREEN if i > 5 else GEL, 14, axis='z'); m.lathe(x, 0.86, 0.915, [(0.062, 0), (0.062, 0.016)], 0xd8dcdf, CHROME, 14, axis='z')
    helm(m, 0.54, 0.82, 0.72, 0.19, 0.4, 0xeee6d0)
    for sg in (1, -1): m.box(sg * 0.54 - 0.38, sg * 0.54 + 0.38, fl, 0.52, -0.42, 0.10, red, WOOD, 0.02); m.cushion(sg * 0.54 - 0.40, sg * 0.54 + 0.40, 0.50, 0.66, -0.44, 0.14, tan); m.hexa([(sg * 0.54 - 0.40, 0.64, -0.58), (sg * 0.54 + 0.40, 0.64, -0.58), (sg * 0.54 + 0.40, 0.64, -0.42), (sg * 0.54 - 0.40, 0.64, -0.42), (sg * 0.54 - 0.38, 1.10, -0.66), (sg * 0.54 + 0.38, 1.10, -0.66), (sg * 0.54 + 0.38, 1.10, -0.54), (sg * 0.54 - 0.38, 1.10, -0.54)], tan, FAB, 0.045, 3)
    sofa(m, -0.95, 0.95, fl, -1.68, -1.08, 'z-', tan, 0.40, 0.14, red, 0.36)
    for x in (-0.5, 0.5): m.cushion(x - 0.46, x + 0.46, cr(0.4, -2.6) + 0.0, cr(0, -2.6) + 0.13, -3.4, -1.85, tan)
    with m.sym(): m.lathe(0.30, 0.10, -4.38, [(0.055, 0), (0.055, 0.12)], 0xd8dcdf, CHROME, 12, axis='z'); cleat(m, 0.75, cr(0.75, -3.9), -3.9); m.lathe(0.55, cr(0.55, 1.9), 1.9, [(0.05, 0), (0.05, 0.02), (0.10, 0.06), (0.03, 0.14)], 0xd8dcdf, CHROME, 12)
    m.box(-0.85, 0.85, 0.12, 0.17, -4.72, -4.28, 0x9a7048, TEAK, 0.012); cleat(m, 0, cr(0, 3.7), 3.7); m.lathe(0, cr(0, 3.2), 3.2, [(0.05, 0), (0.05, 0.05), (0.03, 0.08)], 0xd8dcdf, CHROME, 12); m.rod((0, cr(0, 4.1), 4.1), (0, cr(0, 4.1) + 0.5, 4.05), 0.012); light(m, 0.05, y(3.9) + 0.13, 3.9, 0xff3020, 0.022); light(m, -0.05, y(3.9) + 0.13, 3.9, 0x30ff60, 0.022)
    m.meta = dict(seat=[0.54, 0.66, -0.14], pads=[[-0.9, 0.9, -1.0, 0.9, fl], [-1.0, 1.0, -4.2, -1.75, 0.84]], eye=1.7)
