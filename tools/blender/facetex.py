# 脸的贴图：每张脸一块（正面朝上），存的是"肤色的倍数"，游戏里再乘上每个人自己的肤色。
# 做法：把底模的 UV 栅格化，得到每个像素在脸上的三维位置，然后按离眼睛、嘴、下巴的距离来画眉毛、嘴唇、胡茬、皱纹……
import numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates, zoom
from PIL import Image
import human as h
from carkit import sstep

U0, U1, V0, V1 = 0.636, 0.997, 0.146, 0.826      # 头在底模 UV 里的范围
TW, TH = 1024, 512                                # 每块贴图的大小
ENC = 1.25                                        # 贴图里 1.0 表示 1.25 倍

_ras = None


def tile_uv(uv):
    """底模 UV -> 这块贴图里的 0..1（x 向右，y 向下，下巴朝下）"""
    return np.stack([(uv[..., 1] - V0) / (V1 - V0), (uv[..., 0] - U0) / (U1 - U0)], -1)


def head_faces():
    B = h.base()
    F, U = B.faces['body'], B.uvs['body']
    c = B.VT[U].mean(1)
    m = (c[:, 0] > U0) & (c[:, 1] > V0 - 0.01) & (c[:, 1] < V1 + 0.01)
    return m


def raster():
    """每个像素：所在三角形的三个顶点编号 + 重心坐标 + 是否有皮肤"""
    global _ras
    if _ras is not None:
        return _ras
    B = h.base()
    m = head_faces()
    F, U = B.faces['body'][m], B.uvs['body'][m]
    T = np.concatenate([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])
    Q = np.concatenate([U[:, [0, 1, 2]], U[:, [0, 2, 3]]])
    p = tile_uv(B.VT[Q]) * np.array([TW, TH]) - 0.5
    idx = np.zeros((TH, TW, 3), np.int64)
    bc = np.zeros((TH, TW, 3))
    ok = np.zeros((TH, TW), bool)
    for t, q in zip(T, p):
        lo = np.maximum(np.floor(q.min(0)).astype(int), 0)
        hi = np.minimum(np.ceil(q.max(0)).astype(int) + 1, [TW, TH])
        if (hi <= lo).any():
            continue
        xs, ys = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1]))
        a, b, c = q
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9:
            continue
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        w2 = 1 - w0 - w1
        e = -0.02
        s = (w0 >= e) & (w1 >= e) & (w2 >= e)
        yy, xx = ys[s], xs[s]
        idx[yy, xx] = t
        bc[yy, xx] = np.stack([w0[s], w1[s], w2[s]], 1)
        ok[yy, xx] = True
    # 没有皮肤的像素用最近的（防止接缝漏色）
    ii = distance_transform_edt(~ok, return_distances=False, return_indices=True)
    _ras = idx[ii[0], ii[1]], bc[ii[0], ii[1]], ok
    return _ras


def mask(name):
    """底模自带的分区蒙版（嘴唇、眼皮、耳朵……），裁成这块贴图"""
    im = Image.open(f'{h.DATA}/textures/mpfb_{name}.jpg').convert('L')
    a = np.asarray(im, float) / 255
    H, W = a.shape
    xs = (np.arange(TW) + 0.5) / TW * (V1 - V0) + V0           # v
    ys = (np.arange(TH) + 0.5) / TH * (U1 - U0) + U0           # u
    vv, uu = np.meshgrid(xs, ys)
    return map_coordinates(a, [(1 - vv) * H - 0.5, uu * W - 0.5], order=1, mode='nearest')


def noise(shape, cell, seed, octaves=1):
    out = np.zeros(shape)
    amp = 1.0
    r = np.random.default_rng(seed)
    for o in range(octaves):
        c = max(1.0, cell / 2 ** o)
        n = r.normal(size=(int(shape[0] / c) + 3, int(shape[1] / c) + 3))
        z = zoom(n, (c, c), order=3)[:shape[0], :shape[1]]
        if z.shape != shape:
            z = np.pad(z, ((0, shape[0] - z.shape[0]), (0, shape[1] - z.shape[1])), mode='edge')
        out += amp * z
        amp *= 0.5
    return out / np.sqrt(sum(0.25 ** o for o in range(octaves)))


def tint(m, w, rgb):
    """按权重 w 乘上 rgb"""
    w = np.clip(w, 0, 1)[..., None]
    return m * (1 - w + w * np.asarray(rgb, float))


def gauss(d, s):
    return np.exp(-(d / s) ** 2)


STYLE = {
    # brow：浓淡、粗细、颜色倍数；lip：嘴唇颜色；stub：胡茬 0..1；line：皱纹 0..1；liner：眼线；blush：腮红
    'm1': dict(brow=(0.95, 1.05), lip=(0.93, 0.70, 0.68), stub=0.30, seed=1),
    'm2': dict(hl='mid', brow=(0.7, 0.95), lip=(0.90, 0.68, 0.66), stub=0.32, line=0.35, seed=2),
    'm3': dict(brow=(0.9, 1.0), lip=(0.95, 0.78, 0.78), stub=0.25, seed=3, dark=1),
    'm4': dict(hl='old', scalp=0.25, scalpc=(0.5, 0.5, 0.5), brow=(0.55, 1.05), lip=(0.92, 0.75, 0.73), stub=0.22, line=1.0, spots=1, browc=(0.80, 0.80, 0.82), seed=4),
    'm5': dict(scalpc=(0.34, 0.26, 0.21), brow=(0.85, 1.1), lip=(0.95, 0.66, 0.64), stub=1.5, beardc=(0.30, 0.22, 0.17), line=0.2, red=1.3, browc=(0.42, 0.31, 0.24), seed=5),
    'm6': dict(brow=(0.95, 1.15), lip=(0.92, 0.70, 0.68), stub=0.55, line=0.25, seed=6),
    'f1': dict(hup=0.007, brow=(0.75, 0.72), lip=(0.93, 0.50, 0.52), liner=0.9, blush=0.7, seed=7),
    'f2': dict(scalpc=(0.45, 0.33, 0.24), brow=(0.7, 0.70), lip=(0.92, 0.52, 0.52), liner=0.8, blush=0.8, red=1.1, browc=(0.45, 0.33, 0.25), freck=0.5, seed=8),
    'f3': dict(brow=(0.85, 0.75), lip=(0.90, 0.60, 0.62), liner=1.0, blush=0.4, seed=9, dark=1),
    'f4': dict(hup=0.007, brow=(0.7, 0.75), lip=(0.90, 0.52, 0.52), liner=0.6, blush=0.5, line=0.4, seed=10),
    'f5': dict(scalp=0.4, scalpc=(0.5, 0.5, 0.5), brow=(0.4, 0.75), lip=(0.92, 0.66, 0.66), liner=0.2, blush=0.5, line=1.0, spots=1, browc=(0.72, 0.68, 0.66), seed=11),
    'f6': dict(hup=0.007, brow=(0.9, 0.80), lip=(0.88, 0.48, 0.48), liner=1.0, blush=0.6, seed=12),
}


def landmarks(P):
    """眼睛中心、嘴、鼻尖、下巴、耳朵的位置（人的左侧，x > 0）"""
    B = h.base()
    e = P[np.unique(B.faces['helper-l-eye'])]
    eye = e.mean(0)
    r = (e.max(0) - e.min(0)).max() / 2
    lips = P[lip_verts()]
    mouth = np.array([0, lips[:, 1].mean(), lips[:, 2].max()])
    mw = np.abs(lips[:, 0]).max()
    body = P[:13380]
    near = np.abs(body[:, 0]) < 0.004
    fr = near & (body[:, 1] > mouth[1]) & (body[:, 1] < eye[1])
    nose = body[fr][np.argmax(body[fr][:, 2])]
    return dict(eye=eye, er=r, mouth=mouth, mw=mw, nose=nose, chin=P[791], top=body[:, 1].max())


_lip = None


def lip_verts():
    global _lip
    if _lip is None:
        B = h.base()
        a = np.asarray(Image.open(f'{h.DATA}/textures/mpfb_lips.jpg').convert('L'), float) / 255
        F, U = B.faces['body'], B.uvs['body']
        uv = B.VT[U]
        H, W = a.shape
        s = a[np.clip(((1 - uv[..., 1]) * H).astype(int), 0, H - 1), np.clip((uv[..., 0] * W).astype(int), 0, W - 1)]
        _lip = np.unique(F[s > 0.5])
    return _lip


def paint(name, P):
    st = STYLE[name]
    idx, bc, ok = raster()
    pos = np.einsum('hwk,hwkc->hwc', bc, P[idx])
    N0 = h.vnormals(P, h.base().faces['body'])
    nrm = np.einsum('hwk,hwkc->hwc', bc, N0[idx])
    L = landmarks(P)
    x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]
    ax = np.abs(x)
    sh = (TH, TW)
    sd = st['seed'] * 100
    female = name[0] == 'f'
    ex, ey = L['eye'][0], L['eye'][1]
    mx, my = L['mw'], L['mouth'][1]
    front = sstep(-0.01, 0.05, z - L['eye'][2] + 0.05)
    m = np.ones(sh + (3,))
    # 皮肤：大块的深浅 + 细小的斑驳
    m *= (1 + 0.035 * noise(sh, 40, sd, 3) + 0.022 * noise(sh, 3.0, sd + 1, 1))[..., None]
    red = st.get('red', 1.0) * (0.55 if st.get('dark') else 1.0)
    cheek = gauss(np.hypot((ax - ex * 1.18), (y - (ey - 0.034)) * 1.05), 0.026) * front
    m = tint(m, cheek * 0.55 * red, (1.05, 0.88, 0.86))
    if st.get('blush'):
        bl = gauss(np.hypot((ax - ex * 1.35) * 0.8, (y - (ey - 0.030) - (ax - ex * 1.35) * 0.45) * 1.5), 0.024) * front
        m = tint(m, bl * 0.75 * st['blush'], (1.03, 0.78, 0.78))
    nose = gauss(np.linalg.norm((pos - L['nose']) * np.array([0.8, 1, 0.8]), axis=-1), 0.022)
    m = tint(m, nose * 0.6 * red, (1.04, 0.86, 0.85))
    m = tint(m, mask('ears') * 0.55, (1.04, 0.84, 0.82))
    # 额头、鼻梁偏亮，眼窝、眼袋偏暗
    m = tint(m, gauss(np.hypot(x, (y - (ey + 0.052)) * 0.9), 0.035) * front * 0.5, (1.05, 1.03, 0.99))
    sock = gauss(np.hypot((ax - ex * 0.92) * 0.75, (y - (ey - 0.0115)) * 1.7), 0.0125) * front
    m = tint(m, sock * (0.45 + 0.35 * st.get('line', 0)), (0.88, 0.78, 0.80))
    lidm = gaussian_filter(mask('eyelids'), 2.0)
    m = tint(m, lidm * 0.35, (0.96, 0.84, 0.83))
    if female and st.get('liner', 0) > 0.5:       # 淡淡的眼影
        up = gauss(np.hypot((ax - ex * 1.06) * 0.72, (y - (ey + 0.0085)) * 1.35), 0.0105) * front
        m = tint(m, up * 0.45 * st['liner'], (0.80, 0.66, 0.66))
    # 嘴唇：中间湿润一点，边缘淡出；上唇深一点
    lp = np.clip(gaussian_filter(mask('lips'), 1.4), 0, 1)
    lip = np.array(st['lip'])
    m = tint(m, lp * (0.9 if female else 0.72), lip)
    m = tint(m, lp * sstep(-0.001, 0.004, y - my) * 0.35, (0.86, 0.78, 0.78))
    seam = gauss((y - my) - 0.0009 * np.cos(x / mx * 6), 0.0011) * sstep(1.05, 0.9, ax / mx) * front
    m = tint(m, seam * 0.55, (0.42, 0.28, 0.28))
    # 胡茬 / 胡子的底色
    s = st.get('stub', 0)
    if s:
        jaw = beard_mask(pos, L)
        speck = np.clip(0.55 + 0.55 * noise(sh, 1.6, sd + 5, 1), 0, 1.6)
        m = tint(m, jaw * (1 - lp) * np.clip(s * 0.62, 0, 0.9) * speck, st.get('beardc', (0.45, 0.42, 0.42) if st.get('dark') else (0.42, 0.43, 0.47)))
    # 眉毛：沿眉弓走向的一根根毛
    dens, thick = st['brow']
    bx = (ax - ex) / 0.026                                   # -0.75 眉头 .. 0.9 眉尾
    if female:
        arch = np.interp(bx, [-0.8, -0.4, 0.1, 0.4, 0.95], [0.0160, 0.0186, 0.0212, 0.0216, 0.0160])
    else:
        arch = np.interp(bx, [-0.8, -0.4, 0.15, 0.5, 1.0], [0.0146, 0.0162, 0.0180, 0.0182, 0.0128])
    wid = np.interp(bx, [-0.86, -0.7, -0.3, 0.3, 0.7, 0.98], [0.0014, 0.0048, 0.0056, 0.0044, 0.0028, 0.0008]) * thick
    dy = (y - (ey + arch)) / np.maximum(wid, 1e-4)
    # 毛的方向：眉头朝上，往眉尾渐渐放平
    ang = np.interp(bx, [-0.8, -0.3, 0.3, 1.0], [1.15, 0.55, 0.10, -0.45])
    q1 = (ax - ex) * np.cos(ang) + (y - ey) * np.sin(ang)
    q2 = -(ax - ex) * np.sin(ang) + (y - ey) * np.cos(ang)
    r = np.random.default_rng(sd + 9)
    ph = noise(sh, 9, sd + 10, 2)
    hairs = 0.5 + 0.5 * np.sin(q2 / 0.00042 + ph * 1.6 + np.sin(q1 / 0.004) * 1.2)
    bw = np.clip(1.35 - np.abs(dy) ** 2 * 1.35, 0, 1) * sstep(-0.92, -0.62, bx) * sstep(1.06, 0.80, bx) * front
    bw = gaussian_filter(np.clip(bw * (0.85 + 0.45 * hairs), 0, 1), 0.5)
    m = tint(m, bw * dens, st.get('browc', (0.11, 0.09, 0.09)))
    # 头皮：发际线以上画上发根（短发直接看得见，长发从发片缝里透出来）
    sc = st.get('scalp', 0.62)
    if sc:
        import hair as hr
        e = hr.hairline(pos, L, st.get('hl', name[0])) + st.get('hup', 0.0)
        e = e + 0.0035 * noise(sh, 4, sd + 50, 2) + 0.002 * noise(sh, 1.5, sd + 51, 1)
        w = sstep(-0.004, 0.012, e) * (1 - np.clip(mask('ears') * 1.4, 0, 1))
        sp = np.clip(0.85 + 0.35 * noise(sh, 1.4, sd + 52, 1), 0.2, 1.3)
        m = tint(m, np.clip(w * sc * sp, 0, 0.96), st.get('scalpc', (0.13, 0.115, 0.115)))
    # 眼线：贴着眼睑边缘
    lid = lid_distance(P, pos)
    ln = st.get('liner', 0.0)
    m = tint(m, gauss(lid[0], 0.00135 + 0.0006 * ln) * (0.62 + 0.36 * ln), (0.10, 0.075, 0.075))
    m = tint(m, gauss(lid[1], 0.0011) * (0.38 + 0.2 * ln), (0.32, 0.22, 0.22))
    # 皱纹：抬头纹、鱼尾纹、法令纹
    k = st.get('line', 0)
    if k:
        w = np.zeros(sh)
        for i in range(4):
            yy = ey + 0.043 + i * 0.0095 + 0.0018 * np.sin(x * 90 + i * 1.7) + 0.0012 * noise(sh, 30, sd + 20 + i, 1)
            w += gauss(y - yy, 0.0007) * sstep(0.052, 0.03, ax) * (0.8 - 0.12 * i)
        for i in range(4):
            a = (-0.42 + i * 0.28)
            px, py = ax - (ex + 0.0225), y - (ey - 0.002)
            t = px * np.cos(a) + py * np.sin(a)
            d = -px * np.sin(a) + py * np.cos(a)
            w += gauss(d - 1.5 * t * t, 0.00055) * sstep(0.001, 0.005, t) * sstep(0.019, 0.010, t)
        # 眼袋下沿
        w += 0.8 * gauss(np.hypot((ax - ex) * 0.62, y - (ey + 0.004)) - 0.0185, 0.0009) * sstep(0.0, -0.006, y - ey + 0.006) * sstep(0.017, 0.008, np.abs(ax - ex))
        # 法令纹
        t = np.clip((L['nose'][1] + 0.004 - y) / max(1e-3, L['nose'][1] + 0.004 - (my - 0.012)), -0.3, 1.4)
        nx = 0.0205 + (mx + 0.011 - 0.0205) * np.clip(t, 0, 1.2) ** 1.25
        w += 1.1 * gauss(ax - nx, 0.0012) * sstep(-0.05, 0.12, t) * sstep(1.2, 0.85, t)
        m = tint(m, np.clip(w, 0, 1) * front * 0.42 * k, (0.62, 0.50, 0.48))
        m *= (1 + 0.02 * k * noise(sh, 2.2, sd + 31, 1))[..., None]
    if st.get('spots'):
        n = noise(sh, 7, sd + 40, 2)
        m = tint(m, sstep(1.5, 2.3, n) * 0.4, (0.78, 0.64, 0.56))
    if st.get('freck'):
        n = noise(sh, 2.6, sd + 41, 1)
        a = np.clip(cheek * 1.3 + nose + gauss(np.hypot(x, y - (ey - 0.012)), 0.03), 0, 1) * front
        m = tint(m, sstep(0.9, 1.7, n) * a * st['freck'], (0.76, 0.62, 0.54))
    # 鼻孔、耳孔更暗
    hole = gauss(np.linalg.norm(np.stack([ax - 0.0075, y - (L['nose'][1] - 0.0085), z - (L['nose'][2] - 0.012)], -1), axis=-1), 0.0042) * sstep(0.0, -0.5, nrm[..., 1])
    m = tint(m, hole, (0.25, 0.14, 0.13))
    return np.clip(m, 0.02, ENC)


def beard_mask(pos, L):
    """胡子长的地方：上唇、下巴、腮帮到鬓角"""
    x, y, z = np.abs(pos[..., 0]), pos[..., 1], pos[..., 2]
    ey, my, mx = L['eye'][1], L['mouth'][1], L['mw']
    ch = L['chin'][1]
    ny = L['nose'][1] - 0.010
    # 腮帮：从嘴角外侧到耳前，越往后越高
    ear = L['eye'][2] - 0.075
    f = np.clip((L['mouth'][2] - z) / (L['mouth'][2] - ear), 0, 1.2)      # 0 在嘴前，1 在耳前
    upy = my + 0.004 + (ey - my) * 0.95 * sstep(0.45, 1.0, f)
    lowy = np.interp(f, [0, 0.35, 0.7, 1.0], [ch - 0.010, ch - 0.004, my - 0.030, my - 0.012])
    a = sstep(0.006, -0.008, y - upy) * sstep(lowy - 0.014, lowy + 0.002, y)
    a *= sstep(1.12, 0.98, f)
    side = sstep(mx * 0.75, mx * 1.15, x)
    chin = sstep(0.002, -0.006, y - (my - 0.011))
    low = a * np.maximum(side, chin)
    must = sstep(my + 0.001, my + 0.004, y) * sstep(ny + 0.002, ny - 0.003, y) * sstep(mx * 1.18, mx * 0.95, x) * sstep(0.35, 0.2, f) * (0.55 + 0.45 * sstep(0.001, 0.005, x))
    return np.clip(np.maximum(low, must), 0, 1)


_lids = None


def lid_loops():
    """上下眼睑边缘的顶点（睫毛根部贴着的皮肤顶点），按 x 排好；左右两只眼"""
    global _lids
    if _lids is None:
        B = h.base()
        from scipy.spatial import cKDTree
        out = {}
        body = B.V[:13380]
        T = cKDTree(body)
        for s in 'lr':
            for q in '12':
                vi = np.unique(B.faces[f'helper-{s}-eyelashes-{q}'])
                d, i = T.query(B.V[vi])
                out[s + q] = np.unique(i[d < 0.03])
        _lids = out
    return _lids


def lid_distance(P, pos):
    """每个像素离上眼睑边缘 / 下眼睑边缘的距离"""
    from scipy.spatial import cKDTree
    LL = lid_loops()
    ups, los = [], []
    for s in 'lr':
        sets = [P[LL[s + '1']], P[LL[s + '2']]]
        sets.sort(key=lambda a: -a[:, 1].mean())
        for a, dst in ((sets[0], ups), (sets[1], los)):
            a = a[np.argsort(a[:, 0])]
            t = np.linspace(0, len(a) - 1, 60)
            dst.append(np.stack([np.interp(t, np.arange(len(a)), a[:, c]) for c in range(3)], 1))
    q = pos.reshape(-1, 3)
    return [cKDTree(np.concatenate(a)).query(q)[0].reshape(pos.shape[:2]) for a in (ups, los)]


def eye_tile(n=256, iris=(0.10, 0.045, 0.018), seed=0):
    """眼球正面：半径 1 = 离正前方 0.95 弧度。白眼球带一点血丝，虹膜有放射纹，上缘有眼皮的影子"""
    g = (np.arange(n) + 0.5) / n * 2 - 1
    X, Y = np.meshgrid(g, g)
    r = np.hypot(X, Y) * 0.95
    th = np.arctan2(Y, X)
    rg = np.random.default_rng(seed)
    scl = np.stack([np.full((n, n), 0.70), np.full((n, n), 0.655), np.full((n, n), 0.62)], -1)
    vein = np.clip(noise((n, n), 10, seed + 3, 3), 0, 3)
    pink = sstep(0.55, 0.95, r)[..., None] * (0.25 + 0.18 * vein[..., None])
    scl = scl * (1 - pink * np.array([0.05, 0.45, 0.42]))
    ri, rp = 0.475, 0.19
    ray = np.zeros((n, n))
    for k in (23, 41, 67):
        ray += np.sin(th * k + rg.uniform(0, 6) + 2 * np.sin(th * 5 + rg.uniform(0, 6))) / 3
    ic = np.array(iris)
    f = np.clip((r - rp) / (ri - rp), 0, 1)
    col = ic * (0.75 + 0.55 * f + 0.35 * ray * (0.3 + f))[..., None]
    col = np.where((f < 0.35)[..., None], col * (1.25 - 0.4 * f)[..., None], col)
    col *= (1 - 0.72 * sstep(0.72, 1.0, f))[..., None]          # 虹膜外缘的深色圈
    a = sstep(ri + 0.022, ri - 0.012, r)[..., None]
    out = scl * (1 - a) + col * a
    p = sstep(rp + 0.012, rp - 0.012, r)[..., None]
    out = out * (1 - p) + 0.004 * p
    shade = 1 - 0.55 * sstep(0.10, 0.72, -Y)                     # 上眼皮的影子（图里 y 向下）
    return np.clip(out * shade[..., None], 0, 1)


def to_srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def save(a, path, enc=ENC):
    Image.fromarray((to_srgb(a / enc) * 255 + 0.5).astype(np.uint8)).save(path)
