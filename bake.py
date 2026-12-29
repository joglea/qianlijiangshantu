"""Bake true anisotropic 3D Gaussians. Only the offline fit reads the scan."""
from pathlib import Path
import json,gzip,sys,math
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates, maximum_filter
from scipy.interpolate import PchipInterpolator
from scipy.spatial.transform import Rotation
from PIL import Image
from ridges import SHELVES
sin=.405
cos=math.sqrt(1-sin*sin)
out=Path('public/atlas')
# x, y, z are right, up and towards the near bank respectively.
def points(x,v,h):
    return np.stack([x,h/cos,(v-400+h)/sin],-1)
def unit(v):
    return v/np.maximum(1e-10,np.linalg.norm(v,axis=-1,keepdims=True))
def packed(center,axes,rgb,alpha,rot,origin):
    assert np.isfinite(center).all() and np.isfinite(axes).all() and (axes>0).all()
    p=np.empty((len(center),16),np.uint8)
    p[:,:3]=np.clip(rgb+.5,0,255)
    p[:,3]=np.clip(np.asarray(alpha)*255+.5,1,255)
    p[:,4:10]=np.ascontiguousarray(center-[origin,100,0],dtype='<f2').view('u1')
    q=Rotation.from_matrix(rot).as_quat(canonical=True)
    a=q[:,:3]/np.maximum(np.abs(q[:,:3]).sum(1,keepdims=True),1e-10)
    xy=np.where(a[:,2:]<0,(1-np.abs(a[:,1::-1]))*np.where(a[:,:2]>=0,1,-1),a[:,:2])
    p[:,10:12]=np.rint((xy+1)*127.5)
    p[:,15]=np.rint(np.arccos(q[:,3].clip(0,1))*(510/np.pi))
    p[:,12:15]=np.rint((np.log(axes)+12)*(254/21)+1).clip(1,255)
    return p
def surface(pos,du,dv,col,spacing,opa,origin,thick=.27,stone=False):
    # Diagonalize J^T J in its tangent frame. The third axis preserves thickness.
    dot=lambda a,b:np.sum(a*b,axis=-1)
    theta=.5*np.arctan2(2*dot(du,dv),dot(du,du)-dot(dv,dv))
    ct=np.cos(theta)[:,None];st=np.sin(theta)[:,None]
    major=du*ct+dv*st;minor=dv*ct-du*st
    a=unit(major);c=unit(np.cross(a,minor));b=np.cross(c,a)
    axes=np.stack([np.sqrt(dot(major,major)).clip(.85,5.5)*.71,np.sqrt(dot(minor,minor)).clip(.74,2.4)*.68,np.full(len(a),thick)],1)*np.asarray(spacing).reshape(-1,1)
    if stone:
        axes[:,0]=np.clip(np.sqrt(dot(major,major))*.637,.69,.858)*spacing
        axes[:,1]=np.clip(np.sqrt(dot(minor,minor))*.635,.632,.818)*spacing
    return packed(pos,axes,col,opa,np.stack([a,b,c],2),origin)
def save(name,arr):
    # Byte planes improve gzip compression, no quantisation beyond PackedSplats.
    f=out/(name+'.gsp')
    f.write_bytes(gzip.compress(np.ascontiguousarray(arr.T).tobytes(),compresslevel=3,mtime=0))
    return len(arr)
def trace(x,knots):
    xx,yy=np.array(knots).T
    return PchipInterpolator(xx,yy)(x.clip(xx[0],xx[-1]))
def fit(i):
    rng=np.random.default_rng(1113+i)
    x0=576+i*384
    mid=x0+192
    # Each tile has a large overlap while fitting to match gradients at its seams.
    u=np.arange(x0-24,x0+408,dtype=float)
    v=np.arange(-24,624,dtype=float)
    X,V=np.meshgrid(u,v)
    def sample(img,x,y,order=1):
        return map_coordinates(img,[y+24,x-x0+24],order=order,mode='nearest')
    source=np.load('reference/colors.npy',mmap_mode='r')
    # Clamped ends only at the two canvas edges outside the painted field.
    def tint(x,y,ar=source):
        ix=np.clip((x/.3625).astype(int),1880,39294)
        iy=np.clip((y/.3625).astype(int),10,1589)
        return ar[iy,ix].astype(float)
    img=tint(X,V)
    # Integrate pigment over the actual footprint of each front Gaussian.
    # The scan is consulted only during baking. No texture is projected at runtime.
    left=int((x0-10)/.3625)
    canvas=source[:,left:int((x0+394)/.3625)].astype(np.float32)
    def pigment_sample(x,y,step):
        sigma={.5:.53,1.:.92,2.:1.71,4.:2.75}[step]
        Y=np.clip(y/.3625-.5,4.,1596.)
        X=np.clip(x/.3625-.5,1880,39294)-left
        result=[]
        for c in np.moveaxis(canvas,-1,0):
            fil=gaussian_filter(c,sigma,truncate=2.9)
            result.append(map_coordinates(fil,[Y,X],order=1,mode="nearest"))
        return np.stack(result,1).astype(float)
    def wave(x,v):
        return np.sin(x*.053+1.4*np.cos(v*.043))+np.sin(x*.086-v*.029)*.7+.35*np.sin(x*.16+v*.084)
    luma=img@np.array([.3,.58,.12])
    pigment=gaussian_filter(img[:,:,2]-img[:,:,0],3)
    ink=gaussian_filter(luma,1)-gaussian_filter(luma,5)
    grain=gaussian_filter(luma,4)-gaussian_filter(luma,13)
    # A shallow curve behind the distant shore takes the sky and inscriptions.
    hull=np.maximum(0,(205-V)*.82)
    H=hull.copy()
    parts=[]
    for j,(top,base,k) in enumerate(SHELVES):
        if top[-1][0]<u[0] or top[0][0]>u[-1]:continue
        t=trace(u,top);b=trace(u,base)
        edge=np.minimum(u-top[0][0],top[-1][0]-u)
        f=np.clip(edge/48,0,1)
        t=b-np.maximum(0,b-t)*f*f*(3-2*f)
        t=gaussian_filter1d(t,2.2)
        b=gaussian_filter1d(b,3.)
        b+=np.minimum((b-t)*.04,2.2)*np.sin(.087*u+1.2*j)
        # Taper shoulders, and carve individual flutes into each massif.
        width=np.maximum(0,b-t)
        strength=np.minimum(1,width/90)
        crest=.038*wave(u,t)+.038*np.sin(.023*u+2*j)
        K=np.clip(k+crest*strength,.52,.93)
        t=np.minimum(b,t+.88*wave(u*.87,t)*strength)
        fold=(b-V)/np.maximum(1,b-t)
        ripple=(3.3*wave(X,V)+.21*grain+.032*pigment-.018*ink)*np.minimum(1,width/130)
        ridge=(b-V)*K+np.sin(np.pi*fold.clip(0,1))*ripple
        ridge=np.where((V>=t)&(V<=b),np.maximum(0,ridge),0)
        H=np.maximum(H,ridge)
    # Connect steep contours to neighbouring terrain without stretching pigment
    # all the way down the reverse slope. A separate set of buried Gaussians
    # carries the colour of the valley behind a peak into occluded areas.
    # Preserve true depth discontinuities at the silhouette. Blurring height
    # here would leave isolated samples between mountain and distant shore.
    # Avoid a spurious wall behind the wooden bridge.
    m=(X>10327)&(X<10599)&(V>430)&(V<510)
    H[m]=0
    # The dark strokes of the landing trees rise from the bank.
    # Retain ink as pigment rather than projecting steep spikes from trunks.
    H+=np.where((V>228)&(H>1.5),np.minimum(H/9,1)*np.clip(-ink*.010,-.21,.31),0)
    def band(s,a,b,feather):
        f=np.clip(np.minimum(s-a,b-s)/feather,0,1)
        return f*f*(3-2*f)
    # Terraces and stone abutments beneath the measured village and bridge.
    village=band(X,13358,13591,29)*band(V,381,476,23)
    levels=np.interp(V,[380,402,409,419,432,442,450,469,476],[54,36,29,28,17,11.5,10.5,0,0])
    H=H+village*(levels-H)
    # Keep the older, high ridge behind the back row of dwellings.
    upper=band(X,13347,13602,28)*band(V,293,408,22)
    H-=upper*np.maximum(0,H-(37+(.74*(400-V))))
    abut=band(X,10592,10657,9)*band(V,404,518,19)
    H=H+abut*(np.maximum(0,503-V)*.26-H)
    H-=band(X,10591,10627,11)*band(V,357,525,32)*np.maximum(0,H-np.maximum(0,503.-V)*.32)
    quay=band(X,10303,10348,16)*band(V,460,520,16)
    H=H+quay*(np.maximum(0,505-V)*.27-H)
    # A low landing for the lakeside houses and fishing grounds.
    landing=band(X,2610,2766,22)*band(V,400,463,10)
    H+=landing*(np.maximum(0,451-V)*.29-H)
    # The initial broad profiles run through a few moorings. Cut the bed
    # continuously in projected coordinates, including both sides of tile seams.
    for x1,x2,row in [(2240,2377,541),(10701,10805,533),(9701,9747,553),
                      (8400,8478,510),(6780,6860,403),(860,918,526),
                      (8490,8590,544),(1379,1451,405)]:
        if x2<u[0] or x1>u[-1]:continue
        # Keep the far shore. A steep wall here would bury the hull on a side view.
        cut=band(X,x1-26,x2+26,26)*band(V,row-60,row+50,32)
        H+=cut*(np.minimum(H,np.maximum(0,row-9-V)*.34)-H)
    # Placement of non-mountain scenery stays in the original coordinate frame.
    np.save('checks/land%02d.npy'%i,H[24:604,24:408].astype('f4'))
    from summits import lower_support
    H=lower_support(H,X,V)
    # Low spatial frequencies for robust covariance near occluding contours.
    # Never estimate an ellipsoid tangent through a depth discontinuity.
    def slope(a,axis):
        d0=a-np.roll(a,1,axis);d1=np.roll(a,-1,axis)-a
        return np.where(np.abs(d0-d1)<1.5,.5*(d0+d1),np.where(np.abs(d0)<np.abs(d1),d0,d1))
    grady,gradx=slope(H,0),slope(H,1)
    def differential(x,y):
        return sample(gradx,x,y).clip(-1.6,1.6),sample(grady,x,y).clip(-1.35,.58)
    def front(step,mode,choose):
        v0=0
        xx,yy=np.meshgrid(np.arange(x0+step/2,x0+384,step),np.arange(v0+step/2,580,step))
        sel=choose(xx,yy)
        x=xx[sel]+rng.uniform(-.10,.10,sel.sum())*step
        y=yy[sel]+rng.uniform(-.10,.10,sel.sum())*step
        h=sample(H,x,y,0)
        dx,dy=differential(x,y)
        h+=np.maximum(-h,(x-np.rint(x))*dx+(y-np.rint(y))*dy)
        rgb=pigment_sample(x,y,step)
        if step<=1:
            detail=sample(ink,x,y)
            rgb+=detail[:,None]*.108
        p=points(x,y,h)
        du=np.stack([np.ones_like(x),dx/cos,dx/sin],1)
        dv=np.stack([np.zeros_like(x),dy/cos,(1+dy)/sin],1)
        # Water behind the central pavilion is sampled separately.
        hole=(x>10317)&(x<10605)&(y>438)&(y<499)&(h<1)
        boat=((x-10545)/28)**2+((y-508)/5.6)**2<1.24
        boat|=((x-10584)/22)**2+((y-516)/5.2)**2<1.42
        boat|=(x>10587)&(x<10595)&(y>496)&(y<516)
        hole|=boat
        hole|=(x>7877)&(x<7934)&(y>515)&(y<535)
        hole|=(x>7945)&(x<7980)&(y>532)&(y<542)
        hole|=(x>7971)&(x<8012)&(y>509)&(y<524)
        rgb[hole]=tint(10366+np.mod(x[hole],78),508+np.mod(y[hole],19))
        # Where physical roofs and trees now stand, remove the doubled black
        # outlines from the ground. Preserve pale exposed shore and rock.
        mask=np.maximum(band(x,13366,13576,16)*band(y,399,456,10),band(x,2624,2746,16)*band(y,409,446,6))
        soil=np.array([104,98,60])+np.sin(x*.18+y*.1)[:,None]*4
        rgb+=((mask*.76)[:,None])*(soil-rgb)
        strip=band(x,10599,10632,10)*band(y,444,500,10)
        rgb+=strip[:,None]*(np.array([89,100,71])-rgb)*.82
        a=np.where((x<682)|(x>14244),.96,.99)
        return surface(p,du,dv,rgb,step,a,mid)
    coast=gaussian_filter(((H>0.1)&(V>207)).astype(float),2)
    hf=np.abs(ink)
    # Finer on ink lines, especially at the small houses, boats and trees.
    score=maximum_filter(gaussian_filter(hf,.6),size=3)
    def quality(x,y):
        xx=np.floor(x/2)*2+1; yy=np.floor(y/2)*2+1
        s=sample(score,xx,yy,0)
        land=sample(coast,xx,yy,0)
        return np.where((s>12.8)|((s>6.)&(yy>385)&(land>.25)),2,np.where((land>.01)|(s>5),1,0))
    for k,step in enumerate([2.,1.,.5]):
        parts.append(front(step,k,lambda x,y:quality(x,y)==k))
    low=[front(4,0,lambda x,y:np.ones_like(x,dtype=bool))]
    backs=[]
    from relief import terrain
    dense,coarse=terrain(x0,H,hull,tint,rng,mid,sin,cos,surface)
    detail=save('rock%02d'%i,dense) if len(dense) else 0
    reduced=save('distant%02d'%i,coarse) if len(coarse) else 0
    # Behind summits fill the missing portion of the ochre atmosphere.
    sx,sv=np.meshgrid(np.arange(x0+2,x0+384,4),np.arange(-185,218,4))
    sel=(sv<3)|(sample(H-hull,sx,sv)>1.8)
    x=sx[sel];y=sv[sel]
    h=(205-y)*.82-6
    hue=tint(12164+np.mod(x,305),np.maximum(0,y))
    hue=.65*hue+.35*np.array([163,135,83])
    backs.append(packed(points(x,y,h),np.tile([3.4,3.9,2.0],(len(x),1)),hue,.92,np.broadcast_to(np.eye(3),(len(x),3,3)),mid))
    # Supporting water under the islands, and beyond the foreground; recede into haze.
    gx,gy=np.meshgrid(np.arange(x0+2.5,x0+384,5),np.arange(210,1020,2.5))
    keep=(gy>=578)|(sample(H,gx,gy)>.01)
    x=gx[keep]; y=gy[keep]
    rgb=tint(12110+np.mod(x,252),438+np.mod(y,82))*.42+[48,49,33]
    rgb+=np.sin(y*.36+np.cos(x*.07))[:,None]*1.5
    fade=np.clip((1015-y)/225,.01,1)
    water=packed(points(x,y,np.zeros_like(x)-1.6),np.tile([4.7,.58,5.1],(len(x),1)),rgb,.94*fade,np.broadcast_to(np.eye(3),(len(x),3,3)),mid)
    backs.append(water)
    bg=np.concatenate(backs)
    a=save('near%02d'%i,np.concatenate(parts))
    b=save('far%02d'%i,np.concatenate(low))
    c=save('flank%02d'%i,bg)
    print(i,a,b,c,detail,reduced,flush=True)
    return [a,b,c,detail,reduced]
if __name__=='__main__':
    out.mkdir(exist_ok=True)
    Path('checks').mkdir(exist_ok=True)
    if not Path('reference/colors.npy').exists():
        np.save('reference/colors.npy',np.asarray(Image.open('reference/scroll.jpg').convert('RGB')))
    with ProcessPoolExecutor(4) as pool:
        res=list(pool.map(fit,list(map(int,sys.argv[1:])) or range(36)))
    if len(res)==36:
        (out/'atlas.json').write_text(json.dumps(res))
        print(np.sum(res,axis=0))
        from floorplan import navigation_grid
        navigation_grid()
