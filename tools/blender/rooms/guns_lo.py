# 把 guns.mjs 导出的武器模型减面，给枪店的墙架和柜台用：python guns_lo.py <guns.json> <输出.npz>
import sys, json, bpy, numpy as np
src, out = sys.argv[1:3]
R, G = {}, json.load(open(src))
N = dict(pistol=520, revolver=620, smg=620, shotgun=700, rifle=820, sniper=820, rocket=700, grenade=420, knife=260, bat=200)
for n, k in N.items():
    P = np.array(G[n]['position']).reshape(-1, 3); C = np.array(G[n]['color']).reshape(-1, 3); M = np.array(G[n]['aM']).reshape(len(P), -1)
    u, i = np.unique((P * 2e4).round().astype(int), axis=0, return_inverse=True); i = i.reshape(-1, 3); i = i[(i[:, 0] != i[:, 1]) & (i[:, 1] != i[:, 2]) & (i[:, 0] != i[:, 2])]
    F0 = np.arange(len(P)).reshape(-1, 3)
    # 颜色和金属感按面记，减面后用最近的面找回来
    ce = P[F0].mean(1); cc = C[F0[:, 0]]; mm = M[F0[:, 0]][:, 1] > 0.5
    me = bpy.data.meshes.new(n); me.from_pydata((u / 2e4).tolist(), [], i.tolist()); me.update(); o = bpy.data.objects.new(n, me); bpy.context.scene.collection.objects.link(o)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, k / len(i)); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); e.calc_loop_triangles()
    V = np.array([v.co[:] for v in e.vertices]); F = np.array([t.vertices[:] for t in e.loop_triangles]); q = V[F].mean(1)
    j = np.array([np.argmin(((ce - a) ** 2).sum(1)) for a in q])
    R[n + '_V'], R[n + '_F'], R[n + '_C'], R[n + '_M'] = V.astype(np.float32), F, cc[j], mm[j]
    print(n, len(i), '→', len(F), '面  长 %.2f' % np.ptp(V[:, 2]))
np.savez_compressed(out, **R)
