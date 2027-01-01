import numpy as np
from terrain import *
def globe(D=760,seed=5,az=(-.86,-.36),el=22):
    ss=2; N=D*ss; rng=np.random.default_rng(seed); T=1536
    H=fbm(T,T,rng,2.0,3)*2.2+fbm(T,T,rng,1.5,20)*.35
    rad=np.clip((1-rng.random(2600))**(-1/1.8)*3.0,3,66)
    for r in sorted(rad,reverse=True): crater(H,rng.random()*T,rng.random()*T,r,rng,rng.uniform(.45,1),.17)
    gx=(np.roll(H,-1,1)-np.roll(H,1,1))/2; gy=(np.roll(H,-1,0)-np.roll(H,1,0))/2
    y,x=(np.mgrid[0:N,0:N]+.5)/N*2-1; r2=x*x+y*y; ins=r2<1; z=np.sqrt(np.clip(1-r2,0,1))
    ax=np.array([.86,.30,.41]); ax/=np.linalg.norm(ax); e2=np.cross([0,0,1.],ax); e2/=np.linalg.norm(e2); e1=np.cross(ax,e2); Pn=np.stack([x,y,z],-1)
    yy=Pn@ax; xx=Pn@e2; zz=Pn@(-e1 if e1[2]<0 else e1); e3=(-e1 if e1[2]<0 else e1)
    lat=np.arcsin(np.clip(yy,-1,1)); lon=np.arctan2(xx,zz)
    u=((lon/np.pi*1.12+.5)*T).astype(int)%T; v=((lat/np.pi*1.12+.5)*T).astype(int)%T
    k=1.5; wv=lambda a,b,c:a[...,None]*e2+b[...,None]*ax+c[...,None]*e3; ex=wv(np.cos(lon),0*x,-np.sin(lon)); ey=wv(-np.sin(lat)*np.sin(lon),np.cos(lat),-np.sin(lat)*np.cos(lon))
    n=np.stack([x,y,z],-1)-k*gx[v,u][...,None]*ex-k*gy[v,u][...,None]*ey; n/=np.linalg.norm(n,axis=-1,keepdims=True)
    L=np.array([az[0]*np.cos(np.radians(el)),az[1]*np.cos(np.radians(el)),np.sin(np.radians(el))]); L/=np.linalg.norm(L)
    mu0=np.clip((n*L).sum(-1),0,1); g=np.clip(((np.stack([x,y,z],-1))*L).sum(-1)*9+.6,0,1)
    m=fbm(T,T,np.random.default_rng(12),2.4,1); mare=1/(1+np.exp(-(m-.35)*7)); alb=1-.42*mare[v,u]
    # one young rayed crater
    c=np.array([-.30,.52,np.sqrt(1-.09-.27)]); P=np.stack([x,y,z],-1); a=np.arccos(np.clip(P@c,-1,1)); t1=np.cross(c,[0,1,0]); t1/=np.linalg.norm(t1); t2=np.cross(c,t1); th=np.arctan2(P@t2,P@t1)
    ray=(.5+.5*np.sin(th*7+2*np.sin(th*3)))**5*np.exp(-a*2.6)+np.exp(-(a/.10)**2)
    alb=alb+.45*ray
    lum=mu0**.85*g*alb+.012+.03*np.clip(1-z,0,1)
    A=ins.reshape(D,ss,D,ss).mean((1,3)); lum=np.where(ins,lum,0).reshape(D,ss,D,ss).mean((1,3))/np.maximum(A,.01)
    return lum,A
if __name__=='__main__':
    lum,A=globe(); r=hexs('0a0b0f 14161b 24262b 3a3a3d 55534f 767169 9a9387 bdb5a6 ddd5c6 f3ecdf')
    q=quant(np.clip(lum/1.22,0,1)**.86,len(r),.7); o=np.zeros((*A.shape,4),np.uint8); o[...,:3]=r[q]; o[...,3]=(A>.5)*255
    Image.fromarray(o).save('globe.png',optimize=False)
    b=Image.new('RGBA',(760,760),(5,6,9,255)); b.alpha_composite(Image.fromarray(o)); b.save('g.png')
