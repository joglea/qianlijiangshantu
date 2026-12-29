"""Count thin dark ridges with brighter pixels on both sides at identical poses.
The detector is a diagnostic, not a count of defects or an artistic similarity score.
"""
from pathlib import Path
from PIL import Image, ImageFilter
import json
import numpy as np

root = Path('checks/v19')
old = Path('checks/v18')

def measure(path):
    source = Image.open(path).convert('L')
    a = np.asarray(source.filter(ImageFilter.GaussianBlur(.72)), dtype='f')
    # A thin groove should be darker than BOTH adjacent sides, and run
    # continuously for at least five pixels on one of four local axes.
    response = np.zeros_like(a)
    for x,y in [(1,0),(0,1),(1,1),(1,-1)]:
        offset = 3 if not (x and y) else 2
        step = (offset*x,offset*y)
        edge = np.minimum(np.roll(a,step,(0,1)),np.roll(a,(-step[0],-step[1]),(0,1)))-a
        continuity = sum(np.roll(edge,(i*y,-i*x),(0,1)) for i in range(-2,3))/5
        response = np.maximum(response, np.minimum(edge,continuity))
    core = response[8:-8,8:-8]
    hi = np.asarray(source,dtype='f') - np.asarray(source.filter(ImageFilter.GaussianBlur(1.4)),dtype='f')
    return dict(thin=int((core>12).sum()), pixels=int(core.size), contrast=float(np.mean(np.abs(hi))))

def compare(paths):
    rows = {name:[measure(a),measure(b)] for name,a,b in paths}
    def summary(i):
        frame = [row[i] for row in rows.values()]
        return dict(thin=sum(q["thin"] for q in frame),pixels=sum(q["pixels"] for q in frame),
                    contrast=round(float(np.mean([q["contrast"] for q in frame])),3))
    return dict(before=summary(0),after=summary(1),count=len(rows),
                fewer=sum(a["thin"]>b["thin"] for a,b in rows.values()),rows=rows)

result = {}
for mode in ['macro','brush']:
    names=sorted((root/'after').glob('M-????-'+mode+'.jpg'))
    assert len(names)==128
    result[mode]=compare((p.name,old/'after'/p.name,p) for p in names)
names=['M-'+n+'-'+suffix+'.jpg' for n in ['0206','0511','0801'] for suffix in ['a','b']]
result["turn"]=compare((n,old/n,root/n) for n in names)
for k,d in result.items():
    print(k,d['before'],d['after'],d['fewer'])
assert result['turn']['rows']['M-0511-a.jpg'][1]['thin'] < result['turn']['rows']['M-0511-a.jpg'][0]['thin']
assert result['macro']['after']['thin'] < result['macro']['before']['thin']
result['passed']=True
(root/'lines.json').write_text(json.dumps(result,indent=1),encoding='utf8')
