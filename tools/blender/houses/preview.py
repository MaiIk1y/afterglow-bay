"""用 Cycles 把房子模型渲染出来检查。
用法（blender 模块的 python）：python preview.py <模块名> [级别] [输出.png] [视角 front,f34,back,street,porch…]"""
import importlib
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector

import kit

COL = {kit.WALL: '#8f9a82', kit.WALL2: '#7c6a54', kit.TRIM: '#ece7db', kit.ROOF: '#4a4542', kit.GUTT: '#e4e0d6', kit.CONC: '#a9a59c', kit.MASON: '#8d6a58', kit.DOOR: '#6b2f22',
       kit.GARAGE: '#e8e4da', kit.METAL: '#1c1c1e', kit.LAMP: '#ffe2ae', kit.DECK: '#8a7762', kit.DARK: '#0c0c0d', kit.SOFF: '#dcd8cc', kit.TILE: '#a4563a', kit.SHUT: '#2f4438',
       kit.SOLAR: '#10151f', kit.ALU: '#b9bcc0', kit.STEEL: '#8f9396', kit.SASH: '#f4f2ea', kit.LEAF: '#3f5a2a', kit.SOIL: '#3a2c20', kit.CEDAR: '#9a6844', kit.CEDARH: '#8f6040', kit.PAVE: '#b5afa3', kit.GLASS: '#1a2228'}
VIEWS = {'front': ((0, 1.9, 15), (0, 2.6, 0)), 'f34': ((9, 2.2, 13), (0, 2.4, 0.5)), 'fl': ((-10, 2.0, 12), (0, 2.4, 0.5)), 'back': ((-9, 3.5, -13), (0, 2.2, 0)), 'top': ((10, 13, 13), (0, 2.0, 0)),
         'porch': ((2.8, 1.8, 9.2), (0.6, 1.9, 2.5)), 'close': ((-4.4, 1.7, 7.6), (-3.0, 1.9, 2.8)), 'side': ((13, 2.4, 1), (0, 2.4, -1)),
         'up': ((6.5, 1.0, 8.2), (3.6, 2.9, 4.4)), 'high': ((9, 7.5, 12), (0, 2.6, 0)), 'highl': ((-9, 7.5, 12), (0, 2.6, 0)), 'bl': ((-13, 2.4, -3), (0, 2.6, 0)),
         'v1': ((-7, 1.8, 19), (0.5, 3.0, 0)), 'v2': ((13, 2.2, 17), (0, 3.0, 0)), 'v3': ((-13, 3.0, -17), (0, 2.8, 0)), 'v4': ((14, 12, 16), (0, 2, 0)), 'v5': ((13, 9, -17), (0, 2, 0)),
         'v6': ((-2, 1.7, 10.5), (-2.4, 1.9, 3)), 'v7': ((4.5, 1.7, -11), (-1.5, 1.8, -5)), 'v8': ((3, 1.7, 13), (5, 2.6, 4))}


def srgb(h):
    h = h.lstrip('#')
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return (*np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4), 1)


def scene(m, res=(800, 500), samples=10):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = 2
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.5, 0.62, 0.85, 1); bg.inputs[1].default_value = 0.9
    P, A, Q, M, N, K = m.arrays()
    X = np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
    faces = [tuple(q) if q[2] != q[3] else tuple(q[:3]) for q in Q.tolist()]
    me = bpy.data.meshes.new('h')
    me.from_pydata(X.tolist(), [], faces)
    ids = sorted(set(min(int(v), kit.GLASS) for v in M))
    for i in ids:
        mt = bpy.data.materials.new(str(i)); mt.use_nodes = True
        b = mt.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = srgb(COL.get(i, '#ff00ff'))
        b.inputs['Roughness'].default_value = 0.08 if i == kit.GLASS else 0.75
        if i == kit.LAMP:
            b.inputs['Emission Color'].default_value = srgb(COL[i]); b.inputs['Emission Strength'].default_value = 2
        # 背面朝外的面用洋红色标出来，方便找反了的面
        nt = mt.node_tree
        g = nt.nodes.new('ShaderNodeNewGeometry'); e = nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value = (1, 0, 0.8, 1)
        mx = nt.nodes.new('ShaderNodeMixShader'); lp = nt.nodes.new('ShaderNodeLightPath'); mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'
        nt.links.new(g.outputs['Backfacing'], mu.inputs[0]); nt.links.new(lp.outputs['Is Camera Ray'], mu.inputs[1])
        nt.links.new(mu.outputs[0], mx.inputs[0]); nt.links.new(b.outputs[0], mx.inputs[1]); nt.links.new(e.outputs[0], mx.inputs[2])
        nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
        me.materials.append(mt)
    lut = {v: k for k, v in enumerate(ids)}
    me.polygons.foreach_set('material_index', [lut[min(int(v), kit.GLASS)] for v in M])
    ob = bpy.data.objects.new('h', me); sc.collection.objects.link(ob)
    gm = bpy.data.meshes.new('g'); gm.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)])
    mt = bpy.data.materials.new('g'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = srgb('#6f8350')
    gm.materials.append(mt); sc.collection.objects.link(bpy.data.objects.new('g', gm))
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 4.2; s.angle = 0.01; s.color = (1, 0.93, 0.82)
    so = bpy.data.objects.new('s', s); so.rotation_euler = Vector((0.55, 0.62, 0.9)).to_track_quat('Z', 'Y').to_euler(); 
    so.rotation_euler = Vector((0.55, -0.62, 0.9)).to_track_quat('Z', 'Y').to_euler()
    sc.collection.objects.link(so)
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
    return sc, co


def shoot(sc, cam, view, path, lens=30):
    p, t = view
    cam.data.lens = lens
    a, b = Vector((p[0], -p[2], p[1])), Vector((t[0], -t[2], t[1]))
    cam.location = a
    cam.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    name = sys.argv[1]
    lod = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    out = sys.argv[3] if len(sys.argv) > 3 else f'/tmp/{name}.png'
    vs = (sys.argv[4] if len(sys.argv) > 4 else 'f34,fl').split(',')
    m = importlib.import_module(name).make(lod)
    print(name, 'lod', lod, '三角形', m.tris(), '窗', m.nwin)
    sc, cam = scene(m)
    from PIL import Image
    ims = []
    for v in vs:
        f = out.replace('.png', f'_{v}.png'); shoot(sc, cam, VIEWS[v], f); ims.append(Image.open(f).convert('RGB'))
    w, h = ims[0].size
    cols = 2 if len(ims) > 1 else 1
    s = Image.new('RGB', (w * cols, h * ((len(ims) + cols - 1) // cols)))
    for i, im in enumerate(ims):
        s.paste(im, ((i % cols) * w, (i // cols) * h))
    s.save(out)
