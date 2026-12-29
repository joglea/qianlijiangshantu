"""Check actual object samples against the active detailed bank or peak.
The metric ignores the extent of the object Gaussian. A value below 3 means
one of the sampled object centres enters a local three-sigma terrain ellipsoid.
"""
from pathlib import Path
import gzip,json
from collections import defaultdict,Counter
from functools import lru_cache
from scipy.spatial import cKDTree
from ledge import bank,pos
from contact import read,atlas,position,cos,sin
from shore_detail import frame
import numpy as np
@lru_cache(6)
def raw(k):
    return np.frombuffer(gzip.decompress((atlas/(k+'.gsp')).read_bytes()),'u1').reshape(16,-1).T
def coords(a,origin):
    return np.ascontiguousarray(a[:,4:10]).view('<f2').astype('f4')+np.array(origin,dtype='f4')
def measure():
    m=read('peaks.json')
    items=read('public/register/items.json')['items']
    by=defaultdict(list)
    for o in items:
        if 'seat' in o:by[o['seat']['source']].append(o)
    rows={}
    for key,marks in by.items():
        if key.startswith('peak'):
            p=m[key[4:]]
            buf=raw(key)[:p['front']];origin=p['origin']
        else:
            tile=int(key[-2:])
            buf=bank(tile);origin=[768+384*tile,100,0]
            if tile==34:
                data=gzip.decompress((atlas/'ledge34.gsz').read_bytes())
                magic,n,drop,add=map(int,np.frombuffer(data,'<u4',4))
                assert n==len(buf)
                ids=np.frombuffer(data,'<u4',drop,16)
                new=np.frombuffer(data,'u1',16*add,16+4*drop).reshape(16,-1).T
                assert np.all(new[:,12:15]>0) and np.all(new[:,3]>0)
                buf=np.concatenate([np.delete(buf,ids,axis=0),new])
        from terrace import installed
        if not key.startswith('peak'):buf=installed('shore'+key[-2:])
        else:buf=installed(key)
        ground=coords(buf,origin)
        kd=cKDTree(ground)
        for o in marks:
            x,v=position(o);h=o['seat']['h']
            root=np.array([x,h/cos,(v-400+h)/sin])
            model=o['model']
            data=raw(model['key'])[model['offset']:model['offset']+model['count']]
            q=coords(data,model['origin'])
            # Only test the foot neighbourhood so higher branches do not count.
            r=np.linalg.norm(q-root,axis=1)
            # The foot of a boulder is a closed, partly embedded shell,
            # not a trunk. Its centre can be empty. Test the full lower
            # half, including the contact ring around the sides.
            if o['type']=='K':
                q=q[q[:,1]<=model['center'][1]]
            else:
                q=q[r<=max(3.6,float(r.min())+.1)]
                if len(q)>360:q=q[::int(np.ceil(len(q)/360))]
            dist,hit=kd.query(q,k=8)
            unique,rev=np.unique(hit.flatten(),return_inverse=True)
            nb=buf[unique]
            scale=np.exp((nb[:,12:15].astype(float)-1)*21/254-12)
            R=(frame(nb)/scale[:,None,:])[rev].reshape(len(q),8,3,3)
            local=np.einsum('ijk,ijkl->ijl',q[:,None,:]-ground[hit],R)
            sigma=np.linalg.norm(local,axis=-1)
            rows[o['id']]=[round(float(dist.min()),4),round(float(sigma.min()),4)]
    assert len(rows)==2502
    report={t:dict(total=sum(k.startswith(t) for k in rows),outside=[k for k,r in rows.items() if k.startswith(t) and r[1]>3]) for t in 'THK'}
    print({k:(r['total'],len(r['outside']),r['outside'][:6]) for k,r in report.items()})
    print({k:rows[k] for k in ('T-0603-14','T-0552-07','T-0847-A07','T-0147-04')})
    Path('checks/v8/feet.json').write_text(json.dumps(dict(summary=report,samples=rows),indent=1))
if __name__=='__main__':measure()
