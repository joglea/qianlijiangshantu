"""Compare the densely sampled back separately from the deliberate, thin
lines and the foliage. Verify placement against decoded surface Gaussians."""
import json,gzip,hashlib
from pathlib import Path
from collections import Counter
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
import numpy as np
read=lambda p:json.loads(Path(p).read_text(encoding='utf8'))
def raw(path):
    return np.frombuffer(gzip.decompress(path.read_bytes()),'u1').reshape(16,-1).T
def xyz(b):
    return np.ascontiguousarray(b[:,4:10]).view('<f2').astype(float)
def width(b):
    return np.exp((b[:,12:15].astype(float)-1)*21/254-12)
def digest(b):return hashlib.sha256(b.tobytes()).hexdigest()
def firstaxis(b):
    uv=b[:,10:12].astype(float)/127.5-1
    z=1-np.abs(uv).sum(1)
    uv-=np.sign(uv)*np.maximum(-z,0)[:,None]
    ax=np.column_stack([uv,z])
    ax/=np.linalg.norm(ax,axis=1)[:,None]
    return Rotation.from_rotvec(ax*(b[:,15]*np.pi/255)[:,None]).as_matrix()[:,:,0]
def characteristics(buf):
    size=width(buf)
    return dict(n=len(buf),p95=float(np.percentile(size[:,0],95)),p99=float(np.percentile(size[:,0],99)),
      longest=float(np.max(size[:,0])),ratio99=float(np.percentile(size[:,0]/size[:,1],99)),
      major=np.bincount(buf[:,12],minlength=256).tolist())
def aggregate(counts):
    a=np.sum(counts,axis=0)
    def size(q):return round(float(np.exp((np.searchsorted(np.cumsum(a),q*a.sum())-1)*21/254-12)),5)
    return dict(n=int(a.sum()),median=size(.5),p95=size(.95),p99=size(.99),max=size(1.))
baseline=Path('checks/base9')
archive=baseline/'site/atlas'
live=read('peaks.json')
ref=read(baseline/'peaks.json') if archive.exists() else read('v9-brush.json')
assert len(ref)==len(live)==128
result={};before=[];after=[];feet=[];total=Counter()
for k,m in live.items():
    v=ref[k];c=m['craft'];n=m['front']
    name=m['key']+'.gsp'
    buf=raw(Path('public/atlas')/name)
    if archive.exists():
        old=raw(archive/name)
        v['profile']=characteristics(old[v['front']:v['shell']])
        v['faceHash']=digest(old[:v['front']])
    assert n==v['front'] and v['faceHash']==digest(buf[:n]),k
    assert v['form']==m['form'] and v['crest']==m['crest'] and v['origin']==m['origin'],k
    assert len(buf)==m['count'] and m['marks']==c['strokes']+c['rim']+c['plants']
    assert c['plants']==70*c['clumps'] and c['strokes'] and c['rim'] and c['clumps']
    assert np.isfinite(xyz(buf)).all() and buf[:,12:15].min()>0 and buf[:,3].min()>0
    backs=buf[n:m['shell']]
    q=characteristics(backs)
    oldq=v['profile']
    assert q['longest']<.61 and q['p99']<oldq['p99'] and q['ratio99']<oldq['ratio99'],(k,q['p99'],oldq['p99'])
    before.append(oldq['major']);after.append(q.pop('major'))
    stems=buf[-c['plants']:][:c['clumps']]
    # Encoded Gaussian is centred on the first segment. Its major
    # standard deviation is 0.56 times segment length.
    roots=xyz(stems)-firstaxis(stems)*(width(stems)[:,0:1]/1.12)
    dist=cKDTree(xyz(backs)).query(roots)[0]
    feet.extend(dist.tolist())
    assert dist.max()<1.15,(k,float(dist.max()))
    for field in ('strokes','rim','plants','clumps'):total[field]+=c[field]
    total.update(front=n,old=v['count'],new=m['count'],low=m['low'])
    result[k]=dict(front=n,rear=q,detail=c,root95=round(float(np.percentile(dist,95)),4),rootMax=round(float(dist.max()),4))
if archive.exists():Path('v9-brush.json').write_text(json.dumps(ref,separators=(',',':')))
summary=dict(total)
summary.update(before=aggregate(before),after=aggregate(after),rootMax=max(feet),root95=float(np.percentile(feet,95)),models=len(result))
print(summary)
Path('checks/v10/geometry.json').write_text(json.dumps(dict(summary=summary,peaks=result,passed=True),indent=1))
