# 人物检查图：Cycles（CPU）+ 影棚灯，几个机位拼成一张
import os
import numpy as np
import bpy
from mathutils import Vector
import render as rd

VIEWS = {  # 机位、目标、视场角（游戏坐标，人脸朝 +z）
    'front': ((0, 1.0, 5.2), (0, 0.9, 0), 21),
    'f34': ((2.6, 1.35, 4.3), (0, 0.9, 0), 22),
    'side': ((5.2, 1.1, 0), (0, 0.9, 0), 21),
    'back': ((-1.5, 1.4, -4.8), (0, 0.9, 0), 22),
    'face': ((0.0, 1.60, 1.35), (0, 1.60, 0.05), 17),
    'face34': ((0.75, 1.63, 1.12), (0, 1.60, 0.03), 17),
    'faceside': ((1.35, 1.60, 0.03), (0, 1.60, 0.03), 17),
    'faceback': ((-0.7, 1.72, -1.15), (0, 1.60, 0.0), 17),
    'bust': ((0.7, 1.55, 2.2), (0, 1.36, 0), 20),
    'top': ((0.25, 2.6, 0.9), (0, 1.62, 0.0), 17),
    'legs': ((1.5, 0.9, 2.6), (0, 0.5, 0), 24),
    'feet': ((0.75, 0.55, 1.1), (0, 0.08, 0.05), 24),
    'hand': ((1.1, 0.95, 0.55), (0.25, 0.8, 0.07), 16),
}


def mat(name, col, rough=0.5, metal=0.0, sss=0.0, vcol=False, tex=None, alpha=False, sheen=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    c = rd.srgb(col) if isinstance(col, int) else col
    b.inputs['Base Color'].default_value = (c[0], c[1], c[2], 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (0.012, 0.004, 0.002)
        b.inputs['Subsurface Scale'].default_value = 1.0
    if sheen:
        b.inputs['Sheen Weight'].default_value = sheen
    if vcol:
        a = nt.nodes.new('ShaderNodeVertexColor')
        a.layer_name = 'col'
        nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    if tex is not None:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = tex
        if vcol:
            mx = nt.nodes.new('ShaderNodeMix')
            mx.data_type = 'RGBA'
            mx.blend_type = 'MULTIPLY'
            mx.inputs[0].default_value = 1.0
            nt.links.new(a.outputs['Color'], mx.inputs[6])
            nt.links.new(t.outputs['Color'], mx.inputs[7])
            nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        else:
            nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if alpha:
            nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    return m


def obj(name, V, F, material, col=None, uv=None, N=None, dx=0.0):
    """V 顶点（y 向上），F 面（三角或四边），col 每顶点线性颜色，uv 每个角的 UV（按面展开）"""
    P = np.stack([V[:, 0] + dx, -V[:, 2], V[:, 1]], 1)
    me = bpy.data.meshes.new(name)
    F = np.asarray(F)
    me.from_pydata(P.tolist(), [], F.tolist())
    me.materials.append(material)
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool))
    if col is not None:
        a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel())
    if uv is not None:
        l = me.uv_layers.new(name='uv')
        l.data.foreach_set('uv', np.asarray(uv, np.float32).reshape(-1))
    me.update()
    if N is not None:
        Nb = np.stack([N[:, 0], -N[:, 2], N[:, 1]], 1)
        me.normals_split_custom_set_from_vertices(Nb.tolist())
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def scene(res=(420, 640), samples=20):
    sc = rd.setup(res, samples)
    if os.environ.get('BL_THREADS'):          # 几个任务同时跑的时候每个少占点 CPU
        sc.render.threads_mode = 'FIXED'
        sc.render.threads = int(os.environ['BL_THREADS'])
    for o in list(sc.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)

    def area(loc, size, power, col=(1, 1, 1), tgt=(0, 1.0, 0)):
        l = bpy.data.lights.new('a', 'AREA')
        l.size, l.energy, l.color = size, power, col
        o = bpy.data.objects.new('a', l)
        P = Vector((loc[0], -loc[2], loc[1]))
        o.location = P
        o.rotation_euler = (Vector((tgt[0], -tgt[2], tgt[1])) - P).to_track_quat('-Z', 'Y').to_euler()
        sc.collection.objects.link(o)
    area((2.4, 3.0, 3.2), 1.0, 170, (1, 0.96, 0.9))
    area((-3.0, 2.0, 1.6), 2.0, 50, (0.85, 0.92, 1))
    area((-1.2, 2.8, -3.2), 1.0, 130)
    sc.world.node_tree.nodes.get('Background').inputs['Strength'].default_value = 0.55
    return sc


def shoot(sc, name, path, dx=0.0, sc_h=1.0):
    pos, tgt, fov = VIEWS[name]
    cam = sc.camera
    P = Vector((pos[0] + dx, -pos[2], pos[1] * sc_h))
    T = Vector((tgt[0] + dx, -tgt[2], tgt[1] * sc_h))
    cam.location = P
    cam.rotation_euler = (T - P).to_track_quat('-Z', 'Y').to_euler()
    cam.data.angle = np.radians(fov)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def sheet(sc, views, out, cols=4, dx=0.0, sc_h=1.0):
    ps = []
    for v in views:
        p = f'/tmp/hum/out/_v_{os.path.basename(out)}_{v}.png'
        shoot(sc, v, p, dx, sc_h)
        ps.append(p)
    rd.montage(ps, out, cols)
    for p in ps:
        os.remove(p)
