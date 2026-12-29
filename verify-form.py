"""Verify mountain front invariance, contacts at the crown and sole, local
slope, representation changes and sampling. Run with optional v8 archive."""
from pathlib import Path
import json,gzip,hashlib
import numpy as np
from peaks import profiles,loft,cos,sin
from mountain_form import remodel
from contact import read
if not Path('reference/colors.npy').is_file():
    from PIL import Image
    np.save('reference/colors.npy',np.asarray(Image.open('reference/scroll.jpg').convert('RGB')))
old=Path('checks/base8/site/atlas')
base=read('checks/base8/peaks.json') if old.exists() else read('v8-forms.json')
allm=read('peaks.json')
file=Path('checks/v10')
file.mkdir(parents=True,exist_ok=True)
def buf(p):return np.frombuffer(gzip.decompress(p.read_bytes()),'u1').reshape(16,-1)
def hash_front(a,n):
    return hashlib.sha256(a[:,:n].copy().tobytes()).hexdigest()
def zrange(p):
    return np.ptp(p[:,:,2])
def bridge(P,sole,m):
    return max(np.max(abs(a-b)) for a,b in [(P[0],sole[0]),(P[-1],sole[-1]),(P[:,0],sole[:,0]),(P[:,-1],sole[:,-1])])
record={}
for code,M in allm.items():
    Q=base[code];n=M['front'];N=M['count']
    f=Path('public/atlas')/(M['key']+'.gsp')
    data=buf(f)
    if old.exists():
        before=buf(old/f.name);Q['reference']=hash_front(before,Q['front'])
    assert hash_front(data,n)==Q['reference'] and n==Q['front'] and M['origin']==Q['origin'] and M['crest']==Q['crest'],code
    assert data.shape==(16,N) and N>n and len(data[0,n:M['shell']])
    assert data[12:15].min()>0 and data[3].min()>0
    coords=np.ascontiguousarray(data[4:10].T).view('<f2').astype(float)+M['origin']
    assert np.isfinite(coords).all()
    a,b,m=loft(code);P,F,marks=remodel(a.copy(),m,profiles[code],code)
    assert marks==M['form']
    seam=bridge(P,F,m)
    # Rear points may project into the paint but never past the skyline.
    v=400+P[:m+1,:,2]*sin-P[:m+1,:,1]*cos
    assert np.min(v-v[-1])>=-1.e-4 and seam<1.e-4
    dz=np.diff(P[:m+1,:,2],axis=0)
    assert dz.min()>-.0001 and np.array_equal(a[m:],P[m:])
    delta=np.linalg.norm(P[:m]-a[:m],axis=-1)
    assert np.percentile(delta,95)>.08
    # Footprint area in plan. Treat each advancing lane as a column of the
    # loft. Report projected span, not the area of the painted front.
    span=np.max(P[:m+1,:,2],axis=0)-np.min(P[:m+1,:,2],axis=0)
    oldspan=np.max(a[:m+1,:,2],axis=0)-np.min(a[:m+1,:,2],axis=0)
    axes=np.exp((data[12:15,n:M['shell']].T.astype(float)-1)*21/254-12)
    record[code]=dict(front=n,rear=M['shell']-n,forms=marks,originalDepth=Q['size'][2],depth=M['size'][2],
        delta95=round(float(np.percentile(delta,95)),3),maxSeam=float(seam),clearance=float(np.min(v-v[-1])),
        areaRatio=round(float(np.sum(span)/np.sum(oldspan)),4),axis99=round(float(np.percentile(axes.max(1),99)),4),
        oldCount=Q['count'],newCount=N)
if old.exists():
    Path('v8-forms.json').write_text(json.dumps(base,separators=(',',':')))
assert len(record)==128
agg=dict(front=sum(q['front'] for q in record.values()),new=sum(q['newCount'] for q in record.values()),
          old=sum(q['oldCount'] for q in record.values()),manual=sum(q['forms']['tuned'] for q in record.values()),
          wider=sum(q['areaRatio']>1 for q in record.values()),delta95=float(np.median([q['delta95'] for q in record.values()])),
          maxSeam=max(q['maxSeam'] for q in record.values()))
(file/'seams.json').write_text(json.dumps(dict(passed=True,summary=agg,peaks=record),indent=1))
print(agg)
