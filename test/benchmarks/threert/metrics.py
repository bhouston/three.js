# python metrics.py <dir> <ev100> <ref.raw> <name>... ; raws are linear RGB f32, 1280x720. Names that start with "pr" are already exposed.
import sys, numpy as np, os
from PIL import Image
W,H=1280,720
d,ev,ref=sys.argv[1],float(sys.argv[2]),sys.argv[3]
k=2**-ev
rd=lambda p,s: np.nan_to_num(np.fromfile(os.path.join(d,p),np.float32).reshape(H,W,3))*s
srgb=lambda x:(lambda c:np.where(c<=.0031308,12.92*c,1.055*np.maximum(c,1e-9)**(1/2.4)-.055))(np.clip(x,0,1))
M=np.array([[.4124564,.3575761,.1804375],[.2126729,.7151522,.0721750],[.0193339,.1191920,.9503041]])
def lab(x):
    c=np.clip(x,0,1)@M.T/np.array([.95047,1,1.08883]); f=np.where(c>.008856,np.cbrt(c),7.787*c+16/116)
    return np.stack([116*f[...,1]-16,500*(f[...,0]-f[...,1]),200*(f[...,1]-f[...,2])],-1)
box=lambda x:x[:H//8*8,:W//8*8].reshape(H//8,8,W//8,8,3).mean((1,3))
Y=lambda x:x@M[1]
r=rd(ref,k); Lr=lab(r); br=box(np.clip(r,0,1))
Image.fromarray((srgb(r)*255).astype('u1')).save(os.path.join(d,'ref.png'))
print(f"{'':28s} dE   dE(8x8)  bright  flicker")
for n in sys.argv[4:]:
    exposed=n.startswith('pr'); s=1 if exposed else k
    a=rd(n+'.a.raw',s); Image.fromarray((srgb(a)*255).astype('u1')).save(os.path.join(d,n+'.png'))
    fl=float('nan')
    if os.path.exists(os.path.join(d,n+'.b.raw')): fl=np.linalg.norm(lab(a)-lab(rd(n+'.b.raw',s)),axis=-1).mean()
    print(f"{n:28s} {np.linalg.norm(lab(a)-Lr,axis=-1).mean():5.2f} {np.linalg.norm(lab(box(np.clip(a,0,1)))-lab(br),axis=-1).mean():6.2f} {Y(np.clip(a,0,1)).mean()/Y(np.clip(r,0,1)).mean():8.3f} {fl:7.2f}")
