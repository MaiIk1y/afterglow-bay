# 渲染 wardrobe.py 做好的一整套：HEAD=m1 LOD=near python preview_kit.py m_tee <输出.png> front,f34,back
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for q in ('work', 'out', 'kit', 'cache'):
    os.makedirs('/tmp/hum/' + q, exist_ok=True)
import numpy as np, pickle, prender as pr, render as rd, bpy, human as h
name,out=sys.argv[1:3]; views=sys.argv[3].split(',') if len(sys.argv)>3 else ['front','f34','back']
lods=os.environ.get('LOD','near').split(',')
wire=os.environ.get('WIRE')
r=pickle.load(open(f'/tmp/hum/kit/{name}.pkl','rb'))
sc=pr.scene((360,640) if views[0] in('front','f34','side','back') else (460,460),10)
pal=dict(m=[0xc6946f,0xe8e6e0,0x3b4e6e,0xeeeeea,0xf0f0ee,0xd8d8d4,0x2a2320,0xb0b0b0],f=[0xe0bca0,0x8c2f39,0x3b4e6e,0xeeeeea,0xf0f0ee,0xd8d8d4,0x2a2320,0xb0b0b0])[name[0]]
if os.environ.get('PAL'): pal=[int(x,16) for x in os.environ['PAL'].split(',')]
C=np.array([rd.srgb(c) for c in pal])
for i,l in enumerate(lods):
    q=r[l]
    col=C[q['R']]*q['A'][:,None]
    m=pr.mat('k'+l,0xffffff,0.8,vcol=True)
    V=q['V']+np.array([0,r['sole'],0])
    pr.obj(l,V,q['F'],m,col=col,N=q['N'],dx=i*1.0)
    if os.environ.get('HEAD'):
        B=h.base(); P=np.load(f"/tmp/hum/work/head_{os.environ['HEAD']}.npy")+np.array([0,r['sole'],0]); W=h.weights(); F=B.faces['body']; import outfits as o; J={b:r['J'][b] for b in r['J']}; nf=o.neck_field(P-np.array([0,r['sole'],0]),J,front=-0.045,side=-0.005,back=-0.035,r=0.14); hf=F[(W[F][:,:,h.BI['head']].min(1)>0.02)|(nf[F].max(1)>0)]
        pr.obj('hd'+l,P,hf,pr.mat('hs'+l,pal[0],0.5),dx=i*1.0)
    print(l,len(q['F']),len(q['V']))
ps=[]
for i,l in enumerate(lods):
    for v in views:
        p=f'/tmp/hum/out/_k{name}{l}{v}.png'; pr.shoot(sc,v,p,dx=i*1.0,sc_h=1.0); ps.append(p)
rd.montage(ps,out,len(views)*(len(lods) if len(lods)*len(views)<=6 else 1))
