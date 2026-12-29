"""Retain measured front contours, then complete the missing ground in X,Z.
All colour and terrain information used here is baked into finite 3D Gaussians."""
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter, maximum_filter, minimum_filter, map_coordinates

def field(x,z):
    return (np.sin(x*.041+np.sin(z*.024)+.73*np.cos(.012*x+.039*z))
            +.59*np.cos(x*.092-z*.033)+.26*np.sin(x*.217+z*.073))

def terrain(x0,H,hull,tint,rng,mid,sin,cos,surface):
    # Unit-spaced model with 24 world units of overlap for filtering at tile joins.
    cols=H.shape[1]
    x,z=np.meshgrid(np.arange(cols,dtype=float)+x0-24,np.arange(-800,624,dtype=float))
    v,j=np.nonzero(H>hull+1.5)
    heights=H[v,j]
    row=np.rint((v-424+heights)/sin+800).astype(int)
    peak=np.zeros(x.shape)
    k=(row>=0)&(row<len(x))
    np.maximum.at(peak,(row[k],j[k]),heights[k])
    # Vary the fall of individual shoulders. The descent is always steeper
    # than the original eye ray, so hidden strata stay behind their crests.
    slope=np.maximum(.51,.825+.185*field(x,z)+.07*field(x*2.6,z*2))
    cost=np.cumsum(slope,axis=0)
    back=np.maximum.accumulate((peak-cost)[::-1],axis=0)[::-1]+cost
    near=np.maximum.accumulate(peak+2.45*z,axis=0)-2.45*z
    R=np.maximum(back,near)
    R=gaussian_filter(R,(2.2,2.35))
    # Small ridges, ravines and ledges have real depth. Keep the warp continuous
    # across the block boundary by evaluating in absolute coordinates.
    A=field(x*.83,z*.84); B=field(2.57*x+4*A,1.71*z+6*A)
    grooves=field(5.2*x+5*B,3.1*z+7*A)
    channel=np.exp(-2.7*np.abs(B+.45*A))
    measure=np.clip((R-1)/38,0,1)
    R+=measure*(3.7*A+2.34*B+.82*grooves-3.7*channel)
    R=np.maximum(0,R-3.6)
    sill=Path('checks/sills.npy')
    if sill.exists():
        pads=np.load(sill,mmap_mode='r')
        wall=map_coordinates(pads,[(z+800)*.25,(x-576)*.25],order=1,mode='nearest')*cos
        wall=np.maximum(0,wall+np.minimum(1,wall/28)*(.86*A+.88*B+.66*grooves+1.14))
        foundation=(wall>R)&(wall>1.4)
        R=np.maximum(R,wall)
    else:foundation=np.zeros_like(R,dtype=bool)
    vv=400+z*sin-R
    visible=map_coordinates(H,[vv+24,x-x0+24],order=1,mode='nearest')
    # Recess the hidden slope by a few units where it approaches the front.
    delta=visible-R
    dz,dx=np.gradient(R)
    active=(x>=x0)&(x<x0+384)&(R>.15)&((delta>3.2)|(dz>.27)|foundation)
    root=Path('checks')
    root.mkdir(exist_ok=True)
    # Small navigation grid. Cell maxima reflect both measured and hidden land.
    land=maximum_filter(np.maximum(peak,R),(5,5))
    land[::4,24:408:4].astype('<f2').tofile(root/('floor%02d.bin'%((x0-576)//384)))
    if not active.any():return [np.empty((0,16),np.uint8)]*2
    # An inverse slope colour model: thin ochre wash at the base, malachite
    # body, and a blue cap. Source pigment and ink granulation wrap at the crest.
    relief=R-gaussian_filter(R,6.)
    normal=np.sqrt(1+(dx/cos)**2+(dz/cos)**2)
    light=np.clip((.68+.55*dx/cos+.44*dz/cos)/normal,-1,1)
    divide=R+.32*relief+12.*A+7.*B
    lapis=np.clip((divide-89)/181+.145*A+.034*B,0,1)
    jade=np.clip((divide+20)/79,0,1)
    rim=np.clip((R-maximum_filter(R,(19,15))+15)/15,0,1)
    lapis=np.clip(lapis+.28*rim-.045*grooves,0,1)
    wash=np.array([144.,111.,65.])+(np.array([92.,119.,92.])-[144,111,65])*jade[...,None]
    wash=wash+([51.,93.,127.]-wash)*lapis[...,None]
    # Thin, broken brush marks along the contours, softened on exposed shoulders.
    line=np.exp(-5*np.abs(grooves+.47*B))*np.maximum(.0,field(x*4,z*6))
    occ=np.clip(.91+.176*light+.051*relief+.055*B+.035*grooves-.11*channel-.135*line,.52,1.29)
    uv=tint(x, np.clip(vv,10,565))
    grain=uv-gaussian_filter(uv,(2,2,0))
    rgb=wash*occ[...,None]+.48*grain.clip(-25,25)
    # Dark contours and flecks along ledges, following a warped contour field.
    bend=R*.41+.41*z+.94*A+1.89*B
    striae=(np.cos(bend)+.28*np.sin(1.4*bend+.4*grooves))
    shade=np.clip((striae-.7)*2.4,0,1)*np.clip(.2-relief*.21+.12*A,0,.88)
    rgb*=1.-.36*shade[...,None]
    # Only borrow full colour from painted land close to the corresponding surface.
    borrow=.64*np.clip(1.-np.abs(delta-7)/34,0.,1.)*np.clip(1-dz,0,1)
    rgb+=borrow[...,None]*(uv-rgb)
    P=np.stack([x,R/cos,z],-1)
    dv,du=np.gradient(P,axis=(0,1))
    def samples(mask,spacing):
        p=P[mask].copy()
        di=du[mask];dj=dv[mask]
        spread=rng.uniform(-.16,.16,(len(p),2))*spacing
        p+=di*spread[:,:1]+dj*spread[:,1:]
        color=rgb[mask]+rng.normal(0,2.75,(len(p),1))
        return surface(p,di,dj,color,spacing,.985,mid,.28)
    dense=samples(active,1.)
    # Split long footprints along their actual surface direction, conserving
    # area at the ankle of cliffs where the old reconstruction streaked.
    sloped=active&(normal>2.1)
    if sloped.any():
        keep=active&(~sloped)
        steep=normal[sloped]
        p=P[sloped];a=du[sloped];b=dv[sloped]
        n=steep*0+1.
        vx=dx[sloped];vz=dz[sloped];den=np.maximum(.001,np.hypot(vx,vz))
        d=(a*vx[:,None]+b*vz[:,None])/den[:,None]
        tangent=(a*vz[:,None]-b*vx[:,None])/den[:,None]
        pieces=[dense[keep[active]]]
        for t in (-.34,0,.34):
            pieces.append(surface(p+t*d,d/2.55,tangent,rgb[sloped]+rng.normal(0,3,(len(p),1)),1,.99,mid,.25))
        dense=np.concatenate(pieces)
    # Broken strokes of ink on slopes and malachite flecks. Endpoints and
    # tangent vectors follow each gully in 3D. They have finite normal width.
    from bake import packed,unit
    rng2=np.random.default_rng(x0+73)
    sel=active&(R>22)&(delta>11)&(rng2.random(R.shape)<.095)
    if sel.any():
        base=P[sel]
        n=unit(np.cross(dv[sel],du[sel]))
        downhill=unit(np.cross(np.cross(n, [0.,1.,.0001]),n))
        across=unit(np.cross(n,downhill))
        phase=rng2.normal(0,.36,(len(n),1))
        axis=unit(downhill+phase*across)
        frame=np.stack([axis,unit(np.cross(n,axis)),n],-1)
        marks=[]
        for j in range(2):
            ll=rng2.uniform(.34,1.48,len(n))
            width=rng2.uniform(.061,.168,len(n))
            scale=np.stack([ll,width,width*.86],1)
            pos=base+.43*n+across*(j-.5)*.54+axis*rng2.uniform(-.68,.68,(len(n),1))
            col=rgb[sel]*rng2.uniform(.34,.67,(len(n),1)) if j==0 else rgb[sel]*1.36
            marks.append(packed(pos,scale,col,.71 if j==0 else .47,frame,mid))
        dense=np.concatenate([dense,*marks])
    # Winding, incomplete contour hatching: integrate downhill from each seed.
    starts=np.argwhere(active&(R>33)&(delta>13)&(dz>.22)&(rng2.random(R.shape)<.008))
    if len(starts):
        zz,xx=starts.T.astype(float)
        marks=[]
        step0=rng2.uniform(.5,1.,len(zz));strength=rng2.uniform(.63,.94,len(zz))
        curve=rng2.uniform(-1.,1.,len(zz))
        def sample(arr):
            return map_coordinates(arr,[zz,xx],order=1,mode='nearest')
        for j in range(11):
            hx=sample(dx);hz=sample(dz)
            norm=np.sqrt(.05+hx*hx+hz*hz)
            ax=hx/norm;az=hz/norm
            n=unit(np.stack([-hx,cos*np.ones(len(hx)),-hz],1))
            tangent=unit(np.stack([-az,hx*0,ax],1))
            down=unit(np.cross(tangent,n))
            side=curve*.85+np.sin(j*.61)*.29
            lineDir=unit(down+tangent*side[:,None])
            frame=np.stack([lineDir,unit(np.cross(n,lineDir)),n],2)
            mask=sample(active.astype(float))>.72
            if mask.any():
                point=np.stack([xx+x0-24,sample(R)/cos,zz-800],1)+.68*n
                radii=np.stack([step0,.103*step0+.049,.096+step0*.03],1)
                C=np.stack([sample(ch) for ch in np.moveaxis(rgb,-1,0)],1)*.43
                marks.append(packed(point[mask],radii[mask],C[mask],(strength*(.43+.57*np.sin(j*.31)))[mask],frame[mask],mid))
            xx+=step0*1.23*lineDir[:,0];zz+=step0*1.23*lineDir[:,2]
        if marks:dense=np.concatenate([dense,*marks])
    coarse=samples(active&(np.mod(x,3)==0)&(np.mod(z,3)==0),3.12)
    if len(dense) and not len(coarse):coarse=dense[::6]
    return dense,coarse
