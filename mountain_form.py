"""Reverse relief from measured skyline, mineral bands and local crest prominence.
All dimensions are world-space. Rear samples are ordered crest to toe, with
monotone z in each column. The front's positions and colours stay untouched.
"""
import numpy as np
from scipy.ndimage import gaussian_filter1d, gaussian_filter, map_coordinates
from scipy.signal import find_peaks
from bake import sin,cos

# Additional run, shoulder station, lower spur station and signed lateral
# migration. These are composition choices for the unpainted slopes.
tuning={
 '0101':(1.03,.24,.69,-.09),'0104':(1.09,.27,.63,.072),
 '0105':(1.10,.17,.56,.072),'0206':(1.12,.23,.69,.095),
 '0208':(1.30,.25,.68,-.060),'0301':(1.06,.17,.62,.09),
 '0403':(1.22,.30,.68,-.10),'0405':(1.09,.19,.59,-.078),
 '0413':(.90,.25,.65,.086),'0503':(.82,.18,.55,-.072),
 '0506':(1.15,.26,.60,.10),'0605':(1.07,.17,.62,-.12),
 '0701':(1.05,.19,.65,.116),'0801':(1.08,.19,.65,-.126),
 '0803':(1.10,.25,.70,.12),'0812':(.89,.21,.59,.093),
 '0904':(.97,.19,.64,-.081),'0908':(1.17,.27,.68,.085),
 '0910':(1.20,.31,.64,-.12),'1008':(1.21,.31,.74,-.09),
 '1104':(1.25,.32,.74,-.08),'1106':(1.14,.18,.57,-.10),
 '1107':(1.30,.28,.69,.092),'1207':(.77,.17,.56,.07),
 '1208':(.86,.26,.63,-.096)}
def ease(t):
    t=np.clip(t,0,1)
    return t*t*(3-2*t)
def hill(t,c,w):
    return np.exp(-.5*((t-c)/w)**2)
def step(t,c,w):
    # Smooth change with analytic endpoint normalization.
    lo=np.tanh(-c/w)
    return (np.tanh((t-c)/w)-lo)/(np.tanh((1-c)/w)-lo)
def pigments(front,m):
    img=np.load('reference/colors.npy',mmap_mode='r')
    rows=np.linspace(0,m*.72,19).astype(int)
    X,Y,Z=front[rows].transpose(2,0,1)
    x=np.rint(X/.3625).astype(int).clip(0,img.shape[1]-1)
    y=np.rint((400-Y*cos+Z*sin)/.3625).astype(int).clip(0,img.shape[0]-1)
    r,g,b=img[y,x].astype(float).transpose(2,0,1)
    # Suppress outliers from inscriptions and houses. Stronger mineral blue
    # affects the direction of a rib, not just its pigment.
    s=np.median(.91*b-.87*r-.22*g,axis=0)
    s=gaussian_filter1d(s,max(1.6,len(s)*.021))
    return np.tanh((s-np.median(s))/(np.std(s)+5))

def remodel(P,m,model,code):
    x,y,w,h,B,K,L,_=model
    original=P.copy()
    front=P[m:]
    X=front[0,:,0]
    H=front[0,:,1]*cos
    crestZ=front[0,:,2]
    toeH=front[-1,:,1]*cos
    rise=np.maximum(0,H-toeH)
    height=rise.max()
    u=(X-X[0])/w
    phase=int(code)*.731
    summit=gaussian_filter1d(rise,max(1.6,len(X)*.016))
    marks=find_peaks(summit,distance=max(3,len(X)*.105),prominence=height*.055)[0]
    if not len(marks):marks=np.array([summit.argmax()])
    marks=marks[np.argsort(summit[marks])[::-1]][:5]
    ridge=marks[0]
    # Extra relief is limited to tapering lanes. Short shoulders tie into
    # the nearest crest while broad ranges gain several independent spurs.
    tint=pigments(front,m)
    broad=ease((w/height-1.30)/3.75)
    slender=ease((height/w-.71)/.88)
    lead,shoulder,low,lean=tuning.get(code,(1.+.13*broad-.075*slender,.21+.062*np.cos(phase),.629+.082*np.sin(phase*1.3),.106*np.cos(phase*.71)))
    t=np.linspace(0,1,m+1)[:,None]
    fall=ease(rise/np.maximum(6,height*.177))
    lowpass=gaussian_filter1d(rise,len(X)*.058)
    strip=fall*(.36*lowpass+.64*rise)
    depth=(L*.37+.63*(1.10+.42*broad-.17*slender))*lead
    bends=.10*np.sin(10*u+phase)+.062*tint+.076*np.cos(17*u-phase)
    valley=.0*u
    for j,a in enumerate(marks):
        valley+=hill(u,u[a],.078+.027*(j==0))*(rise[a]/height)
    # The foot is a scalloped relief running into the ground, rather than
    # a level plate. Low banks may be slightly submerged.
    root=fall*(min(7.8,.075*height+1.5)*(.87+.19*np.cos(11*u+phase)+.13*tint)+broad*height*.115)
    root=np.minimum(root,np.maximum(0,toeH+min(5.5,.16*height)))
    Hfoot=toeH-root
    total=H-Hfoot
    run=np.maximum(0,(strip+root*.75)*depth*(.844+bends+.205*valley))
    run=np.minimum(run,(1.58+.43*broad)*total)
    # Real ridges, traversing gullies, second shoulders and low buttresses
    # share a scalar terrain surface, not intersecting proxy volumes.
    U=u+lean*np.sin(np.pi*u)*t+.017*np.sin(5.6*t+phase+7*u)*np.sin(np.pi*t)
    vein=np.sin(np.pi*t)
    spine=np.zeros_like(U)
    hollow=np.zeros_like(U)
    for j,a in enumerate(marks):
        offset=.035*np.sin(phase+3.81*j+5*t)*vein
        width=(.056+.069*t)*(1.+.21*np.cos(phase+j))
        weight=.52+.48*rise[a]/height
        spine+=weight*hill(U,u[a]+offset,width)
        side=(-1 if (j+int(code))%2 else 1)
        hollow+=weight*hill(U,u[a]+side*(width*1.39)+offset,width*.43)
    frequency=np.clip(w/24,3.2,10.4)
    ravine=2*np.pi*(frequency*U+.135*np.sin(14*U+4*t+phase))+.094*phase
    rib=np.cos(ravine)
    veinlets=np.sin(1.72*ravine+.098*rise*t+phase)
    gully=np.exp(-6*(np.sin(.5*ravine+.51))**2)
    line=np.interp(U,u,tint)
    spine=np.tanh(spine)
    hollow=np.tanh(hollow)
    s1=.81*shoulder+.049*spine-.045*hollow+.026*line+.017*rib
    s2=low+.052*spine-.043*hollow+.041*np.sin(15*U+phase)
    drop=.128*t+.465*step(t,s1,.074+.028*broad)+.274*step(t,s2,.083)+.133*step(t,.845,.118)
    shoulderMass=1.57*hill(t,.456+.043*np.sin(7*U+phase),.079)*(.44+spine)
    spur=1.03*hill(t,.76+.021*line,.062)*(.55+spine+.27*rib)
    chisels=.257*rib-.34*gully+.132*veinlets+.268*line-.42*hollow+.26*spine
    # Sculpt only the residual height below the upper viewing ray. A hard
    # minimum here would cut a long diagonal through the upper shoulder.
    z=crestZ-t*run
    amount=shoulderMass+spur+chisels+.104*np.sin(.72*X+.52*z+phase)
    ratio=drop/(drop+(1.-drop)*np.exp(amount*fall))
    upper=H-(sin*run+.027*total)*t
    Y=upper-(.973*total-sin*run)*ratio
    Y=upper-np.minimum(upper-Hfoot,(upper-Y)*(.982+.018*np.cos(t*6.2831853)))
    Y[0]=H;Y[-1]=Hfoot
    reverse=P[:m+1][::-1]
    reverse[:,:,0]=X
    reverse[:,:,1]=Y/cos
    reverse[:,:,2]=z
    reverse[0]=original[m]
    # Curved underside blends the footprint of each rib with the measured toe.
    q=np.linspace(0,1,2*m+1)[:,None,None]
    floor=(1-q)*P[:1]+q*P[-1:]
    taper=np.sin(q[:,:,0]*np.pi)
    keel=(.71+.28*np.cos(7*u+phase)+.16*np.sin(15*u+phase)+.18*valley)
    floor[:,:,1]-=taper*fall*(.87+keel*np.minimum(9.8,.081*rise))
    floor[0]=P[0];floor[-1]=P[-1]
    assert np.max(abs(P[m:]-original[m:]))==0
    assert np.max(np.diff(z,axis=0))<1.e-5
    assert np.isfinite(P).all() and np.max(Y-upper)<.0001
    assert np.max(abs(floor[:,[0,-1]]-P[:,[0,-1]]))<1.e-4
    return P,floor,dict(summits=[round(float(u[i]),4) for i in marks],shoulder=round(float(shoulder),4),lower=round(float(low),4),
                         maxRun=round(float(run.max()),3),root=round(float(root.max()),3),tuned=code in tuning)
