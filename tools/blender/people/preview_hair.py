# 渲染画好脸、戴好头发的头：python preview_hair.py m1,m2,m3 <输出.png> [视角]（先跑 preview_heads.py）
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
for q in ('work', 'out', 'kit', 'cache'):
    os.makedirs('/tmp/hum/' + q, exist_ok=True)
import numpy as np, human as h, facetex as ft, hair as hr, prender as pr, render as rd, bpy, time, os
B=h.base()
names=sys.argv[1].split(','); out=sys.argv[2]; views=sys.argv[3].split(',') if len(sys.argv)>3 else ['face','face34','faceback']
if not os.path.exists('/tmp/hum/out/hair.png'): hr.atlas('/tmp/hum/out/hair.png')
sc=pr.scene((300,340),10)
tone={'m1':0xc6946f,'m2':0xd4a888,'m3':0x5c3823,'m4':0xcc9c78,'m5':0xe0bca0,'m6':0xb07c58,'f1':0xe0bca0,'f2':0xe6c4aa,'f3':0x6b4229,'f4':0xd4a888,'f5':0xdcb498,'f6':0xb98560}
hc={'m1':0x1b1511,'m2':0x1b1511,'m3':0x120d0b,'m4':0xa8a8a4,'m5':0x5a3e28,'m6':0x1b1410,'f1':0x15100e,'f2':0x8a6a43,'f3':0x1a100c,'f4':0x3d2a1d,'f5':0xc8c8c4,'f6':0x2a1c14}
iris={'m5':(0.09,0.13,0.15),'f2':(0.10,0.14,0.12),'m3':(0.05,0.022,0.01),'f3':(0.05,0.022,0.01)}
hf=ft.head_faces(); F,U=B.faces['body'],B.uvs['body']
himg=bpy.data.images.load('/tmp/hum/out/hair.png'); himg.colorspace_settings.name='Non-Color'
def hairmat(n,c):
    m=pr.mat(n,c,0.5); nt=m.node_tree; b=nt.nodes['Principled BSDF']
    t=nt.nodes.new('ShaderNodeTexImage'); t.image=himg
    a=nt.nodes.new('ShaderNodeVertexColor'); a.layer_name='col'
    sep=nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs['Color'],sep.inputs[0])
    mu=nt.nodes.new('ShaderNodeVectorMath'); mu.operation='SCALE'; mu.inputs[0].default_value=tuple(rd.srgb(c)*1.35) 
    nt.links.new(sep.outputs['Red'],mu.inputs['Scale'])
    m2=nt.nodes.new('ShaderNodeVectorMath'); m2.operation='MULTIPLY'; nt.links.new(mu.outputs[0],m2.inputs[0]); nt.links.new(a.outputs['Color'],m2.inputs[1])
    nt.links.new(m2.outputs[0],b.inputs['Base Color'])
    th=nt.nodes.new('ShaderNodeMath'); th.operation='GREATER_THAN'; th.inputs[1].default_value=0.4
    nt.links.new(t.outputs['Alpha'],th.inputs[0]); nt.links.new(th.outputs[0],b.inputs['Alpha'])
    b.inputs['Specular IOR Level'].default_value=0.35
    return m
ps=[]; t=time.time()
for i,n in enumerate(names):
    P=np.load(f'/tmp/hum/work/head_{n}.npy'); L=ft.landmarks(P)
    m=ft.paint(n,P); ft.save(m,f'/tmp/hum/out/tex_{n}.png',1.25)
    c=rd.srgb(tone[n]); img=bpy.data.images.load(f'/tmp/hum/out/tex_{n}.png',check_existing=False)
    mt=pr.mat(n,tone[n],0.48,sss=0.12,tex=img); nt=mt.node_tree; b=nt.nodes['Principled BSDF']; tx=[q for q in nt.nodes if q.type=='TEX_IMAGE'][0]
    mx=nt.nodes.new('ShaderNodeVectorMath'); mx.operation='MULTIPLY'; mx.inputs[1].default_value=tuple(c*1.25)
    nt.links.new(tx.outputs['Color'],mx.inputs[0]); nt.links.new(mx.outputs[0],b.inputs['Base Color'])
    dx=i*1.1
    uv=ft.tile_uv(B.VT[U[hf]]); uv[...,1]=1-uv[...,1]
    pr.obj(n,P,F[hf],mt,uv=uv,dx=dx); pr.obj(n+'b',P,F[~hf],pr.mat(n+'b',tone[n],0.48,sss=0.12),dx=dx)
    et=ft.eye_tile(256,iris.get(n,(0.085,0.038,0.016)),i); ft.save(et,f'/tmp/hum/out/eye_{n}.png',1.0)
    em=pr.mat(n+'e',0xffffff,0.05,tex=bpy.data.images.load(f'/tmp/hum/out/eye_{n}.png',check_existing=False))
    for q in ('helper-l-eye','helper-r-eye'):
        vi=np.unique(B.faces[q]); ce=(P[vi].max(0)+P[vi].min(0))/2
        D=P-ce; D/=np.maximum(np.linalg.norm(D,axis=1,keepdims=True),1e-9)
        a=np.arccos(np.clip(D[:,2],-1,1)); k=np.maximum(np.hypot(D[:,0],D[:,1]),1e-9)
        UV=np.stack([0.5+0.5*D[:,0]/k*np.minimum(a/0.95,1),0.5+0.5*D[:,1]/k*np.minimum(a/0.95,1)],1)
        pr.obj(n+q,P,B.faces[q],em,uv=UV[B.faces[q]],dx=dx)
    sk=hr.Skull(P,L)
    H=hr.STYLES[n](sk)
    parts=[('h',H,hc[n]),('l',hr.lashes(P,1.0 if n[0]=='f' else 0.7),0x0a0808)]
    if n=='m5': parts.append(('bd',hr.beard(sk,P,L),0x4a3220))
    for nm,q,col in parts:
        uvc=q['UV'].copy(); uvc[:,1]=1-uvc[:,1]
        pr.obj(n+nm,q['V'],q['F'],hairmat(n+nm,col),col=np.repeat(q['C'][:,None],3,1),uv=uvc[q['F']],N=q['N'],dx=dx)
    print(n,'hair tris',len(H['F']),'verts',len(H['V']),round(time.time()-t,1))
s=(np.load(f'/tmp/hum/work/head_{names[0]}.npy')[:13380,1].max()-0.12)/1.62
for v in views:
    for i,n in enumerate(names):
        p=f'/tmp/hum/out/_h{n}{v}.png'; pr.shoot(sc,v,p,dx=i*1.1,sc_h=s); ps.append(p)
rd.montage(ps,out,len(names))
