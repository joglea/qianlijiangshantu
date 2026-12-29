"""Fine 3D Gaussian replacement ranges for banks seen in free flight.
No scene texture is used. Keep the original orthographic registration untouched.
File layout after gzip: 4 little-endian uint32s (magic, base count, removed count,
child count), sorted uint32 parent IDs, then 16 byte planes of PackedSplats.
"""
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import gzip,json
import numpy as np
from scipy.ndimage import gaussian_filter,map_coordinates
from scipy.spatial.transform import Rotation
from contact import sin,cos,read,projections,atlas
MAGIC=0x31474b42
def frame(a):
    xy=a[:,10:12].astype(float)/127.5-1
    z=1-np.abs(xy).sum(1)
    uv=np.where(z[:,None]<0,(1-np.abs(xy[:,::-1]))*np.where(xy<0,-1,1),xy)
    axis=np.column_stack([uv,z])
    vec=axis*(a[:,15]*np.pi/255/np.linalg.norm(axis,axis=1))[:,None]
    return Rotation.from_rotvec(vec).as_matrix()
def mask_for(objects,start,width):
    # Work at native pixel locations. Protect buildings, boats, pillars, boles
    # and crowns from becoming a second, tilted representation in the ground.
    ink=np.zeros((1600,width),dtype='f4')
    halo=ink.copy()
    for o in objects:
        x,y,w,h=o['box'];x-=start
        if x>=width+60 or x+w<=-60:continue
        lo=max(x-58,0);hi=min(width,x+w+58)
        top=max(y-50,0);bottom=min(y+h+63,1600)
        if hi<=lo:continue
        yy,xx=np.ogrid[top:bottom,lo:hi]
        t=(yy-y)/h
        if o['type']=='T':
            a,b,l=o.get('stem',[x+start+w*.5,y+h,0])
            center=a-start+(b-yy)*l/h
            stem=np.abs(xx-center)/max(2.4,h*.056)
            crown=np.hypot((xx-center)/max(6,.42*w),(t-.30)/.36)
            weight=np.maximum(np.clip(1.75-1.35*stem,0,1)*((t<1.02)&(t>.19)),np.clip(1.29-1.06*crown,0,.73))
        elif o['type']=='K':weight=0.
        else:
            weight=np.clip((.55-np.maximum(abs(t-.5),abs((xx-x)/w-.5)))*6,0,1)
            if o['type']=='Q':weight*=.48
        ink[top:bottom,lo:hi]=np.maximum(ink[top:bottom,lo:hi],weight)
        distance=np.hypot(np.maximum(abs(xx-x-w*.5)-w*.5,0),np.maximum(abs(yy-y-h*.5)-h*.5,0))
        halo[top:bottom,lo:hi]=np.maximum(halo[top:bottom,lo:hi],np.clip((40-distance)/24,0,1))
    return ink,halo

def bake(i):
    origins=np.array([768+384*i,100,0.])
    key=f'near{i:02}'
    raw=np.frombuffer(gzip.decompress((atlas/(key+'.gsp')).read_bytes()),'u1').reshape(16,-1).T
    pos=np.ascontiguousarray(raw[:,4:10]).view('<f2').astype(float)+origins
    uv=projections(pos)/.3625
    img=np.load('reference/colors.npy',mmap_mode='r')
    start=max(0,int((origins[0]-192)/.3625)-64);end=min(39974,int((origins[0]+192)/.3625)+65)
    objects=[o for o in read('public/register/items.json')['items'] if o['scope']=='单件' and o['type'] in 'THBKQP' and o['confidence']=='可辨']
    ink,halo=mask_for(objects,start,end-start)
    def sample(plane,uv):
        return map_coordinates(plane,[uv[:,1]-.5,uv[:,0]-.5-start],order=1,mode='nearest')
    reach=sample(halo,uv)
    scale=np.exp((raw[:,12:15].astype(float)-1)*21/254-12)
    major=scale.argmax(1);sigma=scale.max(1)
    # Deterministic thinning in the transition. Prioritise the worst tangents,
    # then the marks nearest a measured shoreline detail.
    s=(sigma>.42)&(reach>0)
    rank=reach*(.68+np.minimum(sigma,1.55))+.17*np.random.default_rng(903+i).random(len(s))
    ids=np.flatnonzero(s)
    if len(ids)>65536:
        ids=np.sort(ids[np.argpartition(rank[ids],-65536)[-65536:]])
    ids=ids.astype('<u4')
    m=major[ids];j=np.arange(len(ids))
    R=frame(raw[ids])
    E=R[j,:,m]
    big=sigma[ids]>.89
    times=np.where(big,3,2)
    selected=np.repeat(j,times)
    q=ids[selected]
    ordinals=np.arange(len(selected))-np.repeat(times.cumsum()-times,times)
    factor=(ordinals-(times[selected]-1)/2)*np.where(big[selected],.965,1.19)
    P=pos[q]+(factor*sigma[q])[:,None]*E[selected]
    src=img[:,start:end].astype('f4')
    probe=projections(P)/.3625
    inkWeight=sample(ink,probe)
    # Recover local pigment from the actual position of each new Gaussian.
    # Broad colour stays attached to the host surface. Avoid projecting the
    # original black trunk or white sail straight onto the terrain underneath.
    tone=[];fine=[];base=[]
    for chan in np.moveaxis(src,2,0):
        tone.append(sample(gaussian_filter(chan,.65),probe))
        fine.append(sample(gaussian_filter(chan,1.95),probe))
        base.append(sample(gaussian_filter(chan,6.1),probe))
    tone,fine,base=map(np.column_stack,(tone,fine,base))
    rgb=raw[q,:3].astype(float)
    blend=reach[q,None]
    focus=inkWeight[:,None]
    wash=np.clip((pos[q,1:2]-1.1)*.34,0,1)
    high=(tone-fine).clip(-22,22)
    res=rgb+blend*(1-focus)*(.73*high+.40*(fine-rgb).clip(-28,28))*wash
    res+=focus*blend*(base-rgb).clip(-44,54)*(.42+.19*wash)
    # Light fibre variation from the original river instead of duplicating
    # the painted craft or nets removed by the initial bake.
    res+=(1-wash)*blend*high.clip(-7,7)*.57*(1-focus)
    a=raw[q].copy()
    a[:,:3]=np.rint(res).clip(0,255)
    a[:,4:10]=np.ascontiguousarray(P-origins,dtype='<f2').view('u1')
    v=np.arange(len(q));m=m[selected]
    a[v,12+m]=np.clip(a[v,12+m].astype(int)-np.where(big[selected],8,5),1,255)
    # Require all new positions to stay finite and their centroid at the parent.
    check=np.ascontiguousarray(a[:,4:10]).view('<f2').astype(float)+origins
    assert np.all(np.isfinite(check)) and np.all(a[:,12:15]>0)
    if len(ids):
        delta=np.abs(np.add.reduceat(check,times.cumsum()-times,axis=0)/times[:,None]-pos[ids])
        assert delta.max()<.26
    header=np.asarray([MAGIC,len(raw),len(ids),len(a)],dtype='<u4')
    output=header.tobytes()+ids.tobytes()+np.ascontiguousarray(a.T).tobytes()
    path=atlas/f'shore{i:02}.gsz'
    path.write_bytes(gzip.compress(output,compresslevel=4,mtime=0))
    return dict(tile=i,base=len(raw),parents=len(ids),children=len(q),guarded=int((inkWeight>.34).sum()),bytes=path.stat().st_size)
def build():
    with ProcessPoolExecutor(4) as pool:
        result=list(pool.map(bake,range(36)))
    report={k:sum(t[k] for t in result) for k in ('base','parents','children','guarded','bytes')}
    print(report)
    report['tiles']=result
    Path('checks/v7').mkdir(exist_ok=True,parents=True)
    Path('checks/v7/shore.json').write_text(json.dumps(report,indent=1))
if __name__=='__main__':build()
