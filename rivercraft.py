"""Waterlines, hull planks, ribs, framed awnings, spars and suspended net."""
from craft import *
from figures import figure
@component('B')
def boat(P,L,D,angle,kind,guests=(),pole=False):
    P=np.array(P);scale=L/50
    def at(x,h,z=0):
        return P+pt(x*cs(angle)-z*sn(angle),h*scale,x*sn(angle)+z*cs(angle))
    def hull(t,k=.8,side=1):
        return at(L*t/2,-.53+3.28*k+2.27*t**4,side*D*.49*(.61+.39*k)*(1-.94*abs(t)**2.55))
    for side in [-1,1]:
        for k in np.linspace(0,1,21):
            shade=.53+.42*k+.067*sn(k*41)
            c=clay*shade if k<.96 else ink
            path([hull(t,k,side) for t in np.linspace(-1,1,51)],.112*scale,c)
            if L>32 and k>.34:
                for idx,t0 in enumerate([-.98,-.66,-.36,-.15,.19,.55,.72]):
                    grain=[hull(t,k,side)+pt(0,.019*sn(11*t+8*k),side*.085*scale) for t in np.arange(t0,min(1.,t0+.175),.028)]
                    path(grain,.016*scale,c*(1.23 if idx%2 else .62),1,.85)
        for k in [.11,.36,.61,.85,1.]:
            path([hull(t,k,side)+pt(0,0,side*.10*scale) for t in np.linspace(-1,1,45)],.061*scale,ink*.99)
        for t in np.arange(-.84,.95,.098):
            beam(hull(t,0,side),hull(t,1.07,side),.094*scale,timber*.73)
            beam(hull(t,.313,side),hull(t,.313,-side),.13*scale,timber)
        for k in [1,1.07]:
            path([hull(t,k,side) for t in np.linspace(-1,1,49)],.125*scale,timber*(.75 if k==1 else 1.26))
    for t in np.linspace(-.98,.98,132):
        beam(hull(t,.47,1),hull(t,.47,-1),.24*scale,clay*r(.63,.86),.72)
    for t in [-.85,-.6,.58,.8]:
        beam(hull(t,.86,1),hull(t,.86,-1),.31*scale,clay,.52)
    if kind in ['house','cover']:
        A=L*.299;B=D*.39
        for k in [-1,1]:
            for i,x in enumerate(np.linspace(-A,A,9)):
                post(at(x,2.26,B*k),at(x,6.28,B*k),.139*scale,timber*.7)
                if i==8:continue
                for y in np.arange(2.21,5.91,.22):
                    if i in [3,4]:C=ink
                    else:C=timber*.83 if y<3.3 else lead*r(.88,1.)
                    beam(at(x+.1*scale,y,k*B*.94),at(x+A/4-.1*scale,y,k*B*.94),.158*scale,C)
                for j in range(1,5):
                    if i in [3,4]:continue
                    xx=x+j*A/20
                    beam(at(xx,3.21,B*k),at(xx,5.97,B*k),.041*scale,timber)
            for y in [2.86,3.16,5.58,5.95]:
                beam(at(-A,y,k*B),at(A,y,k*B),.091*scale,clay*.71)
            for u in np.linspace(-1.,1.,25):
                beam(at(k*A,2.,u*B),at(k*A,6.36+1.-u*u,u*B),.177*scale,ink if abs(u)<.48 else timber)
        def roofpt(t,x):
            return at(x,5.94+1.58*(1.-t*t),B*1.19*t)
        for t in np.linspace(-1,1,77):
            beam(roofpt(t,-A*1.08),roofpt(t,A*1.08),.096*scale,clay*r(.67,1.03),spacing=.62*scale)
        for p in [-1,1]:
            bez=pt(0,.012,0)
            for y in [2.93,4.91,5.74]:
                beam(at(-A,y,B*p*1.02),at(A,y,B*p*1.02),.071*scale,timber*.65)
            for y in [5.98,6.14]:
                beam(at(-A*1.11,y,B*p*1.18),at(A*1.11,y,B*p*1.18),.084*scale,timber*.63)
        for x in np.linspace(-A*1.08,A*1.08,66):
            path([roofpt(t,x)+[0,.095*scale,0] for t in np.linspace(-1,1,15)],.022*scale,ink,1,.82)
        for i,x in enumerate(np.linspace(-A*1.08,A*1.08,13)):
            path([roofpt(t,x)+[0,.095*scale,0] for t in np.linspace(-1,1,11)],.118*scale,timber*.62)
        if kind=='house':
            with W.part('U'): spar(at,A,hull,scale)
        # Twin sculls, shaped blades, and a hanging fender.
        for k in [-1,1]:
            beam(at(-.23*L,3.4,k*B),at(-.445*L,.6,k*D*.91),.104*scale,timber)
            beam(at(-.445*L,.6,k*D*.91),at(-.541*L,-.1,k*D),.215*scale,clay,.45)
    if kind=='mast':
        with W.part('U'): spar(at,L*.24,hull,scale)
    ripples(at,L,D,scale)
    if kind=='net':
        with W.part('F'): liftnet(at,L)
    if kind in ('net','skiff'):
        row=.35 if L>34 else .26
        for x in [(-.32 if kind=='net' else -.24)*L,row*L]:
            with W.part('P'): figure(at(x,1.55))
        with W.part('U'): beam(at(L*row,1.55)+pt(-1.41,2.89,.41),at(L*.48,-.15,D),.083,timber)
    for j,f in enumerate(guests):
        with W.part('P'):figure(at(L*f,1.55),False,1 if j%2 else -1)
    if pole:
        with W.part('U'):
            beam(at(L*.26,4.8,.2),at(L*.57,-.28,D*.68),.081,timber*.79,spacing=.19)
            beam(at(L*.54,.22,D*.61),at(L*.57,-.28,D*.68),.107,ink,spacing=.19)

def spar(at,A,hull,scale):
    base=at(A*.48,0)
    peak=at(A*.48,24.5)
    post(base,peak,.145*scale,timber*.52)
    for h in [8,15,20,23.55]:
        beam(at(A*.48,h),at(A*.48,h+.27),.226*scale,clay*.86)
    for end in [-.85,.84]:
        for k in [-1,1]:
            q=hull(end,1,k)
            mid=.5*(q+peak)-[0,.95*scale,0]
            path([q,mid,peak],.038*scale,ink)
    beam(at(-A*.62,7.83),at(A*.98,7.83),.148*scale,timber)

def ripples(at,L,D,scale):
    # Shadow is a set of low-lying transverse Gaussians. The Gaussian
    # centres are below the chine but above the river.
    for t in np.linspace(-1,1,37):
        beam(at(t*L*.5,.12,-D*.53),at(t*L*.5,.12,D*.72),.96*scale,[56,62,40],.028,.56)
    for _ in range(64):
        t=r(-1.1,1.1);k=rng.choice([-1,1])
        p=at(t*.5*L,.116,k*D*r(.55,1.36));end=p+pt(r(1.1,4.8)*scale,0,0)
        beam(p,end,r(.033,.09)*scale,linen if r(0,1)<.55 else [52,65,41],.55,.6)
def liftnet(at,L):
    origin=at(-L*.25,6.14,-.56)
    post(at(-L*.25,1.4,-.56),origin,.115,timber)
    apex=at(-L*.76,10.65)
    path([at(L*.20,11.82,-1.62),origin,apex],.094,timber*.62)
    beam(apex,at(L*.20,11.82,-1.62),.023,ink)
    for i in range(4):
        a=math.atan2(4.1,9.3)+i*pi/2
        def pole(t):
            return apex+pt(10.164*t*cs(a),-t*t*4.3,10.164*t*sn(a))
        path([pole(t) for t in np.linspace(0,1,12)],.086,timber*.78)
        # The four corners of the lifted net hang below the ends of the bows.
    for side in [0,1]:
        for i in np.linspace(-1,1,18):
            def mesh(j):
                a,b=(j,i) if side==0 else (i,j)
                return apex+pt(a*6.7+b*2.6,-7.25+1.13*(a*a+b*b),b*6.7-a*2.6)
            pts=[mesh(j) for j in np.linspace(-1,1,10)]
            path(pts,.057 if abs(i)>.95 else .026,ink,1,.66)
            if abs(i)>.95 and not side:
                for corner in (pts[0],pts[-1]):
                    d=corner-apex;d[1]=0
                    beam(corner,apex+unit(d)*10.1-[0,4.3,0],.066,timber)

