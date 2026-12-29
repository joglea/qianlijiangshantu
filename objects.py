"""Build and index single objects. 'populate.py' captures the base before this pass.
Run 'python objects.py' to iterate without rebaking the original mountain ranges."""
from craft import *
from register import write_register
from botany import arbor,boulder
from measure import survey,row
from review_records import inspect_set,publish_review,crew,added_people,pending
from landmarks import trestle,boat,figure
from concurrent.futures import ProcessPoolExecutor
from collections import defaultdict,Counter
from scipy.spatial.transform import Rotation
import gzip,shutil,zlib
root=Path('checks/base4')
atlas=Path('public/atlas')
def load(file):return json.loads(Path(file).read_text(encoding='utf8'))
def capture():
    (root/'atlas').mkdir(exist_ok=True,parents=True)
    for file in ('catalog.json','components.json','public/register/items.json'):
        shutil.copy2(file,root)
    for key,*_ in load('catalog.json'):
        assert not key.startswith(('pen','bud')) or key=='peninsula'
        shutil.copy2(atlas/(key+'.gsp'),root/'atlas')

def placed(o,ref,m):
    o.update(ref=ref,model=m,world=m['center'])
    x,y,z=m['size']
    o['field']=round(max(5.5,x*1.15,y*1.39,z*1.08),3)
    o.setdefault('yaw',0)

def tighten(key,offset,n,origin,raw):
    pos=np.ascontiguousarray(raw[offset:offset+n,4:10]).view('<f2').astype(float)+origin
    a,b=pos.min(0),pos.max(0)
    return dict(key=key,offset=offset,count=n,origin=origin,center=((a+b)*.5).round(3).tolist(),size=(b-a).round(3).tolist())
def refine(A,keep,parts):
    # Subdivide long brush strokes along the first principal axis, not along
    # the screen. Preserve the overlap and anisotropic cross section.
    size=np.exp((A[:,12:15].astype(float)-1)*(21/254)-12)
    length=size[:,0]
    pieces=np.clip(np.ceil(length/np.maximum(.107,3.4*size[:,1])),1,6).astype(int)
    for ref,m in parts.items():
        if ref.split('.')[1][0] in 'HT':
            band=slice(m['offset'],m['offset']+m['count'])
            cuts=np.clip(np.ceil(length[band]/np.maximum(.078,2.12*size[band,1])),1,8).astype(int)
            pieces[band]=np.maximum(pieces[band],cuts)
    pieces[~keep]=0
    pre=np.r_[0,pieces.cumsum()]
    i=np.flatnonzero(pieces>1)
    ids=np.repeat(np.arange(len(A)),pieces)
    res=A[ids]
    if len(i):
        ang=A[i,15]* (np.pi/255.)
        xy=A[i,10:12].astype(float)/127.5-1
        z=1-np.abs(xy).sum(1)
        uv=np.where(z[:,None]<0,(1-np.abs(xy[:,::-1]))*np.where(xy<0,-1,1),xy)
        rv=unit(np.column_stack([uv,z]))*ang[:,None]
        axis=Rotation.from_rotvec(rv).as_matrix()[:,:,0]
        ii=np.flatnonzero(pieces[ids]>1);j=ids[ii]
        off=((ii-pre[j]+.5)/pieces[j]-.5)*length[j]*1.76
        p=np.ascontiguousarray(A[j,4:10]).view('<f2').astype(float)+axis[np.searchsorted(i,j)]*off[:,None]
        res[ii,4:10]=np.ascontiguousarray(p,dtype='<f2').view('u1')
        res[ii,12]=np.rint((np.log(length[j]*1.14/pieces[j])+12)*254/21+1).clip(1,255)
    return pre,res
def old(args):
    (key,origin,rad,n),parts,refs,extra=args
    A=np.frombuffer(gzip.decompress((root/'atlas'/(key+'.gsp')).read_bytes()),'u1').reshape(16,n).T.copy()
    keep=np.ones(n,bool)
    if key!='pine':
        for ref,m in list(parts.items()):
            if ref not in refs and ref.split('.')[1][0] in 'TKH':
                keep[m['offset']:m['offset']+m['count']]=False
                del parts[ref]
    if not keep.any():
        # These files contain only unmeasured scatter. A copy is in checks/base4.
        (atlas/(key+'.gsp')).unlink(missing_ok=True)
        return None,{},[]
    pre,B=refine(A,keep,parts)
    # Retain the original placements, including deck heights and facing. Replace
    # each crew member in place, then remap every enclosing assembly interval.
    rng.bit_generator.state=np.random.default_rng(zlib.crc32(key.encode())).bit_generator.state
    people=sorted((m['offset'],r,m) for r,m in parts.items() if r.split('.')[1].startswith('P'))
    for off,ref,m in people:
        i,j=pre[off],pre[off+m['count']]
        src=A[off:off+m['count']]
        xyz=np.ascontiguousarray(src[:,4:10]).view('<f2').astype(float)
        heights=xyz[:,1]-xyz[:,1].min()
        facing=1 if xyz[heights<.54,0].mean()>xyz[heights>3.86,0].mean() else -1
        hat=m['size'][1]>4.91
        figure(pt(0,0,0),hat,facing,linen*r(.9,1.12),True)
        human=W.finish('person',[0,0,0],emit=False)
        pos=np.ascontiguousarray(human[:,4:10]).view('<f2').astype(float)
        pos+=(xyz.min(0)+xyz.max(0)-pos.min(0)-pos.max(0))*.5
        if ref in crew_positions:
            x,y,w,h=crew_positions[ref]
            pos[:,0]+=(x+w/2)*.3625-origin[0]-(pos[:,0].max()+pos[:,0].min())*.5
        human[:,4:10]=np.ascontiguousarray(pos,dtype='<f2').view('u1')
        B=np.concatenate([B[:i],human,B[j:]])
        pre[off+m['count']:]+=len(human)-(j-i)
    for ref,m in list(parts.items()):
        a=m['offset'];b=a+m['count']
        parts[ref]=tighten(key,int(pre[a]),int(pre[b]-pre[a]),origin,B)
    entries=[]
    # Insert people into their host hull's range, and shift subsequent offsets.
    for owner,parent,uid,box,y,z,scale,crouch in extra:
        m=parts[owner]
        at=m['offset']+m['count']
        figure(pt(0,0,0),False,-1 if int(uid[-1])%2 else 1,linen*r(.97,1.19),True)
        raw=W.finish('guest',[0,0,0],emit=False)
        xyz=np.ascontiguousarray(raw[:,4:10]).view('<f2').astype(float)
        xyz[:,0]-=(xyz[:,0].max()+xyz[:,0].min())*.5
        xyz[:,1]*=crouch
        xyz*=scale
        xyz+=[(box[0]+box[2]/2)*.3625,y,z];xyz-=origin
        raw[:,4:10]=np.ascontiguousarray(xyz,dtype='<f2').view('u1')
        raw[:,12:15]=np.clip(raw[:,12:15].astype(int)+round(math.log(scale)*254/21),1,255)
        B=np.concatenate([B[:at],raw,B[at:]])
        for part in parts.values():
            if part['offset']>=at:part['offset']+=len(raw)
        parts[owner]=tighten(key,m['offset'],m['count']+len(raw),origin,B)
        ref=key+'.guest'+uid[2:]
        parts[ref]=tighten(key,at,len(raw),origin,B)
        o=row(uid,'舟中行客 · '+uid[2:],box,'舟中补录',False,parent)
        placed(o,ref,parts[ref]);entries.append(o)
    save(key,B)
    return [key,origin,rad,len(B)],parts,entries

crew_positions={pending[uid]['ref']:box for uid,(box,_) in crew.items()}
field=None
def ground(x,v):
    global field
    if field is None:field=np.hstack([np.load(f'checks/land{i:02}.npy') for i in range(36)])
    return float(field[max(0,min(579,round(v))),max(0,min(13823,round(x)-576))])
def make(o):
    typ=o['type']
    x,y,w,h=o['box']
    x=(x+w*.5)*.3625;v=(y+h)*.3625;w*=.3625;h*=.3625
    if typ=='T':x=o['stem'][0]*.3625
    level=o.get('seat',{}).get('h',ground(x,v))
    P=projected(x,v,level)
    W.micro=False
    W.quality=.81
    if typ in 'HK' and 'tie' in o.get('seat',{}):
        end=P+np.array(o['seat']['tie'])
        if typ=='H':
            beam(P+pt(0,.65,0),end,.18,timber*.78,spacing=.06)
            beam(end+pt(-.34,0,0),end+pt(.34,0,0),.21,clay*.74,.7,spacing=.05)
        else:
            beam(P+pt(0,.25,0),end,min(.48,w*.14),lead*.82,.78,spacing=.055)
    if typ=='T':arbor(o,P)
    if typ=='K':boulder(o,P)
    if typ=='H':
        W.micro=w>8
        width=w*.46;dep=min(9,width*r(.42,.68))
        height=max(3.5,h*.53)
        # Variable closed four-sided structures. Only embed the feet of the piers.
        P=P+pt(0,.6,0)
        start=len(W.lines)
        planks(P,width*.81,dep*.88,clay*.77,.59)
        for j in np.linspace(-width*.73,width*.73,5):
            for k in (-1,1):
                a=P+pt(j,0,k*dep*.67)
                post(a,a-pt(0,min(3.1,h*.25),0),.17,timber*.61)
        hall(P+[0,.24,0],width,dep,height,height*.47,'hut',True)
        if o['yaw']:
            theta=np.deg2rad(o['yaw'])
            rot=Rotation.from_rotvec([0,-theta,0]).as_matrix()
            for j in range(start,len(W.lines)):
                a,b,*rest=W.lines[j]
                W.lines[j]=(P+rot@(a-P),P+rot@(b-P),*rest)
    if typ=='B':
        yaw={'B-0503':-.19,'B-0607':.019}[o['id']]
        boat(projected(x,v-h*.23,0),w*.94,w*.142,yaw,'skiff' if o['id']=='B-0503' else 'cover')
        o['yaw']=round(math.degrees(yaw),2)
    if typ=='Q':
        W.micro=True
        trestle(projected(x,v-2,max(0,level-3)),w*.91,h*.56,min(w*.063,3.6))
    if typ=='P':
        if o['parent']=='P-1005':P=pt(x,1.07,321.94+(x-2460)*-.04)
        if o['parent']=='P-1103':P=pt(x,1.54,350.5+(x-2273)*.035)
        i=int(o['id'][-2:])
        start=len(W.lines)
        figure(P,i%3==0,1 if i%2 else -1,linen*r(.77,1.29),True)
        scale=r(.88,1.06)
        for j in range(start,len(W.lines)):
            a,b,rr,c,f,opa,step=W.lines[j]
            def pose(p):
                d=p-P
                return P+scale*(d+pt(.09*sn(i)*d[1],0,.12*cs(i)*d[0]))
            W.lines[j]=(pose(a),pose(b),rr*scale,c,f,opa,step)

def batch(task):
    parent,kids=task
    rng.bit_generator.state=np.random.default_rng(zlib.crc32(parent['id'].encode())).bit_generator.state
    key=('bud' if parent['confidence']=='待辨' else 'pen')+parent['id'].replace('-','')
    W.parts.clear()
    for o in kids:
        start=len(W.lines)
        if o['type']=='T':
            rng.bit_generator.state=np.random.default_rng(zlib.crc32(o['id'].encode())).bit_generator.state
        make(o)
        W.spans[o['id']]=(start,len(W.lines))
    W.spans[parent['id']]=(0,len(W.lines))
    # Local coordinates avoid fp16 shearing when flying between close stems.
    endpoints=np.asarray([a for a,b,*rest in W.lines])
    origin=np.round((endpoints.min(0)+endpoints.max(0))*.5,2).tolist()
    count=W.finish(key,origin)['n']
    m=W.parts[key+'.'+parent['id']]
    rad=round(m['size'][0]*.5+6,2)
    parts={};entries=[]
    for o in kids+([parent] if parent['scope']=='群组' else []):
        ref=key+'.'+o['id']
        parts[ref]=W.parts[ref]
        placed(o,ref,parts[ref]);entries.append(o)
    if parent['id']=='B-0503':
        for i,box in enumerate([[24473,1451,10,13],[24521,1446,11,13]],1):
            ref=key+'.P'+str(i)
            parts[ref]=W.parts[ref]
            o=row('P-058'+str(i),['舟尾人','舟首人'][i-1],box,'舟中补录',False,'B-0503')
            placed(o,ref,parts[ref]);entries.append(o)
    info=[key,origin,rad,count]
    if count>6500:
        planes=np.frombuffer(gzip.decompress((atlas/(key+'.gsp')).read_bytes()),'u1').reshape(16,count)
        # The proxy is another true Gaussian set. Keep thin leaders in every tree.
        stride=4 if parent['type'] in 'TH' else 3
        subset=planes.T[::stride].copy()
        subset[:,12:15]=np.minimum(255,subset[:,12:15].astype(int)+[6,5,5])
        save('draft'+key,subset)
        info.append(len(subset))
    else:
        (atlas/('draft'+key+'.gsp')).unlink(missing_ok=True)
    return info,parts,entries

def assemble():
    data=load(root/'items.json')
    items=data['items']
    oldParts=load(root/'components.json')
    groups=survey(items)
    audit=inspect_set(items,groups)
    from second_read import apply
    from measure import stem,bounds
    from contact import measure
    apply(items,groups,audit,stem,bounds,row)
    seats=measure(items)
    for o in items:
        if o['id'] in seats:o['seat']=seats[o['id']]
    by={o['id']:o for o in items}
    refs={o['ref']:o for o in items if 'ref' in o}
    tasks=[]
    for entry in load(root/'catalog.json'):
        parts={r:m for r,m in oldParts.items() if m['key']==entry[0]}
        extra=[(by[p]['ref'],p,*args) for p,*args in added_people if by[p]['ref'] in parts]
        tasks.append((entry,parts,set(parts)&set(refs),extra))
    catalog=[];parts={ref:m for ref,m in oldParts.items() if m['key'].startswith('peak')}
    with ProcessPoolExecutor(max_workers=7) as pool:
        for result in (pool.map(old,tasks),pool.map(batch,[(by[key],kids) for key,kids in groups.items()])):
            for entry,models,objects in result:
                if entry:catalog.append(entry)
                parts.update(models)
                for o in objects:
                    if o['id'] not in by:
                        items.append(o);by[o['id']]=o
                    else:by[o['id']].update(o)
    for ref,o in refs.items():
        if o['type']!='M':placed(o,ref,parts[ref])
    # Register previously unnamed crew members already inside boat assemblies.
    for uid,(box,reason) in crew.items():
        ref=pending[uid]['ref'];m=parts[ref]
        owners=[o for o in items if o['type']=='B' and o['model']['key']==m['key'] and o['model']['offset']<=m['offset']<o['model']['offset']+o['model']['count']]
        assert len(owners)==1,ref
        a=owners[0]
        o=row(uid,'舟中人 · '+uid[-2:],box,'原卷复核',False,a['id'])
        placed(o,ref,m)
        items.append(o)
    assert all(o.get('model') for o in items if o['type'] in 'THKBPQ')
    assert len({o['id'] for o in items})==len(items)
    items.sort(key=lambda o:(o['panel'],-o['box'][0]-.5*o['box'][2],o['id']))
    data['note']+=' 群组与子件共享数据。复核结果见 review.csv。待辨树默认隐藏。'
    publish_review(audit,data)
    current={k[0] for k in catalog}|{'draft'+k[0] for k in catalog if len(k)>4}
    for f in atlas.glob('*.gsp'):
        if f.stem not in current and f.stem.startswith(('budT','penT','penQ','penB','draftbud','draftpen')):
            f.unlink()
    write_register(data)
    Path('components.json').write_text(json.dumps(parts,indent=1))
    Path('catalog.json').write_text(json.dumps(catalog,indent=1))
    Path('study-bounds.json').write_text(json.dumps({o['model']['key']:o['model']['size'] for o in items if o['id'] in groups}))
    print('Unique object splats',sum(q[3] for q in catalog),Counter(o['type'] for o in items if o['scope']=='单件'))
    from shore_detail import build as bake_shores
    bake_shores()
    from ledge import build as carve_ledge
    carve_ledge()
    from terrace import create as carve_footprints
    carve_footprints()
    from sightlines import build as plan_near_views
    plan_near_views()
    from moving import build as rig
    rig()
if __name__=='__main__':assemble()
