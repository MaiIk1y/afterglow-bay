# 渲染 headkit.py 做好的头（直接用导出的三档数据和贴图）：python preview_head.py m1,f1 <输出.png> [视角] [帽子]
import os
import pickle
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import numpy as np
import bpy
import facetex as ft
import garment as g
import headkit as hk
import prender as pr
import render as rd

D = '/tmp/hum/head'
AT = f'/tmp/hum/out/_atlas{os.getpid()}.jpg'
names, out = sys.argv[1].split(','), sys.argv[2]
views = sys.argv[3].split(',') if len(sys.argv) > 3 else ['face34']
hat = sys.argv[4] if len(sys.argv) > 4 else None
lods = os.environ.get('LOD', 'near,mid,far').split(',')
TONE = {'m1': 0xc6946f, 'm2': 0xd4a888, 'm3': 0x5c3823, 'm4': 0xcc9c78, 'm5': 0xe0bca0, 'm6': 0xb07c58, 'f1': 0xe0bca0, 'f2': 0xe6c4aa, 'f3': 0x6b4229, 'f4': 0xd4a888, 'f5': 0xdcb498, 'f6': 0xb98560}
HC = {'m1': 0x1b1511, 'm2': 0x1b1511, 'm3': 0x120d0b, 'm4': 0xa8a8a4, 'm5': 0x5a3e28, 'm6': 0x1b1410, 'f1': 0x15100e, 'f2': 0x8a6a43, 'f3': 0x1a100c, 'f4': 0x3d2a1d, 'f5': 0xc8c8c4, 'f6': 0x2a1c14}
hk.face_atlas(D, AT)
sc = pr.scene((300, 340), 10)
fi = bpy.data.images.load(AT)
hi = bpy.data.images.load(D + '/hair.png')
hi.colorspace_settings.name = 'Non-Color'


def flip(uv):
    q = uv.copy()
    q[:, 1] = 1 - q[:, 1]
    return q


def tmat(n, img, scale, rough, alpha=False, lum=False):
    m = pr.mat(n, 0xffffff, rough)
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    t = nt.nodes.new('ShaderNodeTexImage')
    t.image = img
    v = nt.nodes.new('ShaderNodeVertexColor')
    v.layer_name = 'col'
    m1 = nt.nodes.new('ShaderNodeVectorMath')
    m1.operation = 'MULTIPLY'
    if lum:
        s = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(t.outputs['Color'], s.inputs[0])
        nt.links.new(s.outputs['Red'], m1.inputs[0])
    else:
        nt.links.new(t.outputs['Color'], m1.inputs[0])
    m2 = nt.nodes.new('ShaderNodeVectorMath')
    m2.operation = 'SCALE'
    m2.inputs['Scale'].default_value = scale
    nt.links.new(v.outputs['Color'], m1.inputs[1])
    nt.links.new(m1.outputs[0], m2.inputs[0])
    nt.links.new(m2.outputs[0], b.inputs['Base Color'])
    if alpha:
        th = nt.nodes.new('ShaderNodeMath')
        th.operation = 'GREATER_THAN'
        th.inputs[1].default_value = 0.4
        nt.links.new(t.outputs['Alpha'], th.inputs[0])
        nt.links.new(th.outputs[0], b.inputs['Alpha'])
    return m


hats, line = {}, None
if hat:
    hats = pickle.load(open(D + '/hats.pkl', 'rb'))
ps, dx = [], 0
shots = []
for n in names:
    r = pickle.load(open(f'{D}/{n}.pkl', 'rb'))
    for l in lods:
        skin, hc = rd.srgb(TONE[n]), rd.srgb(HC[n])
        parts = [r['face'], r['hair']] if l == 'near' else [r[l]]
        for j, p in enumerate(parts):
            F = p['F']
            if hat:            # 帽檐以上的头发不画
                k, sl = hats[n[0]][1]
                yy = p['V'][F].mean(1)
                F = F[~((p['R'][F[:, 0]] == g.HAIR) & (yy[:, 1] > k + sl * yy[:, 2] + 0.006))]
            col = np.where((p['R'] == g.SKIN)[:, None], skin, np.where((p['R'] == g.HAIR)[:, None], hc, np.where((p['R'] == g.EYE)[:, None], 1.0, 0.01))) * p['A'][:, None]
            ishair = l == 'near' and j == 1
            m = tmat(f'{n}{l}{j}', hi if ishair else fi, 1.35 if ishair else 1.25, 0.5, ishair, ishair)
            if not ishair:
                col = np.where((p['R'] == g.HAIR)[:, None], col * 0.8, col)
            pr.obj(f'{n}{l}{j}', p['V'], F, m, col=col, uv=flip(p['UV'])[F], N=p['N'], dx=dx)
        if hat:
            q = hats[n[0]][0][hat][l]
            pal = {g.HAT: 0x1c2536, g.TRIM: 0x111113, g.METAL: 0xc0b070}
            col = np.array([rd.srgb(pal[int(x)]) for x in q['R']]) * q['A'][:, None]
            pr.obj(f'{n}{l}hat', q['V'], q['F'], pr.mat(f'{n}{l}hat', 0xffffff, 0.7, vcol=True), col=col, N=q['N'], dx=dx)
        shots.append((n, l, dx))
        dx += 1.1
s = (r['face']['V'][:, 1].max() - 0.12) / 1.62
for v in views:
    for n, l, d in shots:
        p = f'/tmp/hum/out/_hk{n}{l}{v}.png'
        pr.shoot(sc, v, p, dx=d, sc_h=s)
        ps.append(p)
rd.montage(ps, out, len(shots))
os.remove(AT)
