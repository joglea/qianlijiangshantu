"""Additional 3D assemblies in the same world frame as populate.py."""
from craft import *
from rivercraft import boat
from figures import figure
from grove import tree,rock

def mill():
    # The edge of the deck in the scan is at projected row 496.
    # The visible vertical wheel runs below it, in the YZ plane.
    P=pt(5428.7,17.3,268.8)
    with W.part('H'):
        planks(P,19.3,8.7,clay*.83,.44)
        for k in [-1,1]:
            for z in [-7,7]:
                post(P+[18*k,0,z],P+[18*k,-18,z],.52,timber*.67)
            beam(P+[-19,-1,7*k],P+[19,-1,7*k],.52,ink)
            rails(P+[19*k,0,-8],P+[19*k,0,8],1.8)
        hall(P,21,9.1,10.6,4.7,'open',True)
        rails(P+[-19,0,8],P+[19,0,8],1.68)
        for i in [-1,1]:
            with W.part('P'):figure(P+pt(i*10,0,2.9),False,i)
    C=P+[-5.7,-9.1,5.2]
    with W.part('L'):
        def spindle(x,y,z):
            return C+pt(x,y,z)
        for a in np.linspace(0,2*pi,33):
            beam(spindle(-10,.57*cs(a),.57*sn(a)),spindle(12,.57*cs(a),.57*sn(a)),
                .083,timber*(.88+.22*cs(a)),spacing=.32)
        for x in [-10,12]:
            for a in np.linspace(0,2*pi,30):beam(spindle(x,0,0),spindle(x,.57*cs(a),.57*sn(a)),.081,clay*.6)
        def rim(x,a,R):return C+pt(x,R*cs(a),R*sn(a))
        for k in [-1,1]:
            x=k*2.33
            for rad,width,col in [(1,.23,timber),(6,.18,ink),(6.55,.24,clay),(7.1,.15,timber)]:
                for j in range(9):
                    angle=2*pi*j/9
                    path([rim(x+width*sn(angle),a,rad+width*cs(angle)) for a in np.linspace(0,2*pi,163)],.075,col*(.92+.19*cs(angle)))
            for a in np.arange(12)*pi/6:
                for j in range(8):
                    dx=x+.18*sn(j*pi/4)
                    off=pt(0,-sn(a),cs(a))*.18*cs(j*pi/4)
                    beam(rim(dx,a,.2)+off,rim(dx,a,6.93)+off,.076,clay*(.82+.15*cs(j*pi/4)),spacing=.29)
                beam(rim(x,a,2.9),rim(x,a+.46,5.91),.085,timber*.71,spacing=.27)
                beam(rim(x,a,6.55),rim(x+k*.4,a,6.55),.096,ink)
        for a in np.arange(30)*pi/15:
            for j in range(20):
                rad=6.04+j*.083
                color=clay*(.68+.014*j+.08*sn(j*3+a))
                if j in (0,10,19):color*=.53
                beam(rim(-2.7,a,rad),rim(2.7,a,rad),.06,color,spacing=.24)
            for x in [-2.66,2.66]:
                beam(rim(x,a,5.96),rim(x,a,7.65),.059,ink,spacing=.22)
    with W.part('L'):
        for k in [-1,1]:
            for j in range(16):
                for i in range(4):
                    a=P+pt(k*(11.7+2.22*i),-1.5-j,0)
                    beam(a-[0,0,10],a+[0,0,10],.97,lead*r(.53,.81),.62)
                    beam(a+[0,-.42,10],a+[0,.46,10],.75,lead*r(.72,1.04),1)
        for i in range(8):
            a=P+[-11,-2-i*1.8,-9]
            beam(a,a+pt(22,0,0),1.07,timber*.53)
    with W.part('U'):
        p=P+[1.,.7,2.]
        for j in range(11):
            for rad in np.arange(.17,3.72,.38):
                path([p+pt(rad*cs(a),j*.24,rad*sn(a)) for a in np.linspace(0,2*pi,46)],
                     .24,lead*(.64+.033*j))
        post(p,p+[0,5,0],.24,timber)
        beam(p+[0,4,0],p+[6,4,0],.18,timber)
    for k in [-1,1]:
        with W.part('H'):
            c=P+pt(k*32,-2,-2)
            planks(c,12.9,6.9)
            hall(c,12.2,6.,7.5,3.1,'hut')
            for side in [-1,1]:
                for z in [-5,5]:
                    a=c+pt(9*side,0,z)
                    post(a,a-pt(0,16,0),.31)
            rails(P+[19*k,0,8],c+[-9*k,0,6],1.35)

def sail():
    with W.part('U'):
        p=pt(3779.7,1,289.)
        post(p,p+[0,26,0],.19,timber*.62)
        for k in [-1,1]:beam(p+[0,25,0],p+[k*12,1,0],.064,timber*.8)
        for y in np.arange(7.,24.,.25):
            w=6.1*(1-((y-12)/13)**2)
            pts=[p+pt(-w*t,y,2*sn(t*pi)*w/6) for t in np.linspace(0,1,14)]
            path(pts,.17,clay*(.56+.07*sn(2*y)))
            if int(y*4)%9==0:path([a+[0,.03,.16] for a in pts],.093,ink)

def trestle(P,width,high,depth):
    def loc(t,z):
        return P+pt(t*width*.5,2.71+high*(1-abs(t)**1.53),z+.84*sn(t*3.1))
    for t in np.linspace(-1,1,int(width*2.4)):
        beam(loc(t,-depth),loc(t,depth),.255,clay*r(.61,.85),.74)
    for k in [-1,1]:
        path([loc(t,k*depth) for t in np.linspace(-1,1,74)],.194,ink)
        for t in np.linspace(-1,1,max(4,int(width/7.9))):
            for z in [depth*.6,depth*.9]:
                a=loc(t,z*k)
                post(a,[a[0],P[1]-.5,a[2]],.186,ink)
            beam(loc(t,-depth)-[0,.38,0],loc(t,depth)-[0,.38,0],.28,timber*.63)

def water(P,width,height):
    # Individual curved falls follow a continuous rock face, anchored at the lip.
    n=3 if width>28 else 2
    for k in range(n):
        w=width/(n*1.86)
        x=P[0]+(k-(n-1)*.5)*width/n
        for strand in range(max(12,int(w*5))):
            u=r(-.5,.5)
            def pos(t):
                h=height*(t**1.5)
                return pt(x+w*u*(.92+.17*t)+.18*sn(6*t+k),
                          P[1]-h,(P[2]+(1-(1-t)**5)*height*.17+u*u*1.5)+.32*sn(4*t+u))
            shade=np.array([167,154,108])*r(.62,1.17)
            path([pos(t) for t in np.linspace(0,1,36)],r(.087,.207),shade,.84,.69)
            base=pos(1)
            for i in range(4):
                a=base+pt(r(-.8,.8),r(-.35,.35),r(-.3,1.42))
                beam(a,a+pt(.28,.08,.42),.21,linen,.75,.39)

def birds(P,group):
    for x,y,z,fac in ([(0,0,0,.77),(-2,-.43,1,.68),(2,.71,-1,.67)] if group else [(0,0,0,1)]):
        c=P+pt(x,y,z)
        beam(c-pt(.7,0,0),c+pt(.72,0,0),.193*fac,ink)
        beam(c+pt(.47,.02,0),c+pt(1.23,.14,0),.105*fac,timber)
        for side in [-1,1]:
            for i in range(8):
                root=c+pt(i*.1-.61,0,0)
                path([root,root+pt(.31,.43,side*.86)*fac,root+pt(-.35,.76+.17*i,side*1.79)*fac],
                     .09*fac,ink if i>2 else timber)

def add(recipe,box,terrain,house,uid):
    angle=0.
    x,v,w,h=box
    ground=terrain(x,v+h-.5)
    p=projected(x,v+h,ground)
    if recipe=='walker':
        anchors={'P-0101':[13474,13.7,146],'P-0103':[13392,8,294],
            'P-0201':[12816,17.6,295],'P-0803':[5732,8,267],
            'P-1006':[2530,7.4,79],'P-1007':[2539,5.6,79]}
        with W.part('P'):figure(anchors.get(uid,p),False,1 if int(uid[-1])%2 else -1)
    elif recipe in ('tree','willow'):
        tree(p-[0,1.7,0],h*.94,recipe=='willow',h>54)
    elif recipe=='bare':
        with W.part('T'):
            post(p,p+[0,h*.8,0],.36,ink)
            for j in range(9):
                a=j*2.4
                q=p+[0,h*(.38+j*.05),0]
                v=pt(cs(a),.35,sn(a))*w*.32
                path([q,q+v*.6,q+v+[0,h*.09,0]],.116,timber*.58)
                beam(q+v*.6,q+v*1.3,.081,ink)
    elif recipe=='rock':
        rock(p-[0,.77,0],min(w*.49,h*.97),r(0,1)>.56)
    elif recipe=='dock':
        with W.part('D'):
            p+=pt(0,2.6,0)
            depth=min(7,w*.26)
            planks(p,w*.46,depth,timber,.42)
            for u in np.arange(-w*.41,w*.46,6.):
                for k in [-1,1]:
                    a=p+pt(u,.9,k*(depth-.38))
                    post(a,a-pt(0,5.5,0),.19)
            rails(p+[-w*.45,0,-depth],p+[w*.45,0,-depth],1.45)
    elif recipe in ('hut','open'):
        # Allow the uphill side of the floor to seat into the bank.
        house(p[0],p[2],p[1]+1.8,w*.48,min(10.,w*.25),max(3.6,h*.56),recipe)
    elif recipe in ('bridge','arch'):
        with W.part('Q'):
            base=max(0,ground-3)
            trestle(projected(x,v+h-2,base),w,h*.66,min(w*.072,3.4))
    elif recipe=='cascade':
        y0=terrain(x,v+1)
        lift=max(y0+1.1,h*.98,ground+h*.89)
        with W.part('V'):water(projected(x,v+1,lift),w,h*.96)
    elif recipe in ('bird','birds'):
        with W.part('N'): birds(projected(x,v+h*.5,34.),recipe=='birds')
    else:
        angle=dict(slant=.78,end=1.05).get(recipe,r(-.07,.07))
        length=w*(1.54 if recipe=='end' else .94)
        base=0.
        kind=dict(slant='cover',end='mast',under='skiff').get(recipe,recipe)
        guests={'B-0902':[-.394,.385],'B-1006':[-.31],'B-1101':[-.47,.31]}.get(uid,[])
        if uid=='B-1101':
            x-=3
            angle=-.051
        boat(projected(x,v+h-1.8,base),length,length*.162,angle,kind,guests,pole=uid=='B-1101')
    return angle
