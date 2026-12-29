"""Small mineral palette for the connecting terrain. Derived from the 128
mountain fronts. Each cell stores a colour, not the shape of an object."""
import numpy as np
from scipy.ndimage import gaussian_filter
from pathlib import Path
import json,gzip
book=json.loads(Path('peaks.json').read_text())
w,h=256,12
cells=np.zeros((h,w,4))
for m in book.values():
    a=np.frombuffer(gzip.decompress(Path('public/atlas',m['key']+'.gsp').read_bytes()),'u1').reshape(16,-1)[:,:m['front']]
    x,y,z=(np.ascontiguousarray(a[4:10].T).view('<f2').astype('f4')+m['origin']).T
    i=np.floor((x-576)/54).astype(int).clip(0,w-1)
    j=np.floor(y/24).astype(int).clip(0,h-1)
    colors=a[:3].astype(float).clip(12,192)
    # Temper large ochre gaps and outlying brush marks.
    weights=np.clip(.91+(colors[2]-colors[0])*.011,.18,1.)
    for c in range(3):
        np.add.at(cells[:,:,c],(j,i),weights*colors[c])
    np.add.at(cells[:,:,3],(j,i),weights)
bands=gaussian_filter(cells,(.89,2.0,0))
regional=gaussian_filter(cells,(2.,6.,0))
fallback=gaussian_filter(cells.sum(axis=1,keepdims=True),(1.3,0,0))*.000035
bands+=.087*regional+fallback
result=bands[:,:,:3]/np.maximum(bands[:,:,3:],.01)
assert np.isfinite(result).all() and result.min()>10
Path('mineral.json').write_text(json.dumps(np.rint(result).astype('u1').reshape(-1).tolist(),separators=(',',':')))
print(w,h,result.min(),result.max(),result[:,96,:].round(1))
