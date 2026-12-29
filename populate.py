"""Build continuous settlement and river detail tiles using the painting's coordinates."""
from craft import *
from grove import tree,rock
from rivercraft import boat
catalog=[]
import gzip
land=np.frombuffer(gzip.decompress(Path('public/atlas/ground.gsz').read_bytes()),'<u2').reshape(356,3456)/32
def ground(x,z):
    u=(x-576)/4; v=(z+800)/4
    i=int(u);j=int(v);a=u-i;b=v-j
    return (1-b)*((1-a)*land[j,i]+a*land[j,i+1])+b*((1-a)*land[j+1,i]+a*land[j+1,i+1])
visible=np.concatenate([np.load("checks/land%02d.npy"%i) for i in range(36)],axis=1)
def bank(x,v,search=23):
    X=int(x)-576
    for dd in sorted(range(-search,search+1),key=abs):
        h=visible[int(v+dd),X]
        if h>1.4 and h<39:
            return projected(x,v+dd,h)
    return None
def highland():
    # Sparse dark pines and scrub in sheltered hollows of the inferred reverse slopes.
    W.quality=1.32
    # Place reverse-slope vegetation at the actual local surface rather
    # than the conservative maximum used to keep flight above ground.
    from scipy.spatial import cKDTree
    g=np.frombuffer(gzip.decompress(Path("public/atlas/rock13.gsp").read_bytes()),dtype="u1").reshape(16,-1)
    pts=np.ascontiguousarray(g[4:10].T).view("<f2").astype('f4')+[5760,100,0]
    roots=cKDTree(pts[:,[0,2]])
    for x,z in [(5806,-493),(5824,-539),(5792,-532),(5833,-523),(5767,-435),(5850,-422),
                (5774,-414),(5737,-330),(5846,-359),(5872,-268),(5734,-272),(5768,-245),
                (5764,-352),(5857,-315),(5785,-332),(5880,-398),(5716,-237),(5760,-188),(5787,-312)]:
        for j in range(4):
            u=x+r(-7,7);v=z+r(-7,7)
            dist,idx=roots.query([u,v],k=9)
            if dist[0]>1.4:continue
            y=np.median(pts[idx,1])
            if y<9:continue
            ht=r(5.5,12.5)
            if j==0:
                rock([u,y-3.33,v],ht*.55,r(0,1)>.42)
            else:
                tree([u,y-1.9,v],ht)
    flush('pine',[5800,160,-375],220)
def flush(key,P,radius):
    entry=W.finish(key,P)
    catalog.append([key,entry['center'],radius,entry['n']])
@component('H')
def house(x,z,y,w,d,h,kind='hut',fine=False):
    P=pt(x,y,z)
    planks(P,w*.85,d*.94,clay*.85,.78)
    for j in np.arange(-w*.81,w*.85,3.7):
        for k in [-1,1]:
            a=P+[j,0.,k*d*.84]
            post(a,a-pt(0,min(y+1,16),0),.213,timber*.61)
    hall(P+[0,.25,0],w,d,h,h*.45,kind,fine)
    if y<17:
        rails(P+[-w*.81,.18,d*.89],P+[w*.81,.18,d*.89],1.36)
@component('D')
def link(a,b,width):
    a=np.array(a);b=np.array(b)
    n=max(2,round(np.linalg.norm(b-a)/.64))
    axis=unit(b-a);side=unit(np.cross(axis,pt(0,1,0)))
    for i,c in enumerate(np.linspace(a,b,n)):
        p,q=c+side*width,c-side*width
        beam(p,q,.39,clay*r(.78,1.04),.52)
        if i%9==0:
            for h in [p,q]:
                post(h,h-pt(0,h[1]+.4,0),.16,ink)
    for k in [-1,1]:
        beam(a+side*width,b+side*width,.195,ink)
def stonebank(P,L,height):
    for x in np.linspace(-L,L,11):
        p=P+pt(x,r(-.63,1.),r(-3.,3.5))
        rock(p,height*r(.52,1.2),r(0,1)>.5)
def bridgeport():
    bridge()
    flush('bridge',[10442,23,219],192)
    boat([10544.8,0,269.8],49.8,8.3,-.051,'house')
    boat([10583,0,288],39.3,7.6,.21,'house')
    boat([10462,0,219],15.9,4.2,-.13,'empty')
    with W.part('U'):
        for a,b in [([10569,2.3,268],[10601,3.45,242]),([10603,2.25,292],[10613,2.21,267])]:
            path([a,(np.array(a)+b)*.5-pt(0,1.35,0),b],.073,timber)
    flush('moored',[10545,7,268],129)
    for x,v,h in [(10603,216,26),(10613,226,33),(10624,212,27),(10321,212,19),(10312,231,29)]:
        tree([x,max(.2,ground(x,v)-3.7),v],h,True,True)
    stonebank(pt(10618,-.18,232),17,4.7)
    stonebank(pt(10311,-.25,224),12,4.21)
    for x in [10314,10613]:
        with W.part('D'):
            planks([x,4.68,219],6.6,6.2,clay*.81,.65)
            for k in [-1,1]:
                post([x,0.,218+k*5.4],[x,6.31,218+k*5.4],.45,timber*.71)
    flush('willows',[10452,17,219],206)
def opening():
    # Roof ridges, terrace elevations and pier lengths were read from the right-end hamlet.
    for x,z,y,w,d,h in [(13486,153,13.3,17.7,8.4,9.3),(13513,129,23.3,18.2,8.7,10.2),
                         (13478,126,23.1,13.4,8.3,8.6),(13542,143,16.2,12.,7.,10.),
                         (13565,137,21.,10.,8.,8.),(13550,110,33.4,14.,7.6,9.1),
                         (13483,87,33.3,12.,7.,9.1)]:
        house(x,z,y,w,d,h,'hut',True)
    house(13391,114,13.4,14.,7.46,10.,'open',True)
    house(13416,120,17.2,10.,7.,7.,'hut')
    link([13391,13,122],[13413,16.,125],2.)
    link([13470,13.6,132],[13470,4,139],1.7)
    for k in [-1,1]: rails([13470+1.64*k,13.7,132],[13470+1.64*k,4,139],1.73)
    flush('hamlet',[13495,20,130],154)
    for j,(x,y,z,H) in enumerate([(13431,14,148,35),(13425,9,156,32),(13452,15,138,31),
                                   (13459,12,153,25),(13525,17,151,32),(13531,16,155,29),
                                   (13568,14,152,30),(13405,16,128,33),(13410,12,139,32),
                                   (13445,33,102,27),(13472,34,105,25),(13521,38,106,23),
                                   (13544,15,161,23),(13548,13,158,23),(13480,33,98,21)]):
        tree([x,ground(x,z)-2.4,z],H,False,j<7)
    stonebank(pt(13427,1.3,170),22.,6.)
    stonebank(pt(13539,.2,192),27.,8.4)
    boat([13407,0,171],22.,4.3,.28,'empty')
    flush('orchard',[13467,22,148],153)
    W.quality=1.2
    for j in range(9):
        p=bank(13574+9.1*j,515)
        if p is not None: tree(p,r(39,62),False,j%4==0)
    knots=[[13379,6,292],[13412,11,297],[13438,14,300],[13478,8.2,306],[13499,9.,303]]
    with W.part('Q'):
        for a,b in zip(knots,knots[1:]):link(a,b,2.25)
    flush('woodbridge',[13493,28,295],199)
def lake():
    W.quality=1.35
    for x,y,z,w,d,h in [(2647,7,93,19,8,6.7),(2682,6.4,98,15,8,6.7),(2717,6.8,93,15,7,8),
                 (2693,10.3,73,14,7,7.2),(2726,11.3,68,12,6.5,7.8),(2530,7,76,9,5,6),
                 (2547,7,75,10,5.2,6.6)]:
        house(x,z,y,w,d,h)
    for j in range(11):
        p=bank(2505+8*j,433)
        if p is not None: tree(p,r(12,24))
    boat([2619,0,146],23.7,4.1,.019,'skiff')
    boat([2460,0,322],34.4,5.4,-.04,'skiff')
    with W.part('F'):
        for k in range(168):
            a=k/168*4.13
            x=2621+167*cs(1.65+a)
            z=132+56*sn(1.65+a)
            beam([x,0,z],[x,r(1.43,2.62),z],.176,timber*.63)
    flush('fishery',[2634,8,128],237)
def fishing():
    boat([7918,0,318],33.4,6.4,-.076,'net')
    boat([7961,0,343],24,4.4,.06,'skiff')
    boat([7991,0,292],30.5,5,-.03,'skiff',guests=[0])
    flush('fisher',[7942,6,318],112)
def scatter():
    # Measured shoreline forest groups, piers and lake traffic outside the two main villages.
    W.quality=1.67
    groups=[
      ('arch',1030,[(930,496,22),(1002,512,25),(1154,470,14)],[],[]),
      ('bank',1700,[(1536,550,12),(1760,538,18),(1960,527,15)],[],[(1875,390,17)]),
      ('isle',3860,[(3867,459,6),(3934,461,10)],[(3918,456,11,13)],[(3788,517,35)]),
      ('hill',4670,[(4530,493,18),(4758,497,12)],[(4624,448,17,16)],[]),
      ('strand',5480,[(5509,542,12),(5643,550,28)],[],[]),
      ('groves',6700,[(6505,505,12),(6711,497,12),(6819,502,7)],[],[(6930,357,20)]),
      ('shoal',7400,[(7373,510,7)],[],[(7489,498,58)]),
      ('creek',8635,[(8522,487,18),(8650,492,17)],[],[(8356,527,45)]),
      ('falls',9365,[(9345,504,20),(9457,532,9)],[],[]),
      ('harbour',10200,[(10192,463,12),(10269,471,17)],[(10234,466,16,13)],[]),
      ('upper',11290,[(11216,475,11),(11466,467,18)],[(11315,442,12,15)],[(11868,463,24)]),
      ('peninsula',12680,[(12507,496,14),(12613,504,14)],[(12583,477,11,14)],[(12300,345,21)]),
      ('tail',13890,[(13976,479,16),(14082,521,21)],[],[])]
    for label,c,T,H,B in groups:
        for x,v,h in T:
            for j in range(6):
                p=bank(x+j*5.5,v+r(-5,5))
                if p is not None:tree(p,r(12,24))
        for x,v,h,width in H:
            p=bank(x,v)
            if p is not None:house(p[0],p[2],p[1]+2.1,width,6.5,7.4)
        for x,v,l in B:
            style='house' if l>35 else 'mast' if label in ('groves','peninsula') else 'empty'
            visitors={'isle':[-.39,.425],'upper':[-.28,.28]}.get(label,[])
            boat(projected(x,v,0),l,l*.15,.031,style,guests=visitors)
        if W.lines:flush(label,[c,18,190],max(230,max([abs(x-c)+34 for x,v,l in B]+[0])))
if __name__=='__main__':
    bridgeport();opening();fishing();lake();scatter();highland()
    from register import publish
    publish(visible,catalog,house)
    Path('components.json').write_text(json.dumps(W.parts,indent=1))
    Path('catalog.json').write_text(json.dumps(catalog,indent=1))
    print('Independent splats',sum(q[-1] for q in catalog))
    from objects import capture,assemble
    capture()
    assemble()
