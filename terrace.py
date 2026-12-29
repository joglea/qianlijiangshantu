"""Fit the navigable relief to surveyed object footprints. Canonical views stay unchanged."""
from contact import *
from ledge import bank,smooth
from shore_detail import frame,MAGIC
from bake import packed
from functools import lru_cache
out=Path('checks/v8')
out.mkdir(parents=True,exist_ok=True)
# Additional run-out for the double-layered walled coves, measured in the
# local coordinate system. Only these twelve anchors need the larger bounds.
coves={
 'T-0147-03':(43,95),'T-0345-01':(40,99),'K-0458':(58,128),
 'H-0807-02':(30,82),'H-0807-03':(30,82),'T-0955-01':(40,81),
 'T-0644-05':(30,86),'T-0644-06':(35,86),
 'T-0306-13':(50,130),'T-0306-14':(47,123),'T-0306-15':(45,118),'T-0306-16':(48,118)}
def apply_patch(buf,file):
    payload=gzip.decompress(file.read_bytes())
    tag,n,d,a=map(int,np.frombuffer(payload,'<u4',4))
    assert tag==MAGIC and n==len(buf)
    ids=np.frombuffer(payload,'<u4',d,16)
    assert np.all(ids[1:]>ids[:-1]) and ids[-1]<n
    add=np.frombuffer(payload,'u1',a*16,16+4*d).reshape(16,-1).T
    assert add[:,12:15].min()>0
    return np.concatenate([np.delete(buf,ids,axis=0),add])
def plain(key):
    if key.startswith('shore'):
        b=bank(int(key[-2:]))
        if key=='shore34':b=apply_patch(b,atlas/'ledge34.gsz')
        return b
    return np.frombuffer(gzip.decompress((atlas/(key+'.gsp')).read_bytes()),'u1').reshape(16,-1).T
def points(buf,org):
    return np.ascontiguousarray(buf[:,4:10]).view('<f2').astype('f4')+np.asarray(org,dtype='f4')
def root(o):
    if 'seat' in o:
        x,v=position(o);h=o['seat']['h']
        return np.array([x,h/cos,(v-400+h)/sin])
    x,y,z=o['world'];w,h,d=o['model']['size']
    return np.array([x,max(.12,y-h*(.38 if o['type']=='K' else .36)),z])
def getmarks():
    active=read('v7-blocked.json')
    # Adjacent plots affected by regrading of K-0207 and H-0306.
    active.update({'K-0207-08':None,'H-0306-05':None})
    items=read('public/register/items.json')['items']
    anchors=[];marks=[]
    for o in items:
        if 'seat' in o:
            p=root(o);anchors.append(p)
            if 'tie' in o['seat']:anchors.append(p+o['seat']['tie'])
        if o['id'] not in active:continue
        w,h,d=o['model']['size'];r=root(o)
        x,y,z=r;uid=o['id']
        pad={'K':.385,'H':.45,'T':.34}[uid[0]]
        # Allow for leaning stems without moving the original foot.
        a=max(2.5,pad*w+abs(o['world'][0]-x)+1.1)
        b=max(2.5,pad*d+abs(o['world'][2]-z)+1.1)
        marks.append((uid,x,y,z,a,b,h))
    return marks,np.array(anchors)
def field(P,marks,kd,ledger=None,key=None):
    # Concave section round each plinth. The upward relief is unmodified
    # below the support, eases into the side slopes and opens to the valley.
    changed=np.zeros(len(P))
    X,Y,Z=P.T
    for uid,x,y,z,a,b,h in marks:
        reach,limit=coves.get(uid,(min(60,max(16,1.91*h)),max(53.,2.7*h)))
        dx=X-x;dz=Z-z
        i=np.flatnonzero((abs(dx)<a+reach)&(abs(dz)<b+reach)&(Y>y+.15))
        if not len(i):continue
        u=dx[i];v=dz[i]
        side=np.maximum(abs(u)-a,0)
        back=np.maximum(abs(v)-b,0)
        run=np.hypot(side,back)
        radial=np.hypot(u/a,v/b)
        slope=.535+.44*np.clip((-v+abs(u)*.51)/(a+b),0,1)
        shelf=y+.25+.08*np.minimum(radial,1.)**2+slope*run*(1.-np.exp(-run*.37))
        distance=run*(1+.35*np.clip((-v+abs(u)*.5)/(a+b),0,1))
        fade=smooth((reach-distance)/(.6*reach))
        # Keep upper ridges overhead. The built-in navigation map remains
        # conservative, probes still have to see through the real terrain.
        fade*=smooth((limit-(Y[i]-y))/max(13.,.84*h))
        push=np.maximum(Y[i]-shelf,0)*fade
        if ledger is not None and (push>.04).any():
            ledger[uid][key]=[int((push>.04).sum()),round(float(push.max()),3)]
        changed[i]=np.maximum(changed[i],push)
    # Bind neighbouring roots (including ones outside this batch). Only
    # preserve their small contact area and never lift an existing slope.
    i=np.flatnonzero(changed>.001)
    if len(i):
        radius=3.04
        # A line of trees on a higher, overlapping shelf should hold up
        # one continuous earth bank instead of isolated narrow pedestals.
        dist=kd.query(P[i],distance_upper_bound=14.)[0]
        band=np.full(len(i),radius)
        for cx,cz,r,w in [(10817,296,32,13),(5930,317,23,10),(4862,159,21,8)]:
            band+=(w-radius)*smooth(2-np.hypot(X[i]-cx,Z[i]-cz)/r)
        changed[i]*=smooth((dist-.79)/(band-.79))
    return changed
def entries():
    for i in range(36):
        for k in ('shore','rock','flank'):
            yield k+f'{i:02}',[768+i*384,100,0],192
    for m in read('peaks.json').values():
        for prefix in ['peak','ridge']:
            yield prefix+m['key'][4:],m['origin'],m['size'][0]/2+abs(m['center'][0]-m['origin'][0])+5
def alcove(p,kd,places):
    # Leave a continuous undercut between two vertical strata. At the
    # intervening elevations slide the slope behind the roof / crown.
    zmove=np.zeros(len(p))
    for x,y,z,w,h,depth in places:
        dx,dy,dz=(p-[x,y,z]).T
        choose=(np.abs(dx)<w*2)&(dy>0)&(dy<h+5)&(dz> -depth-1)&(dz<depth*3+10)
        idx=np.flatnonzero(choose)
        if not len(idx):continue
        t=dy[idx]
        run=smooth(2.-np.abs(dx[idx])/w)*smooth(t/2.4)*smooth((h+5.-t)/5.)
        run*=smooth((depth*3.+10-dz[idx])/(depth*1.7+7.))
        dist=kd.query(p[idx],distance_upper_bound=3.)[0]
        zmove[idx]=np.maximum(zmove[idx],np.maximum(dz[idx]+depth,0)*run*smooth((dist-.91)/1.94))
    return zmove
def create():
    marks,anchors=getmarks()
    kd=cKDTree(anchors)
    report=defaultdict(dict);patches={}
    for key,org,radius in entries():
        near=[o for o in marks if abs(o[1]-org[0])<radius+130]
        if not near:continue
        buf=plain(key)
        p=points(buf,org)
        drops=field(p,near,kd,report,key)
        sections={'shore17':[(7168.4,105.8,344.2,8,14.9,6.8)],
                  'shore26':[(10927,64.55,145.35,14,8.2,8.5)]}.get(key,[])
        if sections:
            interim=p.copy();interim[:,1]-=drops
            sel=np.flatnonzero((drops>.016)|(alcove(interim,kd,sections)>.016)).astype('<u4')
        else:sel=np.flatnonzero(drops>.016).astype('<u4')
        if not len(sel):continue
        # Transform the anisotropic covariance with the local deformation.
        # Split long foreshortened/expanded strokes, using the same pigment.
        src=buf[sel]
        q=p[sel].astype(float)
        shift=field(q,near,kd)
        tangents=frame(src)*np.exp((src[:,12:15].astype(float)-1)*21/254-12)[:,None,:]
        for j in range(3):
            delta=tangents[:,:,j].copy()*.65
            deriv=(field(q+delta,near,kd)-field(q-delta,near,kd))/1.3
            tangents[:,1,j]-=deriv
        q[:,1]-=shift
        for j in range(3):
            if not sections:break
            delta=tangents[:,:,j].copy()*.65
            tangents[:,2,j]-=(alcove(q+delta,kd,sections)-alcove(q-delta,kd,sections))/1.3
        if sections:q[:,2]-=alcove(q,kd,sections)
        U,S,V=np.linalg.svd(tangents)
        U[:, :, 2]*=np.sign(np.linalg.det(U))[:,None]
        S[:,0]=np.clip(S[:,0],.15,7.8)
        S[:,1]=np.clip(S[:,1],.135,1.9)
        S[:,2]=np.clip(S[:,2],.095,.51)
        n=np.ceil(S[:,0]/1.16).clip(1,7).astype(int)
        index=np.repeat(np.arange(len(n)),n)
        t=(np.arange(len(index))-np.repeat(n.cumsum()-n,n)+.5)/n[index]-.5
        centers=q[index]+U[index,:,0]*(t*S[index,0]*1.96)[:,None]
        S[:,0]*=np.where(n==1,1,1.34/n)
        color=src[index,:3].astype(float)
        # Fine pigment variation and a light occlusion wash near the plinth.
        color*=1-.057*np.tanh(shift[index,None]*.15)
        child=packed(centers-org+[0,100,0],S[index],color,src[index,3]/255.,U[index],0)
        header=np.array([MAGIC,len(buf),len(sel),len(child)],'<u4')
        data=header.tobytes()+sel.tobytes()+child.T.copy().tobytes()
        target=atlas/('fit-'+key+'.gsz')
        target.write_bytes(gzip.compress(data,compresslevel=4,mtime=0))
        patches[key]=[len(sel),len(child),target.stat().st_size]
    Path('terraces.json').write_text(json.dumps(patches,indent=1))
    for path in atlas.glob('fit-*.gsz'):
        if path.stem[4:] not in patches:path.unlink()
    (out/'earth.json').write_text(json.dumps(report,indent=1))
    print(len(report),len(patches),np.sum(list(patches.values()),axis=0))
@lru_cache(1)
def manifest():return read('terraces.json')
def installed(key):
    buf=plain(key)
    if key not in manifest():return buf
    return apply_patch(buf,atlas/('fit-'+key+'.gsz'))
if __name__=='__main__':create()
