"""Locate cascade ledges and pools on the registered 3D water strands.
Ledge fractions and spread are artistic estimates from the scroll, in
world height, not additional surveyed landmarks.
"""
import gzip
import json
from pathlib import Path
import numpy as np

# streams, intermediate ledges, spread, spray, mist, flow cycles/30s
styles = {
    "0301": (2, [], .76, .71, .46, 47),
    "0302": (3, [.30, .66], 1.06, .83, .61, 43),
    "0304": (2, [], .81, 1.04, .90, 37),
    "0401": (2, [], .56, .59, .36, 52),
    "0402": (3, [], .86, .90, .81, 38),
    "0403": (2, [], .79, .89, .72, 41),
    "0404": (3, [.47], 1.08, .87, .69, 45),
    "0501": (3, [.49], 1.04, 1.02, .89, 39),
    "0801": (2, [], .88, 1.11, 1.00, 36),
    "0802": (3, [.52], .91, .72, .52, 49),
    "0803": (3, [.51], 1.13, .67, .57, 48),
}

def read(name):
    return json.loads(Path(name + ".json").read_text(encoding="utf8"))

def analyse():
    roster = {o["id"]: o["model"] for o in read("public/register/items")["items"]
              if o["type"] == "V" and o.get("model")}
    profiles = {}
    for key, rows in read("falls").items():
        raw = gzip.decompress(Path("public/atlas",key + ".gsp").read_bytes())
        tile = np.frombuffer(raw, "u1").reshape(16,-1).T
        for i,j,code,top,foot in rows:
            m=roster.pop(code)
            assert m["key"]==key and i==m["offset"] and j==i+m["count"]
            cloud=tile[i:j]
            xyz=cloud[:,4:10].copy().view("<f2").astype("f")+m["origin"]
            strands=xyz[cloud[:,3]==176]
            foam=xyz[cloud[:,3]==99]
            assert len(strands)+len(foam)==j-i and np.isfinite(xyz).all()
            count, steps, spread, spray, veil, cycles=styles[code[2:]]
            # Separate the parallel mouths by the widest gaps along X.
            x=np.sort(strands[:,0])
            gaps=np.sort(np.argsort(np.diff(x))[-(count-1):])
            splits=(x[gaps]+x[gaps+1])/2
            base=float(np.median(foam[:,1]))
            lip=float(max(strands[:,1]))
            assert abs(lip-top)<.5 and abs(base-foot)<.65
            stops=[lip]+[lip-(lip-base)*f for f in steps]+[base]
            pools=[]
            lips=[]
            for stage,y in enumerate(stops[1:]):
                at_base=stage==len(steps)
                for lane in range(count):
                    stream=strands[np.searchsorted(splits,strands[:,0])==lane]
                    contact=stream[abs(stream[:,1]-y)<.78]
                    assert len(contact)>4,(code,lane)
                    mid=np.mean(contact[:,[0,2]],axis=0)
                    at_lip=stream[abs(stream[:,1]-stops[stage])<.25]
                    if not len(at_lip):
                        at_lip=stream[np.argsort(abs(stream[:,1]-stops[stage]))[:5]]
                    lips.append(np.round(np.mean(at_lip[:,[0,2]],axis=0),4).tolist())
                    radius=max(.68,float(np.ptp(contact[:,0]))*.5)
                    height=stops[stage]-y
                    width=min(radius*1.41+.82,7.1)*spread*(1 if at_base else .76)
                    lift=min(3.05,.39+.325*np.sqrt(height))*spray
                    pools.append([*np.round([mid[0],y,mid[1]+.29,width,lift,veil],4).tolist(),
                                  stage,lane,int(at_base)])
            profiles[code]=dict(stops=np.round(stops,5).tolist(),cycles=cycles,pools=pools,lips=lips)
    assert len(profiles)==11 and not roster
    return profiles

if __name__=="__main__":
    data=analyse()
    Path("cascade20.json").write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    print({k:(v["stops"],len(v["pools"])) for k,v in data.items()})
