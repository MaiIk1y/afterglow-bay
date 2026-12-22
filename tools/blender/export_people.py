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


def index(out):
    """models.js：把所有衣服、头、帽子的数据文件汇总起来"""
    names = sorted(f[:-3] for f in os.listdir(out) if f.endswith('.js') and f != 'index.js')
    body = [n for n in names if n[:2] in ('m_', 'f_')]
    head = [n[5:] for n in names if n.startswith('head_')]
    with open(f'{out}/index.js', 'w') as f:
        f.write('// 自动生成，不要手改：tools/blender/export_people.py\n')
        for n in body:
            f.write(f"import {n} from './{n}.js';\n")
        for n in head:
            f.write(f"import {n} from './head_{n}.js';\n")
        f.write("import HATS from './hats.js';\n")
        f.write(f"export const BODIES = {{ {', '.join(body)} }};\nexport const HEADS = {{ {', '.join(head)} }};\nexport {{ HATS }};\n")
        f.write(f"export const BONES = {json.dumps(h.BONES)};\nexport const RANGE = {PS};\n")
    print('index', body, head)


if __name__ == '__main__':
    # python export_people.py <衣服 pkl 文件夹> <头 pkl 文件夹> <输出 js/people/data> [只导出哪几个...]
    import pickle
    kits, heads, out = sys.argv[1:4]
    only = sys.argv[4:]
    os.makedirs(out, exist_ok=True)
    want = lambda n: not only or n in only
    for f in sorted(os.listdir(kits)):
        n = f[:-4]
        if not f.endswith('.pkl') or not want(n):
            continue
        r = pickle.load(open(f'{kits}/{f}', 'rb'))
        import weights as wt
        fix = []
        for l in ('near', 'mid', 'far'):
            r[l], k = wt.clean(r[l], r['J'], n in ('f_dress', 'f_skirt'))
            fix.append(k)
        print('  权重整理', n, fix)
        hd, b = model(r, False, lift=r['sole'])
        write(f'{out}/{n}.js', f'一套衣服（{n}）的近、中、远三档网格，tools/blender/wardrobe.py 建模，底模 MakeHuman（CC0）',
              dict(j=joints(r['J'], r['sole']), sole=round(float(r['sole']), 4), lod=hd, b=b))
    for f in sorted(os.listdir(heads)):
        n = f[:-4]
        if not f.endswith('.pkl') or n == 'hats' or not want(n):
            continue
        r = pickle.load(open(f'{heads}/{f}', 'rb'))
        hd, b = model(r, True, ('face', 'hair', 'mid', 'far'))
        write(f'{out}/head_{n}.js', f'一张脸和头发（{n}），tools/blender/headkit.py 建模，底模 MakeHuman（CC0）',
              dict(j=joints(r['J'], 0.0), lod=hd, b=b))
    if want('hats') and os.path.exists(f'{heads}/hats.pkl'):
        r = pickle.load(open(f'{heads}/hats.pkl', 'rb'))
        body = {}
        for s, (hs, ln) in r.items():
            body[s] = dict(line=[round(x, 4) for x in ln])
            for k, q in hs.items():
                hd, b = model(q, False)
                body[s][k] = dict(j=joints(q['J'], 0.0), lod=hd, b=b)
        write(f'{out}/hats.js', '帽子（警帽、棒球帽、毛线帽），男女各一套，tools/blender/headkit.py 建模', body)
    if want('tex'):
        import headkit as hk
        import shutil
        hk.face_atlas(heads, f'{out}/face.jpg')
        shutil.copy(f'{heads}/hair.png', f'{out}/hair.png')
        print('贴图', os.path.getsize(f'{out}/face.jpg') // 1024, os.path.getsize(f'{out}/hair.png') // 1024, 'KB')
    index(out)
