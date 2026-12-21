from terrain import *
from multiprocessing import Pool
def flat(_):
    lum,H=make(1280,1400,33,[(520,300,118),(800,980,96),(470,900,62),(770,560,52),(180,640,130),(1100,420,120),(1130,1100,80),(640,1270,66)],.16,rough=.5,el=17)
    from PIL import ImageFilter
    l=np.clip(lum/np.percentile(lum,99),0,1); im=Image.fromarray((l*255).astype(np.uint8)).filter(ImageFilter.MedianFilter(7)); l=np.array(im)/255.
    q=np.digitize(l,[.10,.36,.52,.70]); o=Image.fromarray(q.astype(np.uint8)); o.putpalette(sum([[i*30]*3 for i in range(8)],[])); o.save('a-flat.png',bits=4)
def earth(_):
    D=84;ss=3;N=D*ss; rng=np.random.default_rng(4); T=512; la=fbm(T,T,rng,2.2,2); cl=fbm(T,T,rng,1.7,3); y,x=(np.mgrid[0:N,0:N]+.5)/N*2-1; r2=x*x+y*y; z=np.sqrt(np.clip(1-r2,0,1))
    u=((np.arctan2(x,z)/np.pi*.8+.5)*T).astype(int)%T; v=((np.arcsin(np.clip(y,-1,1))/np.pi*.8+.5)*T).astype(int)%T; cv=((v*1.9).astype(int)+u//5)%T
    L=np.clip(x*-.62+y*-.5+z*.5,0,1)
    alb=np.where(la[v,u]>.35,.55,.38); c=cl[cv,u]>.75; alb=np.where(c,1.05,alb); lum=(L**.8*alb).reshape(D,ss,D,ss).mean((1,3)); land=((la[v,u]>.35)&~c).reshape(D,ss,D,ss).mean((1,3))>.5; A=(r2<1).reshape(D,ss,D,ss).mean((1,3))>.5
    P=hexs('05070c 0a1826 12304a 1d4d6b 3a7590 7ba6b0 bfd3ce f2f5ea'); G=hexs('05070c 14191a 26302b 3f4a3c 66694f 94906b c4bd98 f2f5ea'); q=quant(np.clip(lum,0,1),8,.5); o=np.zeros((D,D,4),np.uint8); o[...,:3]=np.where(land[...,None],G[q],P[q]); o[...,3]=A*255; Image.fromarray(o).save('a-earth.png')
def rocks(_):
    from sdf import render,toimg,scaled,M,ell,sph; import sdf
    ims=[]
    for k in range(6):
        rg=np.random.default_rng(k+50); d=rg.normal(size=(9,3)); d/=np.linalg.norm(d,axis=1)[:,None]; ax=rg.uniform(.65,1.1,3)*[17,14,14]; off=rg.uniform(.72,.98,9)*14
        def S(P,d=d,ax=ax,off=off):
            m=M(len(P)); e=ell(P,(0,0,0),tuple(ax)); pl=(P@d.T.astype(np.float32)-off.astype(np.float32)).max(1); m.add(np.maximum(e,pl)*.8+.35*np.sin(P[:,0]*.6+k)*np.sin(P[:,1]*.55)*np.sin(P[:,2]*.6),.8); return m
        ims.append(toimg(render(S,44,44,3,zt=24),hexs('07080b 10131a 1c2028 2c3039 434750 636363 8a867c b5ad9d'),.9))
    a=Image.new('RGBA',(44*6,44)); [a.paste(i,(j*44,0)) for j,i in enumerate(ims)]; a.save('a-rock.png')
if __name__=='__main__':
    with Pool(3) as P: rs=[P.apply_async(f,[0]) for f in(flat,earth,rocks)]; [r.get() for r in rs]
