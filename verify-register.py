"""Coverage, binding, projection and geometry checks. Run after populate.py and folio.mjs."""
import csv,gzip,json,hashlib
from pathlib import Path
from collections import Counter
from math import sqrt
import numpy as np

root=Path('public/register')
data=json.loads((root/'items.json').read_text(encoding='utf-8'))
items={o['id']:o for o in data['items']}
groups={name:(origin,n) for name,origin,r,n,*_ in json.loads(Path('catalog.json').read_text())}
peaks=json.loads(Path('peaks.json').read_text())
groups.update({m['key']:(m['origin'],m['count']) for m in peaks.values()})
assert data['sha256']==hashlib.sha256(Path('reference/scroll.jpg').read_bytes()).hexdigest()
with (root/'items.csv').open(encoding='utf-8-sig',newline='') as f:
    rows=list(csv.reader(f))
assert all(len(r)==len(rows[0]) for r in rows)
assert [r[0] for r in rows[1:]]==list(items)
assert len(items)==len(data['items'])
assert {o['panel'] for o in items.values()}==set(range(1,13))
assert {o['type'] for o in items.values()}==set(data['types'])
parts={}
review=[]
for k,o in items.items():
    x,y,w,h=o['box']
    assert 0<=x<x+w<=39974 and 0<=y<y+h<=1600 and np.isfinite(o['world']).all()
    if 'model' not in o:continue
    m=o['model']
    origin,n=groups[m['key']]
    a=m['offset']
    b=a+m['count']
    assert 0<=a<b<=n and m['origin']==origin and m['center']==o['world']
    if m['key'] not in parts:
        raw=gzip.decompress(Path('public/atlas',m['key']+'.gsp').read_bytes())
        parts[m['key']]=np.frombuffer(raw,'u1').reshape(16,n)
    block=parts[m['key']][:,a:b]
    assert block[12:15].min()>0
    p=np.ascontiguousarray(block[4:10].T).view('<f2').astype('f8')+origin
    assert np.isfinite(p).all()
    assert np.allclose((p.max(0)+p.min(0))*.5,m['center'],atol=.00051)
    assert np.allclose(p.max(0)-p.min(0),m['size'],atol=.00051)
    if o['type']=='M':
        assert m==peaks[k[2:]] and m['key']=='peak'+k[2:]
        assert m['marks']>0 and m['shell']>m['sole']>0
        assert m['count']==m['shell']+m['sole']+m['marks']
        assert min(m['size'])>3 and np.linalg.matrix_rank(np.cov(p.T))==3
        small=gzip.decompress(Path('public/atlas','ridge'+k[2:]+'.gsp').read_bytes())
        assert len(small)==16*m['low'] and m['low']<m['count']
        assert min(small[12*m['low']:15*m['low']])>0
    if 'parent' in o:
        g=items[o['parent']]['model']
        assert g['key']==m['key'] and g['offset']<=a and b<=g['offset']+g['count']
    # Flag obvious mismatches while allowing for thin sloping hulls, masts and estimated height.
    X,Y,Z=m.get('crest',o['world'])
    dx=X/.3625-x-w/2
    dy=(400+.405*Z-sqrt(1-.405**2)*Y)/.3625-y-h/2
    if abs(dx)>w*.60+6 or abs(dy)>h*.60+6:
        review.append([k,o['name'],round(dx),round(dy)])
report=dict(entries=len(items),linked=sum('model' in o for o in items.values()),children=sum('parent' in o for o in items.values()),
    scopes=Counter(o['scope'] for o in items.values()),status=Counter(o['confidence'] for o in items.values()),
    byType={label:[sum(o['type']==k for o in items.values()),sum(o['type']==k and 'ref' in o for o in items.values())] for k,label in data['types'].items()},
    byPanel=Counter(o['panel'] for o in items.values()),projectionReview=review)
Path('checks/register.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(report)
if review:raise AssertionError('Review the mismatched projected centres above')
