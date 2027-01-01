from sdf import *
pi=np.pi
def fib(n):
    i=np.arange(n)+.5; ph=np.arccos(1-2*i/n); th=pi*(1+5**.5)*i
    return np.stack([np.cos(th)*np.sin(ph),np.sin(th)*np.sin(ph),np.cos(ph)],-1).astype(f)
def ship(bank=0):
    def S(P):
        p=rot(P,'y',bank); q=mir(p); m=M(len(p)); x,y,z=q[:,0],q[:,1],q[:,2]
        body=cap(q*V(1,1,1.25),(0,-21,0),(0,9,0),1.3,5.2)*.8
        chk=np.where((y>1)&(y<9)&((x>2.4)^(y>5)),.16,1.0); m.add(body,chk)
        m.add(ell(q,(0,-7.5,3.2),(2.3,5.4,2.6)),.10)
        m.add(cap(q,(0,-21,0),(0,-27,0),.55,.35),.5)
        w=q.copy(); w[:,1]=y-.62*(x-4)                       # swept wing
        wing=box(w,(11.5,3,-.6),(8.2,4.8-0*x.mean(),.75),.4)*.8
        wa=np.where((x>15.2)&(x<17.4),.14,1.0); wa=np.where(w[:,1]>5.9,.5,wa); m.add(wing,wa)
        f2=q.copy(); f2[:,1]=y+.35*(x-3); m.add(box(f2,(6.2,-9.5,.2),(3.2,1.6,.5),.3)*.85,.9)   # canard
        eng=cap(q,(6.6,3,1.4),(6.6,14.5,1.4),2.7,3.1); m.add(eng,np.where(y>12,.28,np.where((y>7)&(y<8.3),.2,.95)))
        m.add(cap(q,(6.6,17.2,1.4),(6.6,17.8,1.4),1.7),.05)
        m.add(cap(q,(19.8,3,0),(19.8,15.5,0),.9,1.0),.8); m.add(cap(q,(12.5,-4,0),(12.5,4,0),.7),.35)
        t=q.copy(); t[:,1]=y-.4*(z-2); m.add(box(t,(3.2,13,4),(.45,3.4,3.2),.2)*.85,1.0)
        return m
    return S
def spora(t):
    H=fib(22); K=fib(13)
    def S(P):
        p=rot(rot(P,'y',t*2*pi/1),'x',.5); m=M(len(p)); sh=np.abs(ln(p)-7.6)-.9
        cut=np.min(np.stack([sph(p,tuple(v*8.2),2.0) for v in H]),0); m.add(np.maximum(sh,-cut)*.8,.85)
        m.add(ln(p)-4.2,1.0,.0,t=2)
        for v in K: m.add(cap(p,tuple(v*8),tuple(v*14.5),1.15,.2),1.0,t=1)
        return m
    return S
def falena(t):
    a=.62*np.sin(t*2*pi)+.12
    def S(P):
        q=mir(P); m=M(len(q)); y,z=q[:,1],q[:,2]
        for (o,l,wd,s,al) in ((-.62,20,9.5,-3,1.0),(.55,14.5,7.2,3,.8)):
            w=q-V(1.5,s,0); w=rot(w,'y',-a if o<0 else -a*.8); w=rot(w,'z',o)
            ang=np.arctan2(w[:,1],np.maximum(w[:,0],.01)); r=np.hypot(w[:,0],w[:,1])
            d=ell(w,(l/2,0,0),(l/2,wd/2,.9)); rib=np.sin(ang*26); scal=l/2*.02*np.sin(ang*13)
            m.add((d+scal)*.6,al*np.where(rib>.55,.25,np.where(np.abs(r-l*.72)<1.0,.2,.85)),t=np.where((np.abs(r-l*.72)<2.6)&(np.abs(w[:,1])<2.6),2,0))
        for i in range(6): m.add(sph(q,(0,-4+i*2.7*-1+7,.8),2.5-.28*abs(i-1.5)),.95 if i%2 else .6,t=1)
        m.add(cap(q,(1,8,1),(4.5,14,1),.45,.2),.8)
        return m
    return S
def trilobite(t):
    def S(P):
        q=mir(P); m=M(len(q)); x,y,z=q[:,0],q[:,1],q[:,2]; wv=.25*np.sin(y*.5+t*2*pi)
        g=(np.abs(((y+.18*x*x*.12)/3.1)%1-.5)-.5)*1.0
        body=ell(q,(0,-1,0),(12.5,16,6.5+0)); m.add((body+.55*np.exp(-(g*9)**2)*(y<8))*.75,np.where(y>8,1.,.9),t=1)
        ax=ell(q,(0,-3,3.6),(3.7,14,4.4)); m.add((ax+.4*np.exp(-(g*9)**2))*.75,1.0,k=1.2,t=1)
        m.add(ell(q,(0,10,2.6),(11.5,6.5,4.6)),1.0,k=1.0,t=1); m.add(ell(q,(6.2,11,6),(2,2.8,1.8)),.10)
        for i in range(6):
            yy=-13+i*3.4; s=1.5*np.sin(t*2*pi+i*.9); xx=11.5*np.sqrt(max(.05,1-((yy+1)/16)**2))
            m.add(cap(q,(xx-1,yy,-1),(xx+5,yy-3+s,-2.5),.8,.25),.8)
        m.add(cap(q,(10,12,0),(14,-1,-1),1.1,.25),1.0); m.add(cap(q,(1.6,-15,1),(3.4,-24+np.sin(t*2*pi),0),.8,.2),.9)
        return m
    return S
def ofiura(t):
    def S(P):
        m=M(len(P)); p=rot(P,'z',.35*np.sin(t*2*pi)); r=np.hypot(p[:,0],p[:,1]); an=np.arctan2(p[:,1],p[:,0])
        for k in range(5):
            a=k*2*pi/5+.3; pr=None
            for i in range(9):
                R=5+i*2.35; b=a+.42*np.sin(i*.55-t*2*pi+k*1.3)*(i/8); c=(np.cos(b)*R,np.sin(b)*R,-.12*i)
                rr=2.6-.24*i; m.add(sph(p,c,rr),1. if i%2 else .75,t=0 if i%2 else 1)
                if i in(3,5,7):
                    for s in(-1,1): m.add(cap(p,c,(c[0]-np.sin(b)*s*3.4,c[1]+np.cos(b)*s*3.4,0),.5,.15),.8)
        m.add(ell(p,(0,0,1),(7,7,4.2))+.35*np.cos(an*5-1.5),1.0,k=1.4,t=0); m.add(sph(p,(0,0,5),2.4),1.,t=2)
        return m
    return S
def medusa(t):
    k0=1+.07*np.sin(t*2*pi)
    def S(P):
        m=M(len(P)); p=P; an=np.arctan2(p[:,1]+3,p[:,0]); r=np.hypot(p[:,0],p[:,1]+3)/k0
        d=ell(p,(0,-3,0),(13*k0,12.5*k0,8)); rib=np.cos(an*12); m.add((d-.35*rib*np.clip(r/9,0,1))*.7,np.where(r<3.2,.08,np.where(np.abs(r-6)<.8,.3,np.where(rib<-.5,.4,.95))),t=np.where(r<6,2,0))
        for i in range(7):
            x=-9+i*3; pr=(x,5,-2)
            for j in range(4):
                n=(x+1.5*np.sin(j*1.1+t*2*pi+i),5+(j+1)*3.6,-3); m.add(cap(p,pr,n,1.05-.15*j,.9-.15*j),.95,t=1); pr=n
        return m
    return S
def regina(t):
    H=fib(60); br=np.sin(t*2*pi)
    def S(P):
        q=mir(P); m=M(len(q)); x,y,z=q[:,0],q[:,1],q[:,2]
        c=V(0,-6,0); p=(q-c)/V(1,1.1,1); r=ln(p)
        u=p/np.maximum(r,1e-3)[:,None]; dt=np.partition(u@H.T,-2,1); gap=(dt[:,-1]-dt[:,-2])     # voronoi lattice
        rib=gap*70-1.75; sh=np.abs(r-32)-1.5; shell=np.maximum(sh,rib*.8)
        shell=np.where(p[:,1]>27,sh,shell); m.add(shell*.6,1.0,t=2)
        an=np.arctan2(p[:,1],p[:,0]); co=ln(p)-(20+.9*br)+1.5*np.cos(an*11)*np.clip(1-np.abs(p[:,2])/22,0,1)
        m.add(co*.65,.42); m.add(sph(p,(0,1,17),6.0+.5*br),1.0,1.0)
        for i in range(6): a0=i*2*pi/6+.5; m.add(sph(p,(np.cos(a0)*11,1+np.sin(a0)*11,15.5),1.7),1.0,.85)
        # crown of spines
        for i,(a,l) in enumerate(((-1.45,34),(-1.12,29),(-.80,35),(-.48,23))):
            u=(np.cos(a),np.sin(a)); m.add(cap(q,(u[0]*30,-6+u[1]*33,2),(u[0]*(30+l),-6+u[1]*(33+l),5),2.6,.3),1.0,t=1)
            for h in(.35,.6): m.add(cap(q,(u[0]*(30+l*h),-6+u[1]*(33+l*h),3),(u[0]*(30+l*h)+5,-6+u[1]*(33+l*h)-1,3),1.0,.2),.8)
        # segmented thorax plates and jaws
        for i in range(5):
            m.add(ell(q,(0,27+i*5.6,3-i*1.4),(17-i*2.7,4.6,7-i)),.95 if i%2==0 else .7,t=0 if i%2==0 else 1)
        m.add(cap(q,(9,46,4),(15,58+br,6),2.6,2.0),1.0); m.add(cap(q,(15,58+br,6),(5.5-br,69,6),2.2,.4),1.0)
        # three pairs of jointed limbs
        for i,(ax,ay,kx,ky,fx,fy) in enumerate(((29,-12,66,-34,98,-4),(31,4,70,8,95,45),(25,20,54,44,62,82))):
            s=3*np.sin(t*2*pi+i*1.7); k=(kx,ky+s,12); e=(fx+s,fy+s*1.5,2); A=(ax,ay,0)
            m.add(cap(q,A,k,4.6,3.4),.85); m.add(sph(q,k,5.4),1.0,t=1); m.add(cap(q,k,e,3.6,1.7),.95)
            for h in(.25,.5,.75): 
                c1=tuple(np.array(k)*(1-h)+np.array(e)*h); m.add(sph(q,c1,3.9-1.2*h),.8,t=1)
            m.add(cap(q,e,(e[0]+3,e[1]+15,2),2.0,.3),1.0,t=2); m.add(cap(q,e,(e[0]-7,e[1]+11,2),1.6,.3),1.0,t=2)
        return m
    return S

def domes(t):
    def S(P):
        m=M(len(P)); x,y=P[:,0],P[:,1]
        for c,r in(((-13,-8,-4),15),((14,2,-4),11),((-6,18,-4),8)):
            d=sph(P,c,r); an=np.arctan2(y-c[1],x-c[0]); rr=np.hypot(x-c[0],y-c[1]); m.add(d,np.where((np.abs(np.sin(an*4))<.10)|(np.abs(rr-r*.62)<.6),.35,.9))
        m.add(cap(P,(-13,-8,-3),(14,2,-3),3.2),.7); m.add(cap(P,(-13,-8,-3),(-6,18,-3),2.6),.7); m.add(cap(P,(14,2,-3),(27,14,-3),2.2),.6); m.add(box(P,(27,15,-3),(5,4,4),1),.8)
        return m
    return S
def panels(t):
    def S(P):
        m=M(len(P)); x,y=P[:,0],P[:,1]
        for j in range(3):
            for i in range(2):
                c=(-15+i*30,-20+j*20,0); q=P.copy(); q[:,2]-=.35*(y-c[1]); g=(np.abs((x-c[0])%5.4-2.7)<.45)|(np.abs((y-c[1])%5-2.5)<.4)
                if (i,j)==(1,2): q=rot(q-V(*c),'z',.4)+V(*c)
                m.add(box(q,c,(12.5,6.5,.8))*.8,np.where(g,.9,.22),t=0)
        m.add(cap(P,(0,-27,-3),(0,27,-3),1.4),.8)
        return m
    return S
def dish(t):
    def S(P):
        q=rot(rot(P,'x',.45),'y',-.35); m=M(len(P)); r=np.hypot(q[:,0],q[:,1]); z=q[:,2]
        d=np.maximum(np.abs(z-(r*r)/40+2)*.6-.7,r-19); an=np.arctan2(q[:,1],q[:,0]); m.add(d*.8,np.where((np.abs(np.sin(an*6))<.07)|(np.abs(r-11)<.5),.45,1.))
        for k in range(3): a=k*2.094; m.add(cap(q,(np.cos(a)*16,np.sin(a)*16,4),(0,0,15),.6),.7)
        m.add(sph(q,(0,0,15),2.2),.6); m.add(box(P,(0,0,-14),(6,6,4)),.6)
        return m
    return S
def pad(t):
    def S(P):
        m=M(len(P)); x,y=P[:,0],P[:,1]; r=np.hypot(x,y); an=np.arctan2(y,x)
        a=np.where((np.abs(r-22)<1.2)&(np.abs(np.sin(an*4))>.35),1.,.42); a=np.where((np.abs(x)<1.5)&(np.abs(y)<9)|(np.abs(y)<1.5)&(np.abs(x)<9),1.,a)
        a=np.where((np.abs((x+y)%14-7)<.4),a*.7,a); m.add(np.maximum(r-29,np.abs(P[:,2])-1.5),a)
        for k in range(8): b=k*pi/4+.4; m.add(sph(P,(np.cos(b)*28,np.sin(b)*28,1),1.7),1.)
        return m
    return S
def lander(t):
    def S(P):
        p=rot(P,'z',.5); q=p.copy(); q[:,:2]=np.abs(q[:,:2]); m=M(len(P)); m.add(np.maximum(box(p,(0,0,1),(9,9,5),1),(np.abs(p[:,0])+np.abs(p[:,1])-14)*.7),np.where(np.abs(p[:,0])<1.,.3,.9),t=1)
        m.add(sph(p,(1,2,6),6),1.); m.add(sph(p,(3,-3,9),2.4),.15); m.add(cap(q,(7,7,2),(16,16,-6),1.1),.8); m.add(cap(q,(12,3,0),(16,16,-6),.6),.6); m.add(ell(q,(16.5,16.5,-7),(3.4,3.4,1)),.9)
        return m
    return S
def rover(t):
    def S(P):
        p=rot(P,'z',-.6); q=p.copy(); q[:,0]=np.abs(q[:,0]); m=M(len(P)); m.add(box(p,(0,0,2),(5,9,2.6),1),1.); m.add(box(p,(0,3,5),(3.8,4,1.5),1),.2)
        for i in(-7,0,7): m.add(np.maximum(np.hypot(p[:,1]-i,p[:,2]+1)-3,np.abs(q[:,0]-7.4)-1.3),.3)
        m.add(cap(p,(0,-7,4),(0,-7,10),.6),.8); m.add(box(p,(0,-7,10),(3,1.2,1.2)),.9)
        return m
    return S
