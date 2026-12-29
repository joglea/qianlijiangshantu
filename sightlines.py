"""Score near-flight entry angles against a sparse raster of the rendered slopes.
This guides the initial camera only. It never clips geometry or rotates an asset.
"""
from contact import *
from functools import lru_cache
grid=np.frombuffer(gzip.decompress((atlas/'ground.gsz').read_bytes()),'<u2').reshape(356,3456)/32.
blocked=read('v7-blocked.json')
blocked.update({'K-0207-08':None,'H-0306-05':None})
def floor(x,z):
    u=((x-576)*.25).clip(0,3454.99)
    v=((z+800)*.25).clip(0,354.99)
    i=u.astype(int);j=v.astype(int)
    a=u-i;b=v-j
    return (grid[j,i]*(1-a)+grid[j,i+1]*a)*(1-b)+(grid[j+1,i]*(1-a)+grid[j+1,i+1]*a)*b
@lru_cache(32)
def sample(key,origin):
    from terrace import installed,manifest,points
    k='shore'+key[-2:] if key.startswith('near') else key
    if k in manifest():return points(installed(k),origin)
    if key.startswith('near'):
        from ledge import bank,installed
        if key=='near34':return installed()
        buf=bank(int(key[-2:]))
        return np.ascontiguousarray(buf[:,4:10]).view('<f2').astype('f4')+np.array(origin,dtype='f4')
    return xyz(key,list(origin))
def volume(i):
    mid=768+i*384
    step=1.25
    # Round to the nearest of the eight corners of each occupied cube.
    # 384 units of lateral margin on either side for the longest sightlines.
    origin=np.array([mid-576,-10,-810])
    shape=(924,384,1216)
    field=np.zeros(shape,dtype='u1')
    def push(p):
        a=((p-origin)/step).astype('i4')
        x,y,z=a[((a>=0)&(a<np.array(shape)-1)).all(1)].T
        for u in [x,x+1]:
            for v in [y,y+1]:
                field[u,v,z]=1;field[u,v,z+1]=1
    for j in range(max(0,i-1),min(36,i+2)):
        for prefix in ('near','rock','flank'):
            push(sample(prefix+f'{j:02}',(768+j*384,100,0)))
    for m in read('peaks.json').values():
        if abs(mid-m['center'][0])<576+m['size'][0]/2:push(sample(m['key'],tuple(m['origin'])))
    def probe(p):
        a=np.rint((p-origin)/step).astype('i4')
        return field[tuple(a.clip(0,np.asarray(shape,dtype='i4')-1).reshape(-1,3).T)].reshape(p.shape[:-1])
    return probe
def score(o,probe,aspect,occluders=None):
    x,y,z=o['world']
    w,h,d=o['model']['size']
    kind=o['type'];house=kind=='H'
    tilt=.51 if house else .3 if kind=='T' else .235
    yaw=-.32 if house else .16
    params=[(yaw,tilt)]+[(math.radians(a),math.radians(b)) for a in (0,26,-26,49,-49,73,-73,98,-98,132,-132,169) for b in (16,29,42,56,4,-13)]
    special=o['id'] in blocked
    if special:params.extend((math.radians(a),math.radians(b)) for a in range(-180,180,15) for b in (12,22,32,38,47,54,61))
    a,b=np.array(params).T
    width=w*np.abs(np.cos(a))+d*np.abs(np.sin(a))
    depth=d*np.abs(np.cos(a))+w*np.abs(np.sin(a))
    span=np.maximum((h+np.sin(b)*depth*.76)*1.23,width/aspect*1.09)
    distance=np.maximum(span*1.47+depth*.27,4.2)
    ex=x+distance*np.sin(a);ez=z+distance*np.cos(a)
    ey=np.maximum(y+np.tan(b)*distance,floor(ex,ez)+np.clip(max(h,d*.58,w*.38,3.2)*.09,1,3.6))
    pitch=np.arctan2(ey-y,distance)
    # Test from the actual eye to the crown, bole and trunk foot or roof,
    # window and lower wall. Axial and lateral samples are weighted separately.
    weights=np.array([.19,.24,.2,.08,.08,.06,.06,.045,.045])
    side=np.array([0,0,0,1,-1,1,-1,1,-1])*(.25 if house else .19)
    base=np.array([.31,.09,-.18,.27,.27,.02,.02,-.34,-.34])
    end=np.stack([np.cos(a)[:,None]*width[:,None]*side+x,
          np.broadcast_to(base*h+y,(len(a),len(side))),
          z-np.sin(a)[:,None]*width[:,None]*side],axis=2)
    eye=np.stack([ex,ey,ez],axis=1)[:,None,:]
    q=(eye-end)
    # Ignore contacts inside the base itself. Probe at about one unit intervals.
    n=max(20,min(235,round(distance.max()*1.18)))
    k=np.linspace(0,1,n,dtype='f4')
    t0=np.clip((1.1+.028*h)/distance,.01,.22)[:,None,None]
    rays=end[:,:,None,:]+q[:,:,None,:]*(t0+(1-t0)*k)[:,:,:,None]
    hits=probe(rays).sum(2,dtype=float)
    cover=(1-np.exp(-hits/1.48))@weights
    cost=cover+.088*(1-np.cos(a-yaw))+.24*abs(pitch-tilt)+.12*(pitch-b)+.1*(pitch<0)
    if occluders:
        other=occluders(rays).sum(2,dtype=float)
        obstruction=(1-np.exp(-other/1.65))@weights
        cost+=obstruction*1.34+.23*np.maximum(pitch-.77,0.)
        cost+=np.maximum(cover-.19,0)*2.
        # K-0303 rises across the lower part of this stand. Approach from
        # the open side to keep its foreground silhouette off the stems.
        if o['id'].startswith('T-0350'):
            cost+=.68*np.abs(a+.78)+.66*np.abs(pitch-.58)
        if o['id']=='T-0750-02':cost+=.71*abs(a-.64)+.25*abs(pitch-.48)
        if o['id']=='H-0306-03':cost+=.66*abs(a+.88)+.31*abs(pitch-.35)
        if o['id']=='T-0147-03':cost+=.65*abs(a+2.1)+.36*abs(pitch-.68)
        if o['id']=='H-0102':cost+=.38*abs(a-.62)
        cost+=.12*(1-np.cos(a-yaw))-.12*(1-np.cos(a-yaw))*(o['type']=='T')
        cost+=.103*np.maximum(.48-pitch,0.)
        if o['id'] in ('K-0458','T-0750-02','H-0306-03','T-0147-03','T-0147-A01','T-0147-A02','T-0147-A03'):
            cost+=.18*np.abs(pitch-.73)+.14*np.maximum(.39-np.abs(np.sin(a)),0.)
    if house:cost+=.06*(1-abs(np.cos(a)))
    if special:
        cost+=cover*.64+.44*np.maximum(pitch-.77,0)+2.2*np.maximum(cover-.29,0)
    if occluders:
        # Select a sightline that also clears nearby buildings and rocks.
        # Report the original terrain metric separately from this extra cost.
        i=int(np.argmin(cost+4.*np.maximum(cover-.32,0)))
        return [round(float(a[i]),5),round(float(b[i]),5)], [round(float(cover[j]),4) for j in [0,i]], [round(float(obstruction[j]),4) for j in [0,i]]
    cost[1:]=np.where(cover[1:]<cover[0]-(.015 if special else .065),cost[1:],np.inf)
    i=int(cost.argmin())
    if cost[0]-cost[i]<(.018 if special else .093):i=0
    return ([round(a[i],5),round(b[i],5)] if i else None), [round(float(cover[j]),4) for j in [0,i]]
def build(trial=False):
    tiles=defaultdict(list)
    for o in read('public/register/items.json')['items']:
        if o['scope']=='单件' and o['type'] in 'THK' and (not trial or o['id'] in blocked):
            tiles[min(35,max(0,int((o['world'][0]-576)//384)))].append(o)
    report={};views={}
    for i in sorted(tiles):
        probe=volume(i)
        for o in tiles[i]:
            id=o['id']
            angles=[];scores=[]
            for aspect in (1.6,.465):
                angle,values=score(o,probe,aspect)
                angles.append(angle);scores.append(values)
            if any(angles):views[id]=angles
            report[id]=scores
        del probe
        print(i,len(report),len(views),flush=True)
    Path('checks/v8/trial-views.json' if trial else 'sightlines.json').write_text(json.dumps(views,separators=(',',':')))
    Path('checks/v8/trial.json' if trial else 'checks/v8/sight.json').write_text(json.dumps(report,indent=1))
    print('above .52',[(k,r) for k,r in report.items() if max(t[1] for t in r)>.52])
    if not trial:
        from neighbours import refine
        refine()
if __name__=='__main__':build()
