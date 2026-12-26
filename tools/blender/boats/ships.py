"""港口里停着的大船：拖轮、集装箱船、散货船（不能开，只能看、能上去走）。"""
import math

import numpy as np

from boatkit import *

STEEL = 0xd8dcdf
RED = 0x8a2f24


def bulwark(m, H, z0, z1, y0, c, n=16, d=0.12):
    zs = np.linspace(z0, z1, n if m.lod == 0 else max(4, n // 3))
    with m.sym(): m.loft([[(max(0, H.hw(y0, z, d)), y0, z) for z in zs], [(max(0, H.b(z) - d), H.sh(z), z) for z in zs]], c, GEL, 40, flip=True); m.loft([[(H.b(z) + 0.02, H.sh(z), z) for z in zs], [(max(0, H.b(z) - d - 0.06), H.sh(z), z) for z in zs]], c, GEL, 40, flip=True)


def portrow(m, x, y, z0, z1, n, w=0.55, h=0.65, c=0x10161b, axis='x'):
    for i in range(n):
        q = z0 + (z1 - z0) * (i + 0.5) / n
        if axis == 'x':
            for s in (1, -1): a, b = sorted((s * x, s * (x + 0.03))); m.box(a, b, y, y + h, q - w / 2, q + w / 2, c, GLASS)
        else: a, b = sorted((x, x + (0.03 if x >= 0 else -0.03))); m.box(q - w / 2, q + w / 2, y, y + h, a, b, c, GLASS)


# ---------- 拖轮「大力」 ----------
def tug(m):
    H = Hull(24, 8.8, sh=(1.9, 3.9), dr=2.6, tr=0.86, t0=0.42, p=2.6, q=1.7, kt=0.62, kp=2.6, rnd=2.8, sag=0.25, stern=1.0); H.build(m, n=32, ns=8); y = H.sh; dk, fd = 1.15, 2.6; dc = 0x7a3a2c
    m.deck(-11.9, 3.0, lambda z: H.hw(dk, z, 0.1), lambda z: -H.hw(dk, z, 0.1), dk, dc, MATT, 0.8); m.deck(3.0, 11.2, lambda z: H.hw(fd, z, 0.1), lambda z: -H.hw(fd, z, 0.1), fd, dc, MATT, 0.7); w = H.hw(fd, 3.0); m.strip([(-w, fd, 3), (w, fd, 3)], [(-w, dk, 3), (w, dk, 3)], WHITE, flip=True); bulwark(m, H, -11.9, 3.0, dk, 0x2a2c2e); bulwark(m, H, 3.0, 11.6, fd, 0x2a2c2e); m.deck(11.1, 11.98, H.b, lambda z: -H.b(z), y, 0x2a2c2e, GEL, 0.3, 4)
    n = 28 if m.lod == 0 else 9; zs = np.linspace(-11.7, 11.9, n)
    with m.sym(): m.tube([(H.b(z) + 0.10, y(z) - 0.35, z) for z in zs], 0.24, 0x1a1a1a, RUB, 8); m.tube([(H.hw(y(z) * 0.4, z, -0.12), y(z) * 0.4, z) for z in zs[: n - 2]], 0.18, 0x1a1a1a, RUB, 8)
    if m.lod == 0:
        with m.sym(): [m.lathe(H.b(z) + 0.22, y(z) * 0.62, z, [(0.28, 0), (0.55, 0.03), (0.60, 0.16), (0.55, 0.30), (0.28, 0.33)], 0x1a1a1a, RUB, 16, axis='x') for z in np.linspace(-10, 7.5, 9)]
    # 甲板室和驾驶台
    C = House(m, -3.4, 7.0, 2.7, dk, 4.9, fl=2.2, pf=2.2, qf=1.6, rr=0.3, rf=0.0, tum=0.0, n=30); C.wall(WHITE, nv=2); C.wall(0xe8a02c, PB, 0.90, 1.0, 1, off=0.02); C.roof(WHITE, over=0.25, t=0.12)
    portrow(m, 2.7, 3.2, -2.6, 4.0, 5, 0.6, 0.7); m.box(-2.2, -1.4, dk + 0.1, 3.1, -3.45, -3.40, 0x5a6a70, MATT); m.box(1.4, 2.2, dk + 0.1, 3.1, -3.45, -3.40, 0x5a6a70, MATT)
    W = House(m, 0.6, 5.2, 2.15, 5.02, 7.8, fl=1.5, pf=2.6, qf=1.9, rr=0.5, rf=-0.18, rb=-0.10, tum=-0.03, n=34); W.wall(WHITE); W.roof(WHITE, over=0.28, t=0.14)
    for a in np.arange(0.02, 0.98, 0.121): W.glass(a, a + 0.108, 0.46, 0.92)
    with m.sym(): rail(m, [(2.75, 5.02, -3.2), (2.85, 5.02, 0.0), (2.75, 5.02, 4.6), (1.9, 5.02, 6.4), (0, 5.02, 7.1)], 1.0, 0.024, 1.4, 2); m.lathe(1.55, 5.0, -2.0, [(0.62, 0), (0.62, 2.4), (0.5, 2.6), (0.34, 2.6), (0.34, 3.2)], 0xe8a02c, PB, 18); m.lathe(1.55, 7.0, -2.0, [(0.63, 0), (0.63, 0.38)], 0x2a2c2e, MATT, 18)
    rail(m, [(-2.75, 5.02, -3.2), (2.75, 5.02, -3.2)], 1.0, 0.024, 1.4, 2)
    m.tube([(0, 7.9, 2.0), (0, 12.6, 1.6)], [0.14, 0.07], 0xe8a02c, PB, 8); m.rod((-1.1, 10.4, 1.8), (1.1, 10.4, 1.8), 0.05, 0xe8a02c, PB, 6); m.box(-0.95, 0.95, 9.3, 9.46, 2.2, 2.4, WHITE, GEL, 0.04); m.lathe(0, 8.9, 2.3, [(0.16, 0), (0.16, 0.4)], WHITE, GEL, 10); dome(m, 1.1, 7.95, 3.6, 0.36, 0.42); light(m, 0, 12.7, 1.6, 0xfff4d8, 0.09)
    # 拖缆绞车、拖钩、救生艇
    m.lathe(-1.3, dk + 0.9, -5.6, [(0.85, 0), (0.85, 0.08), (0.45, 0.10), (0.45, 2.5), (0.85, 2.52), (0.85, 2.6)], 0x3a4a50, MATT, 20, axis='x'); m.box(-1.6, 1.6, dk, dk + 0.4, -6.4, -4.8, 0x3a4a50, MATT, 0.04); m.tube([(-0.9, dk, -9.8), (-0.9, dk + 0.9, -9.6), (0.9, dk + 0.9, -9.6), (0.9, dk, -9.8)], 0.12, 0xe8a02c, PB, 8); m.rod((0.2, dk + 1.3, -5.7), (0.2, dk + 1.05, -9.6), 0.05, 0xc8b078, FAB, 6)
    m.lathe(-0.95, fd + 0.6, 8.6, [(0.5, 0), (0.5, 0.06), (0.26, 0.08), (0.26, 1.82), (0.5, 1.84), (0.5, 1.9)], 0x3a4a50, MATT, 16, axis='x')
    with m.sym(): [m.lathe(x, h, z, [(0.17, 0), (0.17, 0.55), (0.24, 0.58), (0.24, 0.68)], 0x2a2c2e, MATT, 12) for x, z, h in ((3.2, -9.5, dk), (3.3, -4.8, dk), (1.0, 10.0, fd))]; m.lathe(2.76, 4.0, 0.7, [(0.42, 0), (0.42, 0.10), (0.27, 0.10), (0.27, 0)], 0xe86a28, FAB, 18, axis='x') if m.lod == 0 else None
    light(m, 2.4, 6.4, 3.0, 0xff3020, 0.08); light(m, -2.4, 6.4, 3.0, 0x30ff60, 0.08)
    m.meta = dict(pads=[[-3.9, 3.9, -11.7, 3.0, dk], [-3.6, 3.6, 3.0, 10.6, fd]], stairs=[[2.72, 3.9, 1.0, 3.0, dk, fd], [-3.9, -2.72, 1.0, 3.0, dk, fd]], solid=[[-2.7, 2.7, -3.4, 5.8, dk, 5.0], [-1.6, 1.6, -6.5, -4.7, dk, dk + 1.8]])


def tower(m, z0, z1, w, y0, floors, h, c=WHITE, wings=1.0, name=None):
    """船尾的生活楼：一层层的窗、外廊、顶上的驾驶台。"""
    y = y0
    for f in range(floors):
        s = 0.0 if f == 0 else 0.35 * min(f, 3); m.box(-w / 2 + s, w / 2 - s, y, y + h, z0 + 0.2, z1 - s, c, GEL); m.box(-w / 2 + s * 0.4 - 0.5, w / 2 - s * 0.4 + 0.5, y + h - 0.14, y + h, z0 - 0.3, z1 - s + 0.35, 0xdcdad2, GEL)
        nx = max(2, int((w - 2 * s) / 1.9)); portrow(m, z1 - s, y + 1.05, -w / 2 + s + 0.3, w / 2 - s - 0.3, nx, 0.75, 0.85, axis='z'); portrow(m, w / 2 - s, y + 1.05, z0 + 0.6, z1 - s - 0.3, max(2, int((z1 - z0) / 2.1)), 0.7, 0.85)
        if m.lod == 0:
            with m.sym(): rail(m, [(w / 2 - s * 0.4 + 0.42, y + h, z0 - 0.2), (w / 2 - s * 0.4 + 0.42, y + h, z1 - s + 0.25)], 1.0, 0.03, 2.2, 2)
        y += h
    b = w / 2 + 1.6 * wings; m.box(-w / 2 + 1.0, w / 2 - 1.0, y, y + 2.9, z1 - 5.6, z1 - 0.4, c, GEL, 0.05); m.box(-b, b, y - 0.12, y + 0.10, z1 - 4.0, z1 + 0.1, 0xdcdad2, GEL)
    m.hexa([(-w / 2 + 0.95, y + 1.15, z1 - 4.8), (w / 2 - 0.95, y + 1.15, z1 - 4.8), (w / 2 - 0.95, y + 1.15, z1 - 0.38), (-w / 2 + 0.95, y + 1.15, z1 - 0.38), (-w / 2 + 0.90, y + 2.35, z1 - 4.8), (w / 2 - 0.90, y + 2.35, z1 - 4.8), (w / 2 - 0.90, y + 2.35, z1 - 0.22), (-w / 2 + 0.90, y + 2.35, z1 - 0.22)], 0x0c1116, GLASS)
    if m.lod == 0: [m.box(x - 0.05, x + 0.05, y + 1.1, y + 2.4, z1 - 0.36, z1 - 0.16, c, GEL) for x in np.linspace(-w / 2 + 1.0, w / 2 - 1.0, 9)]
    m.box(-w / 2 + 0.6, w / 2 - 0.6, y + 2.9, y + 3.08, z1 - 6.0, z1 + 0.05, 0xdcdad2, GEL)
    with m.sym(): rail(m, [(w / 2 - 1, y + 0.1, z1 + 0.02), (b - 0.05, y + 0.1, z1 + 0.02), (b - 0.05, y + 0.1, z1 - 3.95), (w / 2 - 1, y + 0.1, z1 - 3.95)], 1.05, 0.035, 1.6, 2)
    t = y + 3.08; m.tube([(0, t, z1 - 3.2), (0, t + 5.6, z1 - 3.4)], [0.28, 0.14], 0xe8c050, GEL, 8); m.rod((-1.8, t + 3.6, z1 - 3.3), (1.8, t + 3.6, z1 - 3.3), 0.09, 0xe8c050, GEL, 6); m.box(-1.7, 1.7, t + 2.5, t + 2.75, z1 - 2.8, z1 - 2.45, WHITE, GEL); m.box(-1.0, 1.0, t + 4.4, t + 4.6, z1 - 3.0, z1 - 2.7, WHITE, GEL); dome(m, w / 2 - 2.2, t, z1 - 4.0, 0.7, 1.0); dome(m, -w / 2 + 2.4, t, z1 - 4.4, 0.5, 0.8); light(m, 0, t + 5.7, z1 - 3.4, 0xfff4d8, 0.16); light(m, b, y + 0.6, z1 - 1, 0xff3020, 0.14); light(m, -b, y + 0.6, z1 - 1, 0x30ff60, 0.14)
    return y


def lifeboat(m, x, y, z):
    m.ball(x, y, z, 1.25, 1.15, 3.3, 0xe8642a, GEL, 14, 8); m.box(x - 0.8, x + 0.8, y + 0.75, y + 1.5, z - 1.9, z - 0.7, 0xe8642a, GEL, 0.1); m.box(x - 0.82, x + 0.82, y + 1.0, y + 1.3, z - 1.95, z - 0.65, 0x10161b, GLASS)
    for dz in (-2.2, 2.2): m.tube([(x - 1.3, y - 2.0, z + dz), (x - 1.3, y + 1.6, z + dz), (x + 0.2, y + 2.3, z + dz)], 0.12, WHITE, GEL, 6)


# ---------- 集装箱船「远山号」：172 米 ----------
CONTS = (0xb8402c, 0x24508c, 0x2f7a5a, 0xd8d6cc, 0xd07a24, 0x6a7278, 0x8c2838, 0x1f8a9a, 0xe0b838, 0x4a3a6a)


def cargo(m):
    H = Hull(172, 26, sh=(9.4, 13.2), dr=6.0, tr=0.92, t0=0.30, p=3.6, q=2.0, cr=0.99, chh=(-4.6, 3.5), flare=1.5, kt=0.82, kp=2.4, stern=3.0); zs = [86, 85.7, 85, 84, 82, 79, 75, 70, 64, 56, 46, 34, 10, -20, -36, -48, -58, -66, -74, -80, -86] if m.lod == 0 else [86, 85, 82, 76, 66, 50, 20, -30, -56, -74, -86]; H.build(m, zs=zs, ns=6); y = H.sh; dc = 0x7a3a2c
    m.deck(-86, 68, lambda z: H.b(z) - 0.05, lambda z: -H.b(z) + 0.05, lambda z: y(z) - 0.02, dc, MATT, 6, 4); m.deck(68, 85.9, lambda z: H.b(z) - 0.05, lambda z: -H.b(z) + 0.05, lambda z: y(z) - 1.1, dc, MATT, 2.5, 4); m.strip([(-H.b(68), y(68), 68), (H.b(68), y(68), 68)], [(-H.b(68), y(68) - 1.1, 68), (H.b(68), y(68) - 1.1, 68)], WHITE, flip=True)
    with m.sym(): rail(m, [(H.b(z) - 0.25, y(z), z) for z in np.linspace(-85.5, 67, 20 if m.lod == 0 else 5)], 1.05, 0.05, 4.0, 1)
    for x in (-1, 1): m.rod((x * 0.0, y(76) - 1, 77), (0, y(76) + 9, 77), 0.22, 0xe8c050, GEL, 8)
    light(m, 0, y(76) + 9.2, 77, 0xfff4d8, 0.16); [m.lathe(x - 0.9, y(z) - 0.2, z, [(0.7, 0), (0.7, 0.1), (0.4, 0.12), (0.4, 1.7), (0.7, 1.72), (0.7, 1.8)], 0x3a4a50, MATT, 12, axis='x') for x, z in ((-2.6, 75), (2.6, 75), (-5, -83), (5, -83))]
    base = tower(m, -58, -46, 19, y(-52), 7, 2.75); f0 = y(-62); m.hexa([(-3.2, f0, -66.5), (3.2, f0, -66.5), (3.2, f0, -60.5), (-3.2, f0, -60.5), (-2.6, f0 + 19, -66.0), (2.6, f0 + 19, -66.0), (2.6, f0 + 19, -62.0), (-2.6, f0 + 19, -62.0)], 0x24508c, PB, 0.3, 3); m.hexa([(-2.95, f0 + 13.5, -66.35), (2.95, f0 + 13.5, -66.35), (2.95, f0 + 13.5, -61.5), (-2.95, f0 + 13.5, -61.5), (-2.80, f0 + 16.5, -66.2), (2.80, f0 + 16.5, -66.2), (2.80, f0 + 16.5, -61.7), (-2.80, f0 + 16.5, -61.7)], WHITE, GEL)
    for x in (-1.2, 0.2, 1.4): m.lathe(x, f0 + 19, -64.2, [(0.42, 0), (0.42, 1.5)], 0x2a2c2e, MATT, 10)
    lifeboat(m, 10.9, y(-52) + 7.4, -52); 
    with m.at(ry=math.pi, z=-104): lifeboat(m, 10.9, y(-52) + 7.4, -52)
    # 集装箱：一排排，长 12.19 宽 2.44 高 2.59；舱口围板、绑扎桥
    rng = np.random.RandomState(12); L, W, Hc = 12.19, 2.44, 2.59
    for bay, zc in enumerate((-77, -38.2, -24.6, -11.0, 2.6, 16.2, 29.8, 43.4, 57.0)):
        nw = 9 if zc < 40 else 8 if zc < 50 else 6; y0 = y(zc) + 1.25; m.box(-nw * W / 2 - 0.1, nw * W / 2 + 0.1, y(zc) - 0.3, y0, zc - L / 2, zc + L / 2, 0x5a6266, MATT)
        if m.lod == 0 and bay: [m.box(x - 0.14, x + 0.14, y(zc), y0 + 2 * Hc, zc - L / 2 - 0.85, zc - L / 2 - 0.45, 0x8a8f92, MATT) for x in np.linspace(-nw * W / 2, nw * W / 2, 5)]; m.box(-nw * W / 2 - 0.4, nw * W / 2 + 0.4, y0 + 2 * Hc - 0.15, y0 + 2 * Hc, zc - L / 2 - 0.95, zc - L / 2 - 0.35, 0x8a8f92, MATT)
        hh = [int(np.clip(rng.randint(3, 6) + (0 < k < nw - 1) - (bay == 0), 2, 5)) for k in range(nw)]
        for k in range(nw):
            for j in range(hh[k]):
                c = CONTS[rng.randint(len(CONTS))]; out = j == hh[k] - 1 or k == 0 or k == nw - 1 or hh[k - 1] <= j or hh[k + 1] <= j; x0 = (k - nw / 2) * W + 0.03; two = rng.rand() < 0.3 and m.lod == 0
                for a, b in (((-L / 2, -0.04), (0.04, L / 2)) if two else ((-L / 2, L / 2),)): m.box(x0, x0 + W - 0.06, y0 + j * Hc + 0.02, y0 + (j + 1) * Hc - 0.02, zc + a, zc + b, c if not two else CONTS[rng.randint(len(CONTS))], CONT)
    m.meta = dict(big=1)


# ---------- 散货船「金穗号」：118 米，三台甲板吊 ----------
def bulk(m):
    H = Hull(118, 19.5, sh=(6.6, 10.2), dr=5.0, tr=0.90, t0=0.30, p=3.4, q=1.9, cr=0.99, chh=(-3.8, 2.8), flare=1.45, kt=0.80, kp=2.4, stern=2.4); zs = [59, 58.7, 58, 57, 55, 52, 48, 43, 36, 26, 6, -20, -34, -44, -52, -59] if m.lod == 0 else [59, 58, 55, 49, 38, 10, -28, -48, -59]; H.build(m, zs=zs, ns=6); y = H.sh; dc = 0x3f6a52
    m.deck(-59, 58.9, lambda z: H.b(z) - 0.05, lambda z: -H.b(z) + 0.05, lambda z: y(z) - 0.02, dc, MATT, 5, 4)
    with m.sym(): rail(m, [(H.b(z) - 0.2, y(z), z) for z in np.linspace(-58.6, 57, 18 if m.lod == 0 else 5)], 1.05, 0.045, 3.5, 1)
    tower(m, -52, -42.5, 14, y(-46), 4, 2.75, 0xf0ece0); f0 = y(-54); m.hexa([(-2.2, f0, -57.5), (2.2, f0, -57.5), (2.2, f0, -53.2), (-2.2, f0, -53.2), (-1.8, f0 + 12.5, -57.0), (1.8, f0 + 12.5, -57.0), (1.8, f0 + 12.5, -54.0), (-1.8, f0 + 12.5, -54.0)], 0xb8402c, PB, 0.25, 3); [m.lathe(x, f0 + 12.5, -55.5, [(0.34, 0), (0.34, 1.2)], 0x2a2c2e, MATT, 10) for x in (-0.7, 0.7)]
    lifeboat(m, 8.2, y(-46) + 4.6, -47)
    for i, zc in enumerate((-30.5, -9.5, 11.5, 32.5)):
        w = 11.6 if i < 3 else 10; yy = y(zc); m.box(-w / 2, w / 2, yy - 0.2, yy + 1.5, zc - 7.2, zc + 7.2, 0x5a6266, MATT); n = 7
        for k in range(n): a = zc - 7.35 + 14.7 * k / n; m.box(-w / 2 - 0.25, w / 2 + 0.25, yy + 1.5, yy + 1.86, a + 0.03, a + 14.7 / n - 0.03, 0xa84a30, MATT); m.box(-w / 2 - 0.25, w / 2 + 0.25, yy + 1.86, yy + 2.0, a + 0.85, a + 1.15, 0xa84a30, MATT)
    for zc in (-20, 1, 22):
        yy = y(zc); m.lathe(0, yy, zc, [(1.25, 0), (1.15, 6.4), (1.5, 6.6), (1.5, 7.1)], 0xe8c050, GEL, 16); m.box(-1.45, 1.45, yy + 7.1, yy + 10.6, zc - 1.5, zc + 1.5, 0xe8c050, GEL, 0.15); m.box(-0.75, 0.75, yy + 8.0, yy + 9.3, zc + 1.5, zc + 1.56, 0x10161b, GLASS)
        with m.sym(): m.rod((0.95, yy + 7.6, zc + 1.4), (0.35, yy + 9.4, zc + 17.8), 0.16, 0xe8c050, GEL, 6)
        if m.lod == 0: [m.rod((-0.95 + 0.6 * t, yy + 7.6 + 1.8 * t, zc + 1.4 + 16.4 * t), (0.95 - 0.6 * (t + 0.1), yy + 7.6 + 1.8 * (t + 0.1), zc + 1.4 + 16.4 * (t + 0.1)), 0.07, 0xe8c050, GEL, 4) for t in np.arange(0, 0.9, 0.1)]
        for x in (-0.4, 0.4): m.rod((x, yy + 10.6, zc + 0.6), (x * 0.8, yy + 9.5, zc + 17.4), 0.035, 0x3a3e40, MATT, 4)
        m.box(-0.35, 0.35, yy + 5.2, yy + 6.2, zc + 17.4, zc + 18.1, 0x3a3e40, MATT, 0.05); m.rod((0, yy + 6.2, zc + 17.75), (0, yy + 9.4, zc + 17.75), 0.03, 0x3a3e40, MATT, 4)
    m.rod((0, y(51), 51), (0, y(51) + 8, 51), 0.2, 0xe8c050, GEL, 8); light(m, 0, y(51) + 8.2, 51, 0xfff4d8, 0.15); [m.lathe(x - 0.8, y(z) + 0.7, z, [(0.6, 0), (0.6, 0.1), (0.35, 0.12), (0.35, 1.5), (0.6, 1.52), (0.6, 1.6)], 0x3a4a50, MATT, 12, axis='x') for x, z in ((-2.2, 47), (2.2, 47), (-4, -57), (4, -57))]
    m.meta = dict(big=1)
