# 十二张脸：性别、年龄、人种混合 + 五官细节。都接在同一个参考体型的脖子上
import numpy as np
import human as h
from carkit import sstep

A, C, K = 'asian', 'caucasian', 'african'
REF = {
    'm': dict(gender=1.0, age=0.5, muscle=0.6, weight=0.5, height=0.5, prop=0.6, race={A: 0.5, C: 0.4, K: 0.1}),
    'f': dict(gender=0.0, age=0.5, muscle=0.5, weight=0.45, height=0.5, prop=0.7, cup=0.45, firm=0.65, race={A: 0.5, C: 0.4, K: 0.1}),
}
HEIGHT = {'m': 1.76, 'f': 1.66}

HEADS = {
    # 主角：二十七八岁，亚欧混血
    'm1': dict(gender=1.0, age=0.52, muscle=0.62, weight=0.42, race={A: 0.62, C: 0.38}, detail={
        'chin/chin-width-incr': 0.25, 'chin/chin-jaw-drop-incr': 0.2, 'nose/nose-scale-horiz-decr': 0.25, 'eyes/eye-scale-incr': 0.25, 'head/head-square': 0.25}),
    # 中年发福
    'm2': dict(gender=1.0, age=0.70, muscle=0.45, weight=0.78, race={A: 0.85, C: 0.15}, detail={'head/head-round': 0.4, 'neck/neck-double-incr': 0.3}),
    # 非裔青年
    'm3': dict(gender=1.0, age=0.50, muscle=0.6, weight=0.45, race={K: 0.95, C: 0.05}, detail={'chin/chin-width-incr': 0.15, 'eyes/eye-scale-incr': 0.15}),
    # 老人
    'm4': dict(gender=1.0, age=0.93, muscle=0.4, weight=0.45, race={A: 0.6, C: 0.4}, detail={'mouth/mouth-laugh-lines-in': 0.3}),
    # 欧裔，三十多，留胡子
    'm5': dict(gender=1.0, age=0.58, muscle=0.6, weight=0.5, race={C: 1.0}, detail={'chin/chin-prominent-incr': 0.2, 'nose/nose-hump-incr': 0.3}),
    # 拉美裔，四十岁（警察也用他）
    'm6': dict(gender=1.0, age=0.60, muscle=0.7, weight=0.55, race={C: 0.55, K: 0.2, A: 0.25}, detail={'chin/chin-width-incr': 0.4, 'head/head-square': 0.4}),
    'f1': dict(gender=0.0, age=0.48, muscle=0.45, weight=0.4, race={A: 0.88, C: 0.12}, detail={'eyes/eye-scale-incr': 0.35, 'head/head-oval': 0.3, 'nose/nose-scale-horiz-decr': 0.2}),
    'f2': dict(gender=0.0, age=0.48, muscle=0.5, weight=0.4, race={C: 0.95, A: 0.05}, detail={'eyes/eye-scale-incr': 0.2, 'mouth/mouth-scale-horiz-incr': 0.15}),
    'f3': dict(gender=0.0, age=0.49, muscle=0.5, weight=0.45, race={K: 0.95, C: 0.05}, detail={'eyes/eye-scale-incr': 0.25}),
    'f4': dict(gender=0.0, age=0.66, muscle=0.45, weight=0.6, race={A: 0.6, C: 0.4}, detail={'eyes/eye-scale-incr': 0.1}),
    'f5': dict(gender=0.0, age=0.92, muscle=0.4, weight=0.5, race={A: 0.5, C: 0.5}),
    'f6': dict(gender=0.0, age=0.52, muscle=0.5, weight=0.48, race={C: 0.5, K: 0.25, A: 0.25}, detail={'eyes/eye-scale-incr': 0.2, 'mouth/mouth-lowerlip-volume-incr': 0.2}),
}


def head_verts(name, ref_body):
    """这张脸的顶点（接在参考体型上：脖子以下和参考体型一样）"""
    sp = dict(HEADS[name])
    r = REF[name[0]]
    sp['height'], sp['prop'] = r['height'], r['prop']
    if name[0] == 'f':
        sp['cup'], sp['firm'] = r['cup'], r['firm']
    V = h.shape(sp)
    P, J = h.pose_rest(V)
    # 头的大小按成年人的平均值统一：下巴到头顶约 0.225（男）、0.212（女）
    top = P[:13380, 1].max()
    chin = P[chin_vert(), 1]
    k = (0.226 if name[0] == 'm' else 0.213) / (top - chin)
    P, J = P * k, {b: j * k for b, j in J.items()}
    R, Jr = ref_body.P, ref_body.J
    off = Jr['head'] - J['head']
    P = P + off
    W = h.weights()
    w = W[:, h.BI['head']].copy()
    L, has = h.laplace(h.all_faces(), len(W))
    for _ in range(10):
        w = np.where(has, L @ w, w)
    w = sstep(0.15, 0.85, w)[:, None]
    # 不属于皮肤的小零件（眼球、睫毛）整个跟着头走
    w[14598:14992] = 1
    return R * (1 - w) + P * w


CHIN = 791      # 底模自带的量尺寸用的顶点：下巴底


def chin_vert():
    return CHIN
