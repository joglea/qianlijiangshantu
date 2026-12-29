"""Measured timberwork, foliage and river craft, baked as oriented 3D Gaussians.
Each assembly has its own local frame to keep fine joinery within fp16 precision."""
import math,json
from functools import wraps
from contextlib import contextmanager
from pathlib import Path
import numpy as np
from bake import packed,save,unit,sin,cos
from math import sin as sn,cos as cs,pi
ink=np.array([38.,33.,24.])
timber=np.array([99.,68.,39.])
clay=np.array([145.,111.,68.])
tile=np.array([56.,52.,41.])
linen=np.array([173.,140.,89.])
lead=np.array([85.,91.,86.])
dark=np.array([48.,48.,31.])
def pt(*args):return np.array(args,float)
def projected(x,v,h):return pt(x,h/cos,(v-400+h)/sin)
rng=np.random.default_rng(1113)
def r(a,b):return rng.uniform(a,b)
class Workshop:
    def __init__(self):
        self.lines=[];self.quality=1.;self.micro=False
        self.parts={};self.spans={};self.counter={}
    @contextmanager
    def part(self,kind):
        """Retain half-open ranges into the unmodified assembly, including nested parts."""
        self.counter[kind]=self.counter.get(kind,0)+1
        name=kind+str(self.counter[kind])
        start=len(self.lines)
        yield
        self.spans[name]=(start,len(self.lines))
    def beam(self,a,b,radius,color=ink,flat=1,opacity=.99,spacing=0):
        if spacing==0:spacing=max(.55,min(1.85,radius*4.3))*self.quality
        self.lines.append((a,b,radius,color,flat,opacity,spacing))
    def stroke(self,points,radius,color=ink,flat=1,opacity=.99):
        for a,b in zip(points,points[1:]):self.beam(a,b,radius,color,flat,opacity)
    def post(self,a,b,w,color=timber):
        a=np.asarray(a);b=np.asarray(b)
        self.beam(a,b,w*.87,color,1,.998)
        if self.micro and w>.135:
            for j in range(9):
                phi=j*2*pi/9
                delta=pt(cs(phi),0,sn(phi))*w*.99
                tone=np.array(color)*(.9+.28*cs(phi+1.74)+.126*sn(phi*7))
                self.beam(a+delta,b+delta,w*.264,tone,1,.996,.58)
            for q in (a+.19*(b-a),a+.94*(b-a)):
                self.beam(q-[0,.058,0],q+[0,.058,0],w*.82,timber*.53)
        for s in [-1,1]:
            d=pt(-s*w*.81,0,s*w*.74)
            self.beam(a+d,b+d,w*.39,np.array(color)*(.74+s*.34),1,.98)
    def finish(self,key,center,emit=True):
        arr=[]
        sizes=[]
        for start in range(0,len(self.lines),28000):
            a,b,width,col,flat,opa,step=map(np.asarray,zip(*self.lines[start:start+28000]))
            d=b-a
            L=np.linalg.norm(d,axis=1)
            valid=L>1.e-5
            n=np.where(valid,np.maximum(1,np.ceil(L/step)).astype(int),0)
            sizes.append(n)
            q=np.repeat(np.arange(len(n)),n)
            t=(np.arange(len(q))-np.repeat(n.cumsum()-n,n)+.5)/n[q]
            P=a[q]+t[:,None]*d[q]
            tang=unit(d)
            up=np.tile([0.,1.,0.],(len(a),1))
            up[np.abs(tang[:,1])>.985]=[0.,0.,1.]
            side=unit(np.cross(up,tang));normal=unit(np.cross(tang,side))
            frame=np.stack([tang,side,normal],-1)
            scale=np.stack([L/np.maximum(n,1)*np.where(n==1,.42,.695),width,width*flat],1)
            rgb=col[q]*rng.uniform(.915,1.088,(len(q),1))
            # Positions stay within the assembly's own local 3D bounding box.
            arr.append(packed(P-np.array(center)+[0,100,0],scale[q],rgb,opa[q],frame[q],0))
        A=np.concatenate(arr)
        prefix=np.r_[0,np.cumsum(np.concatenate(sizes))]
        for name,(start,end) in self.spans.items():
            i,j=map(int,prefix[[start,end]])
            if i==j: raise ValueError(key+'.'+name)
            raw=A[i:j]
            pos=np.ascontiguousarray(raw[:,4:10]).view('<f2').astype(float)+center
            lo,hi=pos.min(0),pos.max(0)
            self.parts[key+'.'+name]=dict(key=key,offset=i,count=j-i,
                origin=list(map(float,center)),center=((lo+hi)/2).round(3).tolist(),
                size=(hi-lo).round(3).tolist())
        self.spans.clear();self.counter.clear()
        if not emit:
            self.lines=[]
            return A
        total=save(key,A)
        print(key,total,flush=True)
        self.lines=[]
        return dict(key=key,center=list(map(float,center)),n=total,
                    lo=list(map(float,a.min(0))),hi=list(map(float,a.max(0))))
W=Workshop()
def component(kind):
    def deco(fn):
        @wraps(fn)
        def measured(*a,**kw):
            with W.part(kind): return fn(*a,**kw)
        return measured
    return deco
beam=W.beam
path=W.stroke
post=W.post
def roof(P,w,d,lift,hip=False,fine=True):
    """Sweep each clay pan from ridge to kicked corner, with hipped side slopes."""
    P=np.asarray(P)
    ridge=w*(0 if hip else .59)
    def edge(t,u,k):
        return P+pt((ridge+t*(w-ridge))*u,lift*(1-t)**1.53+.19*lift*t**2*abs(u)**4,t*d*k)
    def end(t,u,k):
        return P+pt((ridge+t*(w-ridge))*k,lift*(1-t)**1.53+.19*lift*t**2*abs(u)**4,t*d*u)
    for j,func in enumerate([edge,end]):
        for k in [-1,1]:
            micro=fine and W.micro
            N=int(2*(d if j else w)/(.18 if micro else .35 if fine else .56))+1
            for i,u in enumerate(np.linspace(-1,1,N)):
                col=tile*(1.13-.18*j-.09*k+r(-.064,.064))
                if i%3==0:col*=.8
                line=[func(t,u,k) for t in np.linspace(0,1,16 if micro else 8)]
                if micro:
                    for q,(a,b) in enumerate(zip(line,line[1:])):
                        C=col*(1.09+.16*sn(i*1.93)+.08*cs(q*1.07))
                        beam(a,b,.12,C,.82)
                        if q%2==0:
                            lip=pt(0,.112,0)
                            beam(b+lip,b+lip+.096*unit(a-b),.075,C*1.52,.61)
                        if i%4==0:
                            ridgeP=pt(0,.116,0)
                            beam(a+ridgeP,b+ridgeP,.083,[87.,81.,64.])
                            beam(a+ridgeP+[.04,.092,.0],b+ridgeP+[.04,.092,.0],.030,[126.,113.,82.])
                    edgePt=line[-1]
                    if i%4==0:
                        # Circular tile ends and a tiny boss on the fascia.
                        off=pt(k*.135 if j else 0,0,k*.135 if not j else 0)
                        beam(edgePt,edgePt+off,.142,ink)
                        beam(edgePt+off,edgePt+off*1.5,.081,clay*.81)
                        # Fired clay roll ends, lit rims and incised centres.
                        rim=edgePt+off*2.12
                        across=pt(0,0,.105) if j else pt(.105,0,0)
                        for r0 in range(10):
                            def lipAt(t):return rim+across*cs(t)+pt(0,.103*sn(t),0)
                            beam(lipAt(r0*pi/5),lipAt((r0+1)*pi/5),.024,clay*(.81+.24*sn(r0*pi/5)),spacing=.055)
                        beam(rim,rim+.28*off,.041,tile*1.2,spacing=.048)
                else:path(line,.245 if fine else .41,col)
                if not micro and i%2==0:
                    raiseBy=pt(0,.177 if fine else .29,0)
                    path([p+raiseBy for p in line[1:]],.116 if fine else .17,col*1.28)
                    cap=line[-1]
                    beam(cap,cap+pt(0,-.34,0),.135,clay*.74)
            # Fascia, dark lip, exposed rafter tails.
            for h,width,C in [(-.44,.226,ink),(-.18,.16,timber),(.03,.11,tile*1.32)]:
                path([func(1,u,k)+pt(0,h,0) for u in np.linspace(-1,1,31)],width,C)
            for u in np.linspace(-.93,.93,15):
                beam(func(1,u,k)-[0,.56,0],func(.67,u,k)-[0,1.,0],.107,clay*.94)
    for k in [-1,1]:
        for s in [-1,1]:
            curve=[edge(t,k,s)+pt(0,.28+.47*t**7,0) for t in np.linspace(0,1,12)]
            path(curve,.22,tile*.78)
            path([a+pt(0,.17,0) for a in curve],.081,clay*.86)
            beam(curve[-1],curve[-1]+pt(k*.24,.48,s*.25),.146,ink)
    if hip:
        for a,b,c in [(0,.38,.69),(.45,1.23,.4),(1.24,2,.19),(2.,2.29,.27)]:
            beam(P+[0,lift+a,0],P+[0,lift+b,0],c,timber*.78)
    else:
        for y,rr,c in [(.14,.37,ink),(.46,.16,tile*1.69)]:
            beam(P+[-ridge-.67,lift+y,0],P+[ridge+.67,lift+y,0],rr,c)
        for endSide in [-1,1]:
            tip=P+[ridge*endSide,lift+.35,0]
            path([tip,tip+pt(.74*endSide,.14,0),tip+pt(1.03*endSide,.77,0)],.18,ink)
def hall(P,w,d,h,rise,style='hut',fine=False):
    """Timber bays, wood lattice, shutters, painted sills, brackets, closed ends."""
    P=np.asarray(P)
    pavilion=style in ('pavilion','tower','open')
    A=w*.765;B=d*.72
    for axis in [0,1]:
        for side in [-1,1]:
            width=A if axis==0 else B
            def L(x,y,z=0):
                return P+(pt(x,y,side*(B+z)) if not axis else pt(side*(A+z),y,x))
            bays=max(3,int(width/3.5)//2*2+1)
            for y,rr,C in [(0,.38,timber),(.36,.145,clay),(h-1.06,.32,ink),(h-.66,.18,clay*.83),(h-.27,.31,timber)]:
                beam(L(-width-.56,y),L(width+.56,y),rr,C)
            for j in range(bays+1):
                x=-width+2*width*j/bays
                post(L(x,0),L(x,h),.255 if pavilion else .219,timber*.72)
                if W.micro:
                    # Cylinder faces with longitudinal grain on both sides.
                    for step in range(6):
                        a=pi*(step/5-.5)
                        x0=x+.243*sn(a);z0=.233*cs(a)
                        beam(L(x0,.27,z0),L(x0,h-.81,z0),.044,timber*(.58+.055*step),spacing=.29)
                        beam(L(x0+.036,.35,z0+.038),L(x0+.03,h*.61,z0+.043),.012,clay*.69,spacing=.19)
                    for dist in [.22,.44,h-2.04,h-1.81]:
                        beam(L(x,dist),L(x,dist+.14),.243,clay if dist>1 else ink)
                for yy,ww in [(h-1.68,.43),(h-1.32,.75),(h-.91,1.03)]:
                    beam(L(x-ww,yy,.34),L(x+ww,yy,.34),.172,timber*.86)
                beam(L(x,h-1.85),L(x,h-.65,1.72),.233,timber)
                if j==bays:continue
                left=x+.22;right=x+2*width/bays-.22
                lower=.18;upper=h-1.12
                door=j==bays//2 and not axis
                board=timber*.76 if door else (lead*.82 if pavilion else linen*(1. if side>0 and not axis else .80))
                if style=='open' or (style=='pavilion' and door):continue
                for n,y in enumerate(np.linspace(lower,upper,max(5,int(h/.4)))):
                    beam(L(left,y,-.085),L(right,y,-.085),.307,board*(1. if n%3 else .94))
                wy=lower+.25*(upper-lower)
                if (j%2 or pavilion or door) and right-left>1.4:
                    for y in np.arange(wy,upper-.24,.37):
                        beam(L(left+.17,y,.18),L(right-.17,y,.18),.23,lead if pavilion else ink*1.15)
                    if fine:
                        for a1 in np.linspace(left+.17,right-.17,9):
                            beam(L(a1,wy+.12,.31),L(a1,upper-.16,.31),.088,lead*.83)
                    for xx in np.linspace(left+.19,right-.19,9 if fine else 5):
                        beam(L(xx,wy,.411),L(xx,upper,.411),.059 if fine else .086,timber)
                    for yy in np.linspace(wy,upper-.29,5 if fine else 3):
                        beam(L(left,yy,.426),L(right,yy,.426),.066,timber*.73)
                        beam(L(left,yy+.076,.48),L(right,yy+.076,.48),.028,clay*.92)
                    if W.micro:
                        if right-left>1.8:
                            cen=(left+right)*.5
                            for xx in np.linspace(left+.22,right-.22,5):
                                ym=wy+(upper-wy)*.59
                                for dd in (-1,1):
                                    beam(L(xx,ym-.15,.498),L(xx+dd*.128,ym,.498),.022,clay*.91,spacing=.075)
                                    beam(L(xx+dd*.128,ym,.498),L(xx,ym+.15,.498),.022,timber*.91,spacing=.075)
                            for yy in [wy-.06,upper-.27]:
                                beam(L(left,yy,.515),L(right,yy,.515),.041,ink,spacing=.197)
                        for xx in (left+.08,right-.08):
                            beam(L(xx,wy,.51),L(xx,upper-.17,.51),.077,timber*.68)
                    if door:
                        post(L((left+right)*.5,.1,.415),L((left+right)*.5,upper,.415),.091,clay*.9)
                        for shift in [-.23,.23]:
                            x1=(left+right)*.5+shift
                            beam(L(x1,wy-.48,.35),L(x1,wy-.07,.35),.106,linen)
    roof(P+pt(0,h,0),w,d,rise,style=='tower',fine)
def planks(P,w,d,wood=clay,pitch=.67):
    # A deck has transverse planks on three longitudinal timbers.
    P=np.asarray(P)
    for z in [-d+.4,0,d-.4]:
        beam(P+[-w,-.51,z],P+[w,-.51,z],.385,ink)
    for x in np.linspace(-w,w,int(2*w/pitch)+2):
        beam(P+[x,0,-d],P+[x,0,d],pitch*.612,wood*r(.78,1.04),.55)
def rails(a,b,high=2.8):
    a=np.array(a);b=np.array(b)
    for p in np.linspace(a,b,max(2,int(np.linalg.norm(b-a)/3.4)+1)):
        post(p,p+[0,high+.41,0],.142,timber*.68)
        beam(p+[0,high+.32,0],p+[0,high+.62,0],.21,clay*.93)
    for h,rr,c in [(.5,.14,ink),(high*.54,.103,timber),(high,.17,timber*.78),(high+.12,.065,linen*.8)]:
        beam(a+[0,h,0],b+[0,h,0],rr,c)

@component('Q')
def bridge():
    def deck(x):
        t=min(1,max(0,(abs(x)-30)/(139 if x>0 else 97)))
        return 4.75+18.35*(1-t)**1.42
    def L(x,h=0,z=0):
        return pt(10441.81+x,deck(x)+h,219+z)
    W.micro=True
    for x in np.arange(-129,173,.49):
        d=5.3 if abs(x)>30 else 9.75
        beam(L(x,0,-d),L(x,0,d),.303,clay*r(.77,.965),.68)
        beam(L(x-.16,.17,-d),L(x-.16,.17,d),.071,timber*.85)
    for s in [-1,1]:
        end=172 if s>0 else 129
        for j,x in enumerate(np.arange(0,end,8)):
            d=4.26 if x>=32 else 8.94
            for k in [-1,1]:
                top=L(s*x,-.45,d*k)
                foot=top.copy();foot[1]=-.8
                post(foot,top,.343,timber*.51)
                for y in [.9,2.5,top[1]-1.87]:
                    if y<=0:continue
                    c=pt(foot[0],y,foot[2])
                    beam(c+[0,-.11,0],c+[0,.14,0],.468,ink)
                if x<end-6 and x!=24:
                    beam(top-[0,min(top[1]-.16,6.2),0],L(s*(x+7.76),-1,d*k),.204,timber*.67)
                if j%2==0 and top[1]>6:
                    path([foot+[0,.35,0],foot+pt(2.3,.37,k*.8),foot+pt(6,.35,k*.68)],.086,[151,139,98],1,.61)
            beam(L(s*x,-.86,-d-1.35),L(s*x,-.86,d+1.35),.39,timber*.72)
            beam(L(s*x,-2.6,-d-.34),L(s*x,-2.6,d+.34),.208,ink)
        for k in [-1,1]:
            for dy,rr in [(-.4,.32),(-1.16,.2)]:
                path([L(s*x,dy,k*5) for x in range(30,end+1,3)],rr,timber*.61)
            for x in range(30,end-1,10):
                rails(L(x*s,0,k*5),L(min(end,x+10)*s,0,k*5))
            rails(L(9*s,0,k*9.54),L(30*s,0,k*9.54))
            rails(L(30*s,0,k*5.3),L(30*s,0,k*9.6))
    planks(L(0,-.4,14.2),8.8,7.3)
    for k in [-1,1]:
        for z in [13,20]:
            post(pt(10441.81+7.1*k,0,219+z),L(7.1*k,1,z),.441,timber*.57)
        rails(L(k*8.35,-.39,10),L(k*8.35,-.39,21))
        with W.part('H'): hall(L(k*20.05),12.6,8.55,8.7,4.6,'pavilion',True)
    rails(L(-8.4,-.36,21),L(8.4,-.36,21))
    with W.part('H'):
        hall(L(0),13.25,12.1,11.5,5.95,'pavilion',True)
        hall(L(0,12.12),10.73,9.5,6.58,6.75,'tower',True)
    with W.part('H'): hall(L(0,-.31,14.9),8.,6.55,8.86,4.1,'open',True)
    W.micro=False
    # Warm edge and occlusion strokes under the deck.
    for x in np.arange(-116,163,3.5):
        p=pt(10441.81+x,.004,220+r(-1,1))
        beam(p+[0,0,-7],p+[0,0,7],2.08,[39,53,45],.046,.26)
