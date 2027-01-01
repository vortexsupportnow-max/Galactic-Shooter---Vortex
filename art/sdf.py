import numpy as np
from PIL import Image
f=np.float32
def V(*a): return np.array(a,f)
def ln(p): return np.sqrt((p*p).sum(-1))
def sph(p,c,r): return ln(p-V(*c))-r
def ell(p,c,r):
    r=V(*r); q=p-V(*c); k0=ln(q/r); k1=ln(q/(r*r)); return k0*(k0-1)/np.maximum(k1,1e-4)
def cap(p,a,b,r0,r1=None):
    r1=r0 if r1 is None else r1; a=V(*a); b=V(*b); pa=p-a; ba=b-a
    h=np.clip((pa@ba)/max(float(ba@ba),1e-6),0,1); return ln(pa-h[...,None]*ba)-(r0+(r1-r0)*h)
def box(p,c,b,r=0):
    q=np.abs(p-V(*c))-V(*b)+r; return ln(np.maximum(q,0))+np.minimum(q.max(-1),0)-r
def smin(a,b,k): h=np.maximum(k-np.abs(a-b),0)/k; return np.minimum(a,b)-h*h*k*.25
def rot(p,axis,a):
    c,s=np.cos(a),np.sin(a); q=p.copy(); i,j={'x':(1,2),'y':(0,2),'z':(0,1)}[axis]
    q[...,i]=c*p[...,i]+s*p[...,j]; q[...,j]=-s*p[...,i]+c*p[...,j]; return q
def mir(p): q=p.copy(); q[...,0]=np.abs(q[...,0]); return q
class M:                       # accumulates (distance, albedo, emission)
    def __init__(s,n): s.d=np.full(n,1e3,f); s.a=np.zeros(n,f); s.e=np.zeros(n,f); s.t=np.zeros(n,np.int8)
    def add(s,d,a=1.,e=0.,k=0,t=0):
        m=d<s.d; s.t=np.where(m,t,s.t); s.a=np.where(m,a,s.a); s.e=np.where(m,e,s.e); s.d=smin(s.d,d,k) if k else np.minimum(s.d,d)
SUN=V(-.60,-.50,.62); SUN/=np.linalg.norm(SUN)
def render(scene,w,h,ss=3,zt=40,steps=70,gain=1.0,shadow=True):
    W,H=w*ss,h*ss; y,x=np.mgrid[0:H,0:W].astype(f)
    P=np.stack([(x+.5)/ss-w/2,(y+.5)/ss-h/2,np.full_like(x,zt)],-1).reshape(-1,3)
    act=np.arange(len(P)); hit=np.zeros(len(P),bool)
    for _ in range(steps):
        d=scene(P[act]).d; P[act,2]-=d*.85; hit[act[d<.06]]=True
        act=act[(d>=.06)&(P[act,2]>-zt)]
        if not len(act): break
    I=np.where(hit)[0]; Q=P[I]; m=scene(Q); N=np.zeros_like(Q); e=.12
    for i in range(3):
        o=np.zeros(3,f); o[i]=e; N[:,i]=scene(Q+o).d-scene(Q-o).d
    N/=np.maximum(ln(N)[:,None],1e-5); dif=np.clip(N@SUN,0,1)
    if shadow:
        lit=np.ones(len(Q),f); R=Q+N*.5; t=np.full(len(Q),.6,f); a=np.arange(len(Q))
        for _ in range(26):
            d=scene(R[a]+SUN*t[a][:,None]).d; lit[a[d<.05]]=0; t[a]+=np.maximum(d,.35); a=a[(d>=.05)&(t[a]<46)]
            if not len(a): break
        dif*=lit
    ao=np.clip(scene(Q+N*2.2).d/2.2,.0,1)
    hv=N@((SUN+V(0,0,1))/np.linalg.norm(SUN+V(0,0,1))); sp=np.clip(hv,0,1)**26*.45*(dif>0)
    L=(dif*.86+.13*ao*(.5+.5*N[:,2]))*m.a*gain+sp*np.clip(m.a+.25,0,1); L=np.maximum(L,m.e); global MAT; tt=np.full(len(P),-1); tt[I]=m.t; tt=tt.reshape(h,ss,w,ss); MAT=np.stack([(tt==k).sum((1,3)) for k in range(3)]).argmax(0); render.mat=MAT
    lum=np.zeros(len(P),f); lum[I]=L; em=np.zeros(len(P),f); em[I]=m.e; A=hit.astype(f)
    r=lambda z:z.reshape(h,ss,w,ss).mean((1,3))
    A,lum,em=r(A),r(lum),r(em); lum=np.where(A>0,lum/np.maximum(A,1e-3),0)
    return lum,A,em
def hexs(s): return np.array([[int(c[i:i+2],16) for i in (0,2,4)] for c in s.split()],np.uint8)
INK=hexs('07080b 0d1016 161b24 242c38 3b4654 64717d a3adb0 eceee8')
BONE=hexs('16130f 37322b 5f584d 8d8475 b8ae9c dbd2c1 f3ecdf ffffff')
def toimg(res,ramps,pow=.8,outline=(6,7,10),expo=1.0,rim=True):
    lum,A,em=res; h,w=A.shape; ramps=np.stack(ramps if isinstance(ramps,(list,tuple)) else [ramps]*3); mat=render.mat; s=A>.45
    B=np.array([[0,2],[3,1]])/4-.375; b=np.tile(B,(h//2+1,w//2+1))[:h,:w]
    q=np.clip(np.floor(np.clip(lum*expo,0,1)**pow*8+b*.35),0,8-1).astype(int)
    o=np.zeros((h,w,4),np.uint8); o[s,:3]=ramps[mat,q][s]; o[s,3]=255
    n=np.zeros_like(s); n[1:]|=s[:-1]; n[:-1]|=s[1:]; n[:,1:]|=s[:,:-1]; n[:,:-1]|=s[:,1:]; n&=~s
    o[n]=(*outline,255); return Image.fromarray(o)

PETROL=hexs('05080c 0a1720 112d38 1d4a55 34707a 669c9e abccc4 f0f7ec')
BRASS=hexs('110c08 2a1d11 4b361c 74562c a27f45 c8a967 e6d3a0 fdf7e0')
HULL=hexs('14130f 302d29 4e4a43 706a5f 958d7f b8af9f d8cfbd f1eadb')
def scaled(S,k):
    def T(P): m=S(P/k); m.d=m.d*k; return m
    return T
