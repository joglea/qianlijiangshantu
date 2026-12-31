"""Small inferred copses on the continuous bed behind the registered outline.
Run after bake.py. Share one world-space stand between rock and distant tiles.
"""
import gzip
import json
from pathlib import Path

import numpy as np
from scipy.ndimage import maximum_filter, minimum_filter
from scipy.spatial import cKDTree
from reverse14 import read, points, normals, trees, dest

S = .405
C = np.sqrt(1-S*S)


def plant(tile):
    rng = np.random.default_rng(32120 + int(tile))
    bank = read("rock"+tile)
    p = points(bank)
    x, y, z = p.T
    # Choose actual support centres, leaving bare ridge tops and water.
    idx = np.flatnonzero((y > -85) & (y < 47) & (abs(x) < 178) &
                         (z > -375) & (z < 410) & (bank[:, 3] > 200))
    if not len(idx):
        return None
    n = normals(bank[idx])
    good = (n[:, 1] > .56) & (n[:, 2] < -.11)
    candidates = idx[good]
    if not len(candidates):
        return None
    # Require painted ground in front of the trunk AND entire crown.
    front = points(read("near"+tile))
    def raster(pos, sign):
        a, b, c = pos.T
        return (np.rint(400 + sign*S*c - C*(b+100)).astype(int).clip(0,579),
                np.floor(a+192).astype(int).clip(0,383))
    cover = np.full((580,384), -101.)
    np.maximum.at(cover, raster(front,1), front[:,1])
    cover = minimum_filter(maximum_filter(cover, 3), (16,13))
    # Test the opposite eye ray to avoid planting deep inside another bank.
    rim = np.full_like(cover,-101.)
    np.maximum.at(rim, raster(p,-1), y)
    rim = maximum_filter(rim, 3)
    top = p[candidates] + [0,6,0]
    good = (cover[raster(top,1)] > top[:,1]+10) & (rim[raster(top,-1)] < top[:,1]+1)
    choices = rng.permutation(candidates[good])[:8000]
    if not len(choices):
        return None
    # The same root also penetrates the low-density representation.
    dist, _ = cKDTree(points(read("distant"+tile))).query(p[choices])
    choices = choices[dist < 1.6]
    ids = []
    group = []
    for first in choices:
        if len(group) >= 6:
            break
        if group and np.min(np.linalg.norm(p[group]-p[first],axis=1)) < 55:
            continue
        order = np.linalg.norm(p[choices]-p[first], axis=1)
        want = int(rng.integers(3,7))
        row = []
        for j in order.argsort()[:200]:
            if order[j] > 21 or len(row) == want:
                break
            a = choices[j]
            if row and np.min(np.linalg.norm(p[row]-p[a],axis=1)) < 5.5:
                continue
            row.append(a)
        if len(row) >= 2:
            ids.extend(row)
            group.append(first)
    if not ids:
        return None
    heights = rng.uniform(6.4,12.3,len(ids))
    normal = normals(bank[ids])
    raw = trees(p[ids] - .26*normal, normal, bank[ids,:3].astype(float)*.74, heights, rng)
    assert np.all(raw[:,:,12:15] > 0)
    assert np.isfinite(points(raw.reshape(-1,16))).all()
    payload = gzip.compress(raw.tobytes(), 5, mtime=0)
    (dest/("grove-"+tile+".gsz")).write_bytes(payload)
    return dict(roots=[int(v) for v in ids], perTree=raw.shape[1])


if __name__ == "__main__":
    meta = {}
    for i in range(36):
        tile = f"{i:02d}"
        plan = plant(tile)
        if plan:
            meta[tile] = plan
    Path("groves32.json").write_text(json.dumps(meta, separators=(',',':')))
    print(len(meta),sum(len(v['roots']) for v in meta.values()), {k:len(m["roots"]) for k,m in meta.items()})
