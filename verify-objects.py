"""Verify separable 3D ranges, measured roots and proxy data before packaging."""
from pathlib import Path
import gzip,json
import numpy as np
from collections import Counter,defaultdict
def read(file):
    return json.loads(Path(file).read_text(encoding='utf8'))
def block(key):
    return np.frombuffer(gzip.decompress(Path('public/atlas',key+'.gsp').read_bytes()),'u1').reshape(16,-1).T
items={o['id']:o for o in read('public/register/items.json')['items'] if o['type'] in 'THKBPQ'}
orig=[o for o in items.values() if o['scope']=='单件']
bykey=defaultdict(list);children=defaultdict(list)
for o in items.values():
    assert o['model']['count']>0
    bykey[o['model']['key']].append(o)
    if 'parent' in o:children[o['parent']].append(o)
    assert o.get('basis')!='墨线候选' or o['confidence']=='待辨'
for o in items.values():
    if o['scope']!='群组':continue
    kids=sorted(children[o['id']],key=lambda k:k['model']['offset'])
    offset=o['model']['offset']
    assert len(kids)>1
    for kid in kids:
        m=kid['model'];assert m['key']==o['model']['key']
        assert offset==m['offset'] and kid['scope']=='单件' and kid['type']==o['type']
        offset+=m['count']
    assert offset==o['model']['offset']+o['model']['count']
heights=[];errors=[];registered=[]
for key,group in bykey.items():
    data=block(key)
    for o in group:
        m=o['model'];start=m['offset']
        p=np.ascontiguousarray(data[start:start+m['count'],4:10]).view('<f2').astype(float)+m['origin']
        assert np.linalg.matrix_rank(np.cov(p.T))==3
        if 'stem' not in o:continue
        x,y,lean=o['stem']
        h=o['box'][3]*.3625/np.sqrt(1-.405**2)
        # In the lower bole, even the skin alone must leave no centre gap
        # larger than 2.45 percent of tree height. This catches broken segments.
        lower=p[:,1].min()
        yvals=np.sort((p[:,1]-lower)/h)
        maxgap=np.max(np.diff(yvals[(yvals>.056)&(yvals<.31)]))
        if maxgap>.0245:errors.append((o['id'],float(maxgap)))
        heights.append(maxgap)
        # Nearest ink at the independently recorded root projection.
        dist=np.hypot(p[:,0]/.3625-x,(400+.405*p[:,2]-np.sqrt(1-.405**2)*p[:,1])/.3625-y)
        registered.append(float(dist.min()))
        assert dist.min()<4,(o['id'],dist.min())
low=0
for entry in read('catalog.json'):
    if len(entry)==5:
        data=block('draft'+entry[0]);assert len(data)==entry[4] and data[:,12:15].min()>0
        low+=len(data)
assert not errors,errors[:10]
report=dict(records=len(items),single=len(orig),groups=len(items)-len(orig),counts=Counter(o['type'] for o in orig),
    bases=Counter(o.get('basis','原卷框') for o in orig),status=Counter(o['confidence'] for o in orig),draft=low,
    rootChecks=len(registered),rootMaxNearestPixels=max(registered),maxBoleGapRatio=float(max(heights)),passed=True)
Path('checks/six.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(report)
