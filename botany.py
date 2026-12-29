"""Small-scale, local 3D brush strokes. Each crown grows from a measured trunk."""
from craft import *
from measure import img
def arbor(o,P):
    x,y,lean=o['stem']
    u,v,w,h=o['box']
    H=h*.3625/cos
    # All dimensions relative to each tree. Twisted bark, toes, split central
    # leader, forked boughs, new growth and individual leaf blades.
    phi=r(0,2*pi)
    soft=o['confidence']=='待辨'
    tall=h>=72 and not soft
    # Judge sparse branches from the available crown ink, not a random draw.
    canopy=img[max(0,y-h):max(1,y-int(.55*h)),max(0,x+lean-w//3):x+lean+w//3].astype(float)
    inkload=np.mean(canopy[:,:,1]<np.percentile(canopy[:,:,1],78)-29)
    bare=o['id'].startswith(('T-0106','T-0907','T-0744')) or (inkload<.021 and h>45)
    pine=o['id'].startswith(('T-0302','T-0908')) or r(0,1)<.35
    radius=r(.007,.0125)*H
    lean=pt(.3625*lean,0,r(-.081,.081)*H)
    def trunk(t):
        return P+pt(.018*(sn(t*6+phi)-sn(phi)),t,.015*sn(t*8))*H+t*lean
    bark=pt(78,57,37)*r(.84,1.18)
    n=27 if tall else 15
    for i in range(n):
        t=(i-.29)/(n-.29);end=(i+1-.29)/(n-.29)
        a=trunk(t);b=trunk(end);rr=radius*(1-.82*t)
        beam(a,b,rr*.80,bark*.66,spacing=H*.019)
        for k in range(13 if tall else 8):
            theta=k*pi*2/(13 if tall else 8)
            def off(t):
                return pt(cs(theta+t),0,sn(theta+t))*(1-.82*t)*radius*1.06
            beam(a+off(t),b+off(end),rr*(.235 if tall else .33),bark*(.99+.27*sn(theta+1.9)+.25*cs(3*theta)),spacing=H*(.009 if tall else .012))
            if tall and i<17 and (k+i//7)%3==0:
                beam(a+off(t)*1.36,b+off(end)*1.36,rr*.071,bark*(.55 if k%2 else 1.48),.78,.91,H*.0062)
    for i in range(6):
        v=pt(cs(phi+i),0,sn(phi+i))*H*r(.018,.052)
        root=[trunk(.063),trunk(.011)+v*.32,trunk(-.002)+v*.72,trunk(-.019)+v*1.18]
        for j,(a,b) in enumerate(zip(root,root[1:])):
            beam(a,b,radius*(.47-j*.148),bark*r(.63,1.28),spacing=H*.008)
    # Contoured root flares bridge the centre spacing of the sloped splats.
    # Fixed phase keeps the branching of each existing tree reproducible.
    seat=o.get('seat',{})
    if not soft:
        depth=min(H*.085,max(H*.025,seat.get('after',0)*.51))
        for j in range(10 if tall else 7):
            a=phi+j*2.39996
            delta=pt(cs(a),0,sn(a))*radius
            toe=P+delta*(2.35+.61*sn(a*5))-[0,depth,0]
            joints=[trunk(.102)+delta*.78,trunk(.039)+delta*1.08,P+delta*1.85,toe]
            for k,(u,v) in enumerate(zip(joints,joints[1:])):
                beam(u,v,radius*(.36-.071*k),bark*(.73+.24*sn(2*a)),.85,.98,H*.008)
                if tall:
                    beam(u+delta*.25,v+delta*.25,radius*.081,bark*1.15,.82,.95,H*.005)
    if 'tie' in seat:
        d=np.array(seat['tie'])
        twist=pt(cs(phi),-.22,sn(phi))*radius
        joints=[trunk(.032),P+.19*d+.63*twist,P+.56*d-.51*twist,P+d]
        for k,(a,b) in enumerate(zip(joints,joints[1:])):
            beam(a,b,radius*(.74-.18*k),bark*.75,spacing=min(.055,H*.006))
            beam(a+twist*.29,b+twist*.29,radius*.17,bark*1.08,spacing=H*.005)
    N=11 if tall else 8 if not soft else 7
    shade=pt(63,75,46) if pine else pt(75,83,47)
    region=img[max(0,y-h):max(1,y-int(.5*h)),max(0,x-w//3):x+w//3].reshape(-1,3)
    base=shade*.41+np.percentile(region,37,axis=0)*.39+np.percentile(canopy.reshape(-1,3),34,axis=0)*.29
    spread=r(.095,.184) if pine else r(.13,.235)
    def limb(a,b,width):
        beam(a,b,width,bark*.76,spacing=max(width*3.4,H*.009))
        if not soft:
            d=pt(.6,.39,-.54)*width
            beam(a+d,b+d,width*.42,bark*1.27,spacing=H*.011)
    for j in range(N):
        start=.32 if bare else .44 if pine else .37
        t=start+(.92-start)*(j+r(.14,.72))/N
        a=phi+j*2.399963
        U=pt(cs(a),0,sn(a));V=pt(-sn(a),0,cs(a));Y=pt(0,1,0)
        L=spread*H*(1.32-.89*t)*r(.66,1.16)
        root=trunk(t)
        tip=root+U*L+Y*min(H*(.95-t),L*(r(.19,.64) if pine else r(.44,1.19)))
        elbow=.59*root+.41*tip+L*(V*r(-.23,.23)+Y*.127)
        limb(root,elbow,radius*.51)
        limb(elbow,tip,radius*.31)
        for k in range(5 if tall else 3):
            q=elbow+(tip-elbow)*r(.13,1.)
            side=(-1)**k
            end=q+H*(V*side*r(.035,.103)+Y*r(.013,.083)+U*r(.024,.073))
            bend=q*.65+end*.35+Y*H*.019
            limb(q,bend,radius*.162)
            limb(bend,end,radius*.109)
            for l in range(3 if tall else 2):
                angle=a+side*(.81+l*.66)
                d=pt(cs(angle),r(.25,.78),sn(angle))
                tuft=end+H*d*r(.022,.071)
                limb(end,tuft,radius*.084)
                if bare:
                    limb(tuft,tuft+H*(d*.039+.02*Y),radius*.059)
                    continue
                col=base*r(.68,1.14)
                for m in range(13 if tall else 9 if not soft else 6):
                    ang=2.4*m+phi
                    dir=pt(cs(ang),r(-.34,.54),sn(ang))
                    loc=tuft+H*dir*r(.004,.034)
                    endLeaf=loc+H*(dir*r(.008,.026)+Y*r(.005,.017))
                    width=H*r(.002,.0046)
                    tone=col*r(.69,1.31)
                    if soft:
                        beam(loc,endLeaf,width,tone,.63,.94,H*.012)
                        continue
                    # A twig, curved blade and tapered tip occupy distinct
                    # positions in the crown, including the lower surface.
                    vein=pt(-sn(ang),0,cs(ang))
                    mid=loc*.46+endLeaf*.54+width*(Y*.61+vein*.32*sn(ang))
                    beam(tuft,loc,width*.25,bark*.81,.89,.94,H*.018)
                    beam(loc,mid,width*(.69 if pine else 1.04),tone*.88,.48,.98,H*.009)
                    beam(mid,endLeaf,width*(.40 if pine else .67),tone*1.09,.43,.96,H*.0075)
                    if (m+j)%3==0:
                        beam(loc+Y*width*.39,mid+Y*width*.57,width*.145,tone*1.49,.61,.93,H*.011)
                        beam(mid+Y*width*.55,endLeaf+Y*width*.18,width*.097,tone*1.34,.64,.88,H*.012)
                        if not pine:
                            for s in (-1,1):
                                beam(loc*.67+mid*.33+Y*width*.46,mid+s*vein*width*1.13+Y*width*.3,width*.14,tone*1.22,.63,.92,H*.012)

def boulder(o,P):
    # Stepped mineral ridges. Close both poles. Sample local colour from the
    # source patch, blend the reverse side with the same stone's pigment.
    x,y,w,h=o['box']
    R=w*.18125;Z=R*r(.46,.79);H=h*.3625
    theta=r(0,2*pi);lean=r(-.24,.24)
    palette=img[y:y+h,x:x+w].astype(float)
    mean=palette.mean((0,1))
    slope=r(-.28,.26)
    def pos(a,f):
        s=sn(f);c=cs(f)
        wave=.924+.10*sn(3*a+theta+s)+.04*cs(7*a+2*s)-.115*abs(sn(a*5+theta+s*1.36))
        terrace=.054*np.tanh(15*(s-.15))+.033*np.tanh(18*(s-.57))
        rad=max(.0001,c)**.66*wave*(1.-s*.20-terrace)
        shoulder=.38+.59*s+abs(s)*.04+.065*sn(4*a+theta)*c+.019*sn(s*17+a)*c
        return P+pt(R*(cs(a)*rad+lean*s),H*(shoulder+slope*cs(a)*c),Z*sn(a)*rad)
    n=119 if w>=50 else 81
    layers=59 if w>=50 else 42
    for i in range(n):
        a=2*pi*i/n
        light=.92+.17*cs(a+1.9)+.051*sn(13*a)
        for j in range(layers):
            f=-pi/2+j*pi/layers
            p,q=pos(a,f),pos(a,f+pi/layers)
            u=int(np.clip((.5+.25*(q[0]+p[0]-2*P[0])/R)*w,0,w-1))
            v=int(np.clip((1.-.5*(q[1]+p[1]-2*P[1])/H)*h,0,h-1))
            c=palette[v,u]*.68+mean*.32 if sn(a)>.12 else palette[v,w-1-u]*.38+mean*.62
            tone=light*(1.02+.12*sn(f)+.084*sn(f*13+theta+a))
            width=(2*pi/n)*max(R,Z)*.71*max(.24,cs(f)**.84)
            beam(p,q,width,c*tone,.81,.995,max(.035,R*.045))
    # Broken folds and contour lines follow the same 3D profile on both sides.
    for j in range(67):
        a=r(0,2*pi);f=r(-.34,1.29)
        length=r(.085,.61);direction=r(-.4,.4)
        if j%3==1:length,direction=direction*.38,length
        previous=None
        pigment=mean*(r(.52,.82) if j%4 else r(1.16,1.48))
        for k in range(11):
            t=k/10;u=a+t*direction+.017*sn(k*.8+theta)
            g=min(f+length*t,1.49)
            point=pos(u,g)+pt(cs(u)*cs(g),sn(g),sn(u)*cs(g))*R*.034
            if previous is not None:
                beam(previous,point,R*r(.0024,.0076),pigment,.63,.78,R*.023)
            previous=point
