from pathlib import Path
import gzip
import numpy as np
def navigation_grid():
    grids=[np.fromfile('checks/floor%02d.bin'%i,'<f2').reshape(356,96) for i in range(36)]
    a=np.concatenate(grids,axis=1).astype('f4')/np.sqrt(1.-.405**2)
    path=Path('checks/peak-height.npy')
    if path.exists():
        a=np.maximum(a,np.load(path))
    Path("public/atlas/ground.gsz").write_bytes(gzip.compress(np.rint(a*32).astype('<u2').tobytes(),compresslevel=6,mtime=0))
if __name__=='__main__':navigation_grid()
