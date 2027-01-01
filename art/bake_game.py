"""Bakes every game sprite into public/js/sprites.js.   python3 art/bake_game.py [names to redraw]
Needs numpy and Pillow. Sprites are 1 art pixel = 1 logical playfield pixel."""
import base64, io, os, pickle, sys, tempfile
from multiprocessing import Pool
from bosses import *
import props
import abilities, console, home
import bg
HERE=os.path.dirname(os.path.abspath(__file__))
E3=[PETROL,BRASS,BONE]
ROCK=hexs('07080b 10131a 1c2028 2c3039 434750 636363 8a867c b5ad9d')
REGO=hexs('101216 1d1f24 33343a 4e4c4a 706b63 9a9387 c4bcac ece4d5')
#        model, frames, w, h, scale
S=dict(basic=(spora,16,36,36,1.05),medium=(coleottero,8,46,48,1),heavy=(trilobite,8,50,60,1.12),shooter=(falena,10,54,42,1.08),weaver=(manta,10,40,40,1.15),splitter=(gemina,8,44,38,1.05),
 fragment=(scheggia,12,24,24,1.05),dasher=(freccia,8,34,46,1.08),kamikaze=(bomba,8,34,34,1.05),sniper=(lampreda,8,36,46,1.05),shielder=(granchio,8,46,42,1.1),minelayer=(ammonite,8,40,44,1.12),
 flanker=(libellula,8,44,42,1.15),mine=(mina,8,20,20,1),phantom=(fantasma,10,34,46,1.15),warden=(ofiura,14,62,62,1.05),wardenOrb=(perla,1,16,16,1.05),pylon=(crinoide,8,28,40,1.08),carrier=(isopode,8,60,72,1.15),drone=(moscerino,6,26,24,1.1),
 boss=(scarabeo,10,150,136,1),hive=(regina,10,220,194,1),pod=(gemello,10,74,74,1),levHead=(levtesta,8,64,78,1),levSeg=(levseg,8,60,44,1),mirrorCore=(specchio,12,90,90,1.05),hull=(balena,8,340,112,1),turret=(torretta,1,34,42,1),
 clock=(orologio,10,134,140,1),nebulox=(nebulosa,12,112,120,1),voidTyrant=(tiranno,10,124,124,1),starCrusher=(frantuma,10,150,150,1),chronosRex=(nautilo,10,108,116,1),sentinel=(sentinella,8,108,108,1),sentinelPlate=(piastra,1,32,16,1))
HULLS=['ship_'+k for k in 'arrow dart interceptor manta fortress crown phantom dragon selene'.split()]; BANKS=[-.5,-.25,0,.25,.5]
BIG=['big_'+k[5:] for k in HULLS]                                                                   # the pilot's ship on the home, one frame per hull
IDX=np.array([[k*8+i+1]*3 for k in range(3) for i in range(8)],np.uint8).reshape(3,8,3)
PROPS=dict(geode=(4,104,104),geodeHalf=(2,92,96),sections=(6,36,36),sling=(7,120,92),tumble=(12,42,42),crater=(1,48,48),**console.SPR)    # sections: play hangar shop board pass options
def go(a):
    k,i=a
    if k=='ability': return k,i,abilities.bake(i)
    if k in home.SPR: return k,i,home.bake_home(k,E3)
    if k in BIG: return k,i,home.bake_ship(k[4:],None if k=='big_selene' else hull(k[4:])(0),IDX)
    if k in console.SPR: return k,i,console.bake_console(k,i)
    if k=='sections': return k,i,toimg(render(list(props.ICONS.values())[i],36,36,4,zt=30),E3,.8,expo=1.2)
    if k=='sling': return k,i,toimg(render(props.sling(i),120,92,3,zt=40),E3,.85,expo=1.2)
    if k=='tumble': return k,i,toimg(render(props.tumble(i),42,42,3),[ROCK]*3,.85,expo=1.25)
    if k=='crater': return k,i,toimg(render(props.crater,48,48,3),[REGO]*3,.85,expo=1.15)
    if k in PROPS: _,w,h=PROPS[k]; return k,i,toimg(render(props.geode(i) if k=='geode' else props.meta((-1,1)[i]),w,h,3,zt=60),list(IDX),.85,outline=(0,0,0),expo=1.12)
    if k.startswith('meteor'): return k,i,toimg(render(meteora(int(k[-1])),42,42,3),[ROCK,BRASS,ROCK if k!='meteor1' else HULL],.9,expo=1.15)
    if k in HULLS:
        own=k=='ship_selene'; fn=ship(BANKS[i]) if own else hull(k[5:])(BANKS[i]); return k,i,toimg(render(scaled(fn,1. if own else 1.1),52,60,3),list(IDX),.8,outline=(0,0,0),expo=1.05)
    fn,n,w,h,z=S[k]; big=w*h>9000
    return k,i,toimg(render(scaled(fn(i/n),z),w,h,2 if big else 3,zt=62 if big else 40),E3,.85,expo=1.18)
# Creatures: ivory shells, violet limbs and gold, lifted off the blue sky (red stays the enemy bullets' own)
LIFE=dict(cool=hexs('1a1547 5546b4 a596f2 f1edff'),bone=hexs('241f45 8d7f96 ffeccb ffffff'),gold=hexs('4a2a2a dd9222 ffcf57 fff2c4'))
def alive(im):
    a=np.array(im); r,g,b=(a[...,i].astype(float) for i in range(3)); L=(r*.3+g*.59+b*.11)/255; m=np.where(b>r+4,0,np.where(r-b>.32*r+8,2,1)); o=np.zeros(a.shape[:2]+(3,))
    for k,n in enumerate(('cool','bone','gold')):
        for c in range(3): o[...,c]=np.where(m==k,np.interp(np.clip(L,0,1)**.72,[0,.36,.74,1],LIFE[n][:,c]),o[...,c])
    a[...,:3]=np.where((L>.045)[...,None],o,a[...,:3]).astype(np.uint8); return Image.fromarray(a)
def encidx(im):
    # hull strips keep every value exactly: quantising would merge the tones
    a=np.array(im); v=np.where(a[...,3]>0,a[...,0],255).astype(np.uint8); p=Image.fromarray(v,'P')
    p.putpalette([c for i in range(256) for c in (min(255,i*3),)*3]); b=io.BytesIO(); p.save(b,'PNG',optimize=True,transparency=255)
    return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
def enc(im,colors=None):
    b=io.BytesIO(); (im.quantize(colors,method=2) if colors else im).save(b,'PNG',optimize=True); return 'data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
if __name__=='__main__':
    J=[(k,i) for k in S for i in range(S[k][1])]+[(f'meteor{s}',0) for s in range(3)]+[(k,i) for k in HULLS for i in range(5)]+[(k,i) for k in PROPS for i in range(PROPS[k][0])]+[(k,0) for k in (*home.SPR,*BIG)]+[('ability',i) for i in range(len(abilities.ICONS))]
    J.sort(key=lambda a:-(S[a[0]][2]*S[a[0]][3] if a[0] in S else 0))
    # Frames are cached: name sprites on the command line to redraw only those.
    cache=os.path.join(tempfile.gettempdir(),'lunabit_sprites.pkl'); C=pickle.load(open(cache,'rb')) if os.path.exists(cache) else {}
    todo=[a for a in J if a not in C or a[0] in sys.argv[1:]]
    with Pool(4) as P:
        for k,i,im in P.imap_unordered(go,todo): C[k,i]=im
    pickle.dump(C,open(cache,'wb')); R=[(k,i,C[k,i]) for k,i in J]
    out={}
    for k in dict.fromkeys(a[0] for a in J if a[0]!='ability'):
        fr=[im for n,i,im in sorted(((n,i,im) for n,i,im in R if n==k),key=lambda a:a[1])]; w,h=fr[0].size; a=Image.new('RGBA',(w*len(fr),h)); [a.paste(im,(i*w,0)) for i,im in enumerate(fr)]
        out[k]=[w,h,len(fr),encidx(a) if k in HULLS or k in BIG or k.startswith('geode') else enc(alive(a) if k in S else a,32)]
    for k,p in (('blast',(76,18,4,16)),('blastL',(200,46,9,22))):
        im=Image.open(f'{HERE}/src/{k}.png').convert('RGBA'); out[k]=[im.height,im.height,im.width//im.height,enc(im,9)]
    for k,c in (('globe',11),('earth',24),('moonlet',11),('rock',24),('bigEarth',63),('ground',11),('sky',8)):      # the sky: earthrise.py
        im=Image.open(f'{HERE}/src/{k}.png').convert('RGBA'); n=6 if k=='rock' else 1; out[k]=[im.width//n,im.height,n,enc(im,c)]
    js='// Generated by art/bake_game.py: do not edit by hand.\n// name: [frame width, frame height, frames, PNG strip]\nconst SPRITE_SHEETS = {\n'+',\n'.join(f"  {k}: [{v[0]}, {v[1]}, {v[2]}, '{v[3]}']" for k,v in out.items())+'\n};\n// one 44x44 icon per ability (art/abilities.py)\nconst ABILITY_SPRITES = {\n'+',\n'.join(f"  {k}: '{enc(C['ability',i],40)}'" for i,k in enumerate(abilities.ICONS))+'\n};\n'
    open(os.path.join(HERE,'../public/js/sprites.js'),'w').write(js); print(len(js)//1024,'KB',{k:len(v[3])//1024 for k,v in out.items() if len(v[3])>12000})
