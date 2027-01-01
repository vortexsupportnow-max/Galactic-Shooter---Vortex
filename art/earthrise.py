"""The sky of the game: the Earth, the lunar ground it rises from, and the star clouds.
python3 art/earthrise.py   writes src/{bigEarth,earth,ground,sky,globe,moonlet}.png, then run bake_game.py"""
import os
from multiprocessing import Pool
from terrain import *
from globe import globe
SRC=os.path.join(os.path.dirname(os.path.abspath(__file__)),'src')
norm=lambda a:(a-a.mean())/a.std()
AMBER=hexs('0a1430 131f47 22305e 3a4270 5e5678 8a6c70 b98a66 dfae6a f4cf8c ffe9bd')
def out(name,q,ramp,A=None):
    o=np.zeros(q.shape+(4,),np.uint8); o[...,:3]=ramp[q]; o[...,3]=255 if A is None else (A>.5)*255; Image.fromarray(o).save(f'{SRC}/{name}.png')

# material ramps, night to noon
MAT=[hexs(s) for s in (
 '0a1430 0b1a3d 0d264f 103768 154b86 1c63a3 2a7fbc 4a9dce',   # deep sea
 '0a1430 0c1f43 103158 164a74 206890 2f8aa8 4dabb8 86cdc9',   # shallows
 '0a1430 10223c 1a3443 294b45 3e6547 5b804b 7f9a55 a9b56c',   # grass
 '0a1430 0e1f38 162e3c 213f3e 2f543f 446b42 5e8248 839a57',   # forest
 '0a1430 18223f 30344b 524b52 7c6852 a68957 cfac68 ecd18f',   # desert
 '0a1430 1a2342 323552 514f61 736b70 98897f bfab95 e2d3b8',   # mountains
 '0a1430 17254b 2f4169 516488 7b8ea9 a7b7c6 d1dbdd f5f7ee',   # ice
 '0a1430 16234b 2f3c68 505d88 7c86a8 abb0c3 d8d6d5 fdf7e8')]  # clouds
def earth(D,ss=2):
    N=D*ss; rng=np.random.default_rng(21); T=2048
    el=norm(fbm(T,T,rng,2.15,2))+.18*norm(fbm(T,T,rng,1.5,14)); dry=norm(fbm(T,T,rng,2.4,2)); c0=norm(fbm(T,T,rng,1.75,3)); wx=norm(fbm(T,T,rng,2.6,2)); wy=norm(fbm(T,T,rng,2.6,2))
    yy,xx=np.mgrid[0:T,0:T]; cl=c0[(yy+(wy*46).astype(int)*1)%T,(xx+(wx*95).astype(int))%T]                      # winds stretch the clouds
    y,x=(np.mgrid[0:N,0:N]+.5)/N*2-1; r2=x*x+y*y; ins=r2<1; z=np.sqrt(np.clip(1-r2,0,1))
    a=np.radians(-20); X=x*np.cos(a)-y*np.sin(a); Y=x*np.sin(a)+y*np.cos(a)
    lat=np.arcsin(np.clip(Y,-1,1)); lon=np.arctan2(X,z); u=((lon/np.pi*.85+.62)*T).astype(int)%T; v=((lat/np.pi*.85+.42)*T).astype(int)%T
    E=el[v,u]; gx=((np.roll(el,-2,1)-np.roll(el,2,1))[v,u]); gy=((np.roll(el,-2,0)-np.roll(el,2,0))[v,u])
    m=np.where(E<.12,0,1); m=np.where(E>.30,2,m); d=dry[v,u]-1.1*(np.abs(lat)-.42)
    m=np.where((E>.30)&(d<-.25),3,m); m=np.where((E>.30)&(d>.62),4,m); m=np.where(E>1.55,5,m); m=np.where(np.abs(lat)+.10*E>1.13,6,m)
    C=cl[v,u]; cloud=C>.80; sh=(cl[(v-10)%T,(u-14)%T]>.80)&~cloud; m=np.where(cloud,7,m)
    L=np.clip(x*-.66+y*-.42+z*.62,0,1)**.8; relief=np.where((m>=2)&(m<6),np.clip(-(gx+gy)*1.5,-.25,.25),0)+np.where(cloud,np.clip((C-1.35)*.16,-.14,.10),0)
    lum=L*(.92+relief)*np.where(sh,.72,1)*np.where(m==0,.86,1)
    rim=np.clip((np.sqrt(r2)-.93)/.07,0,1)**1.6*np.clip(x*-.75+y*-.5+.25,0,1)
    sm=lambda q:q.reshape(D,ss,D,ss).mean((1,3)); A=sm(ins.astype(float)); lm=sm(np.where(ins,lum,0))/np.maximum(A,.01); M=m[ss//2::ss,ss//2::ss]; R=sm(np.where(ins,rim,0))
    q=quant(np.clip(lm,0,1),8,.65); o=np.stack(MAT)[M,q]
    air=quant(np.clip(R*1.15,0,1),4,.7); air=np.where(A>.5,air,0)                                                          # thin lit atmosphere
    o=np.where((air>0)[...,None],(o*(1-air[...,None]*.24)+np.array([150,226,240])*air[...,None]*.24),o).astype(np.uint8)
    if D>300:                                                                                                         # towns on the night side
        Lm=sm(L); land=(M>=2)&(M<6)&(E[::ss,::ss]<1.2); t=norm(fbm(T,T,rng,1.1,8))[v,u][::ss,::ss]; r=rng.random((D,D)); on=land&(Lm<.10)&(A>.9)&(t>1.0)&(r<.34); o[on]=(255,205,110); on&=r<.08; o[on]=(255,238,190)
    im=np.zeros((D,D,4),np.uint8); im[...,:3]=o; im[...,3]=(A>.5)*255; Image.fromarray(im).save(f'{SRC}/{"bigEarth" if D>300 else "earth"}.png')
def ground():
    lum,A=globe(1500,seed=9); out('ground',quant(np.clip(lum[:340],0,1)**1.12,10,.6),AMBER,A[:340])
def moon():
    for n,D in (('moonlet',84),('globe',760)): lum,A=globe(D); out(n,quant(np.clip(lum/1.22,0,1)**.95,10,.7),AMBER,A)
def sky():
    # grey levels: SpriteBook.sky() gives them the light of each sector; both edges tile
    H,W=900,1600; rng=np.random.default_rng(11); l=np.clip(.30+.22*norm(fbm(H,W,rng,2.4,1))+.10*norm(fbm(H,W,rng,1.9,3)),0,1); q=quant(l,8,.7); q=np.minimum(q,6)
    Image.fromarray((q*42).astype(np.uint8)).save(f'{SRC}/sky.png')
if __name__=='__main__':
    with Pool(4) as p: [r.get() for r in [p.apply_async(earth,(600,)),p.apply_async(earth,(84,3)),p.apply_async(ground),p.apply_async(moon),p.apply_async(sky)]]
