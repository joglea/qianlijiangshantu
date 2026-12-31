"""Bake periodic fractured planes and descending brush groups, in 3D.
Channels are centred independently so a coarse mip returns the base wash.
"""
from pathlib import Path
import numpy as np

N=128
rng=np.random.default_rng(291128)
fields={}

def field(seed,n,u,v,w):
    if seed not in fields:
        fields[seed]=rng.random((n,n,n),dtype=np.float32)-.5
    a=fields[seed]
    u,v,w=u*n,v*n,w*n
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

def facet(z,y,x):
    bend=field(0,4,x,y,z)
    tilt=field(1,5,z,x,y)
    chip=field(2,21,x,y,z)
    u=x+.06*bend+.013*chip
    v=y+.034*tilt+.008*chip
    w=z-.039*bend-.014*chip
    # Sheared planar cuts, capped by a second family of shallow ledges.
    a=field(3,5,2*u-v,v,2*w-u)
    b=field(4,6,u,v*2+w,w)
    c=field(5,9,u+w,v,u-w)
    plane=np.minimum(a+.15,.64*b+.34*c)+.24*bend
    cleft=plane+.22*chip+.14*tilt
    pressure=sm(-.27,.18,.84*tilt-.49*b+.62*c)
    shoulder=sm(-.17,-.085,cleft)*(1-sm(-.075,-.004,cleft))
    lip=sm(-.055,.015,cleft)*(1-sm(.034,.175,cleft))
    rim=(.53*lip-.68*shoulder)*pressure
    # A broad mass, a broken recessed edge, bristle marks running
    # down the slope and a separate granular dry tip.
    ribs=field(6,8,3*u-v+.021*a,v,3*w-u)
    brush=field(7,13,3*u-v,v,w*2)+.43*chip
    dry=field(8,35,x,y,z)+.26*c
    taper=sm(-.22,.22,chip+.6*tilt+.53*a)
    brush=.57*brush-.66*sm(.13,.37,ribs+.5*brush)*taper+.31*ribs
    return np.stack([.74*plane+.26*c,rim+.08*b,brush,dry],axis=-1)

if __name__=="__main__":
    data=np.empty((N,N,N,4),"f4")
    for i in range(0,N,8):
        p=(np.mgrid[i:i+8,0:N,0:N].astype('f4')+.5)/N
        data[i:i+8]=facet(*p)
    data-=data.mean(axis=(0,1,2))
    data/=data.std(axis=(0,1,2))
    out=np.clip(np.rint(127.5+40*data),0,255).astype('u1')
    path=Path('public/facets29.bin')
    path.write_bytes(out.tobytes())
    print(path,path.stat().st_size,out.mean(axis=(0,1,2)))
