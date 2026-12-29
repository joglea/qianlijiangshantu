"""Small figures in layered robes. Local axes point along the boat, up, across the deck."""
from craft import pt,cs,sn,pi,ink,timber,clay,linen,beam,path
import numpy as np

def figure(base,hat=True,facing=1,coat=linen,fine=False):
    base=np.asarray(base)
    def p(x,y,z):return base+pt(x*facing,y,z*facing)
    def stroke(a,b,r,c):beam(a,b,r,c,spacing=min(.047,2.4*r) if fine else .118)
    skin=clay*1.03
    # Closed tapered sleeves and trousers, with separate hands and shoes.
    def sleeve(a,b,wa,wb,c):
        tangent=b-a
        u=np.cross(tangent,[0.,0.,1.])
        u/=np.linalg.norm(u)
        v=np.cross(tangent,u)
        v/=np.linalg.norm(v)
        n=28 if fine else 16
        for j in range(n):
            t=j*2*pi/n
            d=cs(t)*u+sn(t)*v
            stroke(a+wa*d,b+wb*d,.034 if fine else .047,c*(.90+.15*d[1]+.08*cs(t*5)))
    def oval(x,y,z,a,b,d,c):
        n=26 if fine else 12
        for j in range(n):
            u=pi*(j+.5)/n
            cy=y+cs(u)*b
            for k in range(24):
                t=k*pi/12
                pos=p(x+a*sn(u)*cs(t),cy,z+d*sn(u)*sn(t))
                end=p(x+a*sn(u)*cs(t+.27),cy,z+d*sn(u)*sn(t+.27))
                stroke(pos,end,.029 if fine else .056,c*(.93+.14*cs(u)+.063*sn(t)))
    for k in [-1,1]:
        ankle=p(.21*k,.17,k*.24)
        sleeve(ankle,p(.10*k,1.62,k*.2),.12,.19,timber*.68)
        stroke(ankle,p(.21*k-.38,.14,k*.24),.122,ink)
        stroke(ankle-[0,.12,0],p(.21*k-.41,.022,k*.24),.05,timber)
    def robe(t,q):
        w=(.64-.37*t+.13*t**6+.048*cs(9*q))
        return p(-.34*t**2+w*cs(q),.81+2.87*t+.038*cs(4*q),w*.84*sn(q))
    n=80 if fine else 42
    for j in range(n):
        q=j*2*pi/n
        tint=coat*(.893+.13*cs(9*q)+.062*sn(q))
        for a,b in zip([0,.31,.54,.61,.85],[.31,.54,.61,.85,1]):
            stroke(robe(a,q),robe(b,q),.037 if fine else .063,timber*.62 if a==.54 else tint)
        stroke(robe(0,q),robe(0,q+2*pi/n),.033 if fine else .047,timber*.73)
        if fine:
            edge=pt(.033*facing*cs(q),0,.033*facing*sn(q))
            if j%4==0:
                for tt in np.linspace(.08,.477,7):
                    a=robe(tt,q+.021*sn(tt*12+q))+1.18*edge
                    b=robe(tt+.057,q+.021*sn((tt+.057)*12+q))+1.18*edge
                    stroke(a,b,.008,tint*(1.35 if j%8 else .73))
            for level in (.016,.551,.597):
                stroke(robe(level,q)+edge*1.22,robe(level,q+2*pi/n)+edge*1.22,.009,clay if level!=.551 else ink)
            for level in (.039,.523,.61,.934):
                stroke(robe(level,q)+edge,robe(level,q+2*pi/n)+edge,.014,timber*.77)
            if j%7==0:
                for t in np.arange(.04,.49,.055):
                    stroke(robe(t,q)+edge,robe(t+.055,q)+edge,.011,tint*.66)
    for k in [-1,1]:
        shoulder=p(-.25,3.4,k*.35)
        elbow=p(-.60,2.76,k*.63)
        wrist=p(-1.25,3+k*.155,k*.4)
        sleeve(shoulder,elbow,.224,.26,coat)
        sleeve(elbow,wrist,.246,.153,coat*.91)
        hand=p(-1.52,3+k*.155,k*.38)
        stroke(wrist,hand,.084 if fine else .105,skin)
        if fine:
            for j in range(4):
                a=hand+pt(0,.042*j-.066,0)
                stroke(a,a+pt(-.105*facing,-.018,-k*.018),.019,skin*(1.-.047*j))
            for j in range(18):
                t=j*pi/9
                edge=pt(.05*cs(t),.151*cs(t),.15*sn(t))
                stroke(wrist+edge,wrist+edge+.095*(elbow-wrist),.021,timber)
        stroke(p(-.58,3.66,k*.35),p(-.73,3.15,0),.055,timber*.75)
    stroke(p(-.39,3.54,0),p(-.43,3.94,0),.166,skin)
    oval(-.46,4.136,0,.274,.386,.246,skin)
    oval(-.36,4.30,0,.285,.292,.278,ink)
    stroke(p(-.706,4.16,0),p(-.82,4.04,0),.055,skin)
    for k in [-1,1]:
        stroke(p(-.73,4.19,.07*k),p(-.68,4.21,.15*k),.032,ink)
        stroke(p(-.46,4.17,.23*k),p(-.45,4.04,.24*k),.054,skin)
        if fine:
            stroke(p(-.73,4.24,.078*k),p(-.665,4.256,.19*k),.018,ink)
            # Bent brows, lids, temple hair, cheek and outer ear.
            stroke(p(-.752,4.183,.071*k),p(-.711,4.188,.137*k),.012,ink*.63)
            stroke(p(-.738,4.151,.082*k),p(-.700,4.152,.147*k),.011,skin*1.22)
            stroke(p(-.751,4.187,.106*k),p(-.751,4.16,.106*k),.012,ink*.52)
            stroke(p(-.766,4.214,.025*k),p(-.84,4.055,.035*k),.015,skin*1.15)
            stroke(p(-.811,4.017,.017*k),p(-.783,4.031,.049*k),.013,timber*.8)
            for j in range(7):
                a=j*pi/7
                stroke(p(-.45-.038*cs(a),4.10+.076*sn(a),.286*k),p(-.45-.038*cs(a+.45),4.10+.076*sn(a+.45),.286*k),.012,skin*1.12)
                stroke(p(-.52+j*.049,4.51,.214*k),p(-.49+j*.05,4.21,.265*k),.009,ink*(.68+.074*j))
            stroke(p(-.727,3.976,0),p(-.702,3.987,.08*k),.014,ink)
            stroke(p(-.76,4.02,.02*k),p(-.716,4.008,.11*k),.012,timber)
            stroke(p(-.63,4.32,.168*k),p(-.537,4.12,.228*k),.035,ink)
            stroke(p(-.519,3.829,.231*k),p(-.724,3.54,.142*k),.053,linen*1.3)
            stroke(p(-.724,3.54,.142*k),p(-.68,3.27,0),.033,timber*.75)
    if hat:
        for j in range(74):
            q=pi*j/37
            def brim(t):return p(-.41+1.02*cs(t),4.49+.098*cs(t),.94*sn(t))
            top=p(-.4,5.09,0)
            stroke(top,brim(q),.054,clay*(.96+.13*sn(q*12)))
            if fine:
                stroke(top*.82+brim(q)*.18+pt(0,.05,0),brim(q)+pt(0,.047,0),.011,clay*(1.17 if j%2 else .66))
                for t in [.21,.39,.54,.69,.85,.981]:
                    a=top*(1-t)+pt(0,.064,0)
                    b=a+pt(0,.012*(-1)**j,0)
                    stroke(a+brim(q)*t,b+brim(q+pi/37)*t,.009,clay*(1.26 if j%2 else .73))
                for u in [ .32,.47,.62,.79,.93 ]:
                    s=top*(1-u)+pt(0,.043,0)
                    stroke(s+brim(q)*u,s+brim(q+.09)*u,.014,timber*.83)
            stroke(brim(q),brim(q+.09),.034,ink)
        for k in [-1,1]:stroke(p(-.39,4.5,k*.39),p(-.64,3.84,0),.021,timber)
    else:
        oval(-.30,4.62,0,.141,.125,.135,ink)
        stroke(p(-.57,4.53,-.19),p(-.17,4.55,.17),.036,timber)
