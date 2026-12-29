"""Re-loft the overhanging strip at T-0147 in the navigation LOD only."""
from contact import atlas,projections,sin,cos,position,read,xyz
from bake import points,surface
from pathlib import Path
from scipy.interpolate import LinearNDInterpolator
from scipy.ndimage import map_coordinates,gaussian_filter
from scipy.spatial import cKDTree
import gzip,json,numpy as np
mid=13824
def bank(index=34):
    raw=np.frombuffer(gzip.decompress((atlas/f'near{index:02}.gsp').read_bytes()),'u1').reshape(16,-1).T
    patch=gzip.decompress((atlas/f'shore{index:02}.gsz').read_bytes())
    m,n,count,total=np.frombuffer(patch,'<u4',4)
    drop=np.frombuffer(patch,'<u4',count,16)
    new=np.frombuffer(patch,'u1',16*int(total),16+4*int(count)).reshape(16,-1).T
    return np.concatenate([np.delete(raw,drop,axis=0),new])
def pos(a):
    return np.ascontiguousarray(a[:,4:10]).view('<f2').astype(float)+[mid,100,0]
def smooth(x):
    t=x.clip(0,1)
    return t*t*(3-2*t)
def rectify(x,v,h):
    # Ease the slope to the two measured break lines. Avoid the upper and
    # lower roots at (13827,455) and (13824,465). Same projected coordinates.
    dx=smooth((x-13794)/10)*smooth((13827-x)/5)
    transition=dx*smooth((v-434)/11)*smooth((469-v)/5)
    transition*=smooth((np.hypot(x-13823.9,v-465.1)-1.45)/2.4)
    cap=105.6+.55*(465-v)+np.sin((x-13801)*.53+(v-460)*.17)*.51
    return h-transition*np.maximum(h-cap,0)
def build():
    from shore_detail import MAGIC,mask_for
    base=bank();p=pos(base);u=projections(p)
    a=13793;b=13829;c=433;d=471
    def box(uv,extra):
        x,v=uv.T
        return (x>=a-extra)&(x<b+extra)&(v>=c-extra)&(v<d+extra)
    ids=np.flatnonzero(box(u,0)).astype('<u4')
    g=xyz('near34',[mid,100,0]);uv=projections(g);mask=box(uv,6)
    interp=LinearNDInterpolator(uv[mask],g[mask,1]*cos)
    def gen(x,v):return points(x,v,rectify(x,v,interp(x,v)))
    # Sample in native scroll space and diagonalize the new tangent metric.
    step=.25
    x,v=np.meshgrid(np.arange(a+step/2,b,step),np.arange(c+step/2,d,step))
    x=x.flatten();v=v.flatten()
    new=gen(x,v)
    uaxis=(gen(x+.19,v)-gen(x-.19,v))/.38
    vaxis=(gen(x,v+.19)-gen(x,v-.19))/.38
    start=int(a/.3625)-66
    img=np.load('reference/colors.npy',mmap_mode='r')[:,start:start+240].astype('f4')
    objects=[o for o in read('public/register/items.json')['items'] if o['scope']=='单件' and o['type']=='T' and o['confidence']=='可辨']
    ink,_=mask_for(objects,start,240)
    def sample(plane):return map_coordinates(plane,[v/.3625-.5,x/.3625-start-.5],order=1)
    tone=np.stack([sample(gaussian_filter(f,.63)) for f in img.transpose(2,0,1)],axis=1)
    average=np.stack([sample(gaussian_filter(f,6)) for f in img.transpose(2,0,1)],axis=1)
    original=base[cKDTree(u).query(np.c_[x,v])[1],:3].astype(float)
    mix=smooth(np.minimum.reduce([x-a,b-x,v-c,d-v])/2)[:,None]
    weight=sample(ink)[:,None]
    rgb=original+mix*(.65*(tone-original)+.93*weight*(average-tone))
    fine=surface(new,uaxis,vaxis,rgb,step,.99,mid,.41)
    out=np.concatenate([np.delete(base,ids,axis=0),fine])
    actual=pos(out)
    tree=cKDTree(actual)
    checks={}
    for o in objects:
        if o.get('seat',{}).get('source')!='near34':continue
        rx,rv=position(o)
        if not box(np.array([[rx,rv]]),3)[0]:continue
        root=points(rx,rv,o['seat']['h'])
        checks[o['id']]=round(float(tree.query(root)[0]),4)
        assert checks[o['id']]<1,(o['id'],checks[o['id']])
    error=np.abs(projections(pos(fine))-np.c_[x,v]).max()
    assert error<.09
    report=dict(replaced=len(ids),added=len(fine),nearbyRoots=checks,maxUV=float(error),passed=True)
    header=np.array([MAGIC,len(base),len(ids),len(fine)],dtype='<u4')
    path=atlas/'ledge34.gsz'
    path.write_bytes(gzip.compress(header.tobytes()+ids.tobytes()+fine.T.copy().tobytes(),compresslevel=5,mtime=0))
    print(report)
    Path('checks/v7/ledge.json').write_text(json.dumps(report,indent=1))
def installed():
    p=bank()
    patch=gzip.decompress((atlas/'ledge34.gsz').read_bytes())
    magic,n,count,added=map(int,np.frombuffer(patch,'<u4',4))
    assert n==len(p) and magic==0x31474b42
    ids=np.frombuffer(patch,'<u4',count,16)
    fine=np.frombuffer(patch,'u1',added*16,16+4*count).reshape(16,-1).T
    return pos(np.concatenate([np.delete(p,ids,axis=0),fine])).astype('f4')
if __name__=='__main__':build()
