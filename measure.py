"""Object measurements in the original 39,974 by 1,600 scan."""
from pathlib import Path
import numpy as np
from scipy.ndimage import uniform_filter1d, gaussian_filter, maximum_filter1d
from collections import Counter
import json
img=np.load('reference/colors.npy',mmap_mode='r')
def lines(name):
    for s in Path(name+'.txt').read_text(encoding='utf8').splitlines():
        if s.strip() and not s.startswith('#'):yield s.split()
def window(i):
    return max(0,(12-i)*39974/12-60),(39974/12+(60 if i in (1,12) else 120))/1250
def row(id,name,box,basis='局部轮廓',estimate=False,parent=None):
    i=int(id[2:4])
    x,y,w,h=map(round,box)
    x=max(1880,x);y=max(0,y);w=min(w,39294-x);h=min(h,1600-y)
    assert w>0 and h>0,(id,box)
    rgb=np.median(img[y:y+h,x:x+w].reshape(-1,3),0).astype(int)
    o=dict(id=id,name=name,box=[x,y,w,h],panel=i,chapter=(i+1)//2,type=id[0],scope='单件',basis=basis,
           confidence='待辨' if estimate else '可辨',color='#%02x%02x%02x'%tuple(rgb))
    if parent:o['parent']=parent
    return o
def bounds(rows):
    x,y,w,h=np.asarray([o['box'] for o in rows]).T
    return [int(x.min()),int(y.min()),int((x+w).max()-x.min()),int((y+h).max()-y.min())]
def stem(id,name,x,y,h,lean,parent,estimate=False,machine=False):
    x,y,h,lean=map(round,(x,y,h,lean))
    w=round(max(8,min(h*.58,64)))
    box=[x+min(lean,0)-w//2,y-h,w+abs(lean),h]
    o=row(id,name,box,'墨线候选' if machine else '树干落点',estimate,parent)
    o['stem']=[x,y,lean]
    return o
def stems(box):
    # Candidate trunk must stay darker than both flanks over multiple scales.
    # Preserve the slope that best matches the ink. Reject roof ridges and ravines.
    x,y,w,h=box
    patch=img[y:y+h,x:x+w].astype(float)
    L=gaussian_filter(patch@np.array([.36,.53,.11]),.85)
    yy,xx=np.indices(L.shape)
    options=[]
    for slope in (0,-.17,.17,-.32,.32):
        idx=xx+np.rint((yy-h/2)*slope).astype(int)
        I=L[yy,idx.clip(0,w-1)]
        f=uniform_filter1d(I,3,axis=1)
        ink=np.minimum(np.roll(f,5,axis=1),np.roll(f,-5,axis=1))-I
        ink[(idx<4)|(idx>=w-4)|(xx<4)|(xx>=w-4)]=0
        score=uniform_filter1d(ink.clip(-5,35),17,axis=0,mode='constant')
        sm=uniform_filter1d((ink>6).astype(float),17,axis=0,mode='constant')
        for i,j in zip(*np.where((score>10.2)&(score==maximum_filter1d(score,7,axis=1))&
                (score==maximum_filter1d(score,23,axis=0))&(sm>.61)&(yy>10)&(yy<h-6))):
            low=i+5
            high=i-6
            while low<h-1 and score[low,j]>5:low+=1
            while high>0 and score[high,j]>4:high-=1
            H=min(low,round((low-high)*1.52))
            if H<21:continue
            u=idx[low,j]
            if 0<=u<w and patch[i,idx[i,j],2]<patch[i,idx[i,j],0]+7:
                options.append((float(score[i,j]),x+int(u),y+int(low),int(H),-round(slope*H)))
    result=[]
    for s,a,b,H,l in sorted(options,reverse=True):
        if not any(abs(a-c)<max(9,.16*min(H,d)) and abs(b-v)<max(14,.66*min(H,d)) for c,v,d,_ in result):
            result.append((a,b,H,l))
    return sorted(result,reverse=True)
def survey(items):
    by={o['id']:o for o in items}
    def extra(o):
        assert o['id'] not in by
        by[o['id']]=o
        items.append(o)
        return o
    # Additional walkers above the stone beach.
    x,y=by['K-1103']['box'][:2]
    a=extra(row('P-1104','沿岸行旅',[x+199,y,81,22]))
    a['scope']='群组'
    groups={}
    for fn in ('stems','stems-west','groups'):
        for code,*values in lines(fn):
            p=code[0] if fn=='groups' else 'T'
            key=p+'-'+code[-4:]
            a=by[key];x,y=a['box'][:2]
            assert a['scope']=='群组' and key not in groups
            kids=groups[key]=[]
            a['basis']='逐件拆分'
            for j,entry in enumerate(values,1):
                m=entry.endswith('?') or a['confidence']=='待辨'
                nums=list(map(int,entry.rstrip('?').split('/')))
                uid=key+f'-{j:02}'
                name=a['name']+' · '+f'{j:02}'
                if p=='T':
                    u,v,h,l=(nums+[0])[:4]
                    o=stem(uid,name,x+u,y+v,h,l,key,m)
                else:
                    u,v,w,h,yaw=(nums+[0])[:5]
                    o=row(uid,name,[x+u,y+v,w,h],'局部轮廓',m,key)
                    o['yaw']=yaw
                kids.append(extra(o))
    for key in ('B-0203','B-0503','B-0607','Q-0802'):
        by[key]['basis']='类别推定'
        groups[key]=[by[key]]
    # The reviewed pass uses frozen V5 positions for the source crosswalk.
    for i,*rocks in lines('shores'):
        origin,k=window(int(i))
        for j,s in enumerate(rocks,41):
            a,b,w,h=map(float,s.split(','))
            x=origin+a*k;y=b*k
            if any(abs(x-u-r*.5)<.33*(r+w*k) and abs(y-v-d)<.33*(d+h*k) for u,v,r,d in
                (o['box'] for o in items if o['type']=='K' and o['scope']=='单件')):continue
            key=f'K-{i}{j:02}'
            groups[key]=[extra(row(key,f'水岸山石 · {j-40:02}',[x-.5*w*k,y-h*k,w*k,h*k],'局部轮廓'))]
    return groups
if __name__=='__main__':
    items=json.loads(Path('checks/base4/items.json').read_text(encoding='utf-8'))['items']
    g=survey(items)
    print(len(items),len(g),Counter((o['type'],o.get('basis')) for o in items))
    print([o['id'] for o in items if o['type'] in 'THKBPQ' and not o.get('model') and o['id'] not in g and 'parent' not in o])
