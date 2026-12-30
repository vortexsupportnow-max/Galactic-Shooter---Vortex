"""Three metal fighters for the trial, LUNABIT colours. python3 art/fighters.py out.png  draws them side by side (4x and real size).
Materials: 0 steel, 1 gold, 2 canopy and lamps."""
from sdf import *
STEEL=hexs('0a1130 1b2749 35456d 5b6d94 8c9fbd bccadb e4ecf1 ffffff')
GOLD=hexs('1a1020 4a2d1c 85551f c07f28 e8a93a ffc24d ffdd8c fff6d6')
GLASS=hexs('06152e 0d3450 15607a 2597a5 4fc6c4 7fe0d2 c2f5ea ffffff')
W,H=68,76
def plane(m,q,pts,z=0,th=.9,t=0,a=1.,band=None,hinge=True):
    """a wing seen from above: pts = (x, leading y, trailing y) from root to tip"""
    x,y=q[:,0],q[:,1]; xs=[p[0] for p in pts]; le=np.interp(x,xs,[p[1] for p in pts]); te=np.interp(x,xs,[p[2] for p in pts]); u=np.clip((x-xs[0])/(xs[-1]-xs[0]),0,1)
    d=np.maximum(np.maximum(le-y,y-te)*.72,np.maximum(xs[0]-x,x-xs[-1])); th2=th*(1.3-.7*u)*np.clip((y-le)/3+.35,.35,1); d=np.maximum(d,np.abs(q[:,2]-z)-th2)
    al=np.full(len(q),a,f)
    if hinge: al=np.where(np.abs(y-(te-(te-le)*.26))<.42,.34,al)
    al=np.where(np.abs(x-(xs[0]+(xs[-1]-xs[0])*.46))<.36,.55,al)
    tt=np.full(len(q),t,np.int8)
    if band: tt=np.where((x>band[0])&(x<band[1]),1,tt)
    m.add(d*.75,al,t=tt)
def engine(m,q,ex,y0,y1,r,z=1.):
    y=q[:,1]; m.add(cap(q,(ex,y0,z),(ex,y1,z),r*.82,r),np.where(y>y1-2.2,.3,np.where(np.abs(y-(y0+y1)/2)<.5,.45,.95))); m.add(cap(q,(ex,y1+r*.6,z),(ex,y1+r*.6+1,z),r*.72),.12)
    m.add(cap(q,(ex,y0-r*.5,z+.4),(ex,y0+.6,z+.4),r*.62),.06)                      # air intake
def fin(m,q,x,y0,y1,lean=.35,h=5.,t=0):
    p=q.copy(); p[:,0]=q[:,0]-lean*(q[:,2]-1); p[:,1]=q[:,1]-.45*(q[:,2]-1); m.add(box(p,(x,(y0+y1)/2,1+h/2),(.55,(y1-y0)/2,h/2),.25)*.8,1.,t=np.where(q[:,2]>h*.75,1,t).astype(np.int8))
def canopy(m,q,yy,rx,ry,z,rz=2.8): m.add(ell(q,(0,yy,z),(rx+.7,ry+.9,rz-.5)),.42); m.add(ell(q,(0,yy,z+.5),(rx,ry,rz)),np.where(np.abs(q[:,1]-yy-ry*.3)<.4,.3,.75),t=2)
def gun(m,q,x,y0,y1,r=.95): m.add(cap(q,(x,y0,.4),(x,y1,.4),r*.8,r),.9); m.add(cap(q,(x,y0-1.6,.4),(x,y0,.4),r*.55),.35)
def falco(P):                 # long nose, wide swept wings, twin tails
    q=mir(P); m=M(len(q)); x,y=q[:,0],q[:,1]
    m.add(cap(q*V(1,1,1.15),(0,-27,0),(0,10,.4),1.2,5.3)*.86,np.where(np.abs(y+19)<.5,.4,1.),t=np.where(y<-24,1,0).astype(np.int8)); m.add(cap(q,(0,8,0),(0,19,0),4.6,2.2),.9)
    plane(m,q,[(3,-7,16),(10,0,15),(26,11,17.5)],band=(20.5,23)); plane(m,q,[(3,18,25),(13,23,27.5)],th=.7)
    engine(m,q,5.6,3,21,3.2); fin(m,q,8.6,12,22); canopy(m,q,-9,2.7,6.4,3.4); gun(m,q,14.5,-4,8); return m
def artiglio(P):              # wings swept forward like claws, twin booms
    q=mir(P); m=M(len(q)); x,y=q[:,0],q[:,1]
    m.add(cap(q*V(1,1,1.15),(0,-22,0),(0,11,.4),2.,5.)*.86,np.where(np.abs(y+13.5)<.5,.4,1.)); m.add(cap(q,(0,-26,0),(0,-21,0),.7,1.6),1.,t=1)
    plane(m,q,[(3,1,15),(12,-3,10),(21,-13,2),(27,-22,-9)],band=(22,24.4)); plane(m,q,[(3,-15,-10),(11,-11,-8)],th=.7,hinge=False)
    m.add(cap(q,(11,-3,.6),(11,19,.6),2.3,2.7),.95); engine(m,q,11,6,21,3.); plane(m,q,[(9,18,25),(18,24,28)],th=.7); fin(m,q,11,14,23,0,6); m.add(cap(q,(0,10,0),(0,20,0),4.4,1.4),.85)
    canopy(m,q,-6.5,2.6,5.8,3.4); gun(m,q,17.5,-16,-4); return m
def maglio(P):                # broad and heavy: big nacelles on straight wings
    q=mir(P); m=M(len(q)); x,y=q[:,0],q[:,1]
    m.add(cap(q*V(1,1,1.2),(0,-20,0),(0,12,.5),3.2,6.4)*.86,np.where(np.abs(y+15)<.5,.4,1.),t=np.where(y<-19.5,1,0).astype(np.int8))
    plane(m,q,[(4,-3,14),(16,-2,13),(29,3,12)],th=1.3,band=(25,27.2)); m.add(cap(q*V(1,1,1.1),(16,-10,.6),(16,14,.6),3.,4.2)*.9,np.where(np.abs(y+4)<.5,.4,.95)); engine(m,q,16,-6,17,4.2,.8)
    engine(m,q,4.6,8,20,3.); fin(m,q,0,12,24,0,6.5); plane(m,q,[(2,19,25),(12,21,25.5)],th=.8); canopy(m,q,-5.5,3.2,5.,4.2,3.); gun(m,q,9.6,-12,0,1.1); return m
KIND=dict(falco=falco,artiglio=artiglio,maglio=maglio); PORTS=dict(falco=[(5.6,24)],artiglio=[(11,24)],maglio=[(16,21),(4.6,23)])
def bake(name,bank=0.): return toimg(render(lambda P:KIND[name](rot(P,'y',bank)),W,H,4),[STEEL,GOLD,GLASS],.86,outline=(6,9,28),expo=.98)
if __name__=='__main__':
    import sys
    from multiprocessing import Pool
    J=[(k,b) for k in KIND for b in (0,.5)]
    with Pool(4) as p: R=p.starmap(bake,J)
    im=Image.new('RGBA',(3*330,420),(16,32,72,255))
    for i,k in enumerate(KIND):
        a,b=R[i*2],R[i*2+1]; im.alpha_composite(a.resize((W*4,H*4),0),(i*330+20,10)); im.alpha_composite(a,(i*330+60,335)); im.alpha_composite(b,(i*330+170,335))
    im.save(sys.argv[1])
