"""Volumetric pigment, dry strokes and scrub for the reverse slope.
Only the local frontal sample contributes observed colours. No photograph
is projected onto the unobserved surface.
"""
import numpy as np
from scipy.ndimage import gaussian_filter,gaussian_filter1d,map_coordinates
from bake import packed,unit
def sat(x):return np.clip(x,0.,1.)
def ease(x):
    x=sat(x);return x*x*(3-2*x)
def lerp(a,b,t):return a+(b-a)*t[...,None]
def length(v):return np.linalg.norm(v,axis=-1)
def sample(data,r,u):
    return np.stack([map_coordinates(v,[r,u],order=1,mode='nearest') for v in data.transpose(2,0,1)],1)
def axisframe(v):
    a=unit(v)
    aux=np.zeros_like(a)
    aux[:,0]=abs(a[:,0])<.84
    aux[:,2]=1.-aux[:,0]
    b=unit(np.cross(aux,a))
    return np.stack((a,b,np.cross(a,b)),2)
def palette(front):
    col=front.reshape(-1,3)
    blue=col[:,2]-col[:,0]
    leaf=col[:,1]-.56*col[:,0]-.44*col[:,2]
    def mode(c,mask):
        sw=c[mask]
        return np.median(sw,axis=0)
    return np.stack([mode(col,blue>=np.percentile(blue,87)),
                     mode(col,leaf>=np.percentile(leaf,76)),
                     mode(col,blue<=np.percentile(blue,28))])
def mineral(P,C,m,code):
    # Regional pigments, sampled from the same mountain. Avoid long,
    # anisotropic copies of the painting along the missing folds.
    lapis,jade,clay=palette(C[m:])
    lapis=lapis*.66+np.array([50,78,107])*.34
    jade=jade*.57+np.array([101,110,75])*.43
    clay=clay*.58+np.array([136,105,58])*.42
    face=P[:m+1]
    x,y,z=face.transpose(2,0,1)
    t=np.linspace(0,1,m+1)[:,None]
    q=code*.247
    height=sat((y-y[0]) / np.maximum(y[-1]-y[0],1.))
    height=.52*height+.26*t+.22*sat((y-y.min())/max(1,np.ptp(y)))
    hollow=np.sin(.070*x+.025*z+q+1.4*np.sin(.025*z-.051*y+.3*q))
    contour=.065*y+.048*z+.082*x+.8*hollow
    crest=np.cos(contour+.55*np.sin(.19*x+.08*z))
    grain=np.cos(.214*x-.07*z+.17*y+1.45*hollow+.27*np.sin(.48*y))
    bed=height+.066*hollow+.034*crest+.010*grain
    ground=lerp(clay,jade,ease((bed-.068)/.42))
    ground=lerp(ground,lapis,ease((bed-.43)/.47))
    # Model ridges as the signed separation from a local smoothed patch
    # along the outward normal. Keep the driving field fixed in the rock.
    du=np.gradient(face,axis=1); dv=np.gradient(face,axis=0)
    N=unit(np.cross(dv,du))
    excess=np.sum((face-gaussian_filter(face,(2.2,2.45,0)))*N,axis=-1)
    relief=np.tanh(excess*.52)
    light=gaussian_filter(N@np.array([-.52,.71,-.47]),.85)
    lap=1.014+.082*relief+.082*light+.034*crest+.014*grain
    core=ground*lap[...,None]
    srgb=C[:m+1].copy()
    fine=srgb-gaussian_filter(srgb,(.84,.73,0))
    # Avoid dragging the front's ochre bands across high rear spurs.
    art=lerp(srgb,core,.62+.094*ease((height-.35)/.52))+.17*fine.clip(-28,25)
    seam=ease(length(face-face[-1:])/np.clip(np.ptp(y)*.114,2.5,24))
    C[:m+1]=lerp(srgb,art,seam)
    assert np.array_equal(C[m],srgb[-1])
    return np.stack((lapis,jade,clay)),N,relief

def particles(p,c,seed):
    # At final splat centres, break the long interpolation across cells.
    # Two families of gently bent rock seams with ochre and azurite edges.
    x,y,z=p.T
    ph=.97*seed
    arch=np.sin(.103*x+.081*z-.061*y+ph)
    rib=.271*x+.106*z+.119*y+1.39*arch+.31*np.sin(.49*x+.233*z+ph)
    plane=y*.32+.21*z+.18*x+1.73*arch+.73*np.sin(rib)
    scratch=np.cos(1.42*x+.81*z-.29*y+.73*np.sin(plane))
    bristle=.45*np.cos(2.17*x+.88*z+.52*y+arch)+.55*np.sin(2.29*z+1.34*y-.57*x+rib)
    trace=abs(np.sin(rib+.15*scratch))
    wash=ease(.45+.64*np.sin(plane*.68)+.36*bristle)
    fissure=np.exp(-44*trace*trace)*wash
    fleck=np.exp(-61*abs(np.sin(plane+bristle*.21))**2)*ease(.23+.62*scratch)
    v=.024*bristle+.017*scratch+.023*np.sin(plane)-.143*fissure+.079*fleck
    return c*(1+v[:,None])+np.outer(.49*bristle+.48*np.sin(plane-.91),[-2.8,1.7,3.5])

class Brush:
    def __init__(self,P,C,N,m,origin,rng):
        self.P=P[:m+1]
        self.C=C[:m+1]
        self.N=N
        self.m=m
        self.last=P.shape[1]-1
        self.origin=origin
        self.rng=rng
        self.D=np.gradient(self.P,axis=0)
        self.A=np.gradient(self.P,axis=1)
        self.parts=[]
    def add(self,p,v,s,c,alpha):
        keep=(length(v)>1e-6)&(s.min(1)>.0001)
        if not keep.any():return
        a=np.broadcast_to(alpha,(len(p),))[keep]
        self.parts.append(packed(p[keep]-self.origin+[0,100,0],s[keep],c[keep],a,axisframe(v[keep]),0))
    def strip(self):
        if not self.parts:return np.empty((0,16),'u1')
        result=np.concatenate(self.parts)
        self.parts=[]
        return result
    def line(self,a,b,width,c,opacity):
        v=b-a
        self.add((a+b)*.5,v,np.column_stack([length(v)*.56,width,width*.83]),c,opacity)
    def plants(self,relief):
        # Ground-cover groups are inferred, never inserted into the
        # catalogue of trees identified on the scroll.
        rng=self.rng
        rows,cols=self.P.shape[:2]
        t=np.arange(rows)[:,None]/self.m
        n=self.N
        area=length(np.cross(self.D,self.A))
        weight=np.minimum(3.,area)*(.085+ease((n[:,:,1]-.10)/.68))
        weight*=np.exp(-((t-.128)/.118)**2)*(.88+.36*relief)
        weight[(t[:,0]>.35)|(t[:,0]<.027)]=0
        weight[:,:3]=0;weight[:,-3:]=0
        weight*=ease((self.P[:,:,1]+.72)/3)
        if weight.sum()<=.001:
            weight[2:max(4,round(self.m*.25)),3:-3]=1
        # Seed thickets on the sheltered shelves, keeping gaps between
        # groups. Shorter secondary sprays fan out over the local hillside.
        groups=int(np.clip(self.last/17+np.sum(area)*.00026,5,48))
        j,k=np.unravel_index(rng.choice(weight.size,groups,p=weight.ravel()/weight.sum()),weight.shape)
        repeats=rng.integers(3,8,groups)
        ids=np.repeat(np.arange(groups),repeats)
        phase=rng.normal(0,2.15,len(ids))
        u=np.clip(k[ids]+phase,1,self.last-1)
        r=np.clip(j[ids]+rng.normal(0,1.13,len(ids)),.48,self.m*.38)
        good=(sample(self.N,r,u)[:,1]>-.1)&(sample(self.P,r,u)[:,1]>-.14)
        if good.any():r,u,ids=r[good],u[good],ids[good]
        anchor=sample(self.P,r,u)
        normal=unit(sample(self.N,r,u))
        foliage=sample(self.C,r,u)
        count=len(r)
        dark=foliage*.108+[18,20,9]
        green=foliage*.21+[31,48,17]
        twig=foliage*.14+[27,22,10]
        h=np.clip(np.ptp(self.P[:,:,1])*.045,2.15,8.6)*rng.uniform(.53,1.13,groups)[ids]*rng.uniform(.47,1.27,count)
        # Taper the crown when only a small lower spur is available.
        h=np.minimum(h,.43*np.maximum(2,self.P[-1,np.rint(u).astype(int),1]-anchor[:,1]))
        h=np.maximum(.88,h)
        az=rng.uniform(0,np.pi*2,count)
        axis=np.column_stack([.15*np.cos(az),np.ones(count),.15*np.sin(az)])+.36*normal
        up=unit(axis)*h[:,None]
        base=anchor-.085*normal
        bend=anchor+.51*up+.092*h[:,None]*normal
        summit=anchor+up
        thick=np.maximum(.041,h*.021)
        self.line(base,bend,thick,dark,.965)
        self.line(bend,summit,thick*.61,twig,.93)
        # Exposed roots, smaller pebbles and staggered patches of moss.
        for z in range(5):
            a=az+2.4*z
            lateral=np.column_stack((np.sin(a),np.zeros(count),np.cos(a)))
            vector=unit(lateral-normal*np.sum(lateral*normal,axis=1)[:,None])
            root=anchor+vector*(.125*h[:,None])+.048*normal
            if z<3:self.line(base+.085*up,root,thick*.53,dark,.77)
            size=rng.uniform(.11,.39,count)
            self.add(root,vector,np.column_stack([size*1.39,size*.66,size*.72]),
                     green*rng.uniform(.64,1.32,(count,1)),.83)
        for q in range(6):
            a=az+2.4*q+.25*rng.normal(size=count)
            lateral=np.column_stack([np.cos(a),rng.uniform(.22,.81,count),np.sin(a)])
            branch=h[:,None]*lateral*(.24-.016*q)
            start=anchor+(.34+q*.107)*up+.063*h[:,None]*normal
            tip=start+branch+.124*up
            self.line(start,tip,thick*.56,twig,.93)
            # Needles occur in loose, flattened fans in three dimensions.
            size=np.clip(h*.054,.083,.39)
            self.add(tip,lateral,np.column_stack([size*2.05,size*.97,size*1.3]),green,.74)
            for f in range(6):
                b=a+(f-2.5)*.655
                leaf=np.column_stack([np.cos(b),rng.uniform(-.53,.85,count),np.sin(b)])
                pt=tip+leaf*size[:,None]*1.74+up*rng.uniform(-.032,.058,(count,1))
                if not f%3:self.line(tip,pt,thick*.39,twig,.87)
                sc=size*rng.uniform(.43,.94,count)
                ink=(dark if f%3 else green)*rng.uniform(.66,1.53,(count,1))
                self.add(pt,leaf,np.column_stack([sc*1.29,sc*.53,sc*.63]),ink,.94)
        # Pick one real, outward-facing stand per mountain for inspection.
        # Avoid aiming through another buttress on the way to the trunk.
        facing=.42*normal[:,1]-.78*normal[:,2]
        q=(h/np.maximum(1,h.max()))*.68+.52*facing-.77*(anchor[:,2]-anchor[:,2].min())/max(1.,np.ptp(anchor[:,2]))
        aim=anchor+.51*up
        u0=aim[:,0]; v0=.90*aim[:,1]+.436*aim[:,2]
        axes=self.P.reshape(-1,3)
        x,y,z=axes.T
        v=.90*y+.436*z;depth=.436*y-.90*z
        pick=int(np.argmax(q))
        for i in np.argsort(-q)[:32]:
            bounds=(np.abs(x-u0[i])<1.16)&(np.abs(v-v0[i])<1.16)
            if not bounds.any() or depth[bounds].max()<.436*aim[i,1]-.90*aim[i,2]+1.75:
                pick=int(i);break
        camera=[*aim[pick],np.clip(h[pick]*6.45,9.5,54.)]
        return self.strip(),count,np.round(camera,3).tolist()
    def trace(self,relief):
        # Grouped descending, tapered lines with a curved hook and an
        # adjacent pale dry-brush edge. Integrate by distance, not row.
        rng=self.rng
        area=length(np.cross(self.D,self.A))
        weight=np.clip(area,.1,4.)*(.52+1.23*np.maximum(-relief,0)+.68*np.maximum(relief,0))
        weight[:2]=0;weight[-1]=0;weight[:,[0,1,-2,-1]]=0
        count=max(18,round(np.sum(area)*.0092))
        j,k=np.unravel_index(rng.choice(weight.size,count,p=weight.ravel()/weight.sum()),weight.shape)
        q=rng.random(count)
        copies=np.where(q<.22,4,np.where(q<.65,2,1))
        ids=np.repeat(np.arange(count),copies)
        order=np.arange(len(ids))-np.repeat(copies.cumsum()-copies,copies)
        r=j[ids].astype(float)
        u=k[ids]+order*rng.uniform(.54,1.21,len(ids))
        slope=rng.normal(.0,.27,count)[ids]
        width=rng.uniform(.10,.202,count)[ids]/(1.+order*.18)
        life=rng.integers(7,26,count)[ids]
        flick=rng.choice([-1.,1.],count)[ids]
        strength=rng.uniform(.5,.82,count)[ids]
        for i in range(26):
            ok=(r>1)&(u>1)&(u<self.last-1)&(i<life)
            if not ok.any():break
            r,u,slope,width,life,flick,strength,order=[a[ok] for a in (r,u,slope,width,life,flick,strength,order)]
            A=sample(self.A,r,u);D=sample(self.D,r,u)
            t=i/life
            side=slope+flick*(.66*np.exp(-12*t)-.25*t)+.094*np.sin(.49*i+.18*u)
            dl=np.clip(.91/(length(D)+.01),.041,1.28)
            du=.91*side/np.maximum(.57,length(A))
            r2=np.maximum(.04,r-dl)
            u2=u+du
            normal=unit(sample(self.N,r,u))
            a=sample(self.P,r,u)+normal*.21
            b=sample(self.P,r2,u2)+unit(sample(self.N,r2,u2))*.21
            value=sample(self.C,r,u)
            press=(.56+.44*np.sin(np.pi*t**.74))*(1.-.51*t)
            size=width*press*rng.uniform(.74,1.25,len(r))
            dry=strength*(1-.36*t)*rng.uniform(.66,1.,len(r))
            self.line(a,b,size,value*.49+np.array([5,4,2]),dry)
            pale=(order==0)&(rng.random(len(r))>.20)
            lateral=unit(np.cross(b-a,normal))*.26
            self.line((a+lateral)[pale],(b+lateral)[pale],size[pale]*1.11,value[pale]*1.23+9,dry[pale]*.58)
            r,u=r2,u2
        return self.strip()
    def rim(self,relief):
        # Follow the actual crest, then the crests of lower transverse folds.
        rng=self.rng
        u=np.arange(self.last,dtype=float)
        for i in range(3):
            r=np.full_like(u,self.m) if not i else np.clip(self.m*(.62 if i==1 else .31)+.029*self.m*np.sin(u*.088+i),1,self.m-1)
            p=sample(self.P,r,u);q=sample(self.P,np.roll(r,-1),u+1)
            q[-1]=sample(self.P,r[-1:],u[-1:]+1)[0]
            n=np.ceil(length(q-p)/.57).astype(int).clip(1,36)
            k=np.repeat(np.arange(len(n)),n)
            s=(np.arange(len(k))-np.repeat(n.cumsum()-n,n)+.5)/n[k]
            x=u[k]+s;row=r[k]*(1.-s)+np.roll(r,-1)[k]*s
            normal=unit(sample(self.N,row,x))
            ink=sample(self.C,row,x)
            v=(q[k]-p[k])/n[k,None]
            offset=.045 if not i else .235
            pos=p[k]+v*(s*n[k])[:,None]+normal*offset
            variable=np.sin(.23*x+i)+.54*np.cos(.6*x-.4*i)
            opacity=(.84+.09*variable) if not i else (.52*ease(.44+.65*variable))
            width=(.183 if not i else .12)*rng.uniform(.65,1.27,len(x))
            self.add(pos,v,np.column_stack([length(v)*.69,width,width*.91]),ink*.32+[9,7,3],opacity)
            # Mineral chips along uneven breaks in the ink.
            mask=(rng.random(len(x))<(.26 if not i else .148))&(variable>-.1)
            self.add((pos+normal*.095-unit(sample(self.D,row,x))*.245)[mask],v[mask],
                     np.column_stack([width*1.68,width*.74,width])[mask],ink[mask]*1.34+10,.59)
        return self.strip()
