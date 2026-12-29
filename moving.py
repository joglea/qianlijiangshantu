"""Build per-range motion metadata in object space. Preserve the boat's deck frame for its crew."""
import json,zlib
from pathlib import Path
from collections import defaultdict, Counter
import numpy as np
from terrace import root
from contact import read
def build():
    items=read('public/register/items.json')['items']
    items=[o for o in items if o['scope']=='单件' and o['type'] in 'TBP']
    by={o['id']:o for o in items}
    counts={q[0]:q[3] for q in read('catalog.json')}
    draft={q[0]:q[4] for q in read('catalog.json') if len(q)>4}
    boats=[o for o in items if o['type']=='B']
    data=[[0]*16,[0,0,0,4]+[0]*12];ranges=defaultdict(list)
    def vessel(o):
        if o['type']=='B':return o
        if o['type']!='P':return None
        if o.get('parent') in by and o['parent'].startswith('B'):return by[o['parent']]
        m=o['model']
        for b in boats:
            u=b['model']
            if u['key']==m['key'] and u['offset']<=m['offset']<u['offset']+u['count']:return b
        return None
    def phase(o):return round(zlib.crc32(o['id'].encode())%6283/1000,3)
    crew={}
    for o in sorted(items,key=lambda r:r['type']=='P'):
        m=o['model'];key=m['key'];start=m['offset'];end=start+m['count']
        kind=o['type']
        w,h,d=m['size']
        x,y,z=root(o) if kind=='T' and 'seat' in o else m['center']
        if kind!='T' or 'seat' not in o:y-=h*.5
        b=vessel(o)
        if b and kind=='P':crew[o['id']]=b['id']
        meta=[x,y,z,{'T':1,'B':2,'P':3}[kind],h,w,d,phase(o)]
        if b:meta.extend([*b['world'],phase(b),max(b['model']['size'][::2]),1.])
        else:meta.extend([0]*6)
        meta.extend([0,0])
        ix=len(data);data.append([round(float(a),4) for a in meta])
        ranges[key].append([start,end,ix])
        if key in draft:
            stride=round(counts[key]/draft[key])
            assert (counts[key]+stride-1)//stride==draft[key]
            ranges['draft'+key].append([(start+stride-1)//stride,(end+stride-1)//stride,ix])
    assert len(data)==2410
    Path('motion.json').write_text(json.dumps(dict(data=data,ranges=ranges),separators=(',',':')))
    Path('checks/v8/motion.json').write_text(json.dumps(dict(stats=Counter(o['type'] for o in items),crew=crew,passes=len(ranges)),indent=1))
    print(len(data),len(crew),len(ranges))
if __name__=='__main__':build()
