# 渲染 6 张光头脸型，并把每张脸的顶点存到 /tmp/hum/work（preview_hair、preview_kit 要用）：python preview_heads.py <m|f>
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for q in ('work', 'out', 'kit', 'cache'):
    os.makedirs('/tmp/hum/' + q, exist_ok=True)
import numpy as np, human as h, outfits as o, heads as hd, prender as pr, render as rd
B=h.base()
print('chin',hd.chin_vert(),B.V[hd.chin_vert()])
g=sys.argv[1]
ref=o.Body(hd.REF[g],hd.HEIGHT[g])
names=[n for n in hd.HEADS if n[0]==g]
sc=pr.scene((300,330),12)
tone={'m1':0xc6946f,'m2':0xd4a888,'m3':0x5c3823,'m4':0xcc9c78,'m5':0xe0bca0,'m6':0xb07c58,'f1':0xe0bca0,'f2':0xe6c4aa,'f3':0x6b4229,'f4':0xd4a888,'f5':0xdcb498,'f6':0xb98560}
eye=pr.mat('eye',0xeeeeee,0.1)
ps=[]
for i,n in enumerate(names):
    P=hd.head_verts(n,ref); np.save(f'/tmp/hum/work/head_{n}.npy',P)
    dx=i*0.9
    pr.obj(n,P,B.faces['body'],pr.mat(n,tone[n],0.5,sss=0.1),dx=dx)
    for q in ('helper-l-eye','helper-r-eye'): pr.obj(n+q,P,B.faces[q],eye,dx=dx)
s=(P[:13380,1].max()-0.12)/1.62
for v in ('face','face34'):
    for i,n in enumerate(names):
        p=f'/tmp/hum/out/_h{n}{v}.png'; pr.shoot(sc,v,p,dx=i*0.9,sc_h=s); ps.append(p)
rd.montage(ps,f'/tmp/hum/out/heads_{g}.png',6)
