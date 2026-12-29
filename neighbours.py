"""Account for solid foreground objects in selected dense groves and villages."""
import numpy as np
from functools import lru_cache
from pathlib import Path
import json
from terrace import plain,points
from contact import read
from collections import defaultdict
review='T-0350-04,T-0350-A03,T-0350-05,T-0350-07,T-0350-09,T-0750-02,K-0458,H-0306-03,T-0147-03,T-0147-A01,T-0147-A02,T-0147-A03,K-0207-03,K-0207-04,T-0302-01,T-0302-02,H-1006,T-0943-05,T-0943-06,T-0943-07,H-0102,K-1103-02,T-0841-03,T-0855-22,T-0855-21,T-0841-A01,T-0841-A02,H-0807-03,H-0807-02,T-0954-A01,T-1145-12,T-1145-A08'.split(',')
@lru_cache(32)
def data(key):return plain(key)
def obstacle(o,items):
    x,y,z=o['world'];center=np.array([x,y,z])
    support=154
    field=np.zeros((2*support,)*3,'u1')
    for entry in items:
        if entry['id']==o['id'] or entry['confidence']=='待辨' or entry['scope']!='单件' or entry['type'] not in 'TKHQB':continue
        m=entry['model']
        if (np.abs(np.array(entry['world'])-center)>support+np.array(m['size'])*.5).any():continue
        a=data(m['key'])[m['offset']:m['offset']+m['count']]
        p=points(a,m['origin'])-center+support
        if entry['type']=='T':
            # Preserve sparse foliage. Greater weight on the lower trunk.
            p=p[p[:,1]<(support-y+entry['world'][1]+m['size'][1]*.18)]
        ijk=np.floor(p).astype('i4')
        ijk=ijk[((ijk>=0)&(ijk<2*support-1)).all(1)]
        if entry['type']=='T':
            field[tuple(ijk.T)]=1
        else:
            for i,j,k in np.ndindex(2,2,2):field[tuple((ijk+[i,j,k]).T)]=1
    def sample(q):
        p=(q-center+support).round().astype('i4').clip(0,2*support-1)
        return field[tuple(p.reshape(-1,3).T)].reshape(p.shape[:-1])
    return sample
def refine():
    import sightlines as s
    items=read('public/register/items.json')['items']
    views=read('sightlines.json');scores=read('checks/v8/sight.json')
    groups=defaultdict(list);log={}
    for o in items:
        if o['id'] in review:groups[int((o['world'][0]-576)//384)].append(o)
    for t,obs in groups.items():
        probe=s.volume(t)
        for o in obs:
            id=o['id'];test=obstacle(o,items)
            metrics=[s.score(o,probe,aspect,test) for aspect in [1.60,.465]]
            log[id]=metrics
            if max(m[1][1] for m in metrics)>.52:continue
            views[id]=[m[0] for m in metrics];scores[id]=[m[1] for m in metrics]
            print(id,metrics[0])
            del test
        del probe
    Path('sightlines.json').write_text(json.dumps(views,separators=(',',':')))
    Path('checks/v8/sight.json').write_text(json.dumps(scores,indent=1))
    Path('checks/v8/neighbours.json').write_text(json.dumps(log,indent=1))
if __name__=='__main__':refine()
