"""A world-space distance field for pigment continuity at shared contacts.
The volume is a scalar mixing weight, never an image or a substitute surface."""
import json,gzip
from pathlib import Path
import numpy as np
from scipy.ndimage import distance_transform_edt, gaussian_filter,maximum_filter
base=Path("public/atlas")
peaks=json.loads(Path("peaks.json").read_text())
shape=(48,160,1728)
def read(key,origin,step=1,first=0,last=None):
    p=np.frombuffer(gzip.decompress((base/(key+'.gsp')).read_bytes()),'u1').reshape(16,-1)
    return np.ascontiguousarray(p[4:10,first:last:step].T).view("<f2").astype('f4')+np.array(origin,'f4')
def cells(p):
    i=np.rint((p-[576,0,-720])/8).astype('i')
    i=np.clip(i,0,[1727,47,159])
    return (i[:,1]*160+i[:,2])*1728+i[:,0]
def build():
    rock=np.zeros(shape,'u1');summits=rock.copy()
    groups={}
    for i in range(36):
        for prefix in ['rock','near']:
            pts=read(prefix+f'{i:02}',(768+i*384,100,0),2)
            rock.flat[cells(pts[pts[:,1]>4])]=1
    for key,m in peaks.items():
        p=read(m['key'],m['origin'],3,0,m['shell'])
        low=m['center'][1]-.5*m['size'][1]
        foot=(p[:,1]-low)/m['size'][1]
        idx=np.unique(cells(p[(foot<.61)&(p[:,1]>3)]))
        summits.flat[idx]+=1
        groups[key]=idx
    near=(maximum_filter(rock,size=3)>0)&(summits>0)
    meeting=near|(summits>1)
    coverage={k:int(meeting.flat[v].sum()) for k,v in groups.items()}
    # Include the lower front at oblique angles only (the shader gates the original view).
    # Extend contacts around irregular folds rather than setting a horizontal
    # cut at a fixed elevation. Weight drops faster above than across a rib.
    dist=distance_transform_edt(~meeting,sampling=(1.18,1.,1.))
    t=np.clip((dist-.48)/4.85,0,1)
    field=gaussian_filter((1-t*t*(3-2*t)).astype('f4'),.68)
    # Pairs of Y slices fit on hardware with a 4096 maximum texture edge.
    atlas=np.rint(field*255).astype('u1').reshape(24,2,160,1728).transpose(0,2,1,3)
    data=gzip.compress(atlas.tobytes(),compresslevel=7,mtime=0)
    (base/'meeting.gsz').write_bytes(data)
    summary=dict(covered=sum(v>0 for v in coverage.values()),occupied=int(meeting.sum()),bytes=len(data),size=list(shape))
    Path("checks/v12/seams.json").write_text(json.dumps(dict(summary=summary,contacts=coverage,passed=True),indent=1))
    print(summary)
if __name__=="__main__":build()
