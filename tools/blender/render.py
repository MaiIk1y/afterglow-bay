# 用 Cycles（CPU）渲染检查图：影棚灯光 + 地面 + 几个机位，拼成一张图
import numpy as np
import bpy
from mathutils import Vector
import carkit as ck

# 材质：颜色（sRGB）、粗糙度、金属度，可选：清漆、透光、发光
LOOK = {
    'paint': (0x1d3f7a, 0.32, 0.55, dict(coat=1.0)),
    'paintDoor': (0x1d3f7a, 0.32, 0.55, dict(coat=1.0)),
    'trim': (0x151618, 0.55, 0.0, {}),
    'gloss': (0x060708, 0.12, 0.0, dict(coat=0.6)),
    'under': (0x0b0b0c, 0.92, 0.0, {}),
    'well': (0x060606, 0.95, 0.0, {}),
    'seam': (0x030303, 0.9, 0.0, {}),
    'chrome': (0xdfe1e4, 0.1, 1.0, {}),
    'head': (0xd0d5da, 0.06, 0.85, {}),
    'tail': (0x700907, 0.12, 0.0, dict(em=(0xff1a10, 0.4))),
    'amber': (0xc86a10, 0.15, 0.0, {}),
    'lens': (0xb8bcc0, 0.08, 0.7, {}),
    'plate': (0xe9e7df, 0.45, 0.0, {}),
    'grille': (0x0c0d0e, 0.4, 0.5, {}),
    'seat': (0x1f1d1c, 0.78, 0.0, {}),
    'dash': (0x111213, 0.65, 0.0, {}),
    'steel': (0x7c8186, 0.35, 1.0, {}),
    'leather': (0x7a4a2c, 0.6, 0.0, {}),
    'stripe': (0xf1efe8, 0.35, 0.0, dict(coat=1.0)),
    'glass': (0x0b0f13, 0.03, 0.0, dict(trans=0.68)),
    'tire': (0x1a1a1b, 0.9, 0.0, {}),
    'rim': (0xc4c8cc, 0.22, 1.0, {}),
}


def srgb(h):
    c = np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255]) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def make_mat(name, paint=None):
    col, rough, metal, ex = LOOK[name]
    if paint is not None and name.startswith('paint'):
        col = paint
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    c = srgb(col)
    b.inputs['Base Color'].default_value = (c[0], c[1], c[2], 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if 'coat' in ex:
        b.inputs['Coat Weight'].default_value = ex['coat']
        b.inputs['Coat Roughness'].default_value = 0.03
    if 'trans' in ex:
        b.inputs['Transmission Weight'].default_value = ex['trans']
        b.inputs['IOR'].default_value = 1.5
    if 'em' in ex:
        e = srgb(ex['em'][0])
        b.inputs['Emission Color'].default_value = (e[0], e[1], e[2], 1)
        b.inputs['Emission Strength'].default_value = ex['em'][1]
    return m


def setup(res=(960, 540), samples=28):
    import os
    if os.environ.get('RENDER_FAST'):          # 快速预览：小图、少采样
        res, samples = (720, 405), 12
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    try:
        sc.cycles.use_denoising = True
    except Exception:
        pass
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in sc.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes.get('Background')
    # 天空：上亮下暗的渐变（让车漆上能看出地平线反光）
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.47
    ramp.color_ramp.elements[0].color = (0.12, 0.12, 0.13, 1)
    ramp.color_ramp.elements[1].position = 0.62
    ramp.color_ramp.elements[1].color = (0.75, 0.82, 0.95, 1)
    mp = nt.nodes.new('ShaderNodeMapRange')
    mp.inputs['From Min'].default_value = -1
    mp.inputs['From Max'].default_value = 1
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], mp.inputs['Value'])
    nt.links.new(mp.outputs['Result'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.0
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.2
    sun.data.angle = 0.05
    sun.rotation_euler = (0.75, 0.15, 0.9)
    sc.collection.objects.link(sun)
    # 地面
    gm = bpy.data.meshes.new('ground')
    s = 40
    gm.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    g = bpy.data.objects.new('ground', gm)
    mat = bpy.data.materials.new('g')
    mat.use_nodes = True
    p = mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value = (0.16, 0.16, 0.165, 1)
    p.inputs['Roughness'].default_value = 0.7
    gm.materials.append(mat)
    sc.collection.objects.link(g)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    return sc


def wheels(wheel, mats):
    """简单的轮胎 + 轮毂，只用来看比例"""
    r, w, x, zf, zr = wheel['r'], wheel['w'], wheel['x'], wheel['zf'], wheel['zr']
    out = []
    tire = [[-w / 2, r * 0.66], [-w / 2, r * 0.86], [-w * 0.45, r * 0.955], [-w * 0.36, r], [w * 0.36, r], [w * 0.45, r * 0.955], [w / 2, r * 0.86], [w / 2, r * 0.66]]
    rim = [[w / 2 - 0.005, 0.0], [w / 2 - 0.005, r * 0.66], [w / 2 - 0.03, r * 0.62]]
    for sx in (1, -1):
        for zz in (zf, zr):
            R = ck.rot('y', np.pi / 2 * sx)
            t = ck.lathe_mesh(tire, 32, 0, [sx * x, r, zz], R)
            rm = ck.lathe_mesh(rim, 32, 1, [sx * x, r, zz], R)
            out.append(ck.Mesh.join([t, rm]))
    m = ck.Mesh.join(out)
    return ck.to_blender(m, 'wheels', mats=[mats['tire'], mats['rim']])


VIEWS = {  # 机位（游戏坐标 x, y, z）、目标点、视场角
    'f34': ((4.4, 1.75, 5.6), (0, 0.62, 0.25), 38),
    'r34': ((-4.3, 1.95, -5.7), (0, 0.66, -0.25), 38),
    'side': ((10.5, 0.85, 0.0), (0, 0.66, 0.0), 28),
    'front': ((0.0, 0.85, 10.0), (0, 0.68, 0), 13),
    'rear': ((0.0, 0.95, -10.0), (0, 0.7, 0), 13),
    'top': ((0.0, 12.0, 0.001), (0, 0, 0), 24),
    'f34low': ((3.2, 0.9, 4.4), (0.1, 0.62, 0.6), 48),
    'detail_f': ((2.1, 1.05, 3.9), (0.45, 0.62, 1.95), 40),
    'detail_r': ((2.0, 1.3, -3.9), (0.45, 0.85, -2.05), 40),
    'cabin': ((2.4, 1.9, 0.6), (0, 0.95, -0.25), 50),
}


def shoot(sc, name, path, s=1.0, hy=1.0, far=1.0):
    """s：按车长缩放机位（轿车 4.7 m 为 1），hy：按车高缩放机位和目标点的高度，far：机位沿视线往后退的倍数（高车用）"""
    pos, tgt, fov = VIEWS[name]
    pos = (pos[0] * s, pos[1] * hy, pos[2] * s)
    tgt = (tgt[0] * s, tgt[1] * hy, tgt[2] * s)
    pos = tuple(t + (p - t) * far for p, t in zip(pos, tgt))
    cam = sc.camera
    P = Vector((pos[0], -pos[2], pos[1]))
    Tg = Vector((tgt[0], -tgt[2], tgt[1]))
    cam.location = P
    d = Tg - P
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    cam.data.angle = np.radians(fov)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def montage(paths, out, cols=2):
    from PIL import Image
    ims = [Image.open(p) for p in paths]
    w, h = ims[0].size
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new('RGB', (w * cols, h * rows))
    for i, im in enumerate(ims):
        sheet.paste(im.convert('RGB'), ((i % cols) * w, (i // cols) * h))
    sheet.save(out)
