from pathlib import Path
import json,gzip,hashlib
import numpy as np
atlas=Path("dist/atlas")
table=json.loads(Path("peaks.json").read_text(encoding="utf8"))
back=json.loads(Path("reverse14.json").read_text(encoding="utf8"))
stats=dict(front=0,trees=0,records=0,peaks=0)
for k,m in table.items():
    file=atlas/("arc"+k+".gsp")
    assert file.read_bytes()==(Path('public/atlas')/file.name).read_bytes()
    records=np.frombuffer(gzip.decompress(file.read_bytes()),"u1").reshape(16,-1).T
    source=back[m["key"]]
    size=source["trees"]*source["perTree"]
    canopy=gzip.decompress((Path("dist/relief")/(m["key"]+".gsz")).read_bytes())[-size*16:]
    assert records[-size:].tobytes()==canopy
    assert hashlib.sha256(records[:m["front"]].tobytes()).hexdigest()==source["front"]
    assert np.all(records[:,12:15]>0)
    assert np.isfinite(records[:,4:10].copy().view('<f2')).all()
    stats['front']+=m['front']
    stats['trees']+=source["trees"]
    stats['records']+=len(records)
    stats['peaks']+=1
assert stats['peaks']==128
assert Path('dist/strata28.bin').stat().st_size==128**3*4
stats['passed']=True
print(stats)
Path('checks/v28/arcs.json').write_text(json.dumps(stats))
