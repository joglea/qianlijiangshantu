"""Seat small objects on the rendered slope while keeping their painted (x,v) fixed.
The navigation grid is conservative, so use only the visible side of real splats.
"""
from pathlib import Path
from collections import defaultdict, Counter
import gzip,json,math
import numpy as np
from scipy.spatial import cKDTree
sin=.405
cos=math.sqrt(1-sin*sin)
atlas=Path('public/atlas')
def read(file):return json.loads(Path(file).read_text(encoding='utf8'))
def xyz(key,origin,n=None):
    raw=np.frombuffer(gzip.decompress((atlas/(key+'.gsp')).read_bytes()),'u1').reshape(16,-1)
    return np.ascontiguousarray(raw[4:10,:n].T).view('<f2').astype('f4')+np.asarray(origin,dtype='f4')
def position(o):
    a,b,w,h=o['box']
    return ((o['stem'][0] if 'stem' in o else a+.5*w)*.3625,(b+h)*.3625)
def projections(s):
    return np.column_stack([s[:,0],400+.405*s[:,2]-cos*s[:,1]])
def measure(items,write=True):
    land=np.hstack([np.load(f'checks/land{i:02}.npy') for i in range(36)])
    anchors=[o for o in items if 'stem' in o or (o['scope']=='单件' and o['type'] in 'HK' and (not o.get('ref') or o['ref'].startswith(('penH','penK'))))]
    if not anchors:return {}
    uv=np.array([position(o) for o in anchors])
    old=land[np.rint(uv[:,1]).astype(int).clip(0,579),(np.rint(uv[:,0]).astype(int)-576).clip(0,13823)].astype(float)
    # Front samples can occur twice at a lowered bed. Never average the summit
    # with the recessed bed or interpolate through the rim of a cliff.
    candidates=[[] for _ in anchors]
    nearSurfaces=[[] for _ in anchors]
    def visit(key,origin,indices,n=None):
        if not len(indices):return
        p=xyz(key,origin,n)
        screen=projections(p)
        low=uv[indices].min(0)-5;high=uv[indices].max(0)+5
        mask=(screen[:,0]>low[0])&(screen[:,0]<high[0])&(screen[:,1]>low[1])&(screen[:,1]<high[1])
        if not mask.any():return
        p=p[mask];screen=screen[mask]
        kd=cKDTree(screen)
        hits=kd.query_ball_point(uv[indices],3.65)
        for row,idx in zip(indices,hits):
            if not idx:continue
            nearSurfaces[row].append(p[idx])
            delta=screen[idx]-uv[row]
            d=np.linalg.norm(delta,axis=1)
            if d.min()>1.6:continue
            y=p[idx,1]*cos
            use=(d<=max(1.15,d.min()+.42))
            level=y[use][d[use].argmin()]
            keep=(np.abs(y-level)<1.32)&(d<max(1.44,d.min()+.4))
            weights=1/(.058+d[keep]**2)
            q=float(np.average(y[keep],weights=weights))
            if keep.sum()>=4:
                basis=np.column_stack([np.ones(keep.sum()),delta[keep]])
                R=np.linalg.lstsq(basis*np.sqrt(weights[:,None]),y[keep]*np.sqrt(weights),rcond=None)[0]
                if np.linalg.norm(R[1:])<1.4 and abs(R[0]-q)<.43:q=float(R[0])
            candidates[row].append((max(0,q),key))
    for i in range(36):
        mid=768+i*384
        visit(f'near{i:02}',[mid,100,0],np.flatnonzero(np.abs(uv[:,0]-mid)<196))
    for m in read('peaks.json').values():
        visit(m['key'],m['origin'],np.flatnonzero(np.abs(uv[:,0]-m['center'][0])<m['size'][0]/2+5),m['front'])
    report={}
    for i,(x,v) in enumerate(uv):
        h0=float(old[i]);q=anchors[i]
        def loc(h):return np.array([x,h/cos,(v-400+h)/sin])
        samples=np.vstack(nearSurfaces[i])
        if not candidates[i]:continue
        h,key=max(candidates[i])
        def gap(h):
            return float(np.linalg.norm(samples-loc(h),axis=1).min())
        before=gap(h0);after=gap(h)
        # Ignore fluctuations smaller than the painted footprint unless they
        # put the object behind the independently modeled peak.
        if abs(h-h0)<.13 or ((after>before or after>2.7) and h<h0+.42):h=h0
        report[q['id']]=dict(source=key,h0=round(h0,4),h=round(h,4),
           before=round(before,4),after=round(gap(h),4),type=q['type'])
    # At the edge of a cliff the centroid of a footprint is a poor estimate
    # of contact. Along the original viewing ray solve for the closest point
    # inside an actual oriented Gaussian, in standard deviations. Do not bridge
    # adjacent depth layers or move an anchor across the painted surface.
    from shore_detail import frame
    groups=defaultdict(list)
    indicesById={o['id']:i for i,o in enumerate(anchors)}
    for o in anchors:
        if o['id'] in report:groups[report[o['id']]['source']].append(o)
    peaks={m['key']:m for m in read('peaks.json').values()}
    for source,marks in groups.items():
        raw=np.frombuffer(gzip.decompress((atlas/(source+'.gsp')).read_bytes()),'u1').reshape(16,-1).T
        if source in peaks:
            raw=raw[:peaks[source]['front']];origin=peaks[source]['origin']
        else:origin=[768+384*int(source[-2:]),100,0]
        p=np.ascontiguousarray(raw[:,4:10]).view('<f2').astype('f4')+np.asarray(origin,dtype='f4')
        kd=cKDTree(projections(p))
        for o in marks:
            rec=report[o['id']];x,v=position(o);h=rec['h']
            idx=kd.query_ball_point([x,v],3.65)
            data=raw[idx];offset=p[idx]-[x,h/cos,(v-400+h)/sin]
            scale=np.exp((data[:,12:15].astype(float)-1)*21/254-12)
            R=frame(data)/scale[:,None,:]
            ray=np.einsum('j,ijk->ik',[0,1/cos,1/sin],R)
            local=np.einsum('ij,ijk->ik',offset,R)
            before=np.min(np.linalg.norm(local,axis=1))
            dh=(np.sum(ray*local,1)/np.sum(ray*ray,1)).clip(max(-h,-2.5),2.5)
            err=np.linalg.norm(local-dh[:,None]*ray,axis=1)
            dist=np.linalg.norm(offset-dh[:,None]*[0,1/cos,1/sin],axis=1)
            j=np.argmin(err+.13*dist+.12*abs(dh))
            if before>1.34 and err[j]+.02<before and (dist[j]<2 or err[j]<2):
                rec['h']=round(h+float(dh[j]),4)
            delta=rec['h']-h
            dif=offset-delta*np.array([0,1/cos,1/sin])
            lengths=np.linalg.norm(dif,axis=1)
            sigma=np.linalg.norm(local-delta*ray,axis=1)
            centres=np.vstack(nearSurfaces[indicesById[o['id']]])
            anchor=[x,rec['h']/cos,(v-400+rec['h'])/sin]
            rec['after']=round(float(np.linalg.norm(centres-anchor,axis=1).min()),4)
            if sigma.min()>2.35:
                k=np.argmin(lengths+.04*sigma+.32*np.maximum(dif[:,1],0))
                assert lengths[k]<3.8,(o['id'],lengths[k])
                rec['tie']=dif[k].round(4).tolist()
            rec['initialSigma']=round(float(before),3)
    if write:
        Path('checks/v7').mkdir(exist_ok=True,parents=True)
        Path('checks/v7/anchors.json').write_text(json.dumps(report,indent=1))
    for k in 'THK':
        w=[r for r in report.values() if r['type']==k]
        if w:
            print(k,len(w),'shifted',sum(v['h']!=v['h0'] for v in w),'waterline',sum(v['h']<.25 for v in w),'p90,p99,max',*[np.percentile([v[t] for v in w],[90,99,100]).round(2) for t in ['before','after']], 'largest shift',max(abs(v['h0']-v['h']) for v in w))
    return report
if __name__=='__main__':
    a=read('public/register/items.json')['items']
    for o in a:
        if o.get('model',{}).get('key','').startswith(('penH','penK')):o.pop('ref',None)
    r=measure(a)
    print(sorted(r.items(),key=lambda p:-abs(p[1]['h0']-p[1]['h']))[:6])
