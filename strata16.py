"""Infer local pigment bands and rib pressure for reverse Gaussian surfaces.
Run from the complete project root. Only registered front splats supply colour.
The back contributes geometry (crest, run and rise), never a source image.
"""
from pathlib import Path
import gzip
import hashlib
import json
import numpy as np
from reverse14 import normals, emit, unit

W, H = 160, 128
SIN, COS = .405, np.sqrt(1-.405**2)
book = json.loads(Path("peaks.json").read_text())
hashes = json.loads(Path("reverse14.json").read_text())
keys = sorted(book)


def coords(a):
    return np.ascontiguousarray(a[:, 4:10]).view("<f2").astype(float)


def binomial(a, count, axes=(0, 1)):
    for _ in range(count):
        for axis in axes:
            s = np.arange(a.shape[axis])
            a = (np.take(a, np.maximum(0, s-1), axis)
                 + 2*a + np.take(a, np.minimum(s[-1], s+1), axis))*.25
    return a


def extrema(i, y, low=False):
    a = np.full(W, np.inf if low else -np.inf)
    (np.minimum if low else np.maximum).at(a, i, y)
    valid = np.isfinite(a)
    return np.interp(np.arange(W), np.flatnonzero(valid), a[valid])


def nibs(code, rear, profile, swatch):
    """Follow local colour boundaries on the actual rear, not the image plane."""
    rng = np.random.default_rng(301600+int(code))
    header = profile[0]
    origin = np.array(book[code]["origin"])
    # Tangents are evaluated on a sparse, evenly sampled set of real
    # ellipsoid centres. Ink is deposited at the original surface only.
    step = max(1, len(rear)//32000)
    src = rear[::step]
    points = coords(src)+origin
    normal = normals(src)
    hi = np.array([W-1, H-1])

    def address(p):
        x,y,z = p.T
        u = np.clip((x-header[0])*header[1], 0, 1)
        cell = u*(W-1)
        i = np.minimum(cell.astype(int), W-2)
        a,b = profile[1:][i], profile[2:][i]
        top, crest, span, depth = (a+(b-a)*(cell-i)[:,None]).T
        run = (crest-z)/depth
        t = ((top-y)*COS+(crest-z)*SIN)/span
        turn = t*(1-t)*4
        side = np.sin(6.7*u+2.43*run+.09*int(code))
        fold = np.sin(.094*y+.028*x+.058*z+1.33*side)
        v = t+turn*(.084*(run-t)+.023*side+.011*fold)
        across = u+turn*u*(1-u)*(.105*side+.037*fold)
        return np.clip(np.column_stack((across,v)),0.,1.)*hi, t, run

    def at(a, uv):
        ij = np.minimum(uv.astype(int), hi-1)
        x,y = ij.T
        u,v = (uv-ij).T
        return ((a[y,x]*(1-u)+a[y,x+1]*u)*(1-v)
                + (a[y+1,x]*(1-u)+a[y+1,x+1]*u)*v)

    uv,t,run = address(points)
    tone = swatch[..., :3] @ np.array([.3,.52,.18])
    tone += .21*(swatch[..., 2].astype(float)-swatch[..., 0])
    # Centre differences capture shadow lips in the horizontal and
    # vertical directions. The local Jacobian also follows the Z axis.
    dy,dx = np.gradient(binomial(tone,2))
    deriv = np.column_stack((at(dx,uv), at(dy,uv)))
    jac = np.stack([(address(points+.32*d)[0]-address(points-.32*d)[0])/.64
                    for d in np.eye(3)],1)
    grad = np.sum(jac*deriv[:,None,:],2)
    tangent = np.cross(grad,normal)
    score = np.linalg.norm(tangent,axis=1)
    pool = np.flatnonzero((t>.055)&(t<.84)&(run>.064)&(score>.09)&(normal[:,2]<.25))
    assert len(pool)>0,code
    weights = np.minimum(score[pool], 16.)**1.65
    count = min(len(pool), int(np.clip(len(rear)*.012,70,3650)))
    sel = rng.choice(pool,count,replace=False,p=weights/weights.sum())
    axis = unit(tangent[sel])
    n = normal[sel]
    across = np.cross(n,axis)
    c = np.stack([at(swatch[...,j],uv[sel]) for j in range(3)],1)
    shade = np.minimum(c*.57, [53,58,52])
    tip = .61*c+[55,52,38]
    p = points[sel]-origin+.21*n
    width = rng.uniform(.083,.165,count)
    axis *= (width*rng.uniform(3.3,5.36,count))[:,None]
    # Keep the bright shoulder broken, with a softer, offset dry edge.
    dark = emit(p-.073*across,axis,shade,width,.82*width,rng.uniform(.57,.91,count))
    lit = emit(p+.129*across,.76*axis,tip,.79*width,.69*width,rng.uniform(.32,.66,count))
    out = np.concatenate((dark,lit[::2]))
    assert (out[:,12:15]>0).all() and np.isfinite(coords(out)).all()
    assert np.max(np.linalg.norm(coords(dark)-(points[sel]-origin),axis=1)) < .63
    return out


def analyse(code):
    peak = book[code]
    raw = gzip.decompress(Path("public/atlas", "peak"+code+".gsp").read_bytes())
    a = np.frombuffer(raw, "u1").reshape(16, -1).T
    front, rear = a[:peak["front"]], a[peak["front"]:peak["shell"]]
    digest = hashlib.sha256(front.tobytes()).hexdigest()
    assert digest == hashes[peak["key"]]["front"]
    x, y, z = coords(front).T
    X, Y, Z = coords(rear).T
    x0 = min(x.min(), X.min())
    width = max(x.max(), X.max()) - x0

    def lateral(v):
        return np.clip((v-x0)*(W-1)/width, 0, W-1)

    u = lateral(x)
    i = np.rint(u).astype(int)
    j = np.rint(lateral(X)).astype(int)
    # The upper silhouette is shared. Robust column envelopes account for
    # sampling density and the different run on the hidden side.
    line = binomial(extrema(j, Y), 3, (0,))
    crest = binomial(extrema(j, Z), 4, (0,))
    bottom = binomial(extrema(j, COS*Y+SIN*Z, True), 4, (0,))
    span = np.maximum(2., COS*line+SIN*crest-bottom)
    toe = binomial(extrema(j, Z, True), 4, (0,))
    sections = np.stack((line, crest, span, np.maximum(1., crest-toe)), 1)
    elevation = COS*y-SIN*z
    high = binomial(extrema(i, elevation), 2, (0,))
    low = binomial(extrema(i, elevation, True), 2, (0,))
    # Express observed colours by distance along the local rise. Empty
    # bands in narrow spurs are inferred from adjacent occupied bands.
    v = np.clip((high[i]-elevation)/np.maximum(1., high[i]-low[i]), 0, 1)*(H-1)
    values = np.column_stack((front[:, :3], np.ones(len(front))))
    grid = np.zeros((H, W, 4))
    for dx in (0, 1):
        for dy in (0, 1):
            xx = u.astype(int)+dx
            yy = v.astype(int)+dy
            weight = (1-np.abs(xx-u))*(1-np.abs(yy-v))
            np.add.at(grid, (yy.clip(0,H-1), xx.clip(0,W-1)), weight[:, None]*values)
    grid = binomial(grid, 2)
    good = grid[..., 3] > .025
    assert good.sum() > 100
    pigment = grid[..., :3]/np.maximum(.001, grid[..., 3:])
    while not good.all():
        layer = binomial(np.concatenate((pigment*good[..., None], good[..., None]),2), 1)
        new = (layer[..., 3] > 0) & ~good
        assert new.any()
        pigment[new] = layer[new, :3]/layer[new, 3:]
        good |= new

    # Separate a broad wash from crest highlights, undercuts and the
    # paired mineral/ink boundaries. Never transplant trees or buildings
    # as independent silhouettes onto the reverse.
    broad = binomial(pigment, 26)
    wash = binomial(pigment, 3)
    lum = np.array([.26, .6, .14])
    detail = np.clip((pigment-broad)@lum, -27, 23)
    edge = np.clip((pigment-wash)@lum, -11, 10)
    blue = broad[..., 2]-broad[..., 0]
    # More azurite gives a high rib. Darker ink on its shoulder recedes.
    pressure = np.tanh((broad@lum-binomial(broad, 48)@lum)/19
                       + (blue-binomial(blue, 40))/43 + detail*.013)
    relief = binomial(pressure, 6)
    # Keep exposed silk and dark vegetation from colouring entire ledges.
    chroma = .63*wash + .37*broad
    tint = chroma + (.51*detail + .83*edge)[..., None]
    tint = np.clip(tint, [11, 23, 16], [205, 188, 189])
    swatch = np.concatenate((tint, (127.5+126*relief)[..., None]), 2)
    assert np.isfinite(swatch).all() and np.isfinite(sections).all()
    origin = np.array(peak["origin"])
    sections[:, :2] += origin[1:]
    header = [origin[0]+x0, 1/width, peak["size"][1], int(code)]
    meta = np.vstack((header, sections)).astype("<f4")
    sample = np.rint(swatch).astype("u1")
    strokes = nibs(code, rear, meta, sample)
    result = dict(front=len(front), rear=len(rear), nibs=len(strokes), coverage=round(float(grid[...,3].astype(bool).mean()),4),
                  frontHash=digest, fieldHash=hashlib.sha256(sample.tobytes()).hexdigest())
    return meta, sample, strokes, result


def build():
    profiles, pigments, marks, records = [], [], [], {}
    for code in keys:
        p, c, strokes, record = analyse(code)
        profiles.append(p)
        pigments.append(c)
        marks.append(strokes)
        records[code] = record
        if len(records)%32 == 0:
            print(len(records), flush=True)
    assert len(records) == 128 and len({r["fieldHash"] for r in records.values()}) == 128
    header = np.array([0x36315351, W, H, len(records)], "<u4")
    packed = header.tobytes()+np.stack(profiles).tobytes()+np.stack(pigments).tobytes()
    packed += np.cumsum([0]+[len(s) for s in marks]).astype("<u4").tobytes()
    packed += np.concatenate(marks).tobytes()
    path = Path("public/strata16.gsz")
    path.write_bytes(gzip.compress(packed, compresslevel=5, mtime=0))
    out = Path("checks/v16")
    out.mkdir(exist_ok=True)
    summary = dict(peaks=len(records), nibs=sum(map(len,marks)), front=sum(r["front"] for r in records.values()),
                   rear=sum(r["rear"] for r in records.values()), bytes=path.stat().st_size,
                   sha256=hashlib.sha256(path.read_bytes()).hexdigest())
    (out/"strata.json").write_text(json.dumps(dict(summary=summary, peaks=records, passed=True),indent=1))
    print(summary)


if __name__ == "__main__":
    build()
