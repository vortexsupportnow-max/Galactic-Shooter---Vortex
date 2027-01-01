import numpy as np, sys
from PIL import Image
def fbm(h,w,rng,beta=2.2,kmin=2):
    # periodic noise by spectral synthesis
    fy=np.fft.fftfreq(h)[:,None]*h; fx=np.fft.rfftfreq(w)[None]*w*(h/w)
    k=np.hypot(fy,fx); k[0,0]=1
    a=k**(-beta/1.0); a[k<kmin]=0
    f=a*np.exp(2j*np.pi*rng.random(a.shape))
    n=np.fft.irfft2(f,s=(h,w)); return (n/n.std()).astype(np.float32)
def crater(H,cx,cy,r,rng,fresh=1.0,depth=.2):
    h,w=H.shape; R=int(r*2.3)+2
    ys=np.arange(int(cy)-R,int(cy)+R+1); xs=np.arange(int(cx)-R,int(cx)+R+1)
    Y,X=np.meshgrid(ys,xs,indexing='ij'); dx=X-cx; dy=Y-cy
    th=np.arctan2(dy,dx); p=rng.random(4)*6.28
    wob=1+.045*np.sin(2*th+p[0])+.035*np.sin(3*th+p[1])+.02*np.sin(5*th+p[2])+.015*np.sin(9*th+p[3])
    d=np.hypot(dx,dy)/(r*wob)
    D=depth*r*fresh; rim=.24*D
    inside=np.minimum(1,(d/1.0)**2.6)*(D+rim)-D
    if r>52:                      # flat floor, terraces and a central peak
        inside=np.maximum(inside,-D*.72); inside+=.055*D*np.sin(np.clip((d-.6)/.4,0,1)*3*np.pi)*((d>.6)&(d<1))
        inside+=D*.42*np.exp(-(d/.13)**2)
    out=rim*np.exp(-((d-1)/.30))
    z=np.where(d<1,inside,out*np.clip((2.2-d)/1.2,0,1))
    H[np.ix_(ys%h,xs%w)]+=z.astype(np.float32)
def make(w,h,seed,big,density=1.0,rough=1.0,el=19,ss=2,az=(-.80,-.60)):
    rng=np.random.default_rng(seed); W,HH=w*ss,h*ss
    H=fbm(HH,W,rng,2.5,2)*10*rough+fbm(HH,W,rng,2.0,10)*.8*rough
    yy=np.arange(HH)/HH*2*np.pi; px=W*.63+W*.055*np.sin(yy+.6)+W*.022*np.sin(3*yy); px=px+sum(rng.normal()*W*.012/k**1.1*np.sin(k*yy+rng.random()*6) for k in range(5,60)); X=np.arange(W)[None]; sl=np.abs(X-px[:,None]); H-=26*np.exp(-(sl/((11+3*np.sin(yy*4+1)+2*np.sin(yy*11))[:,None]*ss))**4).astype(np.float32)
    for cx,cy,r in big: crater(H,cx*ss,cy*ss,r*ss,rng,.95,.23)
    n=int(330*density*(w*h)/(480*1600))
    rad=(1-rng.random(n))**(-1/1.75)*2.6; rad=np.clip(rad,2.6,30)
    for r in sorted(rad,reverse=True): crater(H,rng.random()*W,rng.random()*HH,r*ss,rng,rng.uniform(.35,1),.2)
    for _ in range(int(150*density*(w*h)/(480*1600))):   # boulders
        cx,cy=rng.random()*W,rng.random()*HH; r=rng.uniform(.8,2.0)*ss; R=int(r)+1
        ys=np.arange(int(cy)-R,int(cy)+R+1); xs=np.arange(int(cx)-R,int(cx)+R+1); Y,X=np.meshgrid(ys-cy,xs-cx,indexing='ij')
        H[np.ix_(ys%HH,xs%W)]+=np.sqrt(np.maximum(0,r*r-X*X-Y*Y))*1.3
    t=np.tan(np.radians(el)); L=np.hypot(*az); ux,uy=az[0]/L,az[1]/L
    gx=(np.roll(H,-1,1)-np.roll(H,1,1))/2; gy=(np.roll(H,-1,0)-np.roll(H,1,0))/2
    nz=1/np.sqrt(1+gx*gx+gy*gy); c=np.cos(np.radians(el)); s=np.sin(np.radians(el))
    lam=(-gx*ux*c-gy*uy*c+s)*nz
    lam=np.clip(lam,0,1); lum=lam/(lam+nz)*2.0
    sh=np.ones_like(H)
    for i in range(1,130*ss//2):
        ox,oy=int(round(ux*i)),int(round(uy*i))
        q=np.roll(H,(-oy,-ox),(0,1))-H-i*t
        sh=np.minimum(sh,np.clip(1-q*.7,0,1))
    mar=fbm(HH,W,rng,2.3,1); alb=1.12-.52/(1+np.exp(-(mar-.25)*6))
    for cx,cy,r in big[::3]:
        X,Y=np.meshgrid((np.arange(W)-cx*ss+W/2)%W-W/2,(np.arange(HH)-cy*ss+HH/2)%HH-HH/2); a=np.hypot(X,Y)/(r*ss); th=np.arctan2(Y,X); ph=rng.random(3)*6
        alb=alb+(a>.9)*.75*(.5+.5*np.sin(th*9+2.2*np.sin(th*4+ph[0])+ph[1]))**4*np.exp(-(a-1)*.75)
    lum=lum*sh*alb+.035+.02*np.clip(1-nz,0,1)
    lum=lum.reshape(h,ss,w,ss).mean((1,3))
    return lum,H.reshape(h,ss,w,ss).mean((1,3))
B4=np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]])/16-.47
def quant(l,n,dith=.55):
    h,w=l.shape; b=np.tile(B4,(h//4+1,w//4+1))[:h,:w]
    return np.clip(np.floor(l*n+b*dith+.0),0,n-1).astype(np.uint8)
def hexs(s): return np.array([[int(c[i:i+2],16) for i in (0,2,4)] for c in s.split()],np.uint8)
RAMP=dict(
 regolite=hexs('0b0b10 17181d 26272b 38383a 4c4b4a 625f5b 7a756e 948d83'),
 mare=hexs('07090f 0e131c 171f2b 222d3b 30404f 445563 5c6e79 7b8b91'),
 terra=hexs('0c0a0c 1a1615 2b2420 3f352c 56493a 6f5f49 8a785b a69372'))
if __name__=='__main__':
    lum,H=make(480,1600,7,[(120,300,95),(395,690,62),(210,1130,128),(430,1420,46)])
    print(np.percentile(lum,[1,10,30,50,70,90,99]))
    np.save('lum.npy',lum)
    q=quant(np.clip((lum/np.percentile(lum,99.3))**.9,0,1),8)
    Image.fromarray(RAMP['regolite'][q]).save('t.png')
    Image.fromarray(RAMP['regolite'][q][:800]).resize((960,1600),0).save('t2.png')
