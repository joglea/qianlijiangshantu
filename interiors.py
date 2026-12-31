"""Pack conservative inner spheres for the densest closed mountains.
Used solely for CPU visibility tests. No mesh or distance field is rendered.
"""
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import binary_dilation, binary_fill_holes, distance_transform_edt

def interior(peak):
    name=peak["key"]
    raw=gzip.decompress(Path("public/atlas",name+".gsp").read_bytes())
    a=np.frombuffer(raw,"u1").reshape(16,-1).T
    shell=a[:peak["shell"]+peak["sole"]]
    p=np.ascontiguousarray(shell[:,4:10]).view("<f2").astype(float)
    # Flood from outside. Empty voxels surrounded by a sheet on just
    # one side are never used. Ignore the thin lip and tapered ends.
    step=2.
    cell=np.rint(p/step).astype(int)
    lo=cell.min(0)-5
    body=np.zeros(cell.max(0)-lo+6,dtype=bool)
    body[tuple((cell-lo).T)]=True
    wall=binary_dilation(body,iterations=2)
    filled=binary_fill_holes(wall)
    inside=filled & ~wall
    dist=distance_transform_edt(inside)*step
    mask=dist[::3,::3,::3]
    ids=np.argwhere(mask>=8)*3
    radii=dist[tuple(ids.T)]-1.85
    points=(ids+lo)*step
    accepted=[]
    live=radii.copy()
    for _ in range(420):
        i=live.argmax()
        if live[i]<3:break
        center=points[i]
        r=radii[i]
        accepted.append((center,r))
        sep=np.linalg.norm(points-center,axis=1)
        live=np.minimum(live,sep-r+.81*radii)
    return [[*map(int,p),round(r,2)] for p,r in accepted]

if __name__=="__main__":
    book=json.loads(Path("peaks.json").read_text())
    result={p["key"]:interior(p) for p in book.values() if p["count"]>=300000}
    print([(k,len(v),v[:1]) for k,v in result.items()])
    Path("interiors.json").write_text(json.dumps(result,separators=(",",":"))+"\n")
