"""Independent audit of differential 3DGS tiles and inferred ground contacts."""
from pathlib import Path
import numpy as np
from collections import Counter,defaultdict
from contact import sin,cos,atlas,read,position,projections
from shore_detail import MAGIC,frame
import gzip,json
def raw(name):
    return np.frombuffer(gzip.decompress((atlas/(name+'.gsp')).read_bytes()),'u1').reshape(16,-1).T
def check():
    stats=read('checks/v7/shore.json')
    anchors=read('checks/v7/anchors.json')
    manifest={r['id']:r for r in read('public/register/items.json')['items']}
    report={}
    merged=read('public/register/review.json')['rows']
    again=[r for r in merged if r.get('previous')=='待辨']
    assert len(again)==22
    report['again']=Counter(r['status'] for r in again)
    for r in again:
        assert (r['id'] in manifest)==(r['status'] in ['待辨','校正'])
        if r['status']=='合并':assert r['match'] in manifest
    assert len(anchors)==sum('seat' in o for o in manifest.values())
    for block in stats['tiles']:
        idx=block['tile']
        data=gzip.decompress((atlas/f'shore{idx:02}.gsz').read_bytes())
        magic,n,drop,add=np.frombuffer(data,'<u4',count=4).tolist()
        assert (magic,n,drop,add)==(MAGIC,block['base'],block['parents'],block['children'])
        base=raw(f'near{idx:02}')
        ids=np.frombuffer(data,'<u4',count=drop,offset=16)
        fine=np.frombuffer(data,'u1',offset=16+4*drop).reshape(16,add).T
        assert n==len(base) and len(ids)==len(set(ids)) and np.all(ids[:-1]<ids[1:]) and np.all(ids<n)
        assert fine[:,12:15].min()>0 and fine[:,3].min()>0
        count=np.where(np.exp((base[ids,12:15].astype(float).max(1)-1)*21/254-12)>.89,3,2)
        assert count.sum()==add
        assert np.array_equal(fine[:,[10,11,15]],np.repeat(base[ids][:,[10,11,15]],count,axis=0))
        p=np.ascontiguousarray(fine[:,4:10]).view('<f2').astype(float)
        b=np.ascontiguousarray(base[ids,4:10]).view('<f2').astype(float)
        assert np.isfinite(p).all()
        if len(ids):
            assert np.max(np.abs(np.add.reduceat(p,count.cumsum()-count,axis=0)/count[:,None]-b))<.26
    assert len(stats['tiles'])==36
    report['refinement']={k:v for k,v in stats.items() if k!='tiles'}
    peaks={p['key']:p for p in read('peaks.json').values()}
    by=defaultdict(list)
    for uid,a in anchors.items():
        assert a==manifest[uid]['seat']
        by[a['source']].append((uid,a))
    errors=[];extensions={}
    for key,rows in by.items():
        arr=raw(key)
        if key.startswith('peak'):
            m=peaks[key];arr=arr[:m['front']];origin=m['origin']
        else:origin=[768+384*int(key[-2:]),100,0]
        pts=np.ascontiguousarray(arr[:,4:10]).view('<f2').astype('f4')+np.array(origin,dtype='f4')
        from scipy.spatial import cKDTree
        kd=cKDTree(projections(pts))
        for uid,a in rows:
            x,v=position(manifest[uid]);h=a['h']
            q=np.array([x,h/cos,(v-400+h)/sin])
            assert np.max(abs(projections(q[None,:])[0]-[x,v]))<.0001
            hits=kd.query_ball_point([x,v],3.65)
            local=arr[hits];offset=pts[hits]-q
            size=np.exp((local[:,12:15].astype(float)-1)*21/254-12)
            sigma=np.min(np.linalg.norm(np.einsum('ij,ijk->ik',offset,frame(local))/size,axis=1))
            if sigma>3.:errors.append([uid,key,round(float(sigma),2),a['after']])
            if 'tie' in a:
                end=q+np.array(a['tie'])
                ix=np.argmin(np.linalg.norm(pts[hits]-end,axis=1))
                assert np.linalg.norm(pts[hits[ix]]-end)<.001
                m=manifest[uid]['model']
                obj=raw(m['key'])[m['offset']:m['offset']+m['count']]
                actual=np.ascontiguousarray(obj[:,4:10]).view('<f2').astype(float)+m['origin']
                dist=(actual-pts[hits[ix]])@frame(local)[ix]/size[ix]
                closest=float(np.linalg.norm(dist,axis=1).min())
                extensions[uid]=round(closest,4)
                assert closest<2.5,(uid,closest)
            else:assert sigma<2.36,(uid,sigma)
    for t in 'THK':
        subset=[a for a in anchors.values() if a['type']==t]
        report[t]=dict(anchors=len(subset),changed=sum(a['h0']!=a['h'] for a in subset),
             before=sum(a['before']>2 for a in subset),after=sum(a['after']>2 for a in subset),
             before99=float(np.percentile([a['before'] for a in subset],99)),after99=float(np.percentile([a['after'] for a in subset],99)))
    report['outside3sigma']=errors
    report['supportSigma']=extensions
    report['passed']=True
    Path('checks/v7/contacts.json').write_text(json.dumps(report,indent=1,ensure_ascii=False),encoding='utf8')
    print(report['T'],len(errors),sorted(errors,key=lambda r:-r[2])[:8])
if __name__=='__main__':check()
