import json,hashlib,numpy as np,gzip
from pathlib import Path
def read(k):
    return json.loads(Path(k+'.json').read_text(encoding='utf8'))
peaks,extra=read('peaks'),read('reverse14')
summary=dict(peaks=0,front=0,rock=0,trees=0,treeSplats=0,total=0,maxRootGap=0,fallSplats=0)
def xyz(a):return np.ascontiguousarray(a[:,4:10]).view('<f2').astype('f4')
for code,base in peaks.items():
    key='peak'+code
    m=extra[key]
    a=np.frombuffer(gzip.decompress(Path('public/atlas/'+key+'.gsp').read_bytes()),'u1').reshape(16,-1).T
    assert len(a)==base['count'] and hashlib.sha256(a[:base['front']].tobytes()).hexdigest()==m['front']
    path=Path('public/relief/'+key+'.gsz')
    assert path.read_bytes()==Path('dist/relief/'+key+'.gsz').read_bytes()
    b=np.frombuffer(gzip.decompress(path.read_bytes()),'u1').reshape(-1,16)
    assert len(b)==m['count']==m['trees']*m['perTree']+m['rock']
    assert b[:,12:15].min()>0 and b[:,3].min()>0 and np.isfinite(xyz(b)).all()
    assert base['front']<=min(m['anchor']) and max(m['anchor'])<base['shell']
    assert len(set(m['anchor']))==m['trees']
    # The first two Gaussian trunk segments straddle the source attachment.
    start=xyz(b[m['rock']::m['perTree']])
    offset=np.linalg.norm(start-xyz(a[m['anchor']]),axis=1)
    assert (offset<np.array(m['height'])*.148+.32).all()
    summary['maxRootGap']=max(summary['maxRootGap'],float(offset.max()))
    summary['front']+=base['front']
    summary['trees']+=m['trees']
    summary['rock']+=m['rock']
    summary['treeSplats']+=m['trees']*m['perTree']
    summary['total']+=len(b)
    summary['peaks']+=1
water={o['id']:o['model'] for o in read('public/register/items')['items'] if o['type']=='V' and o.get('model')}
assert len(water)==11 and len(peaks)==128
for key,rows in read('falls').items():
    for lo,hi,item,top,foot in rows:
        m=water.pop(item)
        assert lo==m['offset'] and hi==lo+m['count'] and key==m['key'] and top>foot
        summary['fallSplats']+=hi-lo
assert not water
print(summary)
import os
(Path(os.environ.get('QIANLI_CHECK_DIR','checks/v14'))/'models.json').write_text(json.dumps(dict(summary=summary,passed=True),indent=2))
