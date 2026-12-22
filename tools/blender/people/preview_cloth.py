# 看某件衣服刚模拟完和减面后的样子：python preview_cloth.py m_tee <输出.png> bust,side
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for q in ('work', 'out', 'kit', 'cache'):
    os.makedirs('/tmp/hum/' + q, exist_ok=True)
import numpy as np, pickle, prender as pr, render as rd, bpy, human as h, garment as g
name,out=sys.argv[1:3]; views=sys.argv[3].split(',')
sc=pr.scene((460,460),10)
pc=pickle.load(open(f'/tmp/hum/cache/{name}.pkl','rb'))
print(len(pc.V),len(pc.F),[len(l) for l in g.loops(pc.F)])
pr.obj('raw',pc.V,pc.F,pr.mat('r',0xd8d8d4,0.8),N=pc.normals())
a=g.reduce_(pc,3600,1); print([len(l) for l in g.loops(a['F'])])
pr.obj('red',a['V'],a['F'],pr.mat('b',0x90a8d0,0.8),N=a['N'],dx=1.1)
ps=[]
for dx in (0,1.1):
    for v in views:
        p=f'/tmp/hum/out/_r{v}{dx}.png'; pr.shoot(sc,v,p,dx=dx,sc_h=1.0); ps.append(p)
rd.montage(ps,out,len(views)*2)
