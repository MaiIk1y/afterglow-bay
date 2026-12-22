# 把人物模型导出成游戏用的 js/people/*.js：
#   bodies.js  每套衣服三档精度（位置、法线、区域、遮蔽、骨骼权重）
#   heads.js   每张脸 + 发型三档精度
#   face.jpg / hair.png  脸和头发的贴图
import base64
import json
import os
import sys
import numpy as np
import human as h

PS = 2.2          # 位置量程（米）


def pack(p, uv=False):
    """一档零件 -> (二进制, 头信息)"""
    V, N, F = p['V'], p['N'], p['F']
    n = len(V)
    N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    pos = np.zeros((n, 4), np.int16)
    pos[:, :3] = np.round(np.clip(V / PS, -1, 1) * 32767)
    pos[:, 3] = np.clip(np.round(p.get('X', np.zeros(n)) * 32767), -32767, 32767)
    nor = np.zeros((n, 4), np.int8)
    nor[:, :3] = np.round(N * 127)
    W = p['W']
    k = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, k, 1)
    w = w / w.sum(1, keepdims=True)
    wi = np.floor(w * 255).astype(int)
    wi[:, 0] += 255 - wi.sum(1)
    k = np.where(wi > 0, k, 0)
    mis = np.zeros((n, 4), np.uint8)
    mis[:, 0] = p['R']
    mis[:, 1] = np.round(np.clip(p['A'], 0, 1.27) * 200)
    if 'T' in p:
        mis[:, 2] = np.round(np.clip(p['T'], 0, 1) * 255)
    u = np.round(np.clip(p['UV'], 0, 1) * 65535).astype(np.uint16)
    assert n < 65536
    parts = [pos.tobytes(), nor.tobytes(), k.astype(np.uint8).tobytes(), wi.astype(np.uint8).tobytes(), mis.tobytes()]
    if uv:
        parts.append(u.tobytes())
    parts.append(F.astype(np.uint16).tobytes())
    b = b''.join(parts)
    b += b'\0' * (-len(b) % 4)
    return b, dict(n=n, i=int(F.size), uv=int(uv))


def order(p):
    """按三角形出现的顺序重排顶点（显卡缓存友好）"""
    F = p['F']
    # 先按空间位置粗排三角形，再给顶点重新编号
    c = p['V'][F].mean(1)
    key = np.floor((c - c.min(0)) / 0.05).astype(int)
    o = np.lexsort((key[:, 0], key[:, 2], key[:, 1], p['R'][F[:, 0]]))
    F = F[o]
    u, idx, inv = np.unique(F.ravel(), return_index=True, return_inverse=True)
    rank = np.argsort(np.argsort(idx))
    q = {k: v[u[np.argsort(idx)]] for k, v in p.items() if k != 'F'}
    q['F'] = rank[inv].reshape(-1, 3)
    return q


def model(r, uv=False, lods=('near', 'mid', 'far'), lift=0.0):
    out, blob = [], b''
    for l in lods:
        p = order(r[l])
        p['V'] = p['V'] + np.array([0, lift, 0])
        b, hd = pack(p, uv)
        hd['o'] = len(blob)
        out.append(hd)
        blob += b
    return out, base64.b64encode(blob).decode()


def joints(J, lift):
    return [[round(float(x), 4) for x in (J[b] + np.array([0, lift, 0]))] for b in h.BONES]


def write(path, head, body):
    with open(path, 'w') as f:
        f.write(f'// 自动生成，不要手改：{head}\n')
        f.write('export default ' + json.dumps(body, ensure_ascii=False, separators=(',', ':')) + ';\n')
    print(path, os.path.getsize(path) // 1024, 'KB')
