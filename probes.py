"""Small deterministic world-space LOD probes. They select whole real
Gaussian models and never appear in the render."""
from pathlib import Path
import gzip,json
import numpy as np
out={}
for k,m in json.loads(Path('peaks.json').read_text()).items():
    a=np.frombuffer(gzip.decompress(Path('public/atlas',m['key']+'.gsp').read_bytes()),'u1').reshape(16,-1)
    xyz=np.ascontiguousarray(a[4:10,:m['shell']:7].T).view('<f2').astype('f4')+m['origin']
    # Uniform in physical space, even on vertical slopes.
    bins=np.floor(xyz/16).astype('i4')
    index=bins[:,0]*65536+bins[:,1]*256+bins[:,2]
    _,i=np.unique(index,return_index=True)
    out[m['key']]=np.round(np.vstack([m['crest'],m['craft']['foot'][:3],xyz[i]])).astype(int).reshape(-1).tolist()
Path('peak-probes.json').write_text(json.dumps(out,separators=(',',':')))
print('probe count',sum(len(x)//3 for x in out.values()))
