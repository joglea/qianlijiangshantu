"""Derive pigments from each peak's registered front Gaussian samples only."""
import gzip,json
from pathlib import Path
import numpy as np

def swatches(m):
    data=gzip.decompress(Path('public/atlas',m['key']+'.gsp').read_bytes())
    c=np.frombuffer(data,'u1').reshape(16,-1)[:3,:m['front']].T.astype(float)
    value=c@np.array([.26,.60,.14])
    cool=c[:,2]-c[:,0]
    leaf=c[:,1]-.5*(c[:,0]+c[:,2])
    def pick(score):
        return np.median(c[score>=np.percentile(score,94)],axis=0)
    # Keep dark outlines out of bright rock and pale silk out of the soil.
    return np.array([pick(cool-.26*abs(value-86)),
        pick(leaf-.11*abs(value-103)),
        pick(.7*leaf-.37*abs(cool-6)-.26*abs(value-137)),
        pick(-cool-.47*abs(value-116)),
        pick(-.42*value+.22*leaf+.06*cool)])

if __name__=='__main__':
    book=json.loads(Path("peaks.json").read_text())
    table={k:swatches(m) for k,m in book.items()}
    survey=np.stack(list(table.values()))
    # Small ochre hills borrow a fraction of the scroll's stronger blues.
    common=np.median(survey,axis=0)
    common[0]=np.median(survey[(survey[:,0,2]-survey[:,0,0])>40,0],axis=0)
    print(common,table['0801'])
    result={k:np.rint(.66*a+.34*common).astype(int).tolist() for k,a in table.items()}
    Path("pigments31.json").write_text(json.dumps(result,separators=(',',':'))+'\n')