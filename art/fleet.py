"""The enemy fleet of the trial: machines in dark steel with violet lamps and gold marks (owner's choice, 30 Dec 2026).
python3 art/fleet.py [-o preview.png] [names...]  rewrites trial/fleet.js. Noses point down the screen; sizes keep the hitboxes of KIND.
Each model takes (points, phase 0..1) and is drawn nose up, then turned over. Materials: 0 steel, 1 gold, 2 lamps and flames."""
import base64,io,os,sys
from multiprocessing import Pool
from fighters import *
DARK=hexs('080a1e 1a1d40 2f3464 4a5186 6d76a6 98a1c6 c9cfe3 f3f4fa'); VIO=hexs('150a33 2f1766 5427a3 7f45d8 a874f2 c9a4fb e6d3ff ffffff')
fl=lambda P:mir(P*V(1,-1,1))
S=lambda k,a=0.:np.sin(2*np.pi*(k+a))
def lamp(m,q,c,r,e=.5): m.add(ell(q,c,r),.9,e,t=2)
def flame(m,q,x,y,r,l,k): l=l*(1+.3*S(k,x*.13)); m.add(ell(q,(x,y+l*.5,0),(r,l,r)),.9,.62,t=2); m.add(ell(q,(x,y+l*.3,r*.8),(r*.5,l*.6,r*.6)),1.,.95,t=2)
def barrel(m,q,x,y0,y1,z,r=1.3): m.add(cap(q,(x,y0,z),(x,y1,z),r),.75); m.add(cap(q,(x,y0-.6,z),(x,y0,z),r*.7),.12)
def turret(m,q,cx,cy,z,r):
    for d in (-.28,.28): barrel(m,q,cx+d*r,cy-r-r*.8,cy,z+1.5,max(1.1,r*.19))
    m.add(cap(q,(cx,cy,z-2),(cx,cy,z+r*.35),r),.9); lamp(m,q,(cx,cy+.8,z+r*1.05),(r*.32,)*3,.6)
def wing(P,k):            # interceptor: flies in flocks
    q=fl(rot(P,'y',.32*S(k))); m=M(len(q)); flame(m,q,0,8.4,1.5,2.6,k)
    m.add(cap(q,(0,-10.5,0),(0,6.5,0),1.,3.),1.); plane(m,q,[(2,-2,7),(7,2,9),(12,7.5,10.5)],band=(8.6,10)); lamp(m,q,(0,-2.4,2.4),(1.6,3.1,1.8),.5); return m
def fly(P,k):             # heavy fighter, wings swept forward
    q=fl(rot(P,'y',.26*S(k))); m=M(len(q)); flame(m,q,4.4,14,1.9,3.6,k)
    m.add(cap(q,(0,-15,0),(0,10,0),1.6,4.2),1.); plane(m,q,[(3,1,13),(11,-3,9),(19.5,-13,-1)],th=1.1,band=(14.4,16.4)); engine(m,q,4.4,3,13,2.7,.4); lamp(m,q,(0,-4.5,3.4),(2.1,4.2,2.2),.5); return m
def moth(P,k):            # gun drone between two rotors
    q=fl(P); m=M(len(q)); m.add(ell(q,(0,0,0),(8.4,12.5,5.4)),.95); c=(17.2,1); r=np.hypot(q[:,0]-c[0],q[:,1]-c[1]); m.add(np.maximum(np.abs(r-7.6)-1.6,np.abs(q[:,2])-2.6),.95); m.add(cap(q,(8,1,0),(11,1,0),2.2),.8)
    p=rot(q-V(c[0],c[1],0),'z',k*np.pi/3)
    for a in range(3): w=rot(p,'z',a*np.pi/3); m.add(box(w,(0,0,0),(6.6,.95,.8),.3),.62)
    lamp(m,q,(c[0],c[1],1),(2.2,2.2,2.2),.5); barrel(m,q,3.2,-16.5,-6,1.,1.3); lamp(m,q,(0,-2.5,5),(3.1,4.4,2.4),.55); m.add(box(q,(0,7,4.4),(4.6,.8,1.2),.3),1.,t=1); return m
def horn(P,k):            # ram: a gold spear with engines behind it
    q=fl(P); m=M(len(q)); y=q[:,1]; flame(m,q,4.6,17.5,2.1,4,k); m.add(cap(q,(0,-21,0),(0,-7,0),.7,3.6),1.,t=1); m.add(cap(q,(0,-8,0),(0,12,0),4.4,5.2),np.where(np.abs((y+40)%6-3)<.45,.45,.95))
    plane(m,q,[(4,-6,10),(9,0,13),(14.5,9,17)],th=1.5); engine(m,q,4.6,5,14,3.,.8); lamp(m,q,(0,0,5),(2.2,4.4,1.8),.5); return m
def plate(P,k):           # carries a blast shield in front of itself
    q=fl(P); m=M(len(q)); x,y=q[:,0],q[:,1]; flame(m,q,6,17,2.4,3.6,k); r=np.hypot(x,(y-15)); d=np.maximum(np.maximum(np.abs(r-30)-4,np.abs(q[:,2]-1)-5.5),y+3+.05*x); d=np.maximum(d,x-20.5)
    m.add(ell(q,(0,5,0),(9,10,6)),.9); engine(m,q,6,4,14,3.4,.5); m.add(cap(q,(5,0,0),(12,-9,0),3.2),.7)
    m.add(d*.9,np.where(np.abs(x-7)<.45,.35,1.),t=np.where((np.abs(r-30)<.8)&(q[:,2]>5),1,0).astype(np.int8)); lamp(m,q,(0,4,5.4),(2.6,3.6,2),.55); lamp(m,q,(0,-14.4,6.2),(2.,1.3,1.2),.7); return m
def matron(P,k):          # gunship: slow, four turrets
    q=fl(P); m=M(len(q)); y=q[:,1]; flame(m,q,4.4,31,2.8,4,k); flame(m,q,15.5,21.5,2.2,3.4,k+.4)
    m.add(cap(q*V(1,1,1.),(0,-24,0),(0,20,0),5.,8.6),np.where(np.abs((y+60)%8-4)<.45,.5,.95)); plane(m,q,[(6,-9,17),(18,-3,17),(30,-13,9),(33,-17,3)],th=2.4,band=(27,29.4)); engine(m,q,4.4,17,28,3.6,.5); engine(m,q,15.5,8,19,3.,.5)
    turret(m,q,14.5,1,2.6,4.4); turret(m,q,24.4,-5,2.2,3.4); lamp(m,q,(0,-13,5.6),(3.,5.6,3),.55); m.add(box(q,(0,3,9),(5,.8,1.2),.3),1.,t=1); m.add(box(q,(0,7,9),(3.8,.8,1.2),.3),1.,t=1); return m
def scorza(P,k):          # battleship; k: 0 wings spread, 1 folded in front of the nose as armour
    q=fl(P); m=M(len(q)); y=q[:,1]; e=k*k*(3-2*k)
    flame(m,q,7,33,4,4.5,.2); flame(m,q,20,31,3.4,4,.6)
    m.add(cap(q*V(1,1,.9),(0,-32,0),(0,24,0),6.5,14)*.9,np.where(np.abs((y+60)%9-4.5)<.5,.55,.95))
    for ex,r in ((7,4.8),(20,4.2)): m.add(cap(q,(ex,14,0),(ex,31,0),r,r*.86),np.where(y>28,.35,.7))
    lamp(m,q,(0,-13,9),(5.2,9.4,5),.55); m.add(cap(q,(0,-30,3),(0,-27,5),4.4),.35); lamp(m,q,(0,-32,5),(3.2,3.2,3),.75)
    for j in (8,14): m.add(box(q,(0,j,13),(8-(j-8)*.3,1,1.4),.4),1.,t=1)
    # the armoured wing turns on its shoulder and slides over the hull
    a=e*1.2; s=V(17,-2,0); w=rot(q-s-V(-12*e,-7*e,11*e),'z',-a)+s; plane(m,w,[(9,-8,22),(34,-3,22),(54,-20,9),(63,-31,-9)],th=3.4,band=(43,46.4)); plane(m,w-V(0,0,3.6),[(20,-1,15),(38,-2,13),(50,-13,4)],th=1.6,a=.92)
    turret(m,w,30,7,6,7.4); turret(m,w,46,-6,5,5.6); return m
def tess(P,k):            # weaver: a wheel of eight spindles around a dark core
    q=P; m=M(len(q)); r=np.hypot(q[:,0],q[:,1]); a=np.arctan2(q[:,1],q[:,0]); n=8; st=2*np.pi/n
    m.add(np.maximum(np.abs(r-52)-4.4,np.abs(q[:,2])-4.2)*.9,np.where(np.abs((a/st*3)%1-.5)<.035,.4,.95)); m.add(np.maximum(np.abs(r-52)-1.2,np.abs(q[:,2])-5.2)*.9,1.,t=1)
    b=(a-k*st+st/2)%st-st/2; w=np.stack([r*np.cos(b),r*np.sin(b),q[:,2]],-1).astype(f)          # the turning part, folded into one arm
    m.add(cap(w,(20,0,1),(70,0,1),3.4,2.6)*.9,np.where(np.abs((r+60)%9-4.5)<.5,.5,.95)); m.add(cap(w,(66,0,1),(84,0,1),5.,.9)*.9,.95); m.add(np.maximum(np.abs(w[:,0]-68)-1.1,ln(w[:,1:]-V(0,1))-5.4)*.9,1.,t=1); m.add(ell(w,(74,0,5),(4.6,1.9,2)),.9,.6,t=2); m.add(sph(w,(52,0,4),5.4)*.9,.9); m.add(ell(w,(52,0,8.8),(2.4,2.4,1.6)),.9,.6,t=2)
    m.add(np.maximum(r-31,np.abs(q[:,2]-1)-6)*.85,np.where(np.abs(r-26)<.6,.4,.92)); m.add(ell(q,(0,0,6),(24,24,10)),np.where(np.abs((a/st*2)%1-.5)<.04,.45,.95)); m.add(np.maximum(np.abs(r-13.5)-1.4,np.abs(q[:,2]-15)-1.6)*.9,1.,t=1); m.add(ell(q,(0,0,13),(11.5,11.5,6)),.9,.5+.08*S(k),t=2); m.add(ell(q,(0,0,17.6),(3.4,7.6,2)),.05); return m
# ── second group: asteroid belt, Jupiter, Europa ──
ROCKS=hexs('0a0b1a 1c1d30 2f3044 46465a 626070 827d86 a79f9c d0c8bc')
def seeder(P,k):          # crosses the field and leaves mines behind: a wide wing with an open bay
    q=fl(P); m=M(len(q)); flame(m,q,7,13,2,3.4,k); m.add(ell(q,(0,1,0),(7.4,11,5)),.95); plane(m,q,[(5,-4,9),(15,-1,10),(24.5,6,12)],th=1.8,band=(20,22.4)); engine(m,q,7,2,12,3,.6)
    r=np.hypot(q[:,0],q[:,1]-2); m.add(np.maximum(np.abs(r-5.2)-1.1,np.abs(q[:,2]-5)-1.6),1.,t=1); m.add(sph(q,(0,2,4.6),3.4),.9,.62+.1*S(k),t=2); lamp(m,q,(0,-7,3.6),(1.8,2.6,1.6),.5); return m
def minepod(P,k):         # a mine: bursts if it is left alone
    q=rot(P,'z',k*np.pi/4); m=M(len(q)); r=np.hypot(q[:,0],q[:,1]); a=np.arctan2(q[:,1],q[:,0]); b=(a+np.pi/8)%(np.pi/4)-np.pi/8; w=np.stack([r*np.cos(b),r*np.sin(b),q[:,2]],-1).astype(f)
    m.add(sph(q,(0,0,0),6.2),.9); m.add(cap(w,(5.5,0,0),(9.6,0,0),1.7,.5)*.9,.95); m.add(np.maximum(np.abs(r-4.6)-.7,np.abs(q[:,2]-4)-1.4)*.9,1.,t=1); m.add(sph(q,(0,0,4.6),2.7),.9,.5+.3*S(k),t=2); return m
def node(P,k):            # two of these hold a beam between them
    q=fl(P); m=M(len(q)); flame(m,q,0,17,2,3,k); m.add(cap(q,(0,-9,0),(0,13,0),3.4,5.),np.where(np.abs((q[:,1]+40)%5-2.5)<.4,.45,.95)); m.add(cap(q,(4,0,1),(11,0,1),2.6),.8)
    p=q-V(12.5,0,1); r=np.hypot(p[:,1],p[:,2]); m.add(np.maximum(np.abs(r-5)-1.3,np.abs(p[:,0])-2.2)*.9,1.,t=1); m.add(ell(q,(13.4,0,1),(2.2,3.4,3.4)),.9,.7+.12*S(k),t=2); plane(m,q,[(3,6,13),(9,10,16)],th=1.1); lamp(m,q,(0,-3,4.4),(2,4,1.8),.5); return m
def whirl(P,k):           # turns on itself and draws spirals
    q=rot(P,'z',k*2*np.pi/3); m=M(len(q)); r=np.hypot(q[:,0],q[:,1]); a=np.arctan2(q[:,1],q[:,0]); n=2*np.pi/3; b=(a+n/2)%n-n/2; w=np.stack([r*np.cos(b),r*np.sin(b),q[:,2]],-1).astype(f)
    m.add(np.maximum(np.abs(r-15.5)-2.2,np.abs(q[:,2])-2.6)*.9,np.where(np.abs((a*9/np.pi)%1-.5)<.06,.4,.95)); m.add(cap(w,(4,0,1),(16,0,1),2.8,2.2),.85); m.add(sph(w,(17,0,1),4.4),.95); barrel(m,np.stack([w[:,1],-w[:,0],w[:,2]],-1),0,-24,-18,1.5,1.5); lamp(m,w,(17,0,5),(1.8,1.8,1.3),.55)
    m.add(ell(q,(0,0,1),(7.4,7.4,5)),.95); m.add(np.maximum(np.abs(r-5)-.9,np.abs(q[:,2]-5)-1.4)*.9,1.,t=1); m.add(sph(q,(0,0,5),3.2),.9,.6,t=2); return m
def lancer(P,k):          # one very long gun with a ship around it
    q=fl(P); m=M(len(q)); y=q[:,1]; flame(m,q,5,24,2,3.6,k); m.add(cap(q,(0,-31,1),(0,0,1),1.7,2.2),np.where(np.abs((y+60)%7-3.5)<.45,.45,.85)); m.add(cap(q,(0,-31.6,1),(0,-28,1),2.9),1.,t=1); lamp(m,q,(0,-30,3),(1.2,1.6,1.4),.8)
    m.add(ell(q,(0,11,0),(6.6,12,5.4)),.95); plane(m,q,[(4,0,16),(10,6,18),(16,15,23)],th=1.3,band=(12.4,14.4)); engine(m,q,5,12,23,2.8,.6); lamp(m,q,(0,6,5),(2.2,4.6,1.8),.5); return m
def tender(P,k):          # a carrier of three drones: break it and they come out
    q=fl(P); m=M(len(q)); y=q[:,1]; flame(m,q,8,22,2.4,3.6,k); m.add(box(q,(0,4,0),(9,15,5),3),np.where(np.abs((y+60)%7-3.5)<.45,.5,.95)); m.add(cap(q,(0,-16,0),(0,-6,0),3,7),.95); engine(m,q,8,10,21,3.6,.6)
    m.add(box(q,(17,2,0),(7.4,12,4.4),2.4),.9); m.add(box(q,(17,2,4.4),(4.6,8.6,1),.6),.2)
    for (cx,cy,z) in ((17,2,5),(0,3,5.4)): m.add(ell(q,(cx,cy,z),(2.6,6.4,2)),1.); m.add(ell(q,(cx,cy-1.5,z+1.6),(1.3,2.6,1)),.9,.6,t=2)
    m.add(box(q,(17,15.4,2),(6,1,3),.4),1.,t=1); m.add(box(q,(17,-11.4,2),(6,1,3),.4),1.,t=1); lamp(m,q,(0,-13,4),(1.9,3.,1.8),.55); return m
def macina(P,k):          # the crusher: two toothed drums that turn towards you
    q=fl(P); m=M(len(q)); x,y=q[:,0],q[:,1]; flame(m,q,16,46,4,4,.2); flame(m,q,38,38,3.4,4,.6); m.add(box(q,(0,18,0),(27,24,11),7),np.where(np.abs((y+60)%10-5)<.5,.5,.95)); engine(m,q,16,26,44,6,1); engine(m,q,38,14,36,5,1)
    m.add(cap(q,(24,12,0),(60,-6,0),7.,5.5),np.where(np.abs((x+60)%9-4.5)<.5,.5,.95)); m.add(cap(q,(60,-8,0),(62,-34,0),6,4.4),.9); m.add(box(q,(61,-22,5),(4.6,1.2,2),.4),1.,t=1)
    for cy,r,d in ((-20,13,1),(-43,10.5,-1)):         # the drums lie across: their axis is x
        p=q-V(0,cy,0); a=np.arctan2(p[:,2],p[:,1])+d*k*2*np.pi/8; rr=np.hypot(p[:,1],p[:,2]); st=2*np.pi/8; row=np.floor((x+60)/9); b=(a+(row%2)*st/2+st/2)%st-st/2; X=(x+60)%9-4.5
        m.add(np.maximum(rr-r,x-55)*.85,np.where(np.abs(np.abs(x)-27)<1.1,.4,.72)); tooth=np.maximum(np.hypot(X,b*r)-(r+6.6-rr)*.52,rr-r-6.2); m.add(np.maximum(tooth,x-54)*.6,1.,t=1)
    m.add(ell(q,(0,16,10),(13,15,6)),np.where(np.abs((np.arctan2(y-16,x)*4/np.pi)%1-.5)<.04,.45,.95)); m.add(ell(q,(0,16,14),(7.6,9,4)),.9,.55,t=2); m.add(ell(q,(0,16,17.4),(2.2,6.2,1.4)),.05); turret(m,q,37,6,7,5.6); return m
def tuono(P,k):           # the thunder mast: coils around a ring that never stops
    q=P; m=M(len(q)); r=np.hypot(q[:,0],q[:,1]); a=np.arctan2(q[:,1],q[:,0]); n=6; st=2*np.pi/n; b=(a-k*st+st/2)%st-st/2; w=np.stack([r*np.cos(b),r*np.sin(b),q[:,2]],-1).astype(f)
    m.add(np.maximum(np.abs(r-44)-4,np.abs(q[:,2])-4)*.9,np.where(np.abs((a*12/np.pi)%1-.5)<.05,.4,.92)); m.add(cap(w,(22,0,0),(44,0,0),3.4),.85)
    for i,(h,rr) in enumerate(((0,8.4),(5,7.4),(10,6.2),(15,5.))): m.add(np.maximum(np.abs(np.hypot(w[:,0]-46,w[:,1])-rr)-1.7,np.abs(q[:,2]-3-h)-1.7)*.9,1. if i%2 else .95,t=1 if i%2==0 else 0)
    m.add(sph(w,(46,0,20),4.8),.9,.62,t=2); m.add(cap(w,(52,0,1),(70,0,1),3.2,.9),.95); m.add(ell(w,(61,0,4),(4.4,1.6,1.6)),.9,.6,t=2)
    m.add(ell(q,(0,0,4),(24,24,11)),np.where(np.abs((a*4/np.pi)%1-.5)<.04,.45,.95)); m.add(np.maximum(np.abs(r-13)-1.5,np.abs(q[:,2]-14)-1.6)*.9,1.,t=1); m.add(ell(q,(0,0,12),(11,11,6)),.9,.5,t=2)
    z=np.abs(q[:,0]-np.interp(q[:,1],[-9,-1.5,1.5,9],[3.6,-2.4,2.4,-3.6]))-1.3; m.add(np.maximum(np.maximum(z*.6,np.abs(q[:,1])-9),np.abs(q[:,2]-17)-1.2),.05); return m
def sorella(P,k):         # k: 0 awake, the two blades open around the eye; 1 asleep, closed over it
    q=fl(P); m=M(len(q)); e=k*k*(3-2*k); flame(m,q,6,36,3,4,.3); m.add(cap(q,(0,-8,-2),(0,30,-2),11,6.4),np.where(np.abs((q[:,1]+60)%8-4)<.5,.5,.95)); engine(m,q,6,22,34,4,0)
    m.add(ell(q,(0,-8,4),(12,14,9)),.95); rr=np.hypot(q[:,0],q[:,1]+8); m.add(np.maximum(np.abs(rr-11)-1.3,np.abs(q[:,2]-9)-2)*.9,1.,t=1); m.add(ell(q,(0,-8,8),(8.6,9.6,6)),.9,.56,t=2); m.add(ell(q,(0,-8,13),(2.4,6.6,2)),.05)
    s=V(7,20,6); w=rot(q-s,'z',.62-e*.62)+s                                                    # two blades like half moons, hinged at the back
    w2=w.copy(); w2[:,0]=w[:,0]+22*e; rx=np.hypot(w2[:,0]+6,w2[:,1]+8); d=np.maximum(np.maximum(np.abs(rx-33)-np.interp(w2[:,1],[-44,-8,24],[1,9.6+5*e,3]),np.maximum(-w2[:,0],-w[:,0]-20*e)),np.abs(w2[:,2]-12)-.8-3.6*np.clip(1-np.abs(rx-33)/11,0,1)); d=np.maximum(np.maximum(d,w2[:,1]-22),-q[:,0]+.3)
    m.add(d*.7,np.where(np.abs(rx-33)<.6,.45,.95),t=np.where(np.abs(rx-39)<.9,1,0).astype(np.int8)); m.add(cap(q,(6,18,2),(15,22,6),4,3),.8); return m
def rock(seed,R):
    rg=np.random.default_rng(seed); d=rg.normal(size=(11,3)); d/=np.linalg.norm(d,axis=1)[:,None]; off=rg.uniform(.74,.98,11)*R; ax=rg.uniform(.82,1.05,3)*R; cr=rg.normal(size=(7,3)); cr[:,2]=np.abs(cr[:,2])+.5; cr/=np.linalg.norm(cr,axis=1)[:,None]; rr=rg.uniform(.14,.3,7)*R
    def S_(P):
        m=M(len(P)); e=np.maximum(ell(P,(0,0,0),tuple(ax)),(P@d.T.astype(f)-off.astype(f)).max(1))*.8; n=.03*R*(np.sin(P[:,0]*7/R+seed)*np.sin(P[:,1]*8/R)+.5*np.sin(P[:,0]*17/R)*np.sin(P[:,1]*15/R+seed)); e=e+n*.6
        for c,r in zip(cr,rr): e=np.maximum(e,-(ln(P-(c*R*1.0).astype(f))-r)*.9)
        m.add(e*.85,.85); return m
    return S_
def aster(P,k): return rock(41+int(round(k*4))*7,37)(P)
def asterS(P,k): return rock(83+int(round(k*4))*5,15)(P)
KIND=dict(drone=(wing,30,30,6,1),flanker=(fly,44,42,8,1),shooter=(moth,56,44,6,1),dasher=(horn,34,52,6,1),shielder=(plate,48,50,6,1),carrier=(matron,72,80,6,1),boss=(scorza,140,122,7,0),hive=(tess,176,176,10,1),
 seeder=(seeder,54,46,6,1),minepod=(minepod,24,24,6,1),node=(node,38,46,6,1),whirl=(whirl,54,54,8,1),lancer=(lancer,38,72,6,1),tender=(tender,58,56,6,1),macina=(macina,142,126,8,1),tuono=(tuono,148,148,10,1),sorella=(sorella,112,104,7,0),aster=(aster,84,84,4,1),asterS=(asterS,36,36,4,1))
def job(a): n,i=a; fn,w,h,c,loop=KIND[n]; return n,i,toimg(render(lambda P:fn(P,i/(c if loop else c-1)),w,h,3,zt=36),[ROCKS if n.startswith('aster') else DARK,GOLD,VIO],.9,outline=(6,8,26),expo=.86)
def enc(im): b=io.BytesIO(); im.quantize(40,method=2).save(b,'PNG',optimize=True); return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
if __name__=='__main__':
    # python3 art/fleet.py [-o preview.png] [names...]: without names everything; strips that are not baked again stay as they are
    args=sys.argv[1:]; prev=args.pop(args.index('-o')+1) if '-o' in args else None; args=[a for a in args if a!='-o']; names=args or list(KIND); OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../trial/fleet.js'); old={}
    if args and os.path.exists(OUT): old={l.split(':')[0].strip():l.rstrip().rstrip(',') for l in open(OUT) if l.startswith('  ')}
    st={n:Image.new('RGBA',(KIND[n][1]*KIND[n][3],KIND[n][2])) for n in names}
    with Pool(4) as p:
        for n,i,im in p.imap_unordered(job,[(n,i) for n in reversed(names) for i in range(KIND[n][3])]): st[n].paste(im,(i*KIND[n][1],0))
    if prev:
        W=700; S_=Image.new('RGBA',(W,640),(20,32,74,255)); x=y=hh=0
        for n,im in st.items():
            w,h,c=KIND[n][1:4]
            for i in (range(4) if n.startswith('aster') else [0,c//2,c-1] if KIND[n][4]==0 else [0,c//2]):
                if x+w>W: x=0; y+=hh+4; hh=0
                S_.alpha_composite(im.crop((i*w,0,i*w+w,h)),(x,y)); x+=w+6; hh=max(hh,h)
        S_=S_.crop((0,0,W,y+hh)); S_.resize((S_.width*2,S_.height*2),0).save(prev)
    for n,im in st.items(): old[n]=f"  {n}: [{KIND[n][1]}, {KIND[n][2]}, {KIND[n][3]}, '{enc(im)}']"
    open(OUT,'w').write('// Generated by art/fleet.py: do not edit by hand. Takes the place of the creatures of the live game.\nObject.assign(SPRITE_SHEETS, {\n'+',\n'.join(old[n] for n in KIND if n in old)+'\n});\n'); print(os.path.getsize(OUT)//1024,'KB')
