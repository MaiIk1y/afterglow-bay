"""预览：python preview.py 名字 [左前 lf | 左后 lb | 侧 s | 上 t | 舱内 c] [细节级] → /tmp/boats/名字_视角.jpg"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np
from mathutils import Vector

import boats
from boatkit import *

PAINT = {HULL: 0x16324a, PA: 0xe8502a, PB: 0xe8502a, CLOTH: 0x1f3a5a}
ROUGH = {GEL: 0.15, MATT: 0.7, TEAK: 0.75, GLASS: 0.03, CLEAR: 0.03, CHROME: 0.12, RUB: 0.8, HULL: 0.15, PA: 0.12, PB: 0.2, CLOTH: 0.95, WOOD: 0.15, FAB: 0.85, CARB: 0.12}


def scene(name, view, lod=0, w=800, h=450, spp=14):
    big = name in ('superyacht', 'cargo', 'bulk', 'cruiser')
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; m = Model(lod); boats.BOATS[name](m); L, W = boats.SIZE[name]; mats = {}
    for V, F, c, mt, sm in m.parts:
        cc = PAINT.get(mt, c); k = (cc, mt)
        if k not in mats:
            q = bpy.data.materials.new('m'); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; col = (*lin(cc), 1); b.inputs['Base Color'].default_value = col; b.inputs['Roughness'].default_value = ROUGH.get(mt, 0.5)
            if mt == CHROME: b.inputs['Metallic'].default_value = 1
            if mt in (LIGHT, SCREEN): b.inputs['Emission Color'].default_value = col; b.inputs['Emission Strength'].default_value = 2
            if mt in (GEL, HULL, PA): b.inputs['Coat Weight'].default_value = 0.6
            if mt == CLEAR: b.inputs['Alpha'].default_value = 0.35
            mats[k] = q
        me = bpy.data.meshes.new('x'); me.from_pydata([(x, -z, y) for x, y, z in V], [], F); me.materials.append(mats[k]); me.validate(); me.update()
        for p in me.polygons: p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(sm)); sc.collection.objects.link(bpy.data.objects.new('x', me))
    sea = bpy.data.meshes.new('s'); sea.from_pydata([(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)], [], [(0, 1, 2, 3)]); q = bpy.data.materials.new('sea'); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.01, 0.07, 0.10, 1); b.inputs['Roughness'].default_value = 0.12; sea.materials.append(q); sc.collection.objects.link(bpy.data.objects.new('s', sea))
    wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; n = wd.node_tree; g = n.nodes.new('ShaderNodeTexGradient'); tc = n.nodes.new('ShaderNodeTexCoord'); mp = n.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, math.pi / 2, 0); r = n.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (0.75, 0.82, 0.9, 1); r.color_ramp.elements[1].color = (0.12, 0.28, 0.6, 1)
    n.links.new(tc.outputs['Generated'], mp.inputs[0]); n.links.new(mp.outputs[0], g.inputs[0]); n.links.new(g.outputs[0], r.inputs[0]); n.links.new(r.outputs[0], n.nodes['Background'].inputs[0]); n.nodes['Background'].inputs[1].default_value = 0.8
    su = bpy.data.lights.new('su', 'SUN'); su.energy = 4; su.angle = 0.02; o = bpy.data.objects.new('su', su); o.rotation_euler = (math.radians(48), 0, math.radians(35)); sc.collection.objects.link(o)
    top = max(V[:, 1].max() for V, *_ in m.parts); d = {'lf': (0.78, 0.36, 1.0), 'lb': (0.75, 0.42, -1.0), 's': (1, 0.12, 0.0), 't': (0.25, 1.0, -0.35), 'c': (0.32, 0.62, -0.75), 'f': (0.2, 0.25, 1)}[view]; d = np.array(d) / np.linalg.norm(d); tgt = np.array([0, min(top * 0.35, L * 0.12), 0.0]); dist = max(L * 1.18, top * 1.9 if not big else 0) * (0.72 if view == 'c' else 1); e = tgt + d * dist
    cam = bpy.data.cameras.new('c'); cam.lens = 45; co = bpy.data.objects.new('c', cam); co.location = (e[0], -e[2], e[1]); co.rotation_euler = (Vector((tgt[0], -tgt[2], tgt[1])) - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(co); sc.camera = co
    sc.render.engine = 'CYCLES'; sc.cycles.samples = spp; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.view_settings.view_transform = 'AgX'; sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 90
    os.makedirs('/tmp/boats', exist_ok=True); sc.render.filepath = f'/tmp/boats/{name}_{view}.jpg'; bpy.ops.render.render(write_still=True)
    print(name, view, 'faces', sum(len(F) for _, F, *_ in m.parts), 'tris', sum(sum(len(f) - 2 for f in F) for _, F, *_ in m.parts))


if __name__ == '__main__':
    a = sys.argv[1:]
    for v in (a[1] if len(a) > 1 else 'lf,lb').split(','): scene(a[0], v, int(a[2]) if len(a) > 2 else 0)
