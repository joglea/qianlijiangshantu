"""Join exposed meeting lines with small local stone shelves. Place sparse
atmospheric lobes in actual concave ground, not in front of the lens."""
from pathlib import Path
import gzip,json
import numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter,maximum_filter, map_coordinates
from bake import save, packed, surface, unit,cos
from brushwork import axisframe
from functools import lru_cache
root=Path("public/atlas")
dest=Path("checks/v11")
dest.mkdir(exist_ok=True,parents=True)
peaks=json.loads(Path("peaks.json").read_text())
items=json.loads(Path("public/register/items.json").read_text(encoding='utf8'))['items']
anchors=cKDTree([o['world'] for o in items if o.get('type') in 'HTKQPB' and o.get('model')])
G=np.frombuffer(gzip.decompress((root/'ground.gsz').read_bytes()),'<u2').reshape(356,-1).astype('f4')/32.
def floor(x,z,a=G):
    return map_coordinates(a,[(z+800)/4,(x-576)/4],order=1,mode='nearest')
def outcrop(xyz,colour,seed,aspect):
    # Small rib terraces, widening at the base with ink at their lips.
    # All juts are kept below the conservative navigation ceiling.
    rng=np.random.default_rng(7011+seed)
    cnt=len(xyz)
    u,t=np.meshgrid(np.linspace(-1,1,13),np.linspace(0,1,12))
    u=u[None]; t=t[None]
    jitter=lambda a,b:rng.uniform(a,b,(cnt,1,1))
    size=jitter(.72,1.32)
    phi=aspect[:,None,None]+jitter(-.49,.49)
    theta=jitter(0,6.28)
    rock=np.sin(u*5+t*1.4+theta)+.5*np.sin(10*u-3.1*t+theta*.86)
    a=5.2*size*u*(.59+.45*t)+t*jitter(-1.3,1.3)
    b=size*(-1.9+7.84*t+.95*np.sin(np.pi*t)+.40*rock)*(1.-.42*u*u)
    x=xyz[:,None,None,0]+a*np.cos(phi)+b*np.sin(phi)
    z=xyz[:,None,None,2]+a*np.sin(phi)-b*np.cos(phi)
    y=xyz[:,None,None,1]+size*((1.-.87*u*u)*(4.75-5.51*t+.94*rock)-2.56*t**1.52+.38*np.sin(7*t+theta))
    y=np.minimum(y,floor(x,z)-.23)
    p=np.stack((x,y,z),3)
    dv,du=np.gradient(p,axis=(1,2))
    n=unit(np.cross(du,dv))
    glow=n@np.array([-.28,.73,-.42])
    ink=np.exp(-22.*np.sin(5.9*t+.29*rock+.37*u)**2)
    tint=colour[:,None,None,:]*(.93+.124*glow+.051*rock-.188*ink)[...,None]
    tint+=rng.normal(0,2.95,y.shape)[...,None]
    speed=np.maximum(np.linalg.norm(du,axis=-1),np.linalg.norm(dv,axis=-1))
    ok=(speed<1.98)&(y>2.5)&(np.linalg.norm(np.cross(du,dv),axis=-1)>.014)
    fade=np.clip((1.-.91*abs(u))*(1.-.46*t**4),.04,1)
    return p[ok],du[ok],dv[ok],tint[ok],np.broadcast_to(.965*fade,ok.shape)[ok]
@lru_cache(10)
def layer(name,org):
    a=np.frombuffer(gzip.decompress((root/(name+'.gsp')).read_bytes()),'u1').reshape(16,-1).T
    return np.ascontiguousarray(a[:,4:10]).view('<f2').astype('f4')+np.array(org,dtype='f4'),a[:,:3].copy()
@lru_cache(5)
def terrain(i):
    x=768+384*i
    p,c=layer('rock%02d'%i,(x,100.,0.))
    return cKDTree(p),p,c
def find(k,m):
    p,c=layer(m['key'],tuple(m['origin']))
    # Sample only the reverse shell, excluding lines, underside and plants.
    cand=np.arange(m['front'],m['shell'],4)
    p,c=p[cand],c[cand]
    x,y,z=p.T
    top=m['crest'][1]
    sel=(y>4.)&(y<top-.18*m['size'][1])&(floor(x,z)>y-.3)
    p,c=p[sel],c[sel]
    if len(p)==0:return None
    dist=np.full(len(p),np.inf);match=np.zeros_like(p);dye=np.zeros_like(p)
    def consider(tree,q,col,mask):
        if not len(q) or not np.any(mask):return
        loc=np.flatnonzero(mask)
        d,j=tree.query(p[loc],distance_upper_bound=2.9)
        better=d<dist[loc]
        idx=loc[better]
        dist[idx]=d[better]
        match[idx]=q[j[better]];dye[idx]=col[j[better]]
    for i in range(36):
        mask=abs(p[:,0]-768-384*i)<195
        if np.any(mask):consider(*terrain(i),mask)
    # An overlapping navigation envelope often sits 30-90 units above
    # the actual rock contact. Retain these measured rock intersections.
    rockHit=dist<2.85
    # Also meet other nearby summit shells. Never bridge an open valley.
    for name,r in peaks.items():
        if name==k:continue
        delta=np.abs(np.asarray(m['center'])-r['center'])
        if np.any(delta>(np.array(m['size'])+r['size'])*.5+3):continue
        mask=(np.abs(p-np.array(r['center']))<np.asarray(r['size'])*.5+3).all(1)
        if not mask.any():continue
        q,col=layer(r['key'],tuple(r['origin']))
        q=q[:r['shell']:4];col=col[:r['shell']:4]
        near=(np.abs(q-np.array(m['center']))<np.asarray(m['size'])*.5+3).all(1)
        if near.any():consider(cKDTree(q[near]),q[near],col[near],mask)
    idx=np.flatnonzero((dist<2.85)&(rockHit|(floor(p[:,0],p[:,2])-p[:,1]<15)))
    if not len(idx):return None
    g=(p[idx]+match[idx])*.5
    safe=(anchors.query(g,distance_upper_bound=9.5)[0]>=9.5)
    idx=idx[safe];g=g[safe]
    if not len(g):return None
    rng=np.random.default_rng(11011+int(k))
    # Keep breaks between shelves rather than forming a continuous border.
    groups=np.floor(g/np.array([6.3,4.4,6.3])).astype(int)
    _,first=np.unique(groups,axis=0,return_index=True)
    first=first[rng.random(len(first))<.82]
    if not len(first):first=np.array([0])
    limit=int(np.clip(m['size'][1]*1.17,42,290))
    if len(first)>limit:first=rng.choice(first,limit,replace=False)
    pos=g[first];ix=idx[first]
    rgb=.29*c[ix]+.42*dye[ix]+.29*np.array(m['craft']['mineral'][1])
    # Fit local tangent planes through nearby shell samples. Orient each
    # broken lip out of the hillside and let the inside end run into it.
    local=p[cKDTree(p).query(p[ix],k=min(22,len(p)))[1].reshape(len(ix),-1)]
    local=local-local.mean(axis=1,keepdims=True)
    N=np.linalg.eigh(local.transpose(0,2,1)@local)[1][:,:,0]
    norm=N*np.where(N[:,2:3]>0,-1,1)
    return pos,rgb,dist[ix],np.arctan2(norm[:,0],-norm[:,2])
def talus(name,m):
    # Some high foundations overlap in plan while a side view exposes a
    # portion of the closed underside. Join the observed 3D toe to the
    # valley with short, interlocking outcrops instead of a vertical drop.
    from peaks import loft,profiles
    from mountain_form import remodel
    base,bottom,height=loft(name)
    P,_,_=remodel(base,height,profiles[name],name)
    phase=int(name)*.743
    rows=30
    t=np.linspace(0,1,rows)[:,None]
    x,y,z=P[0].T
    u=np.linspace(0,1,len(x))[None,:]
    tall=np.clip((y-5)/28.,0,1)
    head=P[max(1,int(height*.066))]
    run=np.clip((P[height,:,2]-z)*.22,4.,37.)
    amp=np.minimum(1.,(head[:,1]-y)/3.).clip(0.,1.)*tall
    high=np.clip((floor(x,z)-y+5.)/8.,0,1.)
    wave=np.sin(.15*x+phase)+.55*np.sin(.39*x-phase*.38)+.21*np.cos(.89*x+phase)
    depth=t*run*amp*(.74+.15*wave)
    X=x+depth*.15*np.sin(13*u+t+phase)+.21*np.sin(.35*x+11*t)
    Z=z-depth+(1.-t)**4*(head[:,2]-z)*.76
    ribs=np.sin(.27*X+.067*Z+1.66*np.sin(.16*X+phase))
    rock=np.sin(X*.71+.29*Z+.72*ribs)
    valley=np.cos(1.51*t+wave*1.36+.39*ribs)
    ribbed=1.4*rock+.91*np.sin(X*1.19+t*5.)
    shoulder=5.8+2.46*wave+2.54*ribs+1.78*valley+ribbed
    top=(head[:,1]-y)*.84
    Y=y+(1.-t)**4*top+amp*(np.sin(np.pi*t**.68)*shoulder-1.29*t**1.29*run)
    sky=floor(X,Z)
    Y=np.minimum(Y,sky-.34)
    geo=np.stack((X,Y,Z),2)
    a,b=np.gradient(geo,axis=(0,1))
    normal=unit(np.cross(a,b))
    lapis,jade,clay=np.array(m['craft']['mineral'])
    baseTone=.55*jade+.32*clay+.13*lapis
    grade=np.clip(t*1.73+.17*wave+.08*rock,0,1)
    mid=.7*jade+.30*lapis
    rgb=(1-grade[...,None])*baseTone+grade[...,None]*mid
    lead=normal@np.array([-.36,.82,-.44])
    ink=np.exp(-16*np.sin(.83*Y+.29*Z+.9*ribs)**2)*np.maximum(0,valley)
    rgb*=np.clip(.935+.105*lead+.074*ribs+.053*rock-.19*ink+.06*np.sin(.28*Z),.62,1.22)[...,None]
    opacity=(1.-np.clip((t-.62)/.38,0,1)**1.5)*np.clip(.93+wave*.08,0,1)*high*amp
    dist=np.linalg.norm
    ok=(opacity>.14)&(Y>2.6)&(dist(b,axis=-1)<6.5)&(dist(a,axis=-1)<4.8)&(dist(np.cross(a,b),axis=-1)>.078)
    guard=anchors.query(geo.reshape(-1,3),distance_upper_bound=9.)[0].reshape(X.shape)
    ok&=guard>8.9
    # Replicate the narrow row in the direction of steep rock elongation.
    # The endpoints stay within the sampled shelf.
    g=geo[ok];du=b[ok];dv=a[ok];weight=opacity[ok];shade=rgb[ok]
    pieces=np.ceil(dist(du,axis=-1)/1.38).astype(int)
    k=np.repeat(np.arange(len(g)),pieces)
    s=(np.arange(len(k))-np.repeat(pieces.cumsum()-pieces,pieces)+.5)/pieces[k]-.5
    q=g[k]+du[k]*s[:,None];q[:,1]=np.minimum(q[:,1],floor(q[:,0],q[:,2])-.2)
    return q,du[k]/pieces[k,None],dv[k],shade[k],weight[k]

def mists():
    # Determine the height of the local valley floor and flanking wall.
    floorField=gaussian_filter(G,2.7)
    high=maximum_filter(floorField,size=(26,36))
    surround=gaussian_filter(floorField,10)
    rng=np.random.default_rng(111326)
    x,z=np.meshgrid(np.arange(585,14395,17.),np.arange(-693,452,15.))
    x=x+rng.uniform(-6,6,x.shape);z=z+rng.uniform(-5,5,z.shape)
    lo=floor(x,z,floorField);hi=floor(x,z,high);mean=floor(x,z,surround)
    contour=hi-lo
    line=np.sin(x*.026+z*.012+.8*np.sin(z*.054))+np.cos(.051*z+.006*x)
    depth=np.clip((contour-21)/78,0,1)*np.clip((mean-lo+5)/19,0,1)
    sel=(depth>.078)&(hi>50)&(rng.random(x.shape)<.26+.22*line+.24*depth)
    x=x[sel];z=z[sel];depth=depth[sel];line=line[sel]
    y=lo[sel]+7.+np.minimum(61.,contour[sel]*(.23+.064*line))+rng.normal(0,3.45,len(x))
    ux=-floor(x,z,np.gradient(floorField,axis=0));uz=floor(x,z,np.gradient(floorField,axis=1))
    angle=.66*np.arctan2(uz,np.abs(ux)+.3)+.14*line
    a=np.column_stack((np.cos(angle),np.zeros(len(x)),np.sin(angle)))
    b=np.tile([0.,1.,0.],(len(x),1));R=np.stack((a,b,np.cross(a,b)),2)
    pos=np.column_stack([x,y,z])
    scale=np.column_stack((rng.uniform(12,28,len(x)),rng.uniform(3.4,9.8,len(x)),rng.uniform(7,15,len(x))))
    tint=np.array([187,162,114])+rng.normal(0,4.,(len(x),1))+depth[:,None]*np.array([-4,4,11])
    opacity=np.clip((.071+.072*depth)*(.93+.15*line),.036,.175)
    return pos,scale,tint,opacity,R
if __name__=='__main__':
    if not Path("reference/colors.npy").exists():
        from PIL import Image
        np.save('reference/colors.npy',np.asarray(Image.open('reference/scroll.jpg').convert('RGB')))
    parts=[[] for _ in range(36)]
    ledges={};aprons={}
    for k,m in sorted(peaks.items()):
        a,u,v,c,alpha=talus(k,m)
        if len(a):
            byTile=np.floor((a[:,0]-576)/384).astype(int).clip(0,35)
            for i in np.unique(byTile):
                ok=byTile==i
                parts[i].append(surface(a[ok],u[ok],v[ok],c[ok],1.,alpha[ok],768+i*384,.24))
            aprons[k]=len(a)
        data=find(k,m)
        if data is None:continue
        points,rgb,dist,aspect=data
        a,u,v,c,alpha=outcrop(points,rgb,int(k),aspect)
        byTile=np.floor((a[:,0]-576)/384).astype(int).clip(0,35)
        for i in np.unique(byTile):
            ok=byTile==i
            parts[i].append(surface(a[ok],u[ok]/.75,v[ok]/.75,c[ok],.75,alpha[ok],768+i*384,.24))
        ledges[k]=[len(points),len(a),round(float(dist.max()),3)]
    fog,axis,col,alpha,rot=mists()
    ids=np.floor((fog[:,0]-576)/384).astype(int).clip(0,35)
    layers={}
    for i,batch in enumerate(parts):
        row=[]
        for prefix,arr in [('join',np.concatenate(batch) if batch else []),('mist',packed(fog[ids==i],axis[ids==i],col[ids==i],alpha[ids==i],rot[ids==i],768+384*i) if (ids==i).any() else [])]:
            if len(arr):
                name=prefix+f'{i:02}'
                layers[name]=save(name,arr)
    Path('gorges.json').write_text(json.dumps(layers,indent=1))
    stats=dict(ties=len(ledges),outcrops=sum(v[0] for v in ledges.values()),shelves=sum(v[1] for v in ledges.values()),fog=len(fog),aprons=sum(aprons.values()),toes=len(aprons))
    assert sum(layers.values())==stats['shelves']+stats['aprons']+stats['fog'] and stats['shelves']>0 and stats['fog']>0
    (dest/'gorges.json').write_text(json.dumps(dict(summary=stats,ledges=ledges,aprons=aprons,counts=layers,passed=True),indent=1))
    print(stats)
