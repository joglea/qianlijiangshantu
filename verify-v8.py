"""Audit deliverable index ranges, slope replacement, paired capture metadata and timing."""
from pathlib import Path
import json,math,gzip
import numpy as np
from collections import Counter
from PIL import Image
read=lambda path:json.loads(Path(path).read_text(encoding='utf8'))
root=Path('checks/v8')
items={o['id']:o for o in read('public/register/items.json')['items']}
book=read('v7-blocked.json');latest=read(root/'sight.json');archive=read('checks/v7/sight.json')
assert book=={k:v for k,v in archive.items() if max(q[1] for q in v)>.52}
assert len(book)==104 and len(latest)==2705
assert all(pair[1]<=.52 for a in latest.values() for pair in a)
assert all(latest[k][i][1]<v[i][1] for k,v in book.items() for i in range(2))
proof=read('public/register/passes/data.json')
assert {o['id'] for o in proof}==set(book)
initial=read(root/'before/record.json')['shots']
shots=read(root/'after/record.json')['shots']
cameras=read('sightlines.json')
assert set(initial)==set(shots)==set(book)
for row in proof:
    id=row['id']
    assert all(row['score'][j]==f"{book[id][j][1]:.3f} → {latest[id][j][1]:.3f}" for j in range(2))
    o=items[id];yaw=(cameras.get(id,[None])[0] or [-.32 if id.startswith('H') else .16])[0]
    assert abs(yaw-shots[id]['yaw'])<.0001,(id,yaw,shots[id]['yaw'])
    assert abs(o['world'][0]-shots[id]['target'][0])<.001
    for stage in ('before','after'):
        with Image.open(root/stage/(id+'.jpg')) as im:
            assert im.size==(768,480)
            im.verify()
    for k in ['7','8','ink']:
        with Image.open(Path('public/register/passes')/(id+'-'+k+'.webp')) as im:im.verify()
ranges=read('motion.json')
counts=Counter(int(r[3]) for r in ranges['data'][2:])
assert counts=={1:2281,2:58,3:69}
models=read('catalog.json')
sizes={m[0]:m[3] for m in models}
sizes.update({'draft'+m[0]:m[4] for m in models if len(m)==5})
index={}
for k,v in ranges['ranges'].items():
    for a,b,i in v:
        assert 0<=a<b<=sizes[k] and 2<=i<len(ranges['data'])
        if not k.startswith('draft'):index[(k,a,b-a)]=i
for o in items.values():
    if o['type'] not in 'TBP' or o['scope']!='单件':continue
    m=o['model'];key=m['key'],m['offset'],m['count']
    tag=ranges['data'][index[key]]
    assert tag[3]==dict(T=1,B=2,P=3)[o['type']]
for pid,bid in read(root/'motion.json')['crew'].items():
    def actor(id):
        m=items[id]['model']
        return ranges['data'][index[(m['key'],m['offset'],m['count'])]]
    assert actor(pid)[8:14]==actor(bid)[8:14]
patch=read('terraces.json');totals=[sum(v[i] for v in patch.values()) for i in range(3)]
for k,(drop,extra,size) in patch.items():
    file=Path('public/atlas')/('fit-'+k+'.gsz')
    assert file.stat().st_size==size
    val=gzip.decompress(file.read_bytes())
    sig,n,d,a=map(int,np.frombuffer(val,'<u4',4))
    assert sig==0x31474b42 and d==drop and a==extra and drop<=extra<=7*drop
    ids=np.frombuffer(val,'<u4',d,16)
    assert ids[-1]<n and np.all(ids[:-1]<ids[1:])
    buf=np.frombuffer(val,'u1',a*16,16+4*d).reshape(16,-1)
    assert buf[12:15].min()>0 and buf[3].min()>0
    assert np.isfinite(np.ascontiguousarray(buf[4:10].T).view('<f2')).all()
closure=read(root/'feet.json')
assert not any(s['outside'] for s in closure['summary'].values())
rep=dict(passed=True,checked=len(latest),focus=len(book),types=Counter(k[0] for k in book),
        desktopMean=[np.mean([D[k][0][1] for k in book]) for D in (book,latest)],
        portraitMean=[np.mean([D[k][1][1] for k in book]) for D in (book,latest)],
        highest=max(v[1] for k in book for v in latest[k]),slopeReplacements=totals,
        linkedCrew=len(read(root/'motion.json')['crew']),animated=counts)
print(rep)
(root/'final.json').write_text(json.dumps(rep,indent=1))
