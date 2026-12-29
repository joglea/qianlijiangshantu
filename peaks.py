"""Loft one closed Gaussian mountain per registered contour. No runtime images.
The seam is the measured upper edge. Front colours come from the scan in
orthographic space. Back folds, branch ridges, rock strokes and undersides
are inferred in object space. Both LODs use the same geometry.
"""
import json,sys,math,hashlib,gzip
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates, maximum_filter
from bake import packed,surface,unit,save,sin,cos,out
from summits import profiles,horizon

def sat(v):
    return np.clip(v,0,1)

def ease(v):
    a=sat(v)
    return a*a*(3-2*a)

def fold(a,b,phase):
    return (.52*np.cos(1.25*a+.56*np.sin(.79*b+phase)+phase)+
            .32*np.sin(2.01*a-.394*b+.45*np.sin(a+.83*b)+2.72*phase)+
            .16*np.cos(3.98*a+.67*b+phase))

def loft(code):
    x,y,w,h,B,K,L,_=model=profiles[code]
    phase=float(int(code)*.731)
    n=math.ceil(w/1.06)
    m=math.ceil(h/1.17)
    u,q=np.meshgrid(np.linspace(0,1,n+1),np.linspace(-1,1,2*m+1))
    t=np.abs(q)
    edge,toe=horizon(model,u)
    rise=(toe-edge)*K
    edge_mask=ease(rise/17)
    # Change the azimuth of the descending crest in plan, avoiding a
    # rotationally symmetric body. Keep its painted contour fixed at q=0.
    branch=fold(u*6.1,q*2.53,phase)
    limb=fold(u*10.1+.62*branch,q*4.3,phase+1.2)
    base=B+edge_mask*(min(.056*h,7.5)*fold(4.2*u,0,phase)+.038*rise*np.sin(7*u+phase))
    rise*=1+edge_mask*.055*fold(5*u,0,phase)
    # Avoid a geometrically straight edge at either end of a rib. Small
    # notches are strongest on crests, fading into the projected slopes.
    X0=u*w*.59
    tooth=fold(X0,.13*u*w,phase)+.43*fold(2.1*X0,.39*u*w,phase+2)
    rise+=edge_mask*.93*tooth
    zcrest=(edge-400+base+rise)/sin
    push=(toe-edge-rise)/sin
    pull=rise*L*(.76+.14*branch+.055*limb)
    run=np.where(q>=0,push,pull)
    roll=(.145*branch+.076*limb+.056*np.sin(u*10+phase))*np.sin(np.pi*t)
    z=zcrest+q*run*(1+roll*.65)
    lean=(.078*np.sin(phase+1.7*q)+.032*np.sin(12*u+phase+q*2))
    X=x+w*(u+np.sin(np.pi*u)*(lean*q+.023*limb*q))
    # Downhill ribs divide and merge. Several scales affect positions, not just colour.
    j=fold((X-x)*.113+limb*.61,z*.071,phase)
    k=fold((X-x)*.30+.65*j,z*.16+.6*limb,phase+4)
    thin=fold(.62*X+.89*k,z*.44,phase+1.17)
    bowls=np.sin(t*np.pi)*edge_mask
    stratum=fold(.071*X-.215*z+.65*k,.075*z,phase+1.3)
    cut=np.exp(-6.*np.abs(limb+.16*j))*sat(.5+branch)
    groin=(.142*branch+.10*limb+.062*j-.061*cut)*rise+2.8*k+1.12*thin+1.88*stratum
    front=1-t**1.28+.59*bowls*groin/np.maximum(1,rise)
    rear=1-.75*t-.25*t**1.78+bowls*groin/np.maximum(1,rise)
    # Constrain the reverse slope to the occluded half-space below the skyline.
    rear=np.minimum(rear,1.-t*(sin*L*(.76+.14*branch+.055*limb)*(1+roll*.65)+.064))
    front=np.clip(front,.51*(1-t),1-.32*t)
    H=base+rise*np.where(q<0,np.maximum(.19*(1-t),rear),front)
    H+=edge_mask*(.48*thin+.42*k+.22*stratum)*np.sqrt(np.sin(np.pi*t))
    P=np.stack([X,H/cos,z],2)
    # Both sides meet a non-planar sole, inset underneath the painted ground.
    t0=.5*(q+1)
    Y=base-np.minimum(1.6,.18*rise)*(1-q*q)**.78
    floor=np.stack([(1-t0)*X[:1]+t0*X[-1:],Y/cos,
                    (1-t0)*z[:1]+t0*z[-1:]],2)
    return P,floor,m

def paint(P,m,model,seed):
    x,y,w,h,B,K,L,_=model
    phase=seed*.721
    # Local support for subpixel ink samples. Only the front is allowed to
    # read full colour. Pigment statistics are carried around the shoulders.
    source=np.load('reference/colors.npy',mmap_mode='r')
    start=max(1880,int((x-32)/.3625))
    end=min(39295,int((x+w+32)/.3625))
    extract=source[:,start:end].astype('f4')
    smooth=gaussian_filter(extract,(.94,.94,0))
    micro=extract-gaussian_filter(extract,(2.1,2.1,0))
    X,Y,Z=P.transpose(2,0,1)
    v=400-Y*cos+Z*sin
    def sample(image,X,V):
        coord=[np.clip(V/.3625-.5,8,1589),X/.3625-start-.5]
        return np.stack([map_coordinates(c,coord,order=1,mode='nearest') for c in np.moveaxis(image,-1,0)],2)
    front=sample(smooth,X[m:],v[m:])
    fine=sample(micro,X[m:],v[m:])
    front=np.clip(front+fine*.42,14,237)
    # Estimate ochre and lapis envelopes from this mountain, keeping them local.
    hcol=np.median(front[:max(4,m//3)].reshape(-1,3),0)
    low=np.median(front[m*2//3:].reshape(-1,3),0)
    tone=front.reshape(-1,3)
    lapis=tone[:,2]-tone[:,0]
    blue=np.median(tone[lapis>=np.percentile(lapis,86)],0)
    ochre=np.median(tone[lapis<=np.percentile(lapis,28)],0)
    crown=.24*hcol+.62*blue+.14*np.array([43,84,125])
    mid=.36*low+.35*hcol+.29*np.array([96,119,73])
    foot=.35*low+.45*ochre+.20*np.array([147,108,59])
    # Reflect the frequency band of the painted silk through a warped
    # object-space coordinate, without mirroring the painted objects.
    du=np.gradient(P,axis=1);dv=np.gradient(P,axis=0)
    normal=unit(np.cross(dv,du))
    F=fold(.086*X+.024*Z,.055*Y,phase)
    G=fold(.21*X+.102*Z+1.4*F,.127*Y,phase+1.)
    W=fold(.69*X+.16*Z+G,.41*Y,phase+2.)
    rib=fold(.086*Z+.029*Y,.137*X,phase+1.2)
    # Keep each peak's mineral palette and vary the descent of the blue
    # wash along tributary ridges rather than painting vertical stripes.
    lateral=fold(X*.104+Z*.052,Y*.17,phase*.6)
    band=fold(.049*X+.082*Y+G*.37,.061*Z+F*.95,phase+7.)
    guide=sat((Y*cos-B)/(.76*h)+.105*F+.07*lateral+.15*band+.04*rib)
    wash=foot+(mid-foot)*ease(guide*2.2+.015)[...,None]
    wash+=(crown-wash)*ease((guide-.22)*1.71)[...,None]
    # Crest light, ochre mineral fissures and finer ink faces on the rock.
    sun=gaussian_filter(normal@np.array([-.51,.79,-.34]),.72)
    ledge=Y-gaussian_filter(Y,3.7)
    crease=np.exp(-8*np.abs(G-.29*W-.06*F))*sat(.4+rib)
    shade=np.clip(.91+.202*sun+.044*F+.044*G+.039*W+.068*ledge-.178*crease+.057*lateral,.56,1.32)
    seam=fold(.045*X+.069*Z,.03*Y,phase)
    cuts=Y*.66+Z*.21+G*1.57+F*3.16
    hatch=sat(1-2.5*np.abs(np.sin(cuts)))*ease(1.7*(seam-.06))
    rgb=wash*(shade-.175*hatch)[...,None]
    # A broken second set of contours girdles the buttresses. The edge
    # switches between a fine dark vein and the lit face of the same ledge.
    grain=fold(.72*X+.35*Z,.56*Y,phase+2.4)
    horizon=.26*Y+.13*Z+.047*X+F*1.9+.81*G+.25*grain
    scarp=np.exp(-16*np.sin(horizon)**2)*sat(.42+.58*G+.57*W)
    rgb*=1.+(.049*grain-.28*scarp+.09*scarp*np.cos(horizon))[...,None]
    # Fine stepped ink ridges, with a warmer edge on the lit side.
    rings=np.sin(.147*Y+.068*X-.06*Z+2.34*band+.39*F+.10*grain)
    vein=ease(.5+.96*lateral+.41*G)
    rgb*=1.+(vein*(-.265*np.exp(-64*rings*rings)+.114*np.exp(-29*(rings+.24)**2)))[...,None]
    rub=sample(micro,x+w*.5+(X-x-w*.5)*.76+F*7,
               y+h*.52+Z*.178+Y*.26+G*3.4)
    rgb+=.71*rub.clip(-29,29)
    d=np.linalg.norm(P-P[m:m+1],axis=2)
    # Carry the individual front's mineral bands around the crest and both
    # shoulders. Resample at the reverse slope's own relative elevation.
    # Long ribbons use the local ridge tangent, fine strokes follow the
    # cross-slope folds. Suppress rectilinear ink from the inhabited foot.
    t=np.linspace(1,0,m+1)[:,None]
    s=np.linspace(0,1,P.shape[1])[None,:]
    back=rgb[:m+1]
    ribs=fold(12*s+phase*.19,t*3.45,phase)
    shifts=.082*ribs+.057*np.sin(10*s+3*t+phase)+.044*G[:m+1]
    u=s+np.sin(np.pi*s)*shifts*(1-np.exp(-6*t))
    peak=Y[m:m+1]
    level=sat((peak-Y[:m+1]) / np.maximum(peak-Y[0:1],3))
    v=sat(.52*t+.48*level**.78 + np.sin(t*np.pi)*(.089*ribs+.047*G[:m+1]))
    def pickup(arr,s,t):
        coord=[m*t,(P.shape[1]-1)*s]
        return np.stack([map_coordinates(a,coord,order=1,mode='reflect') for a in arr.transpose(2,0,1)],2)
    smoothFront=gaussian_filter(front,(1.18,1.02,0))
    coarseFront=gaussian_filter(front,(max(2,m*.033),max(2,P.shape[1]*.027),0))
    belt=pickup(coarseFront,u,v)
    bands=pickup(smoothFront,u,v)-belt
    dry=pickup(front-smoothFront,u+.026*G[:m+1],v)
    toes=ease((t-.67)/.26)
    trace=(.43+.55*sat(.68+.52*ribs))*(1-.68*toes)
    carried=belt+bands.clip(-52,46)*trace[...,None]+.69*dry.clip(-29,29)
    # Broken contour ribbons model the darker ink edges of stepped facets.
    # The original frontal radiance is never replaced.
    paths=v*(.045*h+2.5)+2.12*ribs+.13*G[:m+1]+.055*W[:m+1]
    ribbons=np.exp(-13*np.sin(paths*3.14)**2)*ease(.37+.58*F[:m+1])
    luma=.99+.073*G[:m+1]+.056*grain[:m+1]-.192*ribbons-.13*crease[:m+1]+.042*sun[:m+1]
    weight=.82-.19*toes+.1*ease((abs(s-.5)-.34)*6)
    back+=(carried*luma[...,None]-back)*weight[...,None]
    back+=.36*rub[:m+1].clip(-22,22)
    edge=.98*(1-ease(d/(min(h*.13,12)+.001)))
    rgb+=edge[...,None]*(front[0:1]-rgb)
    rgb[m:]=front
    along=np.linspace(0,1,len(P))[:,None,None]
    footWash=(1-along)*rgb[0:1]+along*rgb[-1:]
    underside=(.62*footWash+.38*foot)*(.83+.11*G+.053*W)[...,None]
    return rgb,underside

def emit(P,colors,step,origin,rng,coarse=False,printed=False,refine=False,stone=None):
    # The basis consists of real surface tangents. Split a cell separately
    # on both axes when a steep wall would require a long Gaussian.
    a=P[:-1,:-1];u=P[:-1,1:]-a;v=P[1:,:-1]-a
    twist=P[1:,1:]-a-u-v
    w=np.linalg.norm(u+.5*twist,axis=-1)
    h=np.linalg.norm(v+.5*twist,axis=-1)
    rows,cols=np.nonzero((w*h>1e-6)&(h>1e-6))
    nx=np.ceil(w[rows,cols]/step-.20).clip(1,96).astype(int)
    ny=np.ceil(h[rows,cols]/step-.20).clip(1,96).astype(int)
    if refine:
        # Re-evaluate the two sampling intervals on the long edges of each
        # quadrilateral, including turning points of a narrow shoulder.
        dx=np.maximum(w[rows,cols],np.linalg.norm((u+twist)[rows,cols],axis=1))
        dy=np.maximum(h[rows,cols],np.linalg.norm((v+twist)[rows,cols],axis=1))
        nx=np.maximum(nx,np.ceil(dx/(1.18*step)).clip(1,96).astype(int))
        ny=np.maximum(ny,np.ceil(dy/(1.18*step)).clip(1,96).astype(int))
    if stone is not None:
        # Both ends matter. Limit the longer tangent on steep, sheared
        # cells before fitting the covariance in its principal frame.
        dx=np.maximum(dx,np.linalg.norm(u[rows,cols],axis=1))
        dy=np.maximum(dy,np.linalg.norm(v[rows,cols],axis=1))
        nx=np.maximum(nx,np.ceil(dx/(1.115*step)).clip(1,128).astype(int))
        ny=np.maximum(ny,np.ceil(dy/(1.115*step)).clip(1,128).astype(int))
        skew=np.abs(np.sum(u[rows,cols]*v[rows,cols],1))/np.maximum(dx*dy,.001)
        penalty=(skew>.67)&(np.hypot(dx/nx,dy/ny)>.836)
        big=dx/nx>dy/ny
        nx+=penalty&big
        ny+=penalty&~big
    count=nx*ny
    g=np.repeat(np.arange(len(rows)),count)
    j=rows[g];k=cols[g]
    i=np.arange(len(g))-np.repeat(count.cumsum()-count,count)
    s=((i%nx[g]+.5+rng.uniform(-.106,.106,len(i)))/nx[g])[:,None]
    t=((i//nx[g]+.5+rng.uniform(-.106,.106,len(i)))/ny[g])[:,None]
    U=u[j,k];V=v[j,k];cross=twist[j,k]
    points=a[j,k]+s*U+t*V+(s*t)*cross
    A=(U+t*cross)/nx[g,None]
    D=(V+s*cross)/ny[g,None]
    c0=colors[j,k]*(1-s)+colors[j,k+1]*s
    c1=colors[j+1,k]*(1-s)+colors[j+1,k+1]*s
    rgb=c0*(1-t)+c1*t+rng.normal(0,1.37,(len(i),1))
    if printed:
        # Sample at the centre of every final ellipse, rather than stretching
        # colour interpolated from a coarse surface grid over a steep face.
        px,py,pz=points.T
        ax=np.clip((px/.3625).astype(int),1880,39294)
        ay=np.clip(((400+sin*pz-cos*py)/.3625).astype(int),9,1589)
        palette=np.load('reference/colors.npy',mmap_mode='r')
        core=palette[ay,ax].astype('f4')
        # Subpixel ink around the nearest sample controls isolated bright silk grains.
        side=palette[ay,ax+1].astype('f4')+palette[ay,ax-1]+palette[ay+1,ax]+palette[ay-1,ax]
        rgb+=.92*(core*.53+side*.1175-rgb)
    if stone is not None:
        from brushwork import particles
        rgb=particles(points,rgb,stone)
        return surface(points-origin+[0,100,0],A/step,D/step,rgb,step,.994,0,.245,stone=True)
    # surface() writes three strictly positive axes and an oriented frame.
    return surface(points-origin+[0,100,0],A/step,D/step,rgb,step,.994,0,.273 if not coarse else .322)

def subset(arr,k):
    return arr[np.r_[np.arange(0,len(arr)-1,k),len(arr)-1]][:,np.r_[np.arange(0,arr.shape[1]-1,k),arr.shape[1]-1]]

def build(code):
    model=profiles[code]
    rng=np.random.default_rng(11130000+int(code))
    P,floor,m=loft(code)
    # Quantize in the original frame so every front Gaussian remains
    # exactly reproducible, including fp16 centres and original brush tint.
    origin=np.round((P.min((0,1))+P.max((0,1)))*.5,2)
    from mountain_form import remodel
    P,floor,form=remodel(P,m,model,code)
    C,under=paint(P,m,model,int(code))
    from brushwork import mineral,Brush
    pigments,normals,relief=mineral(P,C,m,int(code))
    front=emit(P[m:],C[m:],.72,origin,rng,printed=True)
    back=emit(P[:m+1],C[:m+1],.687,origin,rng,refine=True,stone=int(code))
    bottom=emit(subset(floor,2),subset(under,2),1.78,origin,rng,refine=True)
    pen=Brush(P,C,normals,m,origin,np.random.default_rng(101130+int(code)))
    brush=pen.trace(relief)
    rim=pen.rim(relief)
    shrubs,clumps,footLook=pen.plants(relief)
    dense=np.concatenate([front,back,bottom,brush,rim,shrubs])
    craft=dict(strokes=len(brush),rim=len(rim),plants=len(shrubs),clumps=clumps,
               mineral=pigments.round(1).tolist(),foot=footLook)
    coarse=np.concatenate([emit(subset(P,3),subset(C,3),2.44,origin,rng,True),
                           emit(subset(floor,5),subset(under,5),4.35,origin,rng,True)])
    # Keep recognisable colour breaks, crest and planted silhouette at a distance.
    foot=shrubs.reshape(-1,clumps,16)
    coarse=np.concatenate([coarse,rim[::4],foot[[0,1,11,21,31,41,51,61]].reshape(-1,16)])
    name='peak'+code
    n=save(name,dense)
    low=save('ridge'+code,coarse)
    coords=np.ascontiguousarray(dense[:,4:10]).view('<f2').astype('f4')+origin
    lo,hi=coords.min(0),coords.max(0)
    assert np.isfinite(coords).all() and (dense[:,12:15]>0).all()
    # Flight-safe maxima spaced every four units, merged with the retained bed.
    gx=(np.rint((coords[:,0]-576)/4)).astype(int)
    gz=(np.rint((coords[:,2]+800)/4)).astype(int)
    valid=(gx>=0)&(gx<3456)&(gz>=0)&(gz<356)
    valid[-len(shrubs):]=False  # brushwood is not navigational ground
    u,v=gx[valid],gz[valid]
    bounds=[int(u.min()),int(v.min())]
    heights=np.zeros((np.ptp(v)+1,np.ptp(u)+1),'f4')
    np.maximum.at(heights,(v-v.min(),u-u.min()),coords[valid,1])
    # Seed a continuous support field at the level of each sole. The shared
    # valley floor then meets every shoulder, including the far side of a cliff.
    root=np.zeros_like(heights)
    valid[:len(front)+len(back)]=False
    valid[len(front)+len(back)+len(bottom):]=False
    np.maximum.at(root,(gz[valid]-bounds[1],gx[valid]-bounds[0]),coords[valid,1])
    np.savez('checks/hill'+code+'.npz',offset=bounds,H=heights,root=root)
    center=((lo+hi)/2).round(3).tolist()
    size=(hi-lo).round(3).tolist()
    peak=P[m,np.argmax(P[m,:,1])]
    print(code,n,low,'marks',n-len(front)-len(back)-len(bottom),flush=True)
    return dict(key=name,offset=0,count=n,low=low,origin=origin.tolist(),center=center,size=size,form=form,craft=craft,
                crest=peak.round(3).tolist(),front=len(front),shell=len(front)+len(back),sole=len(bottom),marks=n-len(front)-len(back)-len(bottom))

def navigation(rows):
    from floorplan import navigation_grid
    g=np.zeros((356,3456),dtype='f4')
    heights=np.zeros_like(g)
    sill=np.zeros_like(g)
    for code in rows:
        with np.load('checks/hill'+code+'.npz') as hill:
            x,y=hill['offset'];a=hill['H']
            section=heights[y:y+len(a),x:x+a.shape[1]]
            np.maximum(section,a,out=section)
            patch=sill[y:y+len(a),x:x+a.shape[1]]
            np.maximum(patch,hill['root'],out=patch)
    # Propagate the foot height outward at a finite slope. The rear has
    # a longer run than the visible face. Decay is in world coordinates.
    for col in range(1,sill.shape[1]):
        sill[:,col]=np.maximum(sill[:,col],sill[:,col-1]-5.8)
    for col in range(sill.shape[1]-2,-1,-1):
        sill[:,col]=np.maximum(sill[:,col],sill[:,col+1]-5.8)
    for i in range(1,len(sill)):
        sill[i]=np.maximum(sill[i],sill[i-1]-7.5)
    for i in range(len(sill)-2,-1,-1):
        sill[i]=np.maximum(sill[i],sill[i+1]-3.15)
    np.save('checks/sills.npy',gaussian_filter(sill,.78).astype('f4'))
    np.save('checks/peak-height.npy',maximum_filter(heights,3).astype('f4'))
    if Path('checks/floor35.bin').exists():navigation_grid()

if __name__=='__main__':
    keys=sys.argv[1:] or list(profiles)
    Path('checks').mkdir(exist_ok=True)
    out.mkdir(parents=True,exist_ok=True)
    if not Path('reference/colors.npy').exists():
        from PIL import Image
        np.save('reference/colors.npy',np.asarray(Image.open('reference/scroll.jpg').convert('RGB')))
    with ProcessPoolExecutor(4) as pool:rows=dict(zip(keys,pool.map(build,keys)))
    if len(keys)==128:
        navigation(rows)
        Path('peaks.json').write_text(json.dumps(rows,indent=1))
        print('Full',sum(r['count'] for r in rows.values()),'Coarse',sum(r['low'] for r in rows.values()))
    else:
        print(json.dumps(rows))
