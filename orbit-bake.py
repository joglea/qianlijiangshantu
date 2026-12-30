from pathlib import Path
import numpy as np
import json,gzip

# Keep every registered brush sample from the front in original order. On
# the reverse cluster only the dense shell. Keep the surveyed sole, vein
# strokes, crest line and shrubs. Each representative keeps its actual
# quaternion and nonzero normal radius.
def compact(raw,meta):
    first,end=meta["front"],meta["shell"]
    back=raw[first:end]
    xyz=np.ascontiguousarray(back[:,4:10]).view("<f2").astype("f4")
    v=np.floor((xyz-xyz.min(0))/1.48).astype("int64")
    key=v[:,0]+(v[:,1]<<16)+(v[:,2]<<32)
    order=np.argsort(key,kind="stable")
    ids=key[order]
    start=np.r_[0,np.flatnonzero(ids[1:]!=ids[:-1])+1]
    sizes=np.diff(np.r_[start,len(ids)])
    centers=np.add.reduceat(xyz[order],start,axis=0)/sizes[:,None]
    offset=((xyz[order]-np.repeat(centers,sizes,axis=0))**2).sum(1)
    nearest=np.minimum.reduceat(offset,start)
    which=np.flatnonzero(offset==np.repeat(nearest,sizes))
    choices=order[which[np.searchsorted(which,start)]]
    shell=back[choices].copy()
    growth=np.rint(np.log(np.sqrt(np.minimum(8,sizes)))*(254/21)).astype('i4')
    shell[:,12:14]=np.clip(shell[:,12:14]+growth[:,None],1,255)
    return np.concatenate([raw[:first],shell,raw[end:]])

if __name__=='__main__':
    root=Path("public/atlas")
    table=json.loads(Path('peaks.json').read_text(encoding='utf8'))
    relief=json.loads(Path('reverse14.json').read_text(encoding='utf8'))
    total=trees=0
    for k,m in table.items():
        src=gzip.decompress((root/(m["key"]+".gsp")).read_bytes())
        a=np.frombuffer(src,"u1").reshape(16,m["count"]).T
        packed=compact(a,m)
        # The later reverse survey stored trees outside the peak base.
        # Keep these individually modelled branches in their source frame.
        extra=relief[m['key']]
        packet=gzip.decompress((root.parent/"relief"/(m['key']+".gsz")).read_bytes())
        grove=np.frombuffer(packet,"u1").reshape(extra["count"],16)[extra["rock"]:]
        assert len(grove)==extra['trees']*extra['perTree']
        trees+=extra['trees']
        packed=np.concatenate([packed,grove])
        assert np.all(packed[:,12:15]>0)
        assert np.array_equal(a[:m["front"]],packed[:m["front"]])
        target=root/("arc"+k+".gsp")
        data=gzip.compress(packed.T.copy().tobytes(),compresslevel=3,mtime=0)
        total+=len(data)
        target.write_bytes(data)
    print(len(table),total,trees)