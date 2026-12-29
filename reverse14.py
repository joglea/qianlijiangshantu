"""Build reversible, local three-dimensional detail from each peak's actual
rear ellipsoids. Nothing is added to the head-on registration or source PLY."""
from pathlib import Path
import numpy as np
import json,gzip,hashlib
base=Path('public/atlas')
dest=Path('public/relief')
dest.mkdir(exist_ok=True)
book=json.loads(Path('peaks.json').read_text())
items=json.loads(Path('public/register/items.json').read_text(encoding='utf8'))['items']
def read(key):
    return np.frombuffer(gzip.decompress((base/(key+'.gsp')).read_bytes()),'u1').reshape(16,-1).T
def points(a):
    return np.ascontiguousarray(a[:,4:10]).view('<f2').astype(float)
def unit(v):
    return v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-10)
def normals(a):
    u=a[:,10:12]/127.5-1
    z=1-np.abs(u).sum(1)
    u=np.where(z[:,None]<0,(1-np.abs(u[:,::-1]))*np.sign(u),u)
    q=a[:,15:16]*np.pi/510
    x,y,z=(unit(np.column_stack((u,z)))*np.sin(q)).T
    w=np.cos(q[:,0])
    return -np.column_stack((2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)))
def emit(p,axis,rgb,width,thick,opacity):
    d=unit(axis)
    a=unit(np.stack((np.zeros(len(p)),-d[:,2],d[:,1]),1))
    a[a[:,1]**2+a[:,2]**2<.01]=[0.,1.,0.]
    a/=np.maximum(1e-9,np.abs(a).sum(1,keepdims=True))
    xy=np.where(a[:,2:]<0,(1-np.abs(a[:,1::-1]))*np.where(a[:,:2]>=0,1,-1),a[:,:2])
    length=np.linalg.norm(axis,axis=1)
    assert np.all(length>0)
    v=np.column_stack((.58*length,np.broadcast_to(width,length.shape),np.broadcast_to(thick,length.shape)))
    q=np.empty((len(p),16),'u1')
    q[:,:3]=np.clip(rgb+.5,1,249)
    q[:,3]=np.clip(opacity*255+.5,1,255)
    q[:,4:10]=np.ascontiguousarray(p,dtype='<f2').view('u1')
    q[:,10:12]=np.rint((xy+1)*127.5)
    q[:,12:15]=np.clip(np.rint((np.log(v)+12)*254/21+1),1,255)
    q[:,15]=np.rint(np.arccos(np.clip(d[:,0],-1,1))*255/np.pi)
    return q
def curve(a,b,r,c,alpha=1):
    return emit(.5*(a+b),b-a,c,r,.84*r,alpha)
Y=np.array([0.,1.,0.])
def trees(p,n,col,ht,rng):
    # Three-dimensional, sparsely branched pine and broad-leaved silhouettes.
    m=len(p)
    phi=rng.uniform(0,np.pi*2,(m,1))
    lateral=np.column_stack((np.cos(phi),np.zeros(m),np.sin(phi)))
    lean=n*.19+lateral*rng.uniform(.045,.26,(m,1))
    h=ht[:,None]
    trunk=unit(Y+lean)*h
    bend=.073*h*lateral
    def on(t): return p+t*trunk+np.sin(t*4.1)*bend
    bark=col*.156+[25,20,11]
    green=col*.36+[22,34,11]
    sprig=col*.24+[15,21,10]
    gold=rng.random((m,1))
    green+=np.where(gold>.84,[28.,10.,-5.],0.)
    out=[]
    for j in range(8):
        t=j/8
        a,b=on(t),on(t+.125)
        w=ht*(.019-.013*t)
        out.extend([curve(a,b,w,bark*.72),curve(a+.87*w[:,None]*n,b+.87*w[:,None]*n,w*.36,bark*1.78,.87)])
    for j in range(4):
        v=phi+j*1.57
        lat=np.column_stack((np.cos(v),np.zeros(m),np.sin(v)))
        root=lat-np.sum(n*lat,1)[:,None]*n
        out.append(curve(on(.083),p+.094*root*h-n*.19,.012*ht,bark*.8))
    for j in range(10):
        t=.21+.073*j+rng.uniform(-.03,.03,(m,1))
        ang=phi+2.4*j+rng.uniform(-.37,.37,(m,1))
        direction=np.column_stack((np.cos(ang),np.zeros(m),np.sin(ang)))
        cross=np.cross(Y,direction)
        arm=h*rng.uniform(.16,.38,(m,1))*(1.21-.79*t)
        start=on(t)
        elbow=start+arm*(.56*direction+.22*Y)
        tip=elbow+arm*(.53*direction+rng.uniform(.12,.56,(m,1))*Y-.12*cross)
        out.extend([curve(start,elbow,.0094*ht,bark*.82),curve(elbow,tip,.0069*ht,bark)])
        for l in [-1,0,1]:
            end=tip+arm*(l*.36*cross+.136*Y-.19*abs(l)*direction)
            out.append(curve(elbow,end,.005*ht,bark*.71))
            out.append(emit(end,.53*arm*cross,green*.83,.034*ht,.027*ht,.83))
            for f in range(6):
                angle=ang+f*1.87+l
                blade=np.column_stack((np.cos(angle),rng.uniform(-.18,.63,m),np.sin(angle)))
                point=end+arm*rng.uniform(.15,.42,(m,1))*blade
                ink=(green if f%3 else sprig)*rng.uniform(.69,1.24,(m,1))
                out.append(curve(end,point,.012*ht,ink,.93))
                out.append(emit(point,blade*arm*.167,ink*(1.26 if f<3 else .8),.013*ht,.011*ht,.89))
    return np.concatenate(out).reshape(-1,m,16).transpose(1,0,2).copy()
def make(code,m):
    rng=np.random.default_rng(86014+int(code))
    full=read(m['key'])
    assert len(full)==m['count']
    a=full[m['front']:m['shell']]
    # Thin the candidate set only. Tree bases, ink flecks and paired
    # shoulders remain precisely tied to original three-dimensional centres.
    stride=max(1,len(a)//37000)
    subset=a[::stride]
    N=normals(subset)
    P=points(subset)
    origin=np.array(m['origin'])
    H=m['size'][1]
    x,y,z=(P+origin).T
    level=(y-y.min())/max(H,1)
    ok=(level>.115)&(level<.68)&(N[:,1]>.38)&(y>5.)&(N[:,2]<.23)
    index=np.flatnonzero(ok)
    count=int(np.clip(np.sqrt(len(a))*.052,3,32))
    assert len(index)>0,code
    # Cluster around small shelves but leave the high ridge clear.
    candidates=rng.permutation(index)[:min(len(index),2300)]
    groups=candidates[:max(1,count//3)]
    nearest=np.min([np.linalg.norm(P[candidates]-P[i],axis=1) for i in groups],axis=0)
    size=np.clip(H*.046,2.5,10.4)
    scores=nearest/size+rng.random(len(candidates))*.73-.65*N[candidates,1]
    selected=[]
    for i in candidates[scores.argsort()]:
        if selected and np.min(np.linalg.norm(P[selected]-P[i],axis=1))<.53*size:continue
        selected.append(i)
        if len(selected)>=count:break
    t=np.array(selected)
    height=size*rng.uniform(.59,1.29,len(t))
    forest=trees(P[t]-.091*N[t],N[t],subset[t,:3],height,rng)
    # Rock chipping across, rather than down, the grain. A narrow ink
    # edge, broken mineral rim and smaller transverse touches on each ledge.
    seeds=rng.choice(len(P),size=max(24,len(a)//148),replace=False)
    p=P[seeds]; n=N[seeds]; c=subset[seeds,:3].astype(float)
    across=unit(np.cross(Y,n))
    up=unit(np.cross(n,across))
    noise=lambda:rng.uniform(-1,1,(len(p),1))
    turn=.43*noise()
    d=unit(across+turn*up)
    span=.35+.27*noise()
    mid=p+.205*n
    valley=np.array(m['craft']['mineral'][1])
    mix=.84*c+.16*valley
    stamps=[]
    for j in range(3):
        a=mid+span*((j-1.45)*d+noise()*.19*up)
        b=a+span*(d+(.24*noise()-.12*j)*up)
        w=rng.uniform(.035,.078,len(p))
        stamps.extend([curve(a,b,w,mix*(.57+.133*noise()),.75),
            curve(a+.094*up+.036*n,b+.087*up+.027*n,w*.79,mix*1.24+9,.76)])
        for l in [-1,1]:
            line=d*(.12+.08*noise())+up*(l*.121+.052*noise())
            stamps.append(emit(a+up*l*.23+noise()*.27*d,line,mix*(1+.31*noise()),w*.89,w*.68,.84))
    rock=np.concatenate(stamps)
    packet=np.concatenate([rock,forest.reshape(-1,16)])
    assert np.all(packet[:,12:15]>0) and np.isfinite(points(packet)).all()
    key=m['key']
    payload=gzip.compress(packet.tobytes(),compresslevel=3,mtime=0)
    (dest/(key+'.gsz')).write_bytes(payload)
    return dict(rock=len(rock),trees=len(t),perTree=forest.shape[1],count=len(packet),bytes=len(payload),
            anchor=(t*stride+m['front']).tolist(),height=height.round(3).tolist(),
            sample=[*(P[t[0]]+origin).round(3).tolist(),round(height[0],3)],
            front=hashlib.sha256(np.ascontiguousarray(full[:m['front']]).tobytes()).hexdigest())
def cascades():
    falls={}
    for o in items:
        if o['type']!='V' or not o.get('model'):continue
        m=o['model'];k=m['key'];i=m['offset'];j=i+m['count']
        a=read(k)[i:j];y=points(a)[:,1]+m['origin'][1]
        falls.setdefault(k,[]).append([i,j,o['id'],float(y.max()),float(y.min())])
    assert sum(map(len,falls.values()))==11
    Path('falls.json').write_text(json.dumps(falls,indent=1))
if __name__=='__main__':
    meta={}
    cascades()
    for key,m in book.items():
        meta[m['key']]=make(key,m)
        if len(meta)%16==0:print(len(meta),flush=True)
    fields=['rock','trees','count','bytes']
    summary={k:sum(r[k] for r in meta.values()) for k in fields}
    Path('reverse14.json').write_text(json.dumps(meta,separators=(',',':')))
    print(summary)
