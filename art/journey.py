"""The places of the journey (trial): each planet as a whole globe seen from space, and the player's ship. python3 art/journey.py   writes trial/art.js (needs numpy and Pillow)."""
import base64, io, os, sys
from multiprocessing import Pool
from terrain import make, fbm, crater, quant
from sdf import *
import fighters
HERE=os.path.dirname(os.path.abspath(__file__)); norm=lambda a:(a-a.mean())/a.std()
def ball(D,ramp,alb,relief,seed,ice=0,expo=1.):
    ss=2; N=D*ss; y,x=(np.mgrid[0:N,0:N]+.5)/N*2-1; r2=x*x+y*y; z=np.sqrt(np.clip(1-r2,0,1)); T=512; rng=np.random.default_rng(seed); lat=np.arcsin(np.clip(y*.97+x*.24,-1,1)); lon=np.arctan2(x*.97-y*.24,z); u=((lon/np.pi*.8+.5)*T).astype(int)%T; v=((lat/np.pi*.8+.5)*T).astype(int)%T
    A,H=alb(rng,T); g=relief*((np.roll(H,-1,1)-np.roll(H,1,1))+(np.roll(H,-1,0)-np.roll(H,1,0)))[v,u]; L=np.clip(x*-.62+y*-.46+z*.63,0,1)**.8; l=L*(A[v,u]+np.clip(g,-.42,.42))
    cap_=np.clip((np.abs(lat+.05*norm(fbm(T,T,rng,1.8,3))[v,u])-1.13)*14,0,1)*(lat<0)*ice; l=l*(1-cap_)+cap_*L*1.5; ins=(r2<1).astype(float); sm=lambda q:q.reshape(D,ss,D,ss).mean((1,3)); a=sm(ins); l=sm(np.where(r2<1,l,0))/np.maximum(a,.01)
    im=np.zeros((D,D,4),np.uint8); im[...,:3]=ramp[quant(np.clip(l*expo,0,1),len(ramp),.6)]; im[...,3]=(a>.5)*255; return Image.fromarray(im)
def moon_ball():
    def alb(rng,T):
        m=norm(fbm(T,T,rng,2.1,3)); H=(norm(fbm(T,T,rng,1.8,10))*.16).astype(np.float32); A=np.ones((T,T))
        R=np.clip((1-rng.random(120))**(-1/1.7)*5,5,46)
        for r in sorted(R,reverse=True): crater(H,rng.random()*T,rng.random()*T,r,rng,rng.uniform(.5,1),.22)
        for _ in range(3):                       # young craters with bright rays
            cx,cy=T*rng.uniform(.3,.7),T*rng.uniform(.3,.7); y,x=np.mgrid[0:T,0:T]; d=np.hypot(x-cx,y-cy)/15; th=np.arctan2(y-cy,x-cx); crater(H,cx,cy,13,rng,1,.25); A+=.42*(.5+.5*np.sin(th*9+rng.random()*6))**3*np.exp(-d*.42)+.3*np.exp(-d*d*.6)
        return A*(1.0-.42/(1+np.exp(-(m-.35)*7))),H*.5
    return ball(200,hexs('0a1030 161f48 26325f 3b4a78 56658f 7683a6 98a3bd bcc3cf dedfd9 f6f1e4'),alb,.55,23,0,.86)
def mars_ball():
    def alb(rng,T):
        a=norm(fbm(T,T,rng,2.4,2)); b=norm(fbm(T,T,rng,1.7,8)); y,x=np.mgrid[0:T,0:T]/T; c=np.exp(-((y-.52-.03*np.sin(x*9)-.012*b)/.017)**2)*np.exp(-((x-.5)/.2)**4); H=(b*.5).astype(np.float32)
        for r in np.clip((1-rng.random(40))**(-1/1.7)*4,4,20): crater(H,rng.random()*T,rng.random()*T,r,rng,.6,.18)
        return .9-.36/(1+np.exp(-(a-.4)*6))+b*.03-.5*c,H*.42-c*3
    return ball(200,hexs('150b1a 2a1520 452126 63312c 834632 a0603f b98056 d2a277 e9cba6 fbeedb'),alb,.12,3,1,.88)
def ceres_ball():
    def alb(rng,T):
        m=norm(fbm(T,T,rng,2.0,4)); H=(norm(fbm(T,T,rng,1.7,10))*.2).astype(np.float32); A=.66-.1/(1+np.exp(-m*5))
        for r in sorted(np.clip((1-rng.random(190))**(-1/1.7)*5,5,40),reverse=True): crater(H,rng.random()*T,rng.random()*T,r,rng,rng.uniform(.6,1),.24)
        y,x=np.mgrid[0:T,0:T]
        for cx,cy,r in ((.47,.44,7),(.5,.47,3.4),(.58,.62,4)): A=A+1.1*np.exp(-((x-cx*T)**2+(y-cy*T)**2)/r**2)        # the bright salt spots of Occator
        return A,H*.5
    return ball(150,hexs('0b0d1e 181b30 282b42 3b3d53 515163 696773 837e84 a29a98 c8beb4 f6efe2'),alb,.6,31,0,.9)
def jove_ball():
    def alb(rng,T):
        y,x=np.mgrid[0:T,0:T]/T; n=norm(fbm(T,T,rng,1.9,5)); n2=norm(fbm(T,T,rng,1.6,14)); yy=y+.0042*n+.002*n2+.003*np.sin(x*40+n)
        A=.74+.17*np.sin(yy*64)+.1*np.sin(yy*131+1)-.2*np.exp(-((yy-.43)/.022)**2)-.24*np.exp(-((yy-.585)/.026)**2)+.1*np.exp(-((yy-.505)/.03)**2)+.02*n2
        d=np.hypot((x-.43)/.062,(y-.6)/.034); A=np.where(d<1.5,A*(1-np.exp(-(d/.95)**4))+.44*np.exp(-(d/.95)**4)+.2*np.exp(-((d-1.12)/.14)**2)+.05*np.sin(d*14)*(d<1),A); return A,(n2*.02).astype(np.float32)
    return ball(320,hexs('120d22 241a30 3b2b3e 57404a 745757 917468 ad937f c7b199 dfd0b6 f3ead6'),alb,.1,11,0,.9)
def europa_ball():
    def alb(rng,T):
        m=norm(fbm(T,T,rng,2.2,3)); H=(norm(fbm(T,T,rng,1.5,12))*.05).astype(np.float32); A=.98-.1/(1+np.exp(-(m-.3)*5)); y,x=np.mgrid[0:T,0:T].astype(float)
        for i in range(34):                       # long cracks that cross each other
            a=rng.uniform(0,np.pi); c=rng.uniform(-.6,.6)*T; w=rng.uniform(.9,2.3); u=(x-T/2)*np.cos(a)+(y-T/2)*np.sin(a); v=-(x-T/2)*np.sin(a)+(y-T/2)*np.cos(a)-c-rng.uniform(8,34)*np.sin(u/rng.uniform(40,110)+i); k=np.exp(-(v/w)**2)*(.35+.65*(np.sin(u/90+i*2)>-.4)); A-=.34*k; H+=(.3*np.exp(-((np.abs(v)-w*2)/1.4)**2)).astype(np.float32)*.3
        return A,H
    return ball(210,hexs('0a1838 142a52 24436e 3c6189 5b80a2 7f9fb9 a2bccd c3d6de e0ebeb ffffff'),alb,.5,19,0,.9)
def ringed(im,size,r0,r1,tilt,lean,bands,ramp,seed):       # the same globe with its rings, half behind and half in front
    D=im.width; R=D/2; y,x=(np.mgrid[0:size,0:size]+.5)-size/2; c,s=np.cos(lean),np.sin(lean); u=x*c+y*s; v=(-x*s+y*c)/tilt; d=np.hypot(u,v)/R; rng=np.random.default_rng(seed); t=np.clip((d-r0)/(r1-r0),0,1); prof=np.interp(t,np.linspace(0,1,len(bands)),bands)+rng.normal(size=400)[(t*399).astype(int)]*.07*(np.array(bands).max()>.5)
    on=(d>r0)&(d<r1)&(prof>.09); sh=((x*.62+y*.46)>0)&(np.abs(x*.46-y*.62)<R*.97)&(-x*s+y*c<0); q=quant(np.clip(prof*np.where(sh,.22,1),0,.999),len(ramp),.5); o=np.zeros((size,size,4),np.uint8); o[...,:3]=ramp[q]; o[...,3]=on*255
    ring=Image.fromarray(o); front=o.copy(); front[...,3]=on*((-x*s+y*c)>0)*255; out=Image.new('RGBA',(size,size)); out.alpha_composite(ring); out.alpha_composite(im,((size-D)//2,)*2); out.alpha_composite(Image.fromarray(front)); return out
def gas(D,ramp,seed,k=(30,61),amp=(.07,.05),streak=0,spot=None,base=.8):
    def alb(rng,T):
        y,x=np.mgrid[0:T,0:T]/T; n=norm(fbm(T,T,rng,2.,4)); n2=norm(fbm(T,T,rng,1.6,16)); yy=y+.004*n; A=base+amp[0]*np.sin(yy*k[0])+amp[1]*np.sin(yy*k[1]+1)+.012*n2
        if streak:
            for _ in range(26): cx,cy=rng.random(),rng.uniform(.25,.75); A=A+streak*np.exp(-((y-cy-.004*np.sin(x*50))/.004)**2)*np.exp(-((x-cx)/.07)**2)
        if spot: d=np.hypot((x-spot[0])/.05,(y-spot[1])/.028); A=A-.34*np.exp(-d**4)+.16*np.exp(-((d-1.1)/.16)**2)
        return A,(n2*.01).astype(np.float32)
    return ball(D,ramp,alb,.1,seed,0,.9)
def saturn_ball(): return ringed(gas(190,hexs('120f20 241e30 3d3340 5a4c50 786960 978671 b4a486 cfc09e e6dbbd f7f0dc'),5),460,1.22,2.28,.3,-.34,(.05,.3,.34,.42,.66,.86,.9,.8,.84,.06,.5,.58,.55,.44,.1,.2,0),hexs('14122a 2b2740 484255 6a6170 8f8580 b3a894 d3c9ae efe7d0'),3)
def titan_ball():
    im=gas(210,hexs('150f1f 251a2a 3b2a33 54403b 6e5645 886e53 a18664 b89f7b cdb996 e2d3b4'),9,(14,27),(.05,.03),0,None,.74); a=np.array(im); y,x=(np.mgrid[0:210,0:210]+.5)/105-1; r=np.hypot(x,y); g=Image.new('RGBA',(226,226)); o=np.zeros((226,226,4),np.uint8); Y,X=(np.mgrid[0:226,0:226]+.5)/105-113/105; q=np.hypot(X,Y); lit=(X*-.62+Y*-.46)>-.25; o[(q>1.)&(q<1.02)&lit]=(122,128,176,255); g=Image.fromarray(o); g.alpha_composite(im,(8,8)); return g       # the thin blue haze that stands off the ground
def uranus_ball(): return ringed(gas(200,hexs('08152e 0f2748 1a4064 2a5d7e 417c97 5f9bae 82b7c2 a6cfd3 c8e3e1 e9f6f0'),6,(9,19),(.03,.02),.05,None,.84),420,1.62,1.98,.2,1.28,(.5,0,0,.3,0,.34,0,0,.3,0,0,0,.7,.75,0),hexs('1b2a4c 2f456c 4a658a 6c89a6 93adc0 bdd0d8'),2)
def neptune_ball(): return gas(220,hexs('060d2c 0b1a4c 12296e 1b3c90 2853ac 3d6fc2 5c8ed2 84aee0 b2cfec e6f2fa'),8,(20,43),(.06,.04),.42,(.44,.56),.66)
def pluto_ball():
    def alb(rng,T):
        m=norm(fbm(T,T,rng,2.1,3)); H=(norm(fbm(T,T,rng,1.8,10))*.16).astype(np.float32)
        for r in sorted(np.clip((1-rng.random(70))**(-1/1.7)*4,4,22),reverse=True): crater(H,rng.random()*T,rng.random()*T,r,rng,.7,.2)
        y,x=np.mgrid[0:T,0:T]/T; X=(x-.47)/.125+.03*m; Y=-(y-.53)/.13+.25+.03*m; h=np.clip((X*X+Y*Y-1)**3-X*X*Y**3,-5,5); A=.6-.34/(1+np.exp(-(m-.2)*5)); k=1/(1+np.exp(h*9)); return A*(1-k)+k*(1.22+.02*m),H*(1-k)*.5      # the heart
    return ball(190,hexs('0d0e22 1b1a33 302b44 4b4154 695a62 897872 a99a8b c8bba8 e4dac7 fbf6ea'),alb,.5,12,0,.92)
def fighter(k): 
    im=Image.new('RGBA',(fighters.W*5,fighters.H)); [im.paste(fighters.bake(k,b),(i*fighters.W,0)) for i,b in enumerate((-.6,-.3,0,.3,.6))]; return im
JOBS=dict(luna=(moon_ball,),marte=(mars_ball,),cerere=(ceres_ball,),giove=(jove_ball,),europa=(europa_ball,),saturno=(saturn_ball,),titano=(titan_ball,),urano=(uranus_ball,),nettuno=(neptune_ball,),plutone=(pluto_ball,),falco=(fighter,'falco'))
def job(k): fn,*a=JOBS[k]; return k,fn(*a)
def enc(im,n=24):
    b=io.BytesIO(); (im.convert('RGB').quantize(8) if im.mode=='RGB' else im.quantize(n,method=2)).save(b,'PNG',optimize=True); return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
if __name__=='__main__':
    with Pool(4) as p: R=dict(p.map(job,JOBS))
    if len(sys.argv)>1: [im.save(f'{sys.argv[1]}/{k}.png') for k,im in R.items()]
    out={k:(5 if k in fighters.KIND else 1,enc(im,40)) for k,im in R.items()}
    open(os.path.join(HERE,'../trial/art.js'),'w').write('// Generated by art/journey.py: do not edit by hand.\n// name: [frames, PNG]\nconst JOURNEY_ART = {\n'+',\n'.join(f"  {k}: [{n}, '{d}']" for k,(n,d) in out.items())+'\n};\n'); print({k:len(d)//1024 for k,(n,d) in out.items()})
