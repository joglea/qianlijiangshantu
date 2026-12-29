"""Brush-like pine crowns and willows with independent trunks, branches,
hanging twigs and foliage. All positions are in 3D world coordinates."""
from craft import *
@component('T')
def tree(P,H,willow=False,hero=False):
    P=np.asarray(P);s=H/32
    lean=pt(r(-4.5,4.5),0,r(-3,3))*s
    twist=r(0,6.28)
    def trunk(t):
        return P+pt(1.05*sn(t*6+twist)*s,t*H,.72*sn(t*7)*s)+lean*t
    nodes=[trunk(t) for t in np.linspace(-.09,.97,14)]
    def limb(a,b,w):
        beam(a,b,w,dark*.65)
        if hero:
            v=pt(-.72*w,0,.31*w)
            beam(a+v,b+v,w*.34,timber*.79)
            beam(a-v,b-v,w*.28,ink*.72)
    for i,(a,b) in enumerate(zip(nodes,nodes[1:])):
        limb(a,b,s*(.71-.039*i))
    for k in range(5):
        a=2*pi*k/5
        limb(trunk(.09),trunk(.0)+s*pt(1.85*cs(a),-.6,1.85*sn(a)),.31*s)
    # Branches grow at different heights. Each lateral fork carries its
    # own asymmetric spray of short ink dabs or trailing willow leaves.
    count=(11 if hero else 7)
    for i in range(count):
        t=.30+.60*(i+r(0,.55))/count
        a=i*2.39996+twist
        length=s*r(7.5,13.2)*(1.23-t*.54)
        U=pt(cs(a),0,sn(a));V=pt(-sn(a),0,cs(a));up=pt(0,1,0)
        root=trunk(t)
        p1=root+length*(.32*U+.42*up)+s*r(-1,1)*V
        p2=p1+length*(.29*U+.078*up)+s*r(-1,1)*V
        p3=p2+length*(.27*U+r(.12,.44)*up)
        for j,(p,q) in enumerate(zip([root,p1,p2],[p1,p2,p3])):
            limb(p,q,(.341-.085*j)*s)
        for j in range(5 if hero else 3):
            source=[p1,p2,p3][j%3];direction=V*(1 if j%2 else -1)
            q=source+s*(U*r(1.,2.66)+direction*r(2,4.71)+up*r(.9,3.42))
            elbow=.56*source+.44*q+s*1.38*up
            limb(source,elbow,.119*s);limb(elbow,q,.088*s)
            if willow:
                for k in range(4 if hero else 3):
                    delta=s*(direction*r(-1.6,2.55)+U*r(-2.,2.35))
                    Q=q+delta+s*r(.54,1.62)*up
                    length2=s*r(5.5,15.2)
                    phase=r(-1,1);j0=q
                    n=11 if hero else 7
                    for l in range(n):
                        f=l/(n-1)
                        C=Q+s*V*(.42*sn(f*5.+phase)+.63*f)+delta*f*.43-up*length2*(f**1.21)
                        beam(j0,C,.045*s,[57,63,30],1,.97)
                        shade=np.array([94.,104.,61.])+r(-23,23)+s*6*sn(a)
                        for sign in (-1,1):
                            sprout=C+s*(V*(sign*r(.27,.72))+U*r(-.34,.34)-up*r(.73,1.39))
                            beam(C,sprout,.089*s,shade*r(.88,1.1),.6,.91)
                        j0=C
            else:
                for k in range(6 if hero else 4):
                    B=q+s*(U*r(-2.3,2.31)+V*r(-2.64,2.55)+up*r(-.1,2.4))
                    beam(q,B,.073*s,ink)
                    shade=np.array([58.,72.,46.])+r(-17,21)
                    for n in range(14 if hero else 8):
                        theta=r(0,6.28);offset=s*(pt(1.6*sn(theta),r(-.62,.64),1.32*cs(theta))*r(.14,1.))
                        c=B+offset
                        beam(c,c+offset*.5+s*pt(.0,r(.12,.78),0.),s*r(.14,.28),shade*r(.81,1.24),.78,.9)
    if hero:
        for i in range(13):
            x=trunk(r(.42,.97));offs=s*pt(r(-2.3,2.3),r(.94,3.),r(-2,2))
            path([x,x+offs,x+offs+s*pt(0,r(.82,2.),0)],.086*s,ink)
@component('K')
def rock(P,R,green=False):
    """Stratified, variably pigmented shoreline boulders."""
    p=np.asarray(P);s=R
    r0=r(0,6.28)
    def pos(a,f):
        rad=(1-f*f)**.5*(.89+.16*sn(a*3+r0)+.036*sn(a*7+f*4))
        return p+pt(rad*cs(a)+.24*f,1.06*f,rad*.69*sn(a))*s
    for i in range(36):
        a=i/36*2*pi
        shade=(.92+.17*cs(a+2)+.04*sn(a*9))
        for t in range(9):
            f=t/9
            base=np.array([125,100,61])*(1-f)+np.array([78,118,98] if green else [52,95,131])*f
            beam(pos(a,f),pos(a,(t+1)/9),.113*s,base*shade)
        if i%3==0:
            path([pos(a+t*.014,.55+.046*t)+pt(.055*cs(a),.029,.055*sn(a))*s for t in range(10)],.016*s,timber*.63)
