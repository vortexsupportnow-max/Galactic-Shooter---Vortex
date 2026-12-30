"""The places of the journey (trial): ground tiles, skylines, the Selene base, planets seen from space, and the three
fighters. python3 art/journey.py   writes trial/art.js (needs numpy and Pillow)."""
import base64, io, os, sys
from multiprocessing import Pool
from terrain import make, fbm, crater, quant
from sdf import *
import fighters
HERE=os.path.dirname(os.path.abspath(__file__)); norm=lambda a:(a-a.mean())/a.std(); TW,TH=960,720
MOON=hexs('0b1230 121b3e 1c2850 2a3863 3c4b76 525f88 6e7898 9296a8')
MARS=hexs('170b18 27101b 3a1720 4e2025 652d2b 7d3f34 945642 ad7555')
def light(H,el=24,az=(-.80,-.60),far=70):
    t=np.tan(np.radians(el)); L=np.hypot(*az); ux,uy=az[0]/L,az[1]/L; c,s=np.cos(np.radians(el)),np.sin(np.radians(el))
    gx=(np.roll(H,-1,1)-np.roll(H,1,1))/2; gy=(np.roll(H,-1,0)-np.roll(H,1,0))/2; nz=1/np.sqrt(1+gx*gx+gy*gy); lam=np.clip((-gx*ux*c-gy*uy*c+s)*nz,0,1); sh=np.ones_like(H)
    for i in range(1,far): sh=np.minimum(sh,np.clip(1-(np.roll(H,(-int(round(uy*i)),-int(round(ux*i))),(0,1))-H-i*t)*.5,0,1))
    return lam/(lam+nz)*2*(.25+.75*sh)+.04
def flat(q,ramp): return Image.fromarray(ramp[q])
def moon_ground():
    l,_=make(TW,TH,7,[(170,190,84),(700,520,104),(520,90,46),(330,560,52),(880,170,58)],density=1.5); return flat(quant(np.clip(l/np.percentile(l,99.3),0,1)**.85,8,.7),MOON)
def mars_ground():                         # plateaus cut by a branching canyon, terraces on its walls, dunes on its floor
    rng=np.random.default_rng(5); a=norm(fbm(TH,TW,rng,2.3,2)); b=norm(fbm(TH,TW,rng,2.6,4)); fine=norm(fbm(TH,TW,rng,1.9,20))
    cut=np.minimum(np.abs(a+.10*b),np.abs(b*.7+.6*a-1.1)*1.5); u=np.clip(cut/.62,0,1); steps=5; k=np.floor(u*steps); s=np.clip((u*steps-k)*3.2,0,1); h=(k+s)/steps
    y,x=np.mgrid[0:TH,0:TW]; dune=np.sin((x*2+y*3)/TW*2*np.pi*24*1.0+b*2.2)*np.clip(1-u*4,0,1)
    H=(h*34+fine*.7+dune*1.1).astype(f)
    for _ in range(26): r=rng.uniform(4,15); crater(H,rng.random()*TW,rng.random()*TH,r,rng,rng.uniform(.4,1),.2)
    l=light(H)*(.72+.42*h); return flat(quant(np.clip(l/np.percentile(l,99),0,1)**.9,8,.7),MARS)
def line(n,rng,b,kmin):
    k=np.arange(n//2+1.); k[0]=1; a=k**(-b/2); a[k<kmin]=0; a[0]=0; return norm(np.fft.irfft(a*np.exp(2j*np.pi*rng.random(len(k))),n))
def skyline(ramp,seed,h,mesa):             # what stands on the horizon; both ends meet
    rng=np.random.default_rng(seed); p=line(TW,rng,3.4,2); q=line(TW,rng,2.0,12)
    top=(np.where(p>.35,1,np.where(p>-.3,.55,.16))*.86+q*.035) if mesa else .42+p*.2+q*.06
    if mesa: top=np.convolve(np.tile(top,3),np.ones(9)/9,'same')[TW:2*TW]
    top=np.clip(top,.05,1)*h; y=np.arange(h)[:,None]; d=y-(h-top)[None]; lay=(np.sin(y*.9)*.10 if mesa else 0); side=np.clip(-(np.roll(top,-2)-np.roll(top,2))*.09,-.3,.3)
    l=np.clip(.52-d/h*.34+side+lay+(d<2)*.18,0,1); im=np.zeros((h,TW,4),np.uint8); im[...,:3]=ramp[quant(l,8,.5)]; im[...,3]=(d>=0)*255; return Image.fromarray(im)
def base():                                # Selene: three domes, a landing pad, a dish, lit windows
    W,H=236,112; WARM=hexs('1a1020 4a2d1c 85551f c07f28 e8a93a ffc24d ffdd8c fff6d6'); BLUE=hexs('0b1230 18244c 2a3a68 44558a 6b7cab 98a6c9 c6cfe0 f0f3f6')
    def S(P):
        q=rot(P-V(0,14,0),'x',-.95); m=M(len(q)); x,y,z=q[:,0],q[:,1],q[:,2]
        for (cx,cy),r in (((-46,-4),30),((14,-14),23),((-4,26),15)):
            d=np.maximum(sph(q,(cx,cy,-2),r),-z); an=np.arctan2(y-cy,x-cx); m.add(d,np.where((np.abs(np.sin(an*5))<.09)|(np.abs(z-r*.5)<.7),.45,.95))
            for k in range(12): a=k*np.pi/6; m.add(sph(q,(cx+np.cos(a)*r*.97,cy+np.sin(a)*r*.97,5),1.7),.8,.72,t=1)
            m.add(sph(q,(cx,cy,r-1),3.2),.9,.8,t=1)
        m.add(cap(q,(-46,-4,3),(14,-14,3),5),.75); m.add(cap(q,(-46,-4,3),(-4,26,3),4.4),.75); m.add(cap(q,(14,-14,3),(74,8,3),3.4),.7)
        r=np.hypot(x-78,y-10); m.add(np.maximum(r-24,np.abs(z)-1.6),np.where(np.abs(r-17)<1.3,1.,.5),t=0)
        for k in range(8): a=k*np.pi/4; m.add(sph(q,(78+np.cos(a)*23,10+np.sin(a)*23,2.4),1.9),.8,.85,t=1)
        m.add(cap(q,(46,-34,0),(46,-34,30),1.3),.8); m.add(sph(q,(46,-34,33),2.6),.8,.9,t=1); m.add(box(q,(-88,14,3),(14,9,1.2),.3)*.9,np.where(np.abs((x+88)%7-3.5)<.6,.9,.3)); m.add(box(q,(-88,-10,3),(14,9,1.2),.3)*.9,np.where(np.abs((x+88)%7-3.5)<.6,.9,.3))
        return m
    return toimg(render(S,W,H,3,zt=70),[BLUE,WARM,BLUE],.85,outline=(8,12,34),expo=1.0)
def ball(D,ramp,alb,relief,seed):
    ss=2; N=D*ss; y,x=(np.mgrid[0:N,0:N]+.5)/N*2-1; r2=x*x+y*y; z=np.sqrt(np.clip(1-r2,0,1)); T=1024; rng=np.random.default_rng(seed); lat=np.arcsin(np.clip(y*.97+x*.24,-1,1)); lon=np.arctan2(x*.97-y*.24,z); u=((lon/np.pi*.8+.5)*T).astype(int)%T; v=((lat/np.pi*.8+.5)*T).astype(int)%T
    A,H=alb(rng,T); g=relief*((np.roll(H,-1,1)-np.roll(H,1,1))+(np.roll(H,-1,0)-np.roll(H,1,0)))[v,u]; L=np.clip(x*-.62+y*-.46+z*.63,0,1)**.8; l=L*(A[v,u]-np.clip(g,-.3,.3))
    cap_=np.clip((np.abs(lat+.05*norm(fbm(T,T,rng,1.8,3))[v,u])-1.13)*14,0,1)*(lat<0); l=l*(1-cap_)+cap_*L*1.5; ins=(r2<1).astype(float); sm=lambda q:q.reshape(D,ss,D,ss).mean((1,3)); a=sm(ins); l=sm(np.where(r2<1,l,0))/np.maximum(a,.01)
    im=np.zeros((D,D,4),np.uint8); im[...,:3]=ramp[quant(np.clip(l,0,1),len(ramp),.6)]; im[...,3]=(a>.5)*255; return Image.fromarray(im)
def mars_ball():
    def alb(rng,T):
        a=norm(fbm(T,T,rng,2.2,2)); b=norm(fbm(T,T,rng,1.7,8)); y,x=np.mgrid[0:T,0:T]/T; c=np.exp(-((y-.52-.03*np.sin(x*9)-.012*b)/.013)**2)*np.exp(-((x-.5)/.17)**4); return .86-.30/(1+np.exp(-(a-.5)*5))+b*.035-.55*c,b-c*3
    return ball(300,hexs('150b1a 2a1520 452126 63312c 834632 a0603f b98056 d2a277 e9cba6 fbeedb'),alb,.16,3)
def fighter(k): 
    im=Image.new('RGBA',(fighters.W*5,fighters.H)); [im.paste(fighters.bake(k,b),(i*fighters.W,0)) for i,b in enumerate((-.6,-.3,0,.3,.6))]; return im
JOBS=dict(moonGround=(moon_ground,),marsGround=(mars_ground,),moonLine=(skyline,MOON,4,26,False),marsLine=(skyline,MARS,9,54,True),selene=(base,),marsBall=(mars_ball,),falco=(fighter,'falco'),artiglio=(fighter,'artiglio'),maglio=(fighter,'maglio'))
def job(k): fn,*a=JOBS[k]; return k,fn(*a)
def enc(im,n=24):
    b=io.BytesIO(); (im.convert('RGB').quantize(8) if im.mode=='RGB' else im.quantize(n,method=2)).save(b,'PNG',optimize=True); return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
if __name__=='__main__':
    with Pool(4) as p: R=dict(p.map(job,JOBS))
    if len(sys.argv)>1: [im.save(f'{sys.argv[1]}/{k}.png') for k,im in R.items()]
    out={k:(5 if k in fighters.KIND else 1,enc(im,40)) for k,im in R.items()}
    open(os.path.join(HERE,'../trial/art.js'),'w').write('// Generated by art/journey.py: do not edit by hand.\n// name: [frames, PNG]\nconst JOURNEY_ART = {\n'+',\n'.join(f"  {k}: [{n}, '{d}']" for k,(n,d) in out.items())+'\n};\n'); print({k:len(d)//1024 for k,(n,d) in out.items()})
