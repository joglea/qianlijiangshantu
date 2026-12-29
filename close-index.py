"""Lookup source ranges inside each packed assembly. Preserve original placement
and motion. Measure the four roof faces in the local frame of surveyed halls."""
from collections import Counter,defaultdict
from pathlib import Path
import gzip,json
from functools import lru_cache
import numpy as np
from bake import cos,sin
root=Path("public/atlas")
items=json.loads(Path("public/register/items.json").read_text(encoding='utf8'))["items"]
motion=json.loads(Path('motion.json').read_text())['ranges']
@lru_cache(12)
def source(k):
    return np.frombuffer(gzip.decompress((root/(k+'.gsp')).read_bytes()),'u1').reshape(16,-1).T
def roof(o,m):
    # The precise eave is encoded by the outer lip on each of the four sides.
    # Measure the half depth directly in the house's own axes.
    if not m['key'].startswith('penH') or 'seat' not in o:return
    x,y,w,h=o['box'];z=((y+h)*.3625+o['seat']['h']-400)/sin
    x=(x+w*.5)*.3625;w=w*.3625*.46;h=max(h*.3625*.53,3.5);y=o['seat']['h']/cos+.84+h
    q=source(m['key'])[m['offset']:m['offset']+m['count']]
    xyz=np.ascontiguousarray(q[:,4:10]).view('<f2').astype(float)+m['origin']-[x,y,z]
    a=np.deg2rad(o['yaw'])
    X=np.cos(a)*xyz[:,0]+np.sin(a)*xyz[:,2]
    Z=-np.sin(a)*xyz[:,0]+np.cos(a)*xyz[:,2]
    width=np.exp((q[:,13].astype(float)-1)*(21/254)-12)
    mask=(abs(X)<w*.89)&(abs(xyz[:,1])<.55)&(abs(width-.142)<.0065)
    if mask.sum()<8:return
    d=float(np.median(abs(Z[mask]))-.0675)
    deviation=np.percentile(abs(abs(Z[mask])-d-.0675),80)
    if deviation>.078 or not (.35*w<d<min(9.15,w*.73)):return
    return np.round([x,y,z,w,d,h*.47,a],5).tolist()
def keel(m):
    # Recover boat coordinates and the stock length from seven successive
    # curved strakes. Different source batches have different longitudinal
    # sampling, so infer the parameter from each actual 3D centre.
    from scipy.optimize import least_squares
    q=source(m['key'])[m['offset']:m['offset']+m['count']]
    p=np.ascontiguousarray(q[:,4:10]).view('<f2').astype(float)+m['origin']
    L=np.exp((float(q[0,13])-1)*(21/254)-12)*50/.112
    stop=np.where(np.linalg.norm(np.diff(p,axis=0),axis=1)>L*.72)[0][:7]
    if len(stop)<7:return
    v=p[stop[0]]-p[0]
    theta=np.arctan2(v[2],v[0])
    k=np.repeat(np.arange(7)*.05,np.diff(np.r_[-1,stop]))
    g=p[:len(k)]
    c=(g[0]+g[stop[0]])*.5
    c[1]-=1.74*L/50
    def err(a):
        x,y,z,l,d,phi=a
        X,Y,Z=(g-[x,y,z]).T
        t=2*(X*np.cos(phi)+Z*np.sin(phi))/l
        return np.r_[Y-(-.53+3.28*k+2.27*t**4)*l/50,-X*np.sin(phi)+Z*np.cos(phi)+d*.49*(.61+.39*k)*(1-.94*abs(t)**2.55)]
    fit=least_squares(err,[*c,L,L*.16,theta],loss='soft_l1',f_scale=.035)
    x,y,z,L,D,a=fit.x
    residual=float(np.percentile(abs(err(fit.x)),95))
    # Some legacy packs use a remote common origin. Samples then round
    # to increments of 0.25. Bound the fit by the measured storage step.
    resolution=np.max(np.abs(np.spacing(np.ascontiguousarray(q[:len(k),4:10]).view('<f2'))))
    if not (L>4 and .02*L<D<L*.6 and residual<min(.14,.084+.32*resolution)):return
    return np.round([x,y,z,L,D,a,residual],6).tolist()
def compile():
    groups=defaultdict(list);kinds=Counter();participants=0;roofn=0;fits={}
    for o in items:
        if o.get('scope')!='单件' or o['type'] not in 'HTB' or not o.get('model'):continue
        m=o['model'];k=m['key'];i=m['offset'];n=m['count']
        kind=o['type'];kinds[kind]+=1
        actor=0;holes=[]
        for start,end,id in motion.get(k,[]):
            if start<=i and end>=i+n:actor=id
            elif i<=start<end<=i+n:holes.append([start-i,end-i])
        if actor:participants+=1
        r=roof(o,m) if kind=='H' else None
        if r:roofn+=1
        ship=keel(m) if kind=='B' else None
        if ship:fits[o['id']]=ship[-1]
        groups[k].append([o['id'],i,n,*m['center'],*m['size'],actor,r,holes,ship])
    info=dict(counts=kinds,animated=participants,measuredRoofs=roofn,measuredHulls=len(fits),maxResidual=max(fits.values(),default=None))
    Path("close-index.json").write_text(json.dumps(groups,separators=(',',':')))
    Path("checks/v12/ranges.json").write_text(json.dumps(info,indent=1))
    print(info)
if __name__=='__main__':compile()
