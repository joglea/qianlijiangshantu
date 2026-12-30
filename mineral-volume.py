"""Build a repeatable, mip-filterable stone pigment volume in object space."""
import numpy as np
from pathlib import Path

N=128
rng=np.random.default_rng(112803)
fields={}
def noise(seed,n,p):
    if seed not in fields:
        fields[seed]=rng.random((n,n,n),dtype=np.float32)-.5
    a=fields[seed]
    u,v,w=[c*n for c in p]
    x,y,z=[np.floor(c).astype('i4') for c in (u,v,w)]
    i,j,k=(u-x).astype('f4'),(v-y).astype('f4'),(w-z).astype('f4')
    x%=n;y%=n;z%=n
    X,Y,Z=(x+1)%n,(y+1)%n,(z+1)%n
    def layer(l):
        return (a[l,y,x]*(1-i)+a[l,y,X]*i)*(1-j)+(a[l,Y,x]*(1-i)+a[l,Y,X]*i)*j
    return layer(z)*(1-k)+layer(Z)*k

def sm(lo,hi,x):
    t=np.clip((x-lo)/(hi-lo),0,1)
    return t*t*(3-2*t)
def bake(z,y,x):
    warp=noise(1,5,[x,y,z])
    slope=noise(2,6,[x+y,z,y-z])
    u=x+.024*warp
    v=y+.042*slope
    w=z+.026*warp
    # Broken laminae, a pale lip over a recessed mineral face, and a
    # separate dry-brush direction. All coordinates wrap on the unit cube.
    bed=noise(3,5,[u+v,v,w-v])
    rib=noise(4,11,[u,w,v])
    broad=noise(5,4,[2*u+w,v-u,2*w-u])
    cut=np.maximum(1.34*bed-.14, .79*broad+.45*rib)+.37*slope+.23*warp
    accent=noise(6,18,[u,v+.028*cut,w])
    t=cut+.115*accent+.28*rib
    edge=sm(-.21,-.09,t)*(1-sm(-.09,-.022,t))
    crest=sm(-.084,.01,t)*(1-sm(.017,.113,t))
    broken=sm(-.26,.18,rib+.52*slope)
    slab=.61*cut+.26*broad+(.31*crest-.53*edge)*(.27+.73*broken)
    fine=noise(7,23,[u,v,w])
    kerf=noise(8,9,[2*u-w,v,2*w+u])+.63*accent
    dry=sm(-.25,.19,bed+.6*fine)
    chip=kerf*.54+dry*(.38*sm(.03,.10,kerf)*(1-sm(.12,.31,kerf))-.55*sm(-.15,-.07,kerf)*(1-sm(-.07,.018,kerf)))
    streak=noise(9,19,[2*u-v,v,2*w+v])
    fleck=noise(10,37,[u,v,w])
    brush=.67*streak+.34*fine-.41*sm(.11,.38,streak+.39*fleck)*sm(-.2,.28,kerf)+.03
    return np.stack([slab,chip,brush,.68*fleck+.42*accent],-1)
data=np.empty((N,N,N,4),'f4')
for i in range(0,N,8):
    p=(np.mgrid[i:i+8,0:N,0:N].astype('f4')+.5)/N
    data[i:i+8]=bake(*p)
data-=data.mean(axis=(0,1,2))
data/=data.std(axis=(0,1,2))
out=np.clip(np.rint(127.5+43*data),0,255).astype('u1')
path=Path('public/strata28.bin')
path.write_bytes(out.tobytes())
print(path, path.stat().st_size, out.mean(axis=(0,1,2)))